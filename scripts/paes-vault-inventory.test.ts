import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { inventoryVault } from './paes-vault-inventory.mjs';

const script = fileURLToPath(new URL('./paes-vault-inventory.mjs', import.meta.url));

let fixture: string;
let vault: string;

function runWithFsHook(hook: string, args: string[] = []) {
  const preload = join(fixture, 'race.cjs');
  writeFileSync(preload, `
    const fs = require('node:fs');
    const { basename, join } = require('node:path');
    const fixture = ${JSON.stringify(fixture)};
    const vault = ${JSON.stringify(vault)};
    ${hook}
    require('node:module').syncBuiltinESMExports();
  `);
  return spawnSync(process.execPath, ['--require', preload, script, '--vault', vault, ...args], {
    cwd: fixture,
    encoding: 'utf8',
  });
}

beforeEach(() => {
  fixture = mkdtempSync(join(tmpdir(), 'paes-vault-inventory-'));
  vault = join(fixture, 'PAES M1');
  mkdirSync(vault);
});

afterEach(() => {
  rmSync(fixture, { force: true, recursive: true });
});

describe('inventoryVault', () => {
  it('lists Markdown and PDF metadata in a deterministic order without file contents', () => {
    const note = 'hello';
    mkdirSync(join(vault, 'Ensayos M1'));
    writeFileSync(join(vault, 'Ensayos M1', 'PAES_M2.PDF'), 'abc');
    writeFileSync(join(vault, 'Apuntes.md'), note);
    writeFileSync(join(vault, 'Ignorar.txt'), 'irrelevant');

    const inventory = inventoryVault(vault);

    expect(inventory).toEqual({
      entries: [
        {
          path: 'Apuntes.md',
          extension: '.md',
          sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
          level: 'M1',
        },
        {
          path: 'Ensayos M1/PAES_M2.PDF',
          extension: '.pdf',
          sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
          level: 'M2',
        },
      ],
    });
    expect(inventoryVault(vault)).toEqual(inventory);
    expect(JSON.stringify(inventory)).not.toContain(note);
  });

  it.each(['file', 'directory'])('rejects a symlink to a %s outside the vault', (type) => {
    const external = join(fixture, 'external');
    mkdirSync(external);
    const privateNote = join(external, 'private.md');
    writeFileSync(privateNote, 'outside the vault');
    symlinkSync(type === 'file' ? privateNote : external, join(vault, 'outside.md'));

    expect(() => inventoryVault(vault)).toThrow(/outside the vault/i);
  });

  it.each([false, true])('rejects a file opened through a swapped ancestor before reading it (restore ancestor: %s)', (restore) => {
    const parent = join(vault, 'notes');
    const external = join(fixture, 'external');
    mkdirSync(parent);
    mkdirSync(external);
    writeFileSync(join(parent, 'Apuntes.md'), 'hello');
    writeFileSync(join(external, 'Apuntes.md'), 'outside the vault');

    const result = runWithFsHook(`
      const parent = join(vault, 'notes');
      const moved = join(fixture, 'moved-notes');
      const open = fs.openSync;
      let externalFd;
      fs.openSync = (path, ...args) => {
        if (typeof path !== 'string' || basename(path) !== 'Apuntes.md') return open(path, ...args);
        fs.renameSync(parent, moved);
        fs.symlinkSync(join(fixture, 'external'), parent);
        try {
          externalFd = open(path, ...args);
          return externalFd;
        } finally {
          if (${restore}) {
            fs.unlinkSync(parent);
            fs.renameSync(moved, parent);
          }
        }
      };
      const read = fs.readSync;
      fs.readSync = (fd, ...args) => {
        if (fd === externalFd) throw new Error('Read from the external file descriptor');
        return read(fd, ...args);
      };
    `);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/vault entry (changed|resolves outside)/i);
    expect(result.stderr).not.toContain('Read from the external file descriptor');
    expect(result.stdout).toBe('');
  });

  it('rechecks containment when the ancestor was swapped before capturing the file identity', () => {
    const parent = join(vault, 'notes');
    const external = join(fixture, 'external');
    mkdirSync(parent);
    mkdirSync(external);
    writeFileSync(join(parent, 'Apuntes.md'), 'hello');
    writeFileSync(join(external, 'Apuntes.md'), 'outside the vault');

    const result = runWithFsHook(`
      const parent = join(vault, 'notes');
      const realpath = fs.realpathSync.native;
      let swapped = false;
      fs.realpathSync.native = (path, ...args) => {
        const canonical = realpath(path, ...args);
        if (basename(path) === 'Apuntes.md' && !swapped) {
          fs.renameSync(parent, join(fixture, 'moved-notes'));
          fs.symlinkSync(join(fixture, 'external'), parent);
          swapped = true;
        }
        return canonical;
      };
    `);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/vault entry changed/i);
    expect(result.stdout).toBe('');
  });

  it('does not traverse an in-vault directory symlink that creates a cycle', () => {
    symlinkSync(vault, join(vault, 'cycle'));
    writeFileSync(join(vault, 'Apuntes.md'), 'hello');

    expect(inventoryVault(vault).entries.map(({ path }) => path)).toEqual(['Apuntes.md']);
  });

  it('leaves a level unspecified when the nearest path component is ambiguous or unmarked', () => {
    const neutralVault = join(fixture, 'Matemática');
    mkdirSync(neutralVault);
    writeFileSync(join(neutralVault, 'M1 y M2.md'), 'hello');
    writeFileSync(join(neutralVault, 'Tom1o.md'), 'M1 and M2 are only in the body');

    expect(inventoryVault(neutralVault).entries.map(({ level }) => level)).toEqual([null, null]);
  });
});

