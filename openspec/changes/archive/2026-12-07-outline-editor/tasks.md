# Tasks

## 1. Application scaffold and tooling

- [x] 1.1 Scaffold the current Vite `lit-ts` template in the project root without removing or overwriting `openspec/`, install dependencies, and verify the unmodified template starts with `npm run dev` and renders in a browser.
- [x] 1.2 Ensure the installed Lit version matches the latest stable result from `npm view lit version`, configure Vite with `base: './'`, and verify `npm ls lit --depth=0` and `npm run build` succeed with relative production asset references.
- [x] 1.3 Add Vitest and Playwright development configuration and npm scripts, then verify their initial smoke tests pass with `npm test` and `npm run test:e2e`.

## 2. Outline document and pure editing operations

- [x] 2.1 Define the versioned document and nested node types, stable-ID node creation, empty-document initialization, and restored-data validation; verify with Vitest that a new document has one editable empty item and malformed restored data is rejected.
- [x] 2.2 Implement immutable text updates, sibling insertion after a complete subtree, and empty-leaf deletion with adjacent-focus selection; verify with Vitest that descendants are preserved, empty parents are not deleted, and input state is not mutated.
- [x] 2.3 Implement immutable indentation beneath a preceding sibling and outdentation after a former parent; verify with Vitest that complete subtrees move, unavailable root or sibling-boundary operations are no-ops, and unrelated siblings retain their positions.
- [x] 2.4 Implement upward and downward adjacent-sibling subtree reordering; verify with Vitest that every descendant moves with the selected item, internal order and IDs remain intact, and first-up/last-down operations change nothing.

## 3. IndexedDB persistence and state coordination

- [x] 3.1 Implement the native IndexedDB database upgrade, single-workspace read/write adapter, and document validation boundary; verify with Playwright in a real browser that the store is created and a versioned outline snapshot can be written and read back.
- [x] 3.2 Implement startup restoration before default initialization and serialized, latest-snapshot-wins save scheduling; verify with delayed-adapter unit tests that an empty initial state cannot overwrite saved data and an older in-flight write cannot overwrite a newer pending snapshot.
- [x] 3.3 Add storage-unavailable and failed-write state to the application controller while retaining the in-memory outline; verify with failure-injection tests that editing state survives and the failure is exposed for presentation.

## 4. Lit editor and keyboard behavior

- [x] 4.1 Replace the template demo with the Lit application shell, keyed single-line item inputs, loading and persistence-status UI, concise shortcut help, and responsive indentation styling; verify with a Playwright smoke test that first launch presents one empty editor item, no document picker, and visible keyboard help.
- [x] 4.2 Connect text editing, Enter insertion, and Backspace empty-leaf deletion to the controller with post-update focus handling; verify with Playwright that text updates, Enter focuses a sibling after any descendants, Backspace observes the descendant guard, and deletion focuses an adjacent item.
- [x] 4.3 Connect Tab and Shift+Tab to indentation and outdentation with default-browser behavior suppressed only for handled operations; verify with Playwright that subtrees retain structure and focus and unavailable operations leave both the tree and focus unchanged.
- [x] 4.4 Connect Shift+ArrowUp and Shift+ArrowDown to adjacent-sibling subtree reordering; verify with Playwright that nested descendants move together in both directions, the moved input retains focus, and sibling boundaries do not cross branches.
- [x] 4.5 Connect all text and structural mutations to automatic persistence and present storage warnings; verify with Playwright that text, hierarchy, and sibling order survive a reload and that an injected IndexedDB failure leaves editing usable with a visible persistence warning.

## 5. Documentation and integrated delivery checks

- [x] 5.1 Document development prerequisites, all npm commands, keyboard shortcuts, IndexedDB origin and site-data limitations, last-writer-wins multi-tab behavior, and deployment of the entire `dist/` directory; verify the README commands match `package.json` and the documented workflow.
- [x] 5.2 Run the complete typecheck/build, Vitest, and Playwright suites, then serve the production `dist/` artifact from an ordinary static HTTP server at both a root and a nested subpath; verify in a clean browser profile that assets load, editing works without backend endpoints, and a saved outline survives reload at each location.
