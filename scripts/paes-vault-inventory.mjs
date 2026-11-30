import { createHash } from 'node:crypto';
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/** @typedef {'M1' | 'M2'} PaesLevel */
/** @typedef {{ path: string, extension: string, sha256: string, level: PaesLevel | null }} InventoryEntry */
/** @typedef {{ entries: InventoryEntry[] }} VaultInventory */

function resolveVault(root) {
  if (typeof root !== 'string' || !isAbsolute(root)) {
    throw new Error('--vault requires an explicit absolute path.');
  }
  const directory = realpathSync.native(root);
  if (!statSync(directory).isDirectory()) {
    throw new Error('--vault must point to a directory.');
  }
  return directory;
}

function isWithin(root, path) {
  const fromRoot = relative(root, path);
  return fromRoot !== '..' && !fromRoot.startsWith(`..${sep}`) && !isAbsolute(fromRoot);
}

/** @returns {PaesLevel | null} */
function inferLevel(root, path) {
  const components = [basename(root), ...path.split(sep)];
  for (const component of components.reverse()) {
    const labels = new Set(component.toUpperCase().match(/(?<![\p{L}\p{N}])M[12](?![\p{L}\p{N}])/gu));
    if (labels.size > 1) return null;
    if (labels.has('M1')) return 'M1';
    if (labels.has('M2')) return 'M2';
  }
  return null;
}

function sameFile(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

function hashFile(path) {
  const expected = lstatSync(path, { bigint: true });
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = fstatSync(fd, { bigint: true });
    // Check the descriptor and then recheck its pathname before reading any bytes.
    const current = lstatSync(path, { bigint: true });
    const verifiedIdentity = opened.isFile() && sameFile(expected, opened) && sameFile(current, opened);
    if (!verifiedIdentity || realpathSync.native(path) !== path) {
      throw new Error(`Vault entry changed while opening: ${basename(path)}`);
    }

    const hash = createHash('sha256');
    const buffer = Buffer.alloc(64 * 1024);
    let bytesRead = readSync(fd, buffer);
    while (bytesRead > 0) {
      hash.update(buffer.subarray(0, bytesRead));
      bytesRead = readSync(fd, buffer);
    }
    return hash.digest('hex');
  } finally {
    closeSync(fd);
  }
}

/** @returns {VaultInventory} */
function walkVault(root) {
  const entries = [];

  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      const relativePath = relative(root, path);
      const extension = extname(entry.name).toLowerCase();
      const supportedFile = entry.isFile() && (extension === '.md' || extension === '.pdf');
      if (!entry.isSymbolicLink() && !entry.isDirectory() && !supportedFile) continue;

      const realPath = realpathSync.native(path);
      if (!isWithin(root, realPath)) {
        throw new Error(`Vault entry resolves outside the vault: ${relativePath}`);
      }
      // In-vault symlinks add aliases and may lead back to an ancestor.
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(realPath);
      } else {
        entries.push({
          path: relativePath.split(sep).join('/'),
          extension,
          sha256: hashFile(realPath),
          level: inferLevel(root, relativePath),
        });
      }
    }
  }

  walk(root);
  entries.sort((left, right) => (left.path < right.path ? -1 : Number(left.path > right.path)));
  return { entries };
}

/**
 * @param {string} root Explicit absolute vault path.
 * @returns {VaultInventory}
 */
export function inventoryVault(root) {
  return walkVault(resolveVault(root));
}

function writeInventory(root, path, contents) {
  const requested = resolve(path);
  const directory = realpathSync.native(dirname(requested));
  const expected = lstatSync(directory, { bigint: true });

  // This runs only in the CLI. The process working directory pins the directory
  // for the relative write even if its original pathname is replaced.
  process.chdir(directory);
  if (isWithin(root, realpathSync.native('.'))) {
    throw new Error('--output must be outside the vault.');
  }
  if (!sameFile(expected, statSync('.', { bigint: true }))) {
    throw new Error('--output directory changed before opening.');
  }

  // Exclusive creation refuses existing destinations, including symlinks and hard links.
  writeFileSync(basename(requested), contents, { flag: 'wx' });
}

function run(args) {
  const { values } = parseArgs({ args, options: { vault: { type: 'string' }, output: { type: 'string' } } });
  const root = resolveVault(values.vault);
  const json = `${JSON.stringify(walkVault(root), null, 2)}\n`;
  if (values.output === undefined) {
    process.stdout.write(json);
  } else {
    writeInventory(root, values.output, json);
  }
}

if (import.meta.main ?? (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
