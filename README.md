# Outline

A multi-document, browser-local outline editor built with Lit, TypeScript, and Vite. It supports titled hierarchical notes, keyboard-based organization, rename-safe inline document references, and automatic IndexedDB persistence. The production app is entirely static and needs no account, backend, or remote API.

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (a current LTS release is recommended)
- npm
- A modern browser with IndexedDB support

For Playwright tests, install Chromium if a system installation is not already available:

```sh
npx playwright install chromium
```

The test configuration uses `/usr/bin/chromium` when present. To use a different browser binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its path. Without that override or system binary, Playwright uses its managed Chromium installation.

## Install and develop

```sh
npm install
npm run dev
```

Vite prints the local development URL. The app restores the active document and its outline, with document navigation in the left sidebar and no explicit save button. On smaller screens, the navigation adapts above the active document.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run typecheck` | Check TypeScript without emitting files. |
| `npm run build` | Typecheck and build the static production app into `dist/`. |
| `npm run preview` | Serve the production build locally for a preview. |
| `npm test` | Run the Vitest unit suite once. |
| `npm run test:e2e` | Run Playwright browser tests, starting or reusing the Vite development server. |

Run the complete local verification with:

```sh
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Documents and titles

- The **Documents** sidebar lists every document in creation order and marks the active one. Select a document to display its title and outline without changing any other document.
- Select **New document** to append a document with the first available default title (`Untitled document`, `Untitled document 2`, and so on). It opens immediately with one empty item.
- Edit the **Document title** field above the outline. Press `Enter` or move focus away with `Tab`/blur to commit; leading and trailing whitespace is trimmed. Press `Escape` to restore the current valid title without committing the draft.
- Titles must be non-empty and case-insensitively unique. Blank or duplicate drafts produce a visible validation message and leave the stored title unchanged. Unicode and punctuation are allowed.
- Text edits, hierarchy, order, references, active selection, and even zero-item empty outlines are preserved independently for every document.
- Document deletion is not included.

## `@` document references

1. While editing an item, type `@` followed by any part of another document's title—for example, `@Alpha` or `@planning notes`. Queries are case-insensitive and may contain whitespace, punctuation, or Unicode. The active document is excluded; prefix matches appear before other substring matches, with creation order breaking ties.
2. Choose a target with the mouse, or use `ArrowUp`/`ArrowDown` to highlight a target and `Enter` to insert it. The trigger and query become one atomic inline link at the logical caret, the caret moves after it, and no new outline item is created. These keys belong to the open picker rather than outline insertion or reordering shortcuts.
3. Press `Escape`, click outside the picker, or move the caret away from the query to cancel. The typed `@` and query remain literal text. If there are no matches, `Enter` dismisses the picker without inserting an item or reference. Completion and its shortcuts do not interfere with IME composition.
4. Click an inserted reference, or focus it and press `Enter`, to open that document without triggering an item command.

References store the target document's stable ID rather than its displayed title. Renaming a target therefore updates every visible `@` label without breaking navigation, and references retain their targets and inline positions after reload.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Enter` | Insert an empty sibling immediately after the current item's complete subtree and focus it. |
| `Backspace` | Delete the current item only when it is empty and has no descendants; focus an adjacent remaining item when possible. |
| `Tab` | Indent the item and its descendants beneath its immediately preceding sibling. A first sibling does not move. |
| `Shift` + `Tab` | Move a nested item and its descendants one level outward, immediately after its former parent. A root item does not move. |
| `Shift` + `ArrowUp` | Move the item and its complete subtree before its preceding sibling. |
| `Shift` + `ArrowDown` | Move the item and its complete subtree after its following sibling. |

Items use single-line contenteditable editors with atomic inline reference links. Reordering never crosses into or out of another branch, and boundary operations leave the outline unchanged.

## Theme

The **Theme** control in the header offers three modes: **Light**, **Dark**, and **System**.

- **System** is the default until you choose a mode. It follows your operating system or browser color scheme and keeps following it live while the app stays open—no reload needed.
- Choosing **Light** or **Dark** pins that appearance regardless of the system scheme.
- The control is fully keyboard-operable: `Tab` into it and use `ArrowLeft`/`ArrowRight` (or `ArrowUp`/`ArrowDown`) to switch modes; the active mode is announced to assistive technology.
- Your choice is stored per browser (per origin and profile) in `localStorage`, separately from the IndexedDB document library, and applies before the first paint so a stored **Dark** choice never flashes light. If that storage is unavailable, the app silently falls back to **System** for the session while documents keep saving normally.

## Local data and persistence

