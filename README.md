# Outline

A single-workspace, browser-local outline editor built with Lit, TypeScript, and Vite. It supports hierarchical notes, keyboard-based organization, and automatic IndexedDB persistence. The production app is entirely static and needs no account, backend, or remote API.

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

Vite prints the local development URL. The app opens the one outline workspace directly; there is no document picker or save button.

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

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Enter` | Insert an empty sibling immediately after the current item's complete subtree and focus it. |
| `Backspace` | Delete the current item only when it is empty and has no descendants; focus an adjacent remaining item when possible. |
| `Tab` | Indent the item and its descendants beneath its immediately preceding sibling. A first sibling does not move. |
| `Shift` + `Tab` | Move a nested item and its descendants one level outward, immediately after its former parent. A root item does not move. |
| `Shift` + `ArrowUp` | Move the item and its complete subtree before its preceding sibling. |
| `Shift` + `ArrowDown` | Move the item and its complete subtree after its following sibling. |

Items are single-line text fields. Reordering never crosses into or out of another branch, and boundary operations leave the outline unchanged.

## Local data and persistence

Text and structural changes save automatically to one versioned snapshot in native IndexedDB. Saves are serialized, and rapid changes coalesce so the newest pending snapshot is written next.

- **Origin-scoped:** IndexedDB belongs to the current browser profile and origin (scheme, host, and port). Development, production, and different origins have separate outlines. Different paths on the same origin share the same workspace.
- **Site data:** Clearing browser/site data deletes the saved outline. Private browsing policies may remove it when the session ends. Local browser data is not a backup.
- **Storage failures:** If storage is unavailable or a write fails, the current in-memory outline remains editable and a warning explains that changes may not persist.
- **Multiple tabs:** There is no synchronization or conflict resolution. Each tab writes a complete snapshot, so the last successful writer wins and can overwrite changes from another tab. Avoid editing the same origin's outline concurrently in multiple tabs.

## Static deployment

1. Run `npm run build`.
2. Upload the **entire contents of `dist/`**, including `index.html` and the generated `assets/` directory, to the static host.
3. Serve the files over HTTP or HTTPS at either a domain root or a nested subpath.

Production asset references are relative, so no backend endpoints, application-server logic, or SPA rewrite rules are required. Deploy the complete directory together; a partial upload can leave asset references broken. Opening `index.html` directly through `file://` is not supported.