describe('inventory CLI', () => {
  it('prints JSON to stdout by default without creating a file', () => {
    const note = join(vault, 'Apuntes.md');
    const body = '# The private question';
    writeFileSync(note, body);

    const result = spawnSync(process.execPath, [script, '--vault', vault], { cwd: fixture, encoding: 'utf8' });

    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(inventoryVault(vault));
    expect(result.stdout).not.toContain(body);
    expect(existsSync(join(fixture, 'inventory.json'))).toBe(false);
    expect(existsSync(join(vault, 'inventory.json'))).toBe(false);
    expect(readFileSync(note, 'utf8')).toBe(body);
  });

  it('writes only to an explicitly selected external output', () => {
    writeFileSync(join(vault, 'Apuntes.md'), 'hello');

    const result = spawnSync(process.execPath, [script, '--vault', vault, '--output', 'inventory.json'], {
      cwd: fixture,
      encoding: 'utf8',
    });

    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(fixture, 'inventory.json'), 'utf8'))).toEqual(inventoryVault(vault));
  });

  it.each(['direct', 'linked directory', 'linked file', 'vault alias', 'alternate case'])('rejects a %s output path into the vault', (type) => {
    const outputName = 'inventory.json';
    const inside = join(vault, outputName);
    const alias = join(fixture, 'alias');
    symlinkSync(vault, alias);
    if (type === 'linked file') symlinkSync(inside, join(fixture, outputName));
    const outputDirectories: Record<string, string> = {
      direct: vault,
      'linked directory': alias,
      'linked file': fixture,
      'vault alias': vault,
      'alternate case': join(fixture, 'paes m1'),
    };
    const output = join(outputDirectories[type], outputName);
    const input = type === 'vault alias' ? alias : vault;

    const result = spawnSync(process.execPath, [script, '--vault', input, '--output', output], { encoding: 'utf8' });

    expect(result.status).not.toBe(0);
    expect(existsSync(inside)).toBe(false);
  });

  it('rejects an output directory redirected into the vault immediately after realpath', () => {
    const directory = join(fixture, 'exports');
    mkdirSync(directory);

    const result = runWithFsHook(`
      const realpath = fs.realpathSync.native;
      fs.realpathSync.native = (path, ...args) => {
        const canonical = realpath(path, ...args);
        if (basename(path) === 'exports') {
          fs.renameSync(canonical, join(fixture, 'moved-exports'));
          fs.symlinkSync(vault, canonical);
        }
        return canonical;
      };
    `, ['--output', join(directory, 'inventory.json')]);

    expect(result.status).not.toBe(0);
    expect(existsSync(join(vault, 'inventory.json'))).toBe(false);
  });

  it('anchors creation outside the vault when the checked output pathname is redirected at open', () => {
    const directory = join(fixture, 'exports');
    mkdirSync(directory);

    const result = runWithFsHook(`
      const write = fs.writeFileSync;
      fs.writeFileSync = (path, ...args) => {
        if (basename(path) === 'inventory.json') {
          fs.renameSync(join(fixture, 'exports'), join(fixture, 'moved-exports'));
          fs.symlinkSync(vault, join(fixture, 'exports'));
        }
        return write(path, ...args);
      };
    `, ['--output', join(directory, 'inventory.json')]);

    expect(existsSync(join(vault, 'inventory.json'))).toBe(false);
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(fixture, 'moved-exports', 'inventory.json'), 'utf8'))).toEqual({ entries: [] });
  });

  it('does not overwrite an existing output that is hard-linked to a vault note', () => {
    const note = join(vault, 'Apuntes.md');
    const body = '# The private question';
    writeFileSync(note, body);
    const output = join(fixture, 'inventory.json');
    linkSync(note, output);

    const result = spawnSync(process.execPath, [script, '--vault', vault, '--output', output], { encoding: 'utf8' });

    expect(result.status).not.toBe(0);
    expect(readFileSync(note, 'utf8')).toBe(body);
  });

  it('requires an explicit absolute vault path', () => {
    for (const args of [[], ['--vault', 'PAES M1']]) {
      const result = spawnSync(process.execPath, [script, ...args], { cwd: fixture, encoding: 'utf8' });

      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/--vault.*absolute/i);
    }
  });
});