Every document, title, inline reference, outline change, and the active-document selection saves automatically as one version 2 library snapshot under the `library` key in native IndexedDB. Saves are serialized, and rapid changes coalesce so the newest complete pending library is written next.

- **Origin-scoped:** IndexedDB belongs to the current browser profile and origin (scheme, host, and port). Development, production, and different origins have separate libraries. Different paths on the same origin share the same library.
- **Legacy migration:** When no library exists, a saved version 1 outline under `outline` migrates into one selected `Untitled document` without changing its item IDs, text, hierarchy, or order. The legacy record is preserved unchanged; later saves write only the new library. Reopening a successfully migrated library does not create another document.
- **Migration rollback limits:** Reverting to the previous release can still read the preserved pre-migration `outline`, but documents and edits saved only in the version 2 library will not appear there. The migration does not destructively downgrade or synchronize either record.
- **Site data:** Clearing browser/site data deletes both the saved library and any preserved legacy outline. Private browsing policies may remove them when the session ends. Local browser data is not a backup.
- **Storage failures:** If storage is unavailable or a write fails, the current in-memory library remains editable and a warning explains that changes may not persist. An invalid existing library is not silently replaced with older legacy data.
- **Multiple tabs:** There is no synchronization or conflict resolution. Each tab writes a complete library, including its active selection, so the last successful writer wins and can overwrite changes to any document from another tab. Avoid editing the same origin's library concurrently in multiple tabs.

## Markdown import and export

The header's **Import** and **Export** controls sit beside the **Theme** control and move one document at a time in and out of the browser. Neither touches any other document, and both work entirely offline.

- **Export** downloads the active document as a markdown file named after its title, with `/`, `\`, and control characters replaced by `-`. The file is nested bullet lists: one `- ` marker per item, two spaces of indentation per nesting level, an empty item as a bare `-`, no title line, and no trailing whitespace. Item text is written raw—markdown markers like `**bold**` or `[a link](https://example.com)` are not escaped or transformed—and each inline reference appears as literal `@` followed by the target document's current displayed title, exactly as the app shows it.
- **Import** opens a file picker accepting markdown (`.md`, `.markdown`) and plain text (`.txt`). The chosen file becomes one new document, appended after every existing document, opened immediately, and saved like any other change. Existing documents keep their titles, items, references, and order.
- **Accepted structure:** bullet lines (`-`, `*`, `+`, or ordered markers like `1.` and `2)` with the marker stripped) nest by relative indentation, so mixed 2-space and 4-space files both work and exact widths are ignored; ATX headings (`#` through `######`) nest each heading beneath the nearest preceding shallower heading, with level skips such as `##` to `####` counting as one step deeper; any other non-empty line becomes a root item with its literal text; blank lines are dropped. A file with nothing importable yields a document with one empty item ready for editing.
- **Imported titles:** the new document's title is the file's name minus its final extension. A case-insensitive collision with an existing title gets a numeric suffix (`Roadmap 2`, `Roadmap 3`, …); a filename with no usable title falls back to the default `Untitled document` rule.
- **Reference round-trip:** during import, an `@` token followed by text that matches an existing document's title—case-insensitively, ignoring trailing whitespace—becomes a live reference to that document; text like `@todo` with no matching title stays literal. Matching runs against the documents that existed before the import, so the imported document cannot reference itself, and a re-hydrated reference is an ordinary ID-based reference from then on: renaming the target updates its label without breaking it.

## OpenSpec model configuration

This repository uses OpenSpec for spec-driven changes (see `openspec/`). The workflow has four steps: explore, propose, apply, and archive. Pick the model configuration based on the step:

| Step | Model configuration |
| --- | --- |
| Explore, propose | **GLM-5.3 thinking** — the default for all OpenSpec-related work. |
| Apply | **GLM-5.3 with thinking set to high**, or **DeepSeek 4.1 with high reasoning**. |
| Archive | **GLM-5.3 flash** — the archive step is mechanical and does not need heavy reasoning. |

In short: GLM-5.3 thinking is the default for exploring and proposing, switch to thinking high for applying the change (DeepSeek 4.1 is also acceptable there, but with high reasoning), and use GLM-5.3 flash for archiving.

## Static deployment

1. Run `npm run build`.
2. Upload the **entire contents of `dist/`**, including `index.html` and the generated `assets/` directory, to the static host.
3. Serve the files over HTTP or HTTPS at either a domain root or a nested subpath.

Production asset references are relative, so no backend endpoints, application-server logic, or SPA rewrite rules are required. Deploy the complete directory together; a partial upload can leave asset references broken. Opening `index.html` directly through `file://` is not supported.
