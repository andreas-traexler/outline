# app-theming Specification

## Purpose

Lets users choose a Light, Dark, or System color theme, renders the application in the resolved theme, follows the system color scheme, and keeps the user's choice locally across sessions.

## Requirements

### Requirement: Theme mode selection
The application SHALL provide a theme control offering Light, Dark, and System modes, SHALL identify the active mode, and SHALL default to System when the user has not chosen a mode.

#### Scenario: User selects Dark
- **WHEN** a user activates the Dark option in the theme control
- **THEN** the application immediately renders the dark theme and identifies Dark as the active mode

#### Scenario: User returns to System
- **WHEN** a user activates the System option after previously choosing Light or Dark
- **THEN** the application follows the system color scheme and identifies System as the active mode

#### Scenario: First-time user
- **WHEN** a user opens the application without a previously chosen mode
- **THEN** System is the active mode and the rendered theme matches the system color scheme

### Requirement: Theme color rendering
The application SHALL render a light palette when the resolved theme is light and a dark palette when it is dark, covering every visible surface: hero, workspace, document sidebar, document header, outline items, reference picker, persistence status, and keyboard shortcuts, with text that remains legible on its background.

#### Scenario: Application renders the dark palette
- **WHEN** the resolved theme changes from light to dark
- **THEN** the page and application surfaces switch to dark backgrounds with light text across the hero, workspace, sidebar, document header, and outline items

#### Scenario: Overlays follow the theme
- **WHEN** the reference picker or a persistence warning is visible while the resolved theme is dark
- **THEN** those surfaces render with dark backgrounds and legible text

#### Scenario: Native UI follows the theme
- **WHEN** the resolved theme changes between light and dark
- **THEN** browser-native UI rendered by the application, including form controls and the text caret, matches the active theme's color scheme

### Requirement: System color scheme synchronization
In System mode, the application SHALL resolve its theme from the operating system or browser color scheme and SHALL continue to follow that scheme without requiring a reload while the application is open.

#### Scenario: System preference is dark
- **WHEN** the system color scheme is dark and the active mode is System
- **THEN** the application renders the dark theme

#### Scenario: System preference changes while open
- **WHEN** the system color scheme changes while the application is open in System mode
- **THEN** the application switches to the newly resolved theme without a reload

### Requirement: Theme preference persistence
The application SHALL retain a user's explicitly chosen theme mode locally and apply the retained mode at startup.

#### Scenario: Chosen mode survives reload
- **WHEN** a user chooses Dark and reloads the application
- **THEN** the dark theme is active and Dark is identified as the active mode

#### Scenario: Stored choice applies at startup
- **WHEN** a user with a stored Dark choice opens the application
- **THEN** the initial view is already dark rather than briefly rendering light first

#### Scenario: System choice also persists
- **WHEN** a user who previously chose Dark selects System and reloads the application
- **THEN** System is the active mode and the rendered theme follows the system color scheme

### Requirement: Theme control keyboard access
The theme control SHALL be operable with the keyboard alone and SHALL expose the active mode to assistive technology.

#### Scenario: Keyboard-only mode change
- **WHEN** a keyboard-only user moves focus to the theme control and activates the Dark mode
- **THEN** the application switches to the dark theme without any mouse input

#### Scenario: Active mode is announced
- **WHEN** the theme control renders with a given mode active
- **THEN** the control identifies the currently active mode to assistive technology

### Requirement: Theme storage failure isolation
If the theme preference cannot be read or stored, the application SHALL remain fully usable: outline editing and document persistence continue to work and the theme falls back to the system color scheme for the session.

#### Scenario: Theme storage is unavailable
- **WHEN** the application cannot read or write the stored theme preference
- **THEN** it opens in System mode and documents can still be created, edited, and saved

#### Scenario: Theme failure does not warn about document data
- **WHEN** theme preference storage fails while document persistence is working
- **THEN** the application does not report that document changes may not persist
