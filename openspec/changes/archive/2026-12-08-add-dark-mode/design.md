# Design

## Context

The app is a single Lit component (`src/outline-app.ts`) plus page styles (`src/index.css`). All color values are hardcoded for light mode: `index.css` declares `color-scheme: light` and the body background; the component's shadow-DOM `static styles` contain roughly 40 hardcoded hex/rgb colors covering hero, sidebar, title editor, outline items, reference picker, persistence status, and shortcuts. State lives in `OutlineController` (`src/state/outline-controller.ts`), documents persist to IndexedDB (`src/storage/indexed-db.ts`, database `outline-editor` v1, `workspace` store, `library` key). `index.html` loads `/src/outline-app.ts` directly and declares a light `<meta name="theme-color">`. Nothing in the codebase uses `matchMedia`, `prefers-color-scheme`, or `localStorage` today. See proposal.md for motivation; specs/app-theming/spec.md defines the required behavior.

## Goals / Non-Goals

**Goals:**

- One resolution model: stored mode (`light` | `dark` | `system`) → resolved theme (`light` | `dark`), with System following the OS/browser scheme live.
- Both page and shadow-DOM component styles consume one shared set of theme design tokens, so no surface can drift out of sync.
- The resolved theme applies before first paint for users with a stored choice, with a no-JS/no-storage fallback that still honors the system scheme.
- Theme preference storage is fully isolated from document storage: separate mechanism, separate failure handling.
- The theme control is natively keyboard- and screen-reader-accessible with minimal hand-rolled behavior.

**Non-Goals:**

- No per-document themes, scheduled day/night switching, or custom user palettes.
- No theme sync across browsers/devices — the preference is device-local like the rest of the app's data.
- No changes to the document model, IndexedDB layout, or outline behavior; `outline-editor` spec requirements are untouched.
- No re-design of the light palette beyond tokenizing its current values.

## Decisions

### 1. Theme controller mirroring the existing controller pattern

A new `src/state/theme-controller.ts` implements Lit's `ReactiveController` (same pattern as `OutlineController`): it owns the stored mode, resolves the theme, applies it to the document element, exposes the mode for rendering, and listens to system-scheme changes while in System mode. Resolution is a small pure function (`resolveTheme(mode, systemPrefersDark)`) kept in the controller module so unit tests never need a DOM. Alternatives: resolving inside the component's render (untestable, tangled with rendering) or a standalone module with no controller (component would have to wire listeners itself).

### 2. Design tokens as CSS custom properties driven by a `data-theme` attribute on `<html>`

`src/index.css` defines the palette as semantic custom properties (background, surface, raised surface, border, text, muted text, accent, focus ring, warning) with light values under `:root` and dark values under `html[data-theme='dark']`. `:root` sets `color-scheme: light`; `html[data-theme='dark']` sets `color-scheme: dark` so native form controls, scrollbars, and the caret follow the theme (specs: "Native UI follows the theme"). The component's shadow styles replace every hardcoded color with `var(--token)`; custom properties inherit through shadow boundaries, so one attribute themes the whole app. Alternatives: swapping whole stylesheets (duplicated markup, drift risk) or theming only inside the component (the body background and native `color-scheme` would stay light).

### 3. No-JS fallback via `prefers-color-scheme` media query

`index.css` additionally applies the dark token set under `@media (prefers-color-scheme: dark)` scoped to `html:not([data-theme])`. The startup script always sets `data-theme`, so this block only matters if the script never runs (JS disabled, script blocked) — those users still get a system-matched theme. It never fires when an explicit Light choice exists, because the attribute is set before this CSS can win.

### 4. Store the mode in `localStorage`, not IndexedDB

Key `outline-theme` holding `light`, `dark`, or `system`. Rationale: the read is synchronous, so the stored choice can be applied before first paint with no flash; the document library's IndexedDB snapshot and version stay untouched (no migration); and a theme write failure has no path into the document persistence status (specs: "Theme storage failure isolation"). All reads/writes are wrapped in `try/catch` — on failure the controller falls back to System for the session and stays silent. Alternatives: IndexedDB (async, would flash light and entangle theme with content migration), cookies (server-oriented semantics for a static app).

