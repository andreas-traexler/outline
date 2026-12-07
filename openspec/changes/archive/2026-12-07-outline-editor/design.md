# Design

## Context

See `proposal.md` for motivation and `specs/outline-editor/spec.md` for the behavior contract. The repository currently contains only OpenSpec planning files, so there is no application architecture or compatibility surface to preserve. Node.js and npm are development prerequisites only; the deployed application uses browser APIs and has no server component.

IndexedDB is scoped to a browser profile and origin. Development, production, and different deployment origins therefore have separate outlines unless the user accesses the application through the same origin.

## Goals / Non-Goals

**Goals:**

- Keep editing operations deterministic and independently testable.
- Keep the runtime small, with Lit as the only application framework dependency.
- Preserve tree structure, item identity, and editing focus during every operation.
- Prevent asynchronous storage writes from saving stale state over newer edits.
- Produce static files that work at either an HTTP root or subpath.

**Non-Goals:**

- Real-time synchronization or conflict resolution between tabs or devices.
- A normalized database designed for very large documents or collaborative editing.
- A service worker, installable PWA, routing, or offline distribution beyond what a static HTTP server provides.
- A general-purpose rich-text or content-editable framework.

## Decisions

### 1. Use the current Vite Lit TypeScript template

Scaffold with `create-vite@latest` using the `lit-ts` template, preserving the existing `openspec/` directory. Confirm the installed `lit` package is the latest stable npm release at implementation time rather than relying on an assumed version in this plan. Use TypeScript, Vite's standard `dev`, `build`, and `preview` scripts, and remove the template's demonstration UI.

Set Vite's `base` option to `./` so generated asset references are relative. Avoid routing because it would add server rewrite requirements without supporting any required behavior.

**Alternative considered:** The JavaScript `lit` template would be smaller initially, but TypeScript gives the nested document model and tree operations useful compile-time checks for little additional setup.

### 2. Centralize state and keep tree operations pure

Use one application-level Lit controller to own the outline, loading state, and persistence status. Lit components render that state and request operations; they do not independently reorder or mutate nodes. Tree operations live in a framework-independent module and return new immutable state, making them directly testable without a DOM.

Render single-line `<input>` elements with stable item IDs and keyed Lit templates. A small amount of CSS communicates depth and keeps all branches visible. Use native inputs rather than `contenteditable` to avoid multiline, pasted markup, and caret-normalization complexity.

**Alternative considered:** Distributed mutable component state or an external state library would add coordination and dependencies without helping this single-document application.

### 3. Represent the outline as a nested, versioned tree

Use an invisible root containing an ordered array of nodes. Each node has a stable `id`, single-line `text`, and an ordered `children` array. Persist IDs along with user content so renders and restoration retain identity. Generate IDs with `crypto.randomUUID()` and store a document schema version alongside the root items.

Implement these operations as pure transformations:

- **Insert:** Add a new sibling immediately after the current node in its parent's child array. Because the current node's children remain nested beneath it, the new item appears after the complete subtree.
- **Delete:** Remove only an empty leaf. Leave an empty parent unchanged, and focus the nearest remaining item after a successful deletion.
- **Indent:** Remove a node from its sibling array and append it to the preceding sibling's children. Reject the operation when no preceding sibling exists.
- **Outdent:** Move a nested node into its grandparent's array immediately after its former parent. Reject the operation at root level; other siblings remain where they were.
- **Reorder:** Swap a node with its adjacent sibling in the same child array. The node object, its ID, and its entire descendant subtree move together. Return unchanged state at either sibling boundary.

A nested tree mirrors the UI and makes subtree operations atomic.

**Alternative considered:** A normalized map of nodes by ID would support very large outlines more efficiently, but it adds lookup and transaction complexity that is unnecessary for this focused first version.

### 4. Store one complete snapshot in native IndexedDB

Use the browser's IndexedDB API directly, wrapped in small promise-based functions. Create one versioned database and object store containing a single workspace record with the complete versioned document. There is no runtime database package and no network request.

Load the saved record before creating default content. If no record exists, initialize one empty item. Validate the restored record's shape before passing it to the editor.

Request a save after every text or structural state change. Serialize writes through one in-flight transaction: if changes arrive while it is running, retain the newest snapshot and write it next. This coalesces bursts of typing without allowing transactions to finish out of order. Whole-document writes are acceptable for the intended small, single-outline workload.

**Alternatives considered:** `localStorage` is synchronous and does not meet the IndexedDB requirement. Per-node IndexedDB records would reduce write size but complicate subtree ordering, consistency, and restoration.

### 5. Treat persistence as an enhancement when the browser denies storage

Keep application state independent from storage availability. If opening, reading, or writing IndexedDB fails, retain the editable in-memory tree and expose a visible warning through a status element. Do not replace a successfully loaded tree with defaults, and do not clear an existing record merely because startup fails.

Only show the editor as ready after the initial load has either restored a document or established that no saved document exists. This prevents an initial empty save from racing with restoration.

### 6. Handle shortcuts centrally and restore focus by item ID

Handle item `keydown` events in one place. Call `preventDefault()` only for shortcuts the editor actually handles, leaving ordinary typing, selection, and caret movement to the native input. Shift+ArrowUp and Shift+ArrowDown invoke sibling reordering rather than text selection.

After insertion, indentation, outdentation, deletion, or reordering, wait for Lit's update and focus the appropriate input by stable item ID. Preserve the moved item's focus during reordering. Include concise on-screen shortcut help so the keyboard-centric behavior is discoverable.

### 7. Test model logic separately from browser integration

Use Vitest for fast unit tests of tree transformations, including nested descendants and all unavailable-operation boundaries. Use Playwright browser tests for the Lit inputs, keyboard shortcuts, focus retention, real IndexedDB persistence across reloads, and storage-failure presentation. These are development dependencies and do not change the browser-only production runtime.

Build verification must include serving `dist/` through an ordinary static HTTP server at both a root and a nested path, then checking asset loading, editing, and reload restoration.

### 8. Document the local-data and deployment model

The README will distinguish development prerequisites from runtime requirements and document `npm install`, `npm run dev`, `npm run build`, tests, and deployment of the complete `dist/` directory. It will also explain that clearing site data or changing origins changes access to the saved outline.

## Risks / Trade-offs

- **A failed or unavailable IndexedDB can lose work on reload** → Keep the current session editable, display a clear warning, and never claim that changes are safely saved after a failure.
- **Rapid typing can create many asynchronous writes** → Serialize transactions and coalesce pending changes to the latest snapshot.
- **Lit rerenders can interrupt focus or caret position** → Use stable IDs, keyed rendering, native inputs, explicit post-update focus, and browser tests.
- **Whole-document snapshots become expensive for very large outlines** → Accept this for the small MVP and revisit a normalized store only if measured usage requires it.
- **Two tabs can overwrite each other's changes** → Document last-writer-wins behavior; defer multi-tab coordination rather than adding untested conflict handling.
- **Relative asset deployment can still be misconfigured by a partial upload** → Test root and subpath hosting and instruct users to deploy the entire `dist/` directory.
- **Local browser data is not a backup** → Explain origin scoping and site-data deletion in the README; export and backup remain outside this version.

## Migration Plan

This is a greenfield application with no existing user data. The initial IndexedDB database and stored document both start at version 1, with object-store creation handled during the database upgrade event. Future schema changes must provide an explicit upgrade path.

Deployment consists of replacing static files with a newly verified `dist/` build. Rolling back to a previous compatible static build requires no server or database rollback; existing IndexedDB data remains in the user's browser under the same origin.
