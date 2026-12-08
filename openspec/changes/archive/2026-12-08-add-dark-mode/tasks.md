# Tasks

## 1. Theme design tokens

- [x] 1.1 Tokenize the page styles: in `src/index.css`, define the semantic light tokens on `:root` (page background, surface, raised surface, border, text, muted text, accent, focus ring, link, warning) mapped from the current hardcoded values, and replace the hardcoded page colors with `var(--token)` references. Verify with `npm run dev` that the light appearance is visually unchanged (body background and font still resolve to the same colors).
- [x] 1.2 Add the dark token set under `html[data-theme='dark']` including `color-scheme: dark`, plus the no-JS fallback that applies the dark tokens under `@media (prefers-color-scheme: dark)` scoped to `html:not([data-theme])`. Verify in the running app: setting `document.documentElement.dataset.theme = 'dark'` in the console switches the page to dark backgrounds, and emulating a dark scheme in devtools with the attribute removed still applies the fallback dark tokens.
- [x] 1.3 Tokenize the component styles: replace every hardcoded hex/rgb color in `src/outline-app.ts`'s `static styles` with the shared tokens so hero, sidebar, title editor, items, reference picker, persistence status, and shortcuts all consume `var(--token)`. Verify by grepping `src/outline-app.ts` for remaining color literals (none in styles) and running `npm run typecheck`.

## 2. Theme state controller

- [x] 2.1 Create `src/state/theme-controller.ts` as a Lit `ReactiveController` following the `OutlineController` pattern: a pure `resolveTheme(mode, systemPrefersDark)` function, guarded `localStorage` access under the `outline-theme` key, a `change` listener on the `prefers-color-scheme` media query that re-resolves only in System mode, application of the resolved theme to the document element's `data-theme`, and sync of the `theme-color` meta; System is the default when no valid choice is stored. Verify with `npm run typecheck`.
- [x] 2.2 Add `tests/unit/theme.test.ts` covering: `resolveTheme` for every mode × system-preference combination; absent, empty, and invalid stored values falling back to System; a storage read or write that throws falling back to System for the session without surfacing an exception; and stored-mode persistence of explicit Light, Dark, and System choices. Verify with `npm run test`.

## 3. Theme control UI and startup wiring

- [x] 3.1 Add the flash-free startup script to `index.html` `<head>`: an inline, dependency-free script that reads the stored mode, resolves it against `matchMedia('(prefers-color-scheme: dark)')`, and sets `data-theme` before first paint; add the media-scoped `theme-color` metas for the no-JS path. Verify with `npm run build` and a served `dist/`: a stored Dark choice renders dark from first paint with no light flash and `data-theme` is present on first render.
- [x] 3.2 Render the theme control in `src/outline-app.ts`: a segmented radio group (Light, Dark, System) labeled "Theme" in the hero region, using native radios so checked state and Arrow-key navigation work natively, with a `change` handler that stores the chosen mode and re-resolves the theme. Verify in `npm run dev`: selecting each option switches the theme immediately, marks the option checked, survives reload, and System follows live OS scheme changes.
- [x] 3.3 Add `tests/e2e/theme.spec.ts` covering mode selection and rendering: selecting Light/Dark/System updates `data-theme` and the checked radio; in both themes, computed backgrounds/colors flip across hero, workspace, sidebar, document header, outline items, reference picker, persistence status, and shortcuts; keyboard-only switching (Tab into the group, arrows to change) works without a mouse; and the group exposes the active mode to accessibility APIs. Verify with `npm run test:e2e -- theme`.
- [x] 3.4 Extend `tests/e2e/theme.spec.ts` for system synchronization and persistence: with `page.emulateMedia({ colorScheme: 'dark' })`, a first-time user opens in System mode and renders dark; changing the emulated scheme mid-session switches the theme without reload; a chosen Dark and a chosen System both survive reload; and a stored Dark choice produces an already-dark first render. Verify with `npm run test:e2e -- theme`.
- [x] 3.5 Extend `tests/e2e/theme.spec.ts` for storage failure isolation: block `localStorage` via a `page.addInitScript` that throws on access while IndexedDB works; the app opens in System mode, documents can still be created, edited, and saved, and no "changes may not persist" warning appears. Verify with `npm run test:e2e -- theme`.
- [x] 3.6 Document the theme control in `README.md` with a short "Theme" section: the three modes, System as the default, keyboard operability, and that the choice is stored per browser (origin/profile) separately from the IndexedDB document library. Verify by walking through `npm run dev` that each documented statement matches the app.

## 4. Integration verification

- [x] 4.1 Run the full local verification (`npm run typecheck`, `npm run test`, `npm run test:e2e`) and confirm every pre-existing suite still passes with the tokenized styles.
- [x] 4.2 Run `npm run build` and serve `dist/` from a nested subpath; confirm the production build switches themes, persists the choice, and keeps the existing static-deployment behavior.
- [x] 4.3 Do a visual pass over both themes at desktop and narrow viewport widths, checking every surface for missed light patches and legibility (reference links, title validation state, persistence warning, focus rings) and correct any token mappings found.

## Workflow follow-up

- Validate the change with `openspec validate "add-dark-mode" --strict` before requesting review.
- After review approval and completed implementation, archive the change with the archive workflow.
