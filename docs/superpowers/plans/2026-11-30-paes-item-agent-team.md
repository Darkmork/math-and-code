# PAES Item Agent Team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a persistent, testable multi-agent editorial pipeline that produces original PAES M1/M2 items and exports only approved records to the existing isolated exam bank.

**Architecture:** Store versioned curriculum rules, source records and agent contracts in a new `paes-agents/` workspace, while each item lives canonically as one portable Markdown note plus local assets under a reserved Obsidian folder. Pure Node modules parse and validate those notes, then project approved versions into the existing public/private Firestore split; inventory is read-only and all vault/export writes are explicit dry-runs by default.

**Tech Stack:** Node.js ES modules, TypeScript/Vitest tests, JSON Schema-compatible JSON data, Markdown agent prompts, existing Firebase Admin import conventions.

**Spec:** `docs/superpowers/specs/2026-11-30-paes-item-agent-team-design.md`

## Global Constraints

- Never modify existing Obsidian notes during inventory or item generation.
- Write only beneath the newly reserved `_Banco_Items_PAES/` namespace after resolving and validating the intended vault root.
- Treat one self-contained Obsidian Markdown note as the canonical source for each item; JSON and Firestore records are derived artifacts.
- Require `prueba`, `eje`, `habilidad` and provisional `dificultad` properties on every item note so Obsidian can query and filter them.
- Store mathematical notation as valid LaTeX/MathJax text and require relative, local references for essential assets.
- Never copy or closely paraphrase official or commercial questions.
- Treat unknown or incompatible licenses as blocking.
- Use the live-verified DEMRE M2 Admisión 2027 PDF dated 2026-03-19; reject content outside M1 plus its enumerated M2 extensions.
- Keep public question content separate from keys, resolutions, distractor rationale and validation evidence.
- Default every external write and Firestore operation to dry-run; require an explicit `--commit` flag.
- Preserve the existing `examQuestions`/`examQuestionAnswers` isolation boundary.
- An author cannot approve their own item.

## Review Focus

- A stale, missing or non-2027 M2 curriculum version must block, not warn and continue.
- A mathematically equivalent second option must fail unique-answer validation.
- A free URL with no compatible license record must block source approval.
- A substantive edit after mathematical approval must invalidate that approval.
- A valid-looking item whose public projection leaks `correctKey`, `resolution` or distractor rationale must fail export.
- An item with an absolute path, missing local asset, external solving dependency or unparseable math must fail portability validation.

---

### Task 1: Curriculum and source registry

**Files:**
- Create: `paes-agents/curriculum/m1-admision-2027.json`
- Create: `paes-agents/curriculum/m2-admision-2027.json`
- Create: `paes-agents/sources/registry.json`
- Create: `paes-agents/schemas/curriculum.schema.json`
- Create: `paes-agents/schemas/source.schema.json`
- Create: `scripts/paes-curriculum.mjs`
- Test: `scripts/paes-curriculum.test.ts`

**Interfaces:**
- Produces: `loadCurriculum(test: 'M1' | 'M2', version: string): CurriculumRules` and `validateSource(source: SourceRecord): ValidationResult`.
- M2 registry records the verified official PDF, 55 questions, 50 scored, 4-or-5-option items, Data Sufficiency support, 140 minutes and the enumerated M2 extensions.

- [ ] **Step 1: Write failing curriculum tests** asserting M1 and verified M2 load, a stale/unverified M2 version throws, and a source without license evidence is rejected.
- [ ] **Step 2: Run `npx vitest run scripts/paes-curriculum.test.ts`** and verify failure because the loader does not exist.
- [ ] **Step 3: Add focused schemas and verified M1/M2 rules** from the official 2027 PDFs without inventing content weights.
- [ ] **Step 4: Implement `loadCurriculum` and `validateSource`** as pure functions with actionable errors.
- [ ] **Step 5: Run the curriculum test and `npm test`**; expect both to pass.
- [ ] **Step 6: Commit** with `feat: add versioned PAES curriculum registry`.

### Task 2: Read-only Obsidian inventory

**Files:**
- Create: `scripts/paes-vault-inventory.mjs`
- Create: `scripts/paes-vault-inventory.test.ts`
- Create: `paes-agents/inventory/.gitkeep`

**Interfaces:**
- Consumes: explicit `--vault <absolute-path>` and optional `--output <path>`.
- Produces: `inventoryVault(root: string): VaultInventory`, containing paths, extensions, hashes, inferred M1/M2 labels and no note bodies.

- [ ] **Step 1: Write failing fixture-based tests** for Markdown/PDF discovery, deterministic hashes, symlink escape rejection and absence of file contents in output.
- [ ] **Step 2: Run the focused test** and verify failure because inventory code is missing.
- [ ] **Step 3: Implement a read-only walker** that refuses paths outside the explicit vault and never writes inside it.
- [ ] **Step 4: Add CLI dry-run output**; writing an inventory file is allowed only outside the vault.
- [ ] **Step 5: Run the focused test and `npm test`**; expect pass.
- [ ] **Step 6: Run against the confirmed `PAES M1` vault path only after resolving it read-only** and review counts without storing question text.
- [ ] **Step 7: Commit** with `feat: add read-only PAES vault inventory`.

