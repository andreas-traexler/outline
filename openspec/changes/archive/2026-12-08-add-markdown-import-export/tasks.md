# Tasks

## 1. Markdown export in the model layer

- [x] 1.1 Add the export filename helper to the new `src/model/markdown.ts` (title to `<title>.md`, replacing `/`, `\`, and control characters with `-`) and verify unit tests in `tests/unit/markdown.test.ts` cover plain titles, titles needing sanitization, and the title never becoming empty
- [x] 1.2 Implement `serializeDocumentToMarkdown` (nested `- ` bullets with two-space indents, bare `-` for empty items, references as `@` plus current target title, raw unescaped item text, no trailing whitespace) and verify unit tests cover multi-level nesting, sibling order, empty items, mixed text/reference segments, and text containing markdown markers

## 2. Markdown import in the model layer

- [x] 2.1 Implement the structural parser (bullets with `-`/`*`/`+`/ordered markers and relative-indent stacks, ATX headings nested under the nearest strictly-shallower heading, other non-empty lines as root items, blank lines dropped, no importable lines yielding one empty item) and verify unit tests cover each dialect, mixed files, indent-width variation, heading level skips, and the empty-file case
- [x] 2.2 Implement `@Title` reference resolution against the existing library (match with `normalizeDocumentTitle`, insert a reference segment on match, leave literal text otherwise) and verify unit tests cover case-insensitive matches, unmatched tokens staying literal, multi-token items, and the result never containing a dangling reference
- [x] 2.3 Implement imported-title derivation (filename minus final extension; blank falls back to the existing default-title rule; case-insensitive duplicates get a numeric suffix) and verify unit tests cover the plain, colliding, and blank-filename cases

## 3. Controller operations

- [x] 3.1 Add the controller import operation (parse text, derive the title, append the document, make it active, trigger the existing persistence path) and verify unit tests like `tests/unit/controller-documents.test.ts` show the new document appended and active, existing documents untouched, and the save triggered
- [x] 3.2 Add the controller export source (active document to markdown string plus filename) and verify unit tests show the exported string and filename match the serializer and the library is unchanged
- [x] 3.3 Verify `npm run typecheck` and `npm test` pass after the controller changes

## 4. Header UI and e2e coverage

- [x] 4.1 Add Import and Export controls to the hero header beside the Theme control (Import opens a file picker reading `.md`/`.txt` text into the controller operation; Export downloads the active document via Blob and object URL) and verify `npm run typecheck` passes
- [x] 4.2 Add `tests/e2e/markdown-transfer.spec.ts` covering export download content and filename, import through the file picker for bullet, heading, and plain-line files, imported document title derivation and activation, existing documents untouched, reference re-hydration on import, and imported-document persistence across reload; verify the spec passes with `npx playwright test tests/e2e/markdown-transfer.spec.ts`

## 5. Documentation and full gate

- [x] 5.1 Add a README section documenting import and export behavior (controls, exported file shape, accepted import dialects, title handling, reference round-trip) and verify it matches the e2e-observed behavior
- [x] 5.2 Run the full local gate `npm run typecheck && npm test && npm run test:e2e && npm run build` and verify all four steps pass
