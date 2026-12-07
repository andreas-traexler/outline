# Tasks

## 1. Library model and outline operations

- [x] 1.1 Add the version 2 library, document metadata, inline segment, default-title, and title-normalization model with validation for duplicate IDs/titles, invalid active selections, malformed segments, and missing reference targets; verify valid and invalid cases in `npm test -- tests/unit/document.test.ts`.
- [x] 1.2 Add pure version 1-to-library conversion that preserves node IDs, text, hierarchy, order, and zero-item documents; verify legacy fixtures and repeated-library handling in `npm test -- tests/unit/document.test.ts`.
- [x] 1.3 Migrate text editing and all hierarchy/reordering operations to structured content without changing their focus or immutability contracts, treating references as non-empty content; verify `npm test -- tests/unit/editing.test.ts tests/unit/hierarchy.test.ts tests/unit/reordering.test.ts` passes.

## 2. Storage migration and library state

- [x] 2.1 Implement version 2 reads/writes under the IndexedDB `library` key, legacy `outline` fallback with a migration-required result, and preservation of the legacy record; verify raw version 1, version 2, zero-item, malformed-data, and no-fallback-after-invalid-library cases in `npm run test:e2e -- tests/e2e/indexed-db.spec.ts`.
- [x] 2.2 Generalize the controller to create, select, rename, and edit the active document within an immutable library, including unique default titles and title validation; verify document isolation and selection behavior in `npm test -- tests/unit/controller-documents.test.ts` and the existing controller suites.
- [x] 2.3 Extend restoration and the serialized save queue for active selection, migrated libraries, cross-document edits, and storage failures without default writes racing restoration; verify delayed-save and failure cases in `npm test -- tests/unit/controller-persistence.test.ts tests/unit/controller-failures.test.ts` and reload/migration behavior in `npm run test:e2e -- tests/e2e/persistence.spec.ts`.
- [x] 2.4 Update the README local-data section for library snapshots, preserved legacy data, migration rollback limits, and whole-library last-writer-wins behavior; verify each statement against the storage/controller tests in tasks 2.1-2.3.

## 3. Structured item editor foundation

- [x] 3.1 Replace plain item inputs with single-line contenteditable editors that serialize text and atomic reference segments while preventing multiline content; verify existing text editing, empty-leaf deletion, indentation, outdentation, and reordering behavior in `npm test -- tests/unit/editing.test.ts tests/unit/hierarchy.test.ts tests/unit/reordering.test.ts` and `npm run test:e2e -- tests/e2e/editing.spec.ts tests/e2e/hierarchy.spec.ts tests/e2e/reordering.spec.ts`.
- [x] 3.2 Preserve logical caret and focus across controlled structural renders and ensure stale callbacks cannot focus an inactive document; verify caret/focus assertions in `tests/e2e/editing.spec.ts` and rapid-switch coverage in `tests/e2e/documents.spec.ts` once document navigation is available.

## 4. Document sidebar and titles

- [x] 4.1 Build the responsive left sidebar, accessible selected state, New document control, active-document header, and document-scoped outline rendering; verify creation order, unique default names, switching, empty-document preservation, and persistence in `npm run test:e2e -- tests/e2e/documents.spec.ts tests/e2e/smoke.spec.ts`.
- [x] 4.2 Add title draft commit/cancel behavior and visible blank or case-insensitive duplicate validation, keeping title events separate from item shortcuts; verify rename, trimming, Unicode/punctuation, Enter, Escape, blur/Tab, and sidebar/header synchronization in `npm run test:e2e -- tests/e2e/documents.spec.ts`.
- [x] 4.3 Update the README overview, usage, and document-title/navigation instructions, explicitly excluding deletion; verify the documented flows against `tests/e2e/documents.spec.ts` and ensure no single-workspace instructions remain.

## 5. `@` references

- [x] 5.1 Implement reference-trigger tracking and title matching with self-exclusion, case-insensitive prefix/substring ranking, literal-`@` cancellation, and IME safeguards; verify queries containing whitespace/punctuation, multiple matches, cancellation, and composition in `npm test -- tests/unit/references.test.ts` and focused browser cases in `tests/e2e/references.spec.ts`.
- [x] 5.2 Add the mouse/keyboard picker and atomic segment insertion at the logical caret, giving ArrowUp, ArrowDown, Enter, and Escape priority over outline shortcuts; verify insertion at the start/middle/end, multiple references, caret placement, no-match behavior, and absence of unintended item insertion/reordering in `npm run test:e2e -- tests/e2e/references.spec.ts`.
- [x] 5.3 Render accessible reference links, activate targets without triggering item commands, and resolve labels from current target titles; verify navigation, rename-safe labels/targets, and reload restoration in `npm run test:e2e -- tests/e2e/references.spec.ts tests/e2e/persistence.spec.ts`.
- [x] 5.4 Document `@` completion, mouse/keyboard selection, cancellation, navigation, and rename-safe behavior in the README; verify the documented keystrokes and examples against `tests/e2e/references.spec.ts`.

## 6. Integration verification

- [x] 6.1 Run `npm run typecheck`, `npm test`, `npm run test:e2e`, and `npm run build`, then inspect the production output for working relative asset URLs; all commands and the static-build check must pass.