### Task 3: Item schema and editorial state machine

**Files:**
- Create: `paes-agents/schemas/item.schema.json`
- Create: `scripts/paes-item-workflow.mjs`
- Test: `scripts/paes-item-workflow.test.ts`

**Interfaces:**
- Consumes: `ItemRecord`, `TransitionRequest`, curriculum from Task 1 and source records from Task 1.
- Produces: `validateItem(item): ValidationResult`, `transitionItem(item, request): ItemRecord`, and `invalidateReviews(previous, next): ItemRecord`.

- [ ] **Step 1: Write failing tests** for complete metadata, exactly four options, valid key, distinct author/reviewer, blocked licenses, unverified M2, and review invalidation after substantive edits.
- [ ] **Step 1a: Add required-property tests** rejecting missing or curriculum-invalid `prueba`, `eje`, `habilidad`, difficulty level, label, rationale or confidence.
- [ ] **Step 2: Add the Review Focus regression tests** for stale M2 and substantive edits.
- [ ] **Step 3: Run the focused test** and verify expected missing-module failure.
- [ ] **Step 4: Implement the schema and allowed transitions** from `NEED` through `APPROVED`, `BLOCKED`, `RETIRED` and empirical states.
- [ ] **Step 5: Implement field-sensitive invalidation** so stem/data/options/key/assets invalidate math review while spelling-only metadata changes do not.
- [ ] **Step 6: Run focused and full tests**; expect pass.
- [ ] **Step 7: Commit** with `feat: enforce PAES item editorial workflow`.

### Task 4: Canonical Obsidian item format and portable exporter

**Files:**
- Create: `paes-agents/templates/item.md`
- Create: `scripts/paes-obsidian-item.mjs`
- Test: `scripts/paes-obsidian-item.test.ts`

**Interfaces:**
- Consumes: an `ItemRecord` from Task 3 or an absolute path to one item Markdown note.
- Produces: `renderItemNote(item): string`, `parseItemNote(markdown, itemDirectory): ItemRecord`, `validatePortableItem(itemDirectory): ValidationResult`, and `exportPortableItem(itemDirectory): PortableItemBundle`.

- [ ] **Step 1: Write failing round-trip tests** proving an item with inline/display LaTeX, alternatives, solution, distractors and relative SVG asset renders and parses without data loss.
- [ ] **Step 2: Add the Review Focus portability tests** rejecting absolute paths, missing assets, remote solving dependencies, traversal outside the item folder and malformed math delimiters.
- [ ] **Step 3: Run the focused test** and verify missing-module failure.
- [ ] **Step 4: Create the canonical note template** with YAML metadata and stable Markdown section headings.
- [ ] **Step 4a: Make `prueba`, `eje`, `habilidad` and `dificultad` first-class Obsidian properties** using normalized values plus human-readable labels and provisional/empirical provenance.
- [ ] **Step 5: Implement deterministic rendering/parsing** and compute a SHA-256 hash of canonical Markdown plus assets.
- [ ] **Step 6: Implement bundle export** that copies one note and its assets without external dependencies and emits validated JSON derived from the note.
- [ ] **Step 7: Run focused and full tests**; expect pass.
- [ ] **Step 8: Commit** with `feat: add portable Obsidian PAES item format`.

### Task 5: Persistent agent contracts

**Files:**
- Create: `paes-agents/README.md`
- Create: `paes-agents/prompts/coordinator.md`
- Create: `paes-agents/prompts/vault-curator.md`
- Create: `paes-agents/prompts/source-researcher.md`
- Create: `paes-agents/prompts/curriculum-planner.md`
- Create: `paes-agents/prompts/m1-author.md`
- Create: `paes-agents/prompts/m2-author.md`
- Create: `paes-agents/prompts/math-validator.md`
- Create: `paes-agents/prompts/language-reviewer.md`
- Create: `paes-agents/prompts/originality-auditor.md`
- Create: `paes-agents/prompts/difficulty-calibrator.md`
- Create: `paes-agents/prompts/exam-assembler.md`
- Create: `scripts/paes-agent-contracts.test.ts`

**Interfaces:**
- Consumes: versioned curriculum, source registry, item schema and canonical note contract from Tasks 1–4.
- Produces: one-role/one-output prompt contracts requiring valid JSON and explicit `pass`, `revise` or `blocked` verdicts.

- [ ] **Step 1: Write a failing contract test** that requires every role to declare objective, authorized inputs, schema output, acceptance/rejection rules, prohibited actions and escalation conditions.
- [ ] **Step 2: Run the test** and verify missing prompt failures.
- [ ] **Step 3: Create common rules in `README.md`** including no self-approval, no invented sources and no silent edits outside the role.
- [ ] **Step 4: Create each focused prompt**; M2 author must distinguish regular four-option items from official four-or-five-option and Data Sufficiency formats.
- [ ] **Step 5: Require every author and reviewer to read/write the canonical note fields** rather than maintaining a second prose representation.
- [ ] **Step 6: Run focused and full tests**; expect pass.
- [ ] **Step 7: Commit** with `feat: define PAES editorial agent contracts`.

