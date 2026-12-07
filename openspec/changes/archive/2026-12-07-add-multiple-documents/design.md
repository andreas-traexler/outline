# Design

## Context

See `proposal.md` for motivation and `specs/outline-editor/spec.md` for the behavior contract. The current model stores one version 1 `{ items }` snapshot, each item has a plain `text` string, the controller holds one document and one pending snapshot, and the Lit UI edits items through native single-line inputs. IndexedDB currently uses the `workspace` object store and `outline` key.

The design must add document metadata and inline references without weakening existing tree operations, autosave coalescing, restoration, keyboard editing, or storage-failure behavior.

## Goals / Non-Goals

**Goals:**

- Keep outline operations document-scoped and largely independent of library navigation.
- Represent references by target identity rather than parsing visible titles.
- Preserve caret, focus, and keyboard behavior while adding atomic inline references.
- Migrate existing local data without modifying the legacy record.
- Retain deterministic, serialized whole-library saves with no new runtime dependency.

**Non-Goals:**

- Document deletion, trash, or recovery.
- Cross-tab synchronization, conflict resolution, or multi-user collaboration.
- Rich text formatting, multiline items, embeds, or references to individual outline items.
- URL-based document routing, server storage, or a rich-text editor dependency.

## Decisions

### 1. Use a versioned library aggregate around document-scoped outlines

Introduce a library value containing `version: 2`, an ordered `documents` array, and `activeDocumentId`. Each document has a stable random `id`, a display `title`, and its existing `items` tree. The active ID must reference a present document; document IDs and normalized titles must be unique.

Default titles are `Untitled document`, `Untitled document 2`, and so on, selecting the first unused suffix. Display titles are trimmed. Validation compares titles using a deterministic normalized comparison key (Unicode normalization plus default lowercase conversion), while retaining the user's display capitalization and spacing.

Existing pure tree operations continue to receive and return one active document. Library operations map the changed active document back into the ordered array, preserving all inactive documents and document metadata.

**Alternative considered:** Separate storage and state queues per document. This adds cross-document active-selection and migration coordination without improving the current local, single-writer model.

### 2. Store item content as structured inline segments

Replace the persisted plain-text-only item content with an ordered segment list:

```ts
type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'reference'; targetDocumentId: string };
```

A reference stores only its target ID. Rendering resolves the current target title from the library, prefixes it with `@`, and never uses that label as identity. Text segments retain literal `@` characters and single-line validation. Validation checks segment shape, rejects newlines, verifies reference targets after all documents have been read, and continues to allow zero-item documents and empty text-only items. An item containing a reference is not empty for empty-leaf deletion.

Version 1 nodes migrate to one text segment with the original text and unchanged node IDs and children. All structural operations preserve the content segments unchanged.

**Alternatives considered:** Resolving `@Title` strings on every render is ambiguous and breaks on rename. Storing markup in a plain input exposes implementation syntax to users and makes caret/range maintenance error-prone.

### 3. Render references as atomic links in a single-line rich item editor

Use a single-line `contenteditable` item editor with text nodes and focusable, atomic reference links marked `contenteditable="false"`. Activate a link with mouse or keyboard to select its target document; prevent that activation from triggering item insertion. Keep the focused editor's DOM uncontrolled during ordinary text input so Lit updates do not replace the caret's live DOM. Serialize input into segments for controller updates and autosave, and rerender non-focused items normally.

Capture logical caret positions around structural renders and document switches. Delayed focus restoration must verify the current active document and operation generation before focusing an item, preventing a previous document's update from stealing focus.

**Alternative considered:** Separate read and plain-input edit modes would preserve native inputs but would require serializing references back into editable text or coordinating multiple inputs per item. Atomic contenteditable links provide one coherent inline editing surface.

### 4. Treat `@` completion as an editor-owned transient mode

On input, detect an `@` trigger at the caret and track its logical position plus the evolving query. Match other documents by case-insensitive substring, ranking prefix matches before other matches and retaining creation order for ties. Exclude the active document. Selection replaces the trigger and query with one reference segment and a trailing text segment, then places the caret after the reference.

Escape, clicking outside the picker, moving the caret away, or switching documents closes the picker without removing the typed literal text. Ignore completion triggering and shortcut handling during IME composition.

