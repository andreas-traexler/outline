# Design

## Context

See proposal.md for motivation. The shaping constraints from the existing code:

- Item content is `InlineSegment[]` — plain single-line text plus atomic ID-based references (`src/model/document.ts`). There is no formatting model, so markdown inline markers have nothing to map onto except literal text.
- References are ID-based, but displayed as `@Title`; titles are validated case-insensitively unique (NFKC-normalized) via `normalizeDocumentTitle` / `getDocumentTitleError`, so title-to-document is an unambiguous mapping within a library. `validateReferenceTargets` rejects dangling references, so import must never create one.
- No runtime dependency but `lit`; the Vitest suite is node-environment (no DOM), with DOM behavior covered by Playwright e2e. Pure model code in `src/model/` is the unit-testable layer.
- The whole library persists through `src/state/outline-controller.ts` triggers; document creation and title handling already have helpers (`createEmptyDocument`, `nextDefaultDocumentTitle`) we can reuse.

## Goals / Non-Goals

**Goals:**

- Lossless round trip for everything the model can hold (tree shape, order, empty items, literal text); honest, safe degradation for what it cannot (references become portable `@Title` text; inline markers stay literal).
- A parser and serializer that are pure functions, fully covered by node-environment unit tests.
- Import that is deliberately generous (bullets, headings, plain lines) so ordinary `.md` and `.txt` files work.

**Non-Goals:**

- Whole-library export or backup (per-document only).
- Rendering or stripping markdown inline formatting; code fences, blockquotes, and tables are just lines.
- Full CommonMark compliance.
- OPML or any other interchange format; drag-and-drop and multi-file selection.

## Decisions

### D1: Pure model module `src/model/markdown.ts`

Serializer takes an `OutlineDocument` and returns a markdown string; parser takes file text plus the existing library and returns an outline (title handled separately by the caller). All DOM concerns (file input, Blob download) live in the app/controller layer. Alternative: serialize from the rendered contenteditable DOM — rejected: untestable in the node suite and coupled to editor internals. Alternative: adopt a markdown dependency — rejected: the needed subset is small and the project has no runtime deps.

### D2: Export emits nested bullets only, title in the filename

`- ` marker, two-space indent per level, an empty item as a bare `-`, no trailing whitespace, no title line. The download filename is the document title plus `.md`, with characters that are invalid in filenames on common platforms (`/`, `\`, control characters) replaced with `-`. Alternatives: ATX headings (rejected: caps at depth six, cannot express empty items); including a `# Title` line (rejected: makes import ambiguous — a headings-dialect file's first `#` would be indistinguishable from a title line; the filename carries the title with total, heuristic-free rules instead, the same call Workflowy makes).

### D3: Import structure rules — relative stacks, no width math

- Bullets: any of `-`, `*`, `+` followed by content. A deeper indent than the previous item's makes it the child of that item; equal makes a sibling; shallower pops to the nearest shallower stack entry. Absolute indent width is ignored, tolerating mixed 2/4-space files. Ordered markers (`1.`) are treated as bullets with the marker stripped.
- Headings: ATX `#`–`######` become items nested beneath the nearest preceding strictly-shallower heading, so level skips (`##` to `####`) yield one child step, not literal level math.
- Any other non-empty line becomes a root item with its literal text; blank lines are separators and are dropped.

### D4: References bridge on unique titles

Export writes `@` plus the target's current title — byte-identical to what the app displays, resolved through the same title lookup the inline editor uses. Import scans text segments for `@`-prefixed tokens up to the end of the segment and matches the remainder against existing documents using `normalizeDocumentTitle` (the app's own NFKC + lowercase rule). A match inserts `{ type: 'reference', targetDocumentId }`; no match leaves the token literal. Matching runs against the pre-import library, so the imported document cannot reference itself, and resolution happens once at import — afterwards the reference is an ordinary ID-based reference, keeping the rename-safe invariant untouched.

### D5: Import title and document placement

Title = filename minus final extension, trimmed. Reuse the app's title machinery: a blank result falls back to the `nextDefaultDocumentTitle` rule; a case-insensitive duplicate gets a numeric suffix (`Roadmap 2`, `Roadmap 3`, …), mirroring the existing default-title behavior. The document is appended to the library and made active through the existing controller path so persistence triggers and save coalescing apply unchanged.

### D6: Controls in the hero header

Import and Export buttons sit beside the Theme control, acting app-wide: Import opens a file picker (`accept` limited to markdown/text); Export acts on the active document. Export builds a Blob and an object URL on a temporary anchor with the `download` attribute, revoked after use.

## Risks / Trade-offs

- [Tabs or wildly mixed indentation mis-nest on import] → The relative-stack rule tolerates any monotonically deeper indent; document the behavior in unit tests rather than adding strict validation.
- [`@`-shaped text (emails, social handles) misfires into a reference] → Only fires when the token exactly matches an existing title after normalization; otherwise the text is untouched. Cheap, safe, and reversible by renaming the document.
- [Exported files render as formatted markdown in other viewers] → Accepted: export optimizes for round-trip fidelity and human readability of the raw text, not for rendered correctness of arbitrary item content.
- [Empty or junk files produce trivial documents] → By design: one empty item, matching `createEmptyDocument`; no error UI to build.
- [Deep lists render with flat continuation in strict CommonMark viewers] → Two-space nesting is legal for `-` lists; accepted minor risk.

## Migration Plan

None needed. The feature is additive: no persistence format, legacy record, or existing behavior changes. Rollback is reverting the code; saved libraries are unaffected.