### Task 6: Independent validation and duplicate screening

**Files:**
- Create: `scripts/paes-item-validation.mjs`
- Test: `scripts/paes-item-validation.test.ts`

**Interfaces:**
- Consumes: item manifests and an existing corpus of manifests.
- Produces: `validateAnswerUniqueness`, `validateDistractors`, `findDuplicates` and a combined `ValidationReport`.

- [ ] **Step 1: Write failing tests** for duplicate options, normalized exact matches, near-text duplicates, reused numeric/context fingerprints and equivalent numeric alternatives.
- [ ] **Step 2: Add the Review Focus test** proving a second mathematically equivalent option blocks approval.
- [ ] **Step 3: Run the focused test** and verify failure.
- [ ] **Step 4: Implement deterministic local checks** using normalization, hashes, n-grams and numeric expression evaluation limited to safe supported forms.
- [ ] **Step 5: Mark semantic/structural similarity as human-review evidence** rather than an automatic copyright verdict.
- [ ] **Step 6: Run focused and full tests**; expect pass.
- [ ] **Step 7: Commit** with `feat: add PAES item validation and duplicate checks`.

### Task 7: Safe exam-bank projection and importer

**Files:**
- Create: `scripts/paes-exam-bank-projection.mjs`
- Create: `scripts/import-paes-items.mjs`
- Test: `scripts/paes-exam-bank-projection.test.ts`
- Modify: `scripts/exam-bank-isolation.test.ts`

**Interfaces:**
- Consumes: approved canonical Obsidian notes parsed through Task 4.
- Produces: `projectExamRecords(items): { publicRecords; privateRecords }`; CLI is dry-run unless `--commit` is present.

- [ ] **Step 1: Write failing projection tests** for approved-only filtering, public/private separation, stable IDs, protected image paths and rejection of unresolved reviews.
- [ ] **Step 2: Add the Review Focus leak test** asserting public records contain no key, solution, distractor rationale or reviewer evidence.
- [ ] **Step 3: Run focused tests** and verify failure.
- [ ] **Step 4: Implement the pure projection** matching existing `examQuestions` and `examQuestionAnswers` conventions and persisting the canonical note hash.
- [ ] **Step 5: Implement importer dry-run summaries and explicit `--commit`** without changing existing migration scripts.
- [ ] **Step 6: Extend isolation regression coverage** so exam composition cannot fall back to guide or draft banks.
- [ ] **Step 7: Run focused tests, `npm test`, `npm run lint` and `npm run build`**; expect pass.
- [ ] **Step 8: Commit** with `feat: project approved PAES items to isolated exam bank`.

### Task 8: Pilot notes and assembly blueprint

**Files:**
- Create: `paes-agents/blueprints/pilot-20.json`
- Create: `scripts/paes-pilot-audit.mjs`
- Test: `scripts/paes-pilot-audit.test.ts`

**Interfaces:**
- Consumes: 10 approved M1 and 10 approved M2 canonical Obsidian notes using the verified Admisión 2027 rules.
- Produces: `auditPilot(items, blueprint): PilotAudit` with axis/skill/difficulty coverage, key balance, timing, reviewer independence, source status and duplicate-family results.

- [ ] **Step 1: Write failing audit tests** for 20-item count, 10/10 split, four-axis coverage, declared skill/difficulty distribution, no blocked sources, no repeated family, no self-approval and complete portable bundles.
- [ ] **Step 2: Run the focused test** and verify failure.
- [ ] **Step 3: Implement the versioned pilot blueprint and audit** with M2 gated to the verified Admisión 2027 curriculum record.
- [ ] **Step 4: Resolve the `PAES M1` vault root and create only the reserved `_Banco_Items_PAES/` namespace after a dry-run preview.**
- [ ] **Step 5: Generate briefs before questions** and run authors/reviewers as separate agents; store every item, verdict and revision in its canonical Obsidian note.
- [ ] **Step 6: Export each accepted note to portable JSON and compare its canonical hash** before allowing bank projection.
- [ ] **Step 7: Run the pilot audit**; expected result is either `PASS` or a detailed blocking report, never silent partial success.
- [ ] **Step 8: Run full verification** with `npm test`, `npm run lint` and `npm run build`.
- [ ] **Step 9: Commit** with `feat: add audited portable PAES M1 M2 pilot workflow`.

## Self-review outcome

- Spec coverage: curriculum, sources, vault inventory, portable Obsidian notes, all roles, workflow, validation, rights, bank isolation and pilot are mapped to Tasks 1–8.
- Type consistency: Tasks 2–8 consume the registries and `ItemRecord` contract established in Tasks 1 and 3; Tasks 7–8 consume notes parsed by Task 4.
- Review Focus: all six listed failure modes have explicit tests in their owning tasks.
- Scope boundary: empirical calibration and automatic publication remain outside this plan.