The picker gets first refusal for ArrowUp, ArrowDown, Enter, and Escape. Events it consumes never reach outline insertion or reordering handlers. Enter chooses the highlighted target; Escape only closes the picker. Mouse selection follows the same insertion path.

**Alternative considered:** Parsing a completed `@Title` after whitespace cannot reliably support spaces in titles, cancellation, or rename-safe identity.

### 5. Add sidebar and title controls outside item keyboard handling

Lay out the workspace as a responsive grid with a left document navigation column and a flexible active-document column. The sidebar uses buttons in creation order, exposes the selected state accessibly, and includes one New document control. The active title has a dedicated input and validation message.

Title edits use a local draft: Enter or blur attempts to commit the trimmed title, while Escape restores the current valid title. Invalid blank or duplicate drafts leave the stored title and library unchanged. Successful renames save the library and automatically change all reference labels through target lookup. Sidebar and title events never enter the outline item key handler.

### 6. Save immutable whole-library snapshots through the existing serialized queue

Generalize the controller from one document to the library aggregate. Every create, select, rename, reference insertion, text edit, or structural edit creates an immutable library snapshot and makes it the newest pending snapshot. Retain one save-in-flight loop: an older in-flight write may finish, but the next write uses the latest complete library, so edits to different documents cannot be attributed to the wrong document.

Document selection persists through the same queue. `whenIdle()` continues to represent completion of all currently queued work. Failures retain the editable in-memory library and surface the existing warning rather than replacing it with defaults.

**Alternative considered:** Saving only the active document reduces snapshot size but requires per-document records plus separate active-selection and migration transactions. The expected local outline sizes favor the simpler atomic snapshot.

### 7. Add a new payload key without destructively upgrading the old record

Keep the existing IndexedDB database and `workspace` store. Read a version 2 library from a new `library` key first. If that key is absent, read the legacy `outline` key, validate it as version 1, wrap it in a new library, convert its text nodes to segments, and return it with a migration-required marker. The controller then queues the migrated library for saving.

Save version 2 data only to `library`; leave `outline` untouched. If a `library` value exists but is invalid, fail restoration rather than silently falling back to older legacy data. A missing library and missing legacy record produces the fresh in-memory default without an automatic initial write.

**Alternative considered:** Overwriting `outline` or deleting it during an IndexedDB version upgrade is simpler physically but destroys the previous release's readable copy and makes recovery from migration errors harder.

## Risks / Trade-offs

- **Contenteditable caret and browser differences** -> Keep references atomic, avoid replacing focused DOM on text input, and test caret placement, insertion in the middle of content, deletion around references, mouse use, keyboard use, and IME composition in Chromium.
- **Whole-library writes amplify cross-tab last-writer-wins behavior** -> Preserve the explicit no-synchronization limitation and document that concurrent tabs can overwrite changes across the library.
- **A stale asynchronous focus callback can cross document boundaries** -> Associate focus work with a document ID and mutation generation and verify both after rendering.
- **Malformed references or active IDs can invalidate a library** -> Validate cross-document invariants before exposing saved state and do not overwrite invalid stored data with defaults.
- **Migration can be interrupted before its first successful save** -> Keep the legacy record and in-memory migrated library, show save failure, and repeat the same single-document migration on the next launch.
- **Structured content requires broader test fixture changes** -> Keep tree-operation semantics unchanged and migrate fixtures to text segments rather than weakening assertions about hierarchy and immutable updates.

## Migration Plan

1. Deploy support for reading both the legacy `outline` payload and the new `library` payload before relying on new writes.
2. On a legacy-only launch, create one new document ID, retain every item ID and value, select the migrated document, and save the complete version 2 library to `library`.
3. On later launches, prefer the saved library and never repeat migration when it exists. Verify repeated startup does not duplicate or retitle documents.
4. Keep `outline` as a read-only fallback for installations that have never produced a library, not as a recovery source for an invalid existing library.
5. Rollback consists of redeploying the previous static release. It can read the preserved pre-migration `outline`, but changes made only to the new library will not appear until the upgraded release is restored; no destructive downgrade is attempted.
