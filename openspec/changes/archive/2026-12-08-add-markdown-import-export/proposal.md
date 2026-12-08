# Proposal

## Why

The app is browser-local with IndexedDB as its only home for user data, and the README is blunt about the limit: "Local browser data is not a backup." There is currently no way for a document to leave the browser or for existing material to arrive. Markdown files are the natural interchange format: human-readable, universally editable, and already the dialect of outliner tools.

## What Changes

- Add **per-document markdown export**: the active document downloads as `<Title>.md` using nested bullet lists, with the document title carried by the filename, inline references written as literal `@Title` text (exactly what the app displays), and item text emitted raw with no inline-markdown escaping.
- Add **markdown/text import**: choosing a file creates a new document (appended to the library, made active) parsed generously from nested bullets, ATX headings, or any other non-empty lines; an `@Title` token matching an existing document title (case-insensitive, NFKC-normalized) re-hydrates as a live ID-based reference, and unmatched tokens stay literal text.
- Add **Import and Export controls** to the application header.
- No changes to existing document, title, editing, reference, persistence, or theme behavior; imported documents follow the existing title-uniqueness rules and reference-ID invariants.

## Capabilities

### New Capabilities

- `markdown-transfer`: per-document markdown import and export, including the exported file's canonical shape, the accepted import dialects, document-title handling, and reference round-tripping via literal `@Title` text.

### Modified Capabilities

None. Import and export are additive paths that reuse existing invariants (unique titles, ID-based references, automatic persistence) without altering any current requirement.

## Impact

- New pure module `src/model/markdown.ts` (outline-to-markdown serialization and markdown-to-outline parsing, including `@Title` reference resolution), unit-testable in the existing node-environment Vitest suite.
- UI and controller glue: header controls, file reading, and download handling in `src/outline-app.ts` and `src/state/outline-controller.ts`, following existing persistence-trigger patterns.
- New unit tests under `tests/unit/` and e2e coverage under `tests/e2e/`.
- No new runtime dependencies; no changes to IndexedDB persistence format or legacy migration.
