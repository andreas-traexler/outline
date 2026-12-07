# Proposal

## Why

The editor currently forces every topic into one unnamed outline, making it difficult to separate projects or connect related notes. Multiple titled documents with navigable references will let users organize distinct outlines while retaining direct paths between related material.

## What Changes

- **BREAKING:** Replace the exactly-one, unnamed outline workspace with a library of titled documents presented in a left sidebar.
- Allow users to create, select, and rename documents. Titles must be non-empty after trimming and case-insensitively unique; deletion is not included.
- Display documents in creation order, open newly created documents immediately, and restore the active document across sessions.
- Add an `@` document picker that searches other documents by title and inserts clickable inline references.
- Store references by stable document identity so target renames update their displayed titles without breaking navigation.
- Automatically persist the complete document library and active selection, migrating an existing saved outline into an initial “Untitled document” without changing its items.
- Preserve the existing single-line item editing, hierarchy, reordering, autosave, failure-warning, and static-deployment behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outline-editor`: Replace the single-workspace requirement and extend editing and persistence requirements to cover multiple titled documents, sidebar navigation, migration, and rename-safe `@` references.

## Impact

The change affects the document model and validation, outline state controller, IndexedDB storage layout and migration, Lit application rendering and styling, unit and browser tests, and user documentation. The production application remains browser-local and static; no backend or new runtime dependency is planned.
