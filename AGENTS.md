# AGENTS.md

Browser-local outline editor: Lit + TypeScript + Vite, no backend or remote API.
Entry point is `index.html` → `src/outline-app.ts`. README.md documents full app
behavior and is accurate — check it before changing documented features.

## Commands

- `npm run typecheck` — `tsc`, no emit.
- `npm test` — Vitest unit suite only (`tests/unit/**/*.test.ts`); does not run e2e.
- `npm run test:e2e` — Playwright (`tests/e2e/*.spec.ts`).
- `npm run build` — `tsc && vite build` into `dist/`; already includes the typecheck.
- `npm run dev` / `npm run preview` — Vite dev / production-build server.

There is no CI. Full local gate (run all four before finishing any change):

```sh
npm run typecheck && npm test && npm run test:e2e && npm run build
```

Focused runs: `npx vitest run tests/unit/references.test.ts`,
`npx playwright test tests/e2e/references.spec.ts` (or `-g "pattern"`).

## Test quirks

- Vitest runs in a **node environment** (`vitest.config.ts`): unit tests have no
  DOM. DOM-dependent behavior is covered by Playwright e2e tests instead — don't
  try to add jsdom or browser APIs to unit tests.
- `tsconfig.json` includes only `src/`, so **`npm run typecheck` never checks
  `tests/` or the root config files**. Type errors there surface nowhere; don't
  assume a green typecheck covers them.
- Playwright auto-starts Vite at `http://127.0.0.1:5173` with `--strictPort`
  (reused if already running, except under CI). The run fails if that port is
  held by anything else.
- Chromium resolution: `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`, then
  `/usr/bin/chromium` if present, then Playwright's managed Chromium
  (`npx playwright install chromium`). Launched with `--no-sandbox`.

## Toolchain constraints

- No linter or formatter is configured; typecheck is the only static gate.
- `experimentalDecorators: true` and `useDefineForClassFields: false` are
  required for Lit decorators — never change these in `tsconfig.json`.
- `verbatimModuleSyntax`: type-only imports must use `import type`.
- `erasableSyntaxOnly`: no enums, namespaces, or parameter properties.
- `noUnusedLocals` / `noUnusedParameters` are on; unused code fails typecheck.
- Imports use `.ts` extensions (`allowImportingTsExtensions`).
- `vite.config.ts` sets `base: './'` so `dist/` works at nested subpaths;
  relative asset URLs are a deployment requirement — keep it.

## Architecture

- `src/model/` — pure data model (documents, outline tree operations,
  `@`-reference resolution). No DOM; this is what unit tests exercise.
- `src/state/` — controllers binding model to UI; `outline-controller.ts`
  orchestrates documents, outline edits, and persistence triggers.
- `src/storage/indexed-db.ts` — IndexedDB persistence.
- `src/editor/inline-editor.ts` — single-line contenteditable editor with
  atomic inline reference links.
- Theme flash avoidance spans three places that must stay in sync: the inline
  pre-paint script in `index.html`, `src/state/theme-controller.ts`, and the
  `data-theme` selectors in `src/index.css`. Change them together.

## Persistence invariants

- The whole library saves as one version-2 snapshot under the IndexedDB
  `library` key; saves are serialized and coalesce.
- A legacy version-1 record under the `outline` key must stay readable and
  migrate non-destructively (original IDs, text, hierarchy, order preserved;
  legacy record left unchanged).
- References store the target document's **stable ID, not its title**; renames
  must never break a reference.

## OpenSpec

Changes are spec-driven.
