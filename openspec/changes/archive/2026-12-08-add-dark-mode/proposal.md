# Proposal

## Why

The editor is light-only: `src/index.css` pins `color-scheme: light` and both the page and component styles hardcode a light palette with no dark alternative. Users whose OS or browser is set to dark get a bright application that clashes with their environment, and there is no way to choose a dark appearance.

## What Changes

- Add a theme control offering Light, Dark, and System modes, with System as the default for new users.
- Render a dark palette across every application surface (hero, workspace, document sidebar, title editor, outline items, reference picker, persistence status, keyboard shortcuts) when the resolved theme is dark.
- In System mode, follow the OS/browser color scheme and continue to follow it live while the application stays open.
- Persist the user's explicit mode choice locally so it survives reloads; stored document content and editing behavior are unaffected by theme storage failures.
- Leave all existing outline editing, document management, reference, persistence, and deployment behavior unchanged.

## Capabilities

### New Capabilities

- `app-theming`: Controls how the user selects the application theme (Light, Dark, or System), how the dark appearance renders, how the system color scheme is followed, and how the choice persists locally.

### Modified Capabilities

None. The `outline-editor` capability's requirements are unaffected; theming is an additive appearance concern owned by the new capability.

## Impact

- `src/index.css`: Replace hardcoded light colors with theme-aware design tokens, add the dark token set, and switch `color-scheme` from a fixed `light` declaration to the resolved theme.
- `src/outline-app.ts`: Refactor shadow-DOM component styles to consume the design tokens instead of hardcoded hex colors, and render the new theme control in the application shell.
- New theme state module under `src/state/`: mode resolution (explicit choice vs. system), persistence of the choice, and live system-scheme watching.
- `index.html`: Update the fixed light `theme-color` meta to match the resolved theme and avoid a light flash on startup for dark users.
- Tests: unit tests for theme mode resolution and persistence; Playwright tests for the theme control, dark rendering, system emulation, and persistence across reloads.
- No new runtime dependencies; the production application remains browser-local and static.
