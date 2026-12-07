# Proposal

## Why

A lightweight outline editor is needed for organizing hierarchical notes directly in a browser without operating a backend. The application should be easy to develop with current Lit and Vite tooling, retain work locally across sessions, and be deployable to any ordinary static HTTP server.

## What Changes

- Scaffold a new browser application with Vite's current `lit-ts` template, the latest Lit release, and TypeScript.
- Provide one outline containing an arbitrary hierarchy of single-line text items.
- Support creating, editing, and deleting items, plus indenting and outdenting them with keyboard shortcuts.
- Support moving an item and all of its descendants upward or downward among siblings with Shift+ArrowUp and Shift+ArrowDown.
- Automatically persist the outline in IndexedDB and restore it when the application is reopened or reloaded.
- Provide a Vite development server workflow and a production build consisting only of static assets, with relative asset URLs for root or subpath hosting.
- Keep the initial version focused: no document manager, multiline items, rich-text formatting, accounts, backend service, or synchronization.

## Capabilities

### New Capabilities

- `outline-editor`: Create and hierarchically organize one browser-based outline, reorder complete subtrees, retain the outline locally across sessions, and run or deploy the application without an application server.

### Modified Capabilities

None.

## Impact

- Adds a new Lit and TypeScript application, including its Vite configuration, browser entry point, components, editor state, styling, and tests.
- Adds npm development tooling and the Lit runtime dependency; IndexedDB remains the browser-provided persistence mechanism.
- Introduces no remote APIs, accounts, databases, or runtime server code.
- Produces a static `dist/` artifact suitable for deployment to a static HTTP server.