### 5. Startup: tiny inline script in `index.html` `<head>` for flash-free application

A dependency-free inline script reads `outline-theme`, resolves against `matchMedia('(prefers-color-scheme: dark)')`, and sets `document.documentElement.dataset.theme` before the body renders. The controller re-applies and takes over from there (also syncing the `<meta name="theme-color">` content to the resolved palette so browser chrome matches). The `theme-color` meta also gets a `media="(prefers-color-scheme: dark)"` variant for the no-JS path. Alternative: applying the theme only when the Lit module initializes (guaranteed light flash for dark users while the bundle loads).

### 6. Theme control: native radio group styled as a segmented control

Three `<input type="radio" name="theme">` options — Light, Dark, System — inside a `role="radiogroup"` labeled "Theme", visually styled as a compact segmented control in the hero region of the shell. Native radios give correct exclusive selection, `aria-checked`/`checked` semantics, and free Arrow-key navigation (specs: "Theme control keyboard access"); the component only needs a `change` handler that calls the controller. Placed at app level (hero), not per-document. Alternatives: buttons with `role="radio"` and hand-rolled roving tabindex (more JS to get wrong), a `<select>` (natively accessible but hides the current mode behind a click).

### 7. Live system following via `matchMedia` change listener

The controller subscribes to the `change` event on the `prefers-color-scheme` media query list while connected; in System mode a change re-resolves and updates the attribute and radiogroup (specs: "System color scheme changes while open"). In explicit Light/Dark modes the event is ignored. The listener is removed on `hostDisconnected`.

### 8. Testing strategy

- Unit (vitest, `tests/unit/theme.test.ts`): pure resolution function over all mode × system-preference combinations; storage adapter behavior with a stubbed `localStorage`, including absent/invalid values, quota errors, and unavailable storage (specs: fallback to System, no exception).
- E2E (Playwright, `tests/e2e/theme.spec.ts`): `page.emulateMedia({ colorScheme })` for system emulation; assert `data-theme` on `<html>`, computed background/color on workspace, sidebar, editor, picker, and status surfaces; reload with preserved storage for persistence and no-flash startup (`data-theme` set at commit, before app render); keyboard-only switching via `page.keyboard`; document editing still works when `localStorage` is blocked via `page.addInitScript` that throws on access (specs: "Theme storage is unavailable").
- Existing suites must keep passing; no current e2e test asserts specific colors, so tokenizing styles should not break them (verify in tasks).

## Risks / Trade-offs

- [~40 hardcoded colors must all be tokenized; a missed surface leaves a light patch in dark mode] → Inventory colors into tokens as one dedicated task; e2e asserts a representative computed style per surface group; final task is a visual pass over both themes.
- [Hand-mapped dark palette may have weak contrast on some combinations (e.g., reference links, warning banner)] → Dark values defined per semantic token, not ad hoc; check each token pair against the surfaces it feeds during the palette task.
- [Inline script and `localStorage` are new kinds of app code; private browsing or blocked storage could surprise] → All storage access is guarded with `try/catch` and falls back to System mode per session, with no user-facing warning (spec'd behavior); the `@media` fallback covers JS-blocked startup.
- [Native radios inside shadow DOM rely on same-name grouping within one shadow root] → Grouping scope is per shadow-including tree; all three radios live in the component's single root, and the e2e keyboard test verifies arrows switch modes.
- [Trade-off: preference is per-device and per-browser; users switching browsers re-choose] → Accepted; consistent with the app's local-first, no-account model.

## Migration Plan

No data migration: the IndexedDB layout is untouched and the `outline-theme` key is additive. Deploy is a normal static build. Rollback: revert the code; any leftover `outline-theme` key is inert and harmless to the previous version.

## Open Questions

- Exact dark palette hues (green-tinted dark surfaces matching the app's current sage/green identity vs. neutral grays) and final contrast values — pure token-value polish that does not affect the specs, structure, or tasks.
