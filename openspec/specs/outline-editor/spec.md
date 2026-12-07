# outline-editor Specification

## Purpose

Provides a focused browser-based outliner for organizing and reordering hierarchical notes while keeping the user's work locally available across sessions.

## Requirements

### Requirement: Single outline workspace
The application SHALL provide exactly one outline workspace and SHALL NOT require document selection, naming, or file management.

#### Scenario: Application opens the workspace directly
- **WHEN** a user opens the application
- **THEN** the user sees the outline editor without a document picker

### Requirement: Single-line item editing
The application SHALL allow users to edit the text of each outline item as a single line.

#### Scenario: User edits an item
- **WHEN** the user selects an item and types replacement text
- **THEN** that item displays the new single-line text without changing its position or descendants

### Requirement: Keyboard item creation
Pressing Enter SHALL insert a new empty item at the current item's nesting level immediately after the current item's complete subtree and move editing focus to it.

#### Scenario: User creates an item below a parent with descendants
- **WHEN** the user presses Enter while editing an item that has descendants
- **THEN** a new empty sibling appears after that item's entire subtree and receives focus

### Requirement: Empty item deletion
Backspace SHALL delete an empty item only when it has no descendants. Deletion SHALL NOT remove any descendant content.

#### Scenario: User deletes an empty leaf item
- **WHEN** the user presses Backspace in an empty item that has no descendants
- **THEN** the item is removed and focus moves to an adjacent remaining item when one exists

#### Scenario: User presses Backspace in an empty parent
- **WHEN** the user presses Backspace in an empty item that has descendants
- **THEN** the item and its descendants remain unchanged

### Requirement: Keyboard indentation
Tab SHALL indent an item beneath its immediately preceding sibling while preserving its descendants. An item without a preceding sibling SHALL NOT change position when Tab is pressed.

#### Scenario: User indents an item
- **WHEN** the user presses Tab on an item with a preceding sibling
- **THEN** the item and its descendants become children of that preceding sibling

#### Scenario: Indentation is unavailable
- **WHEN** the user presses Tab on an item without a preceding sibling
- **THEN** the outline remains unchanged

### Requirement: Keyboard outdentation
Shift+Tab SHALL move a non-root item one level outward immediately after its former parent while preserving its descendants. Outdenting a root-level item SHALL have no effect.

#### Scenario: User outdents a nested item
- **WHEN** the user presses Shift+Tab on a nested item
- **THEN** the item and its descendants move one level outward immediately after the former parent

#### Scenario: Outdentation is unavailable
- **WHEN** the user presses Shift+Tab on a root-level item
- **THEN** the outline remains unchanged

### Requirement: Subtree reordering
Shift+ArrowUp and Shift+ArrowDown SHALL move the focused item and all its descendants among siblings at the same nesting level without changing the subtree's internal structure.

#### Scenario: User moves a subtree upward
- **WHEN** the user presses Shift+ArrowUp on an item with a preceding sibling
- **THEN** the item and its descendants move before that sibling and the moved item retains focus

#### Scenario: User moves a subtree downward
- **WHEN** the user presses Shift+ArrowDown on an item with a following sibling
- **THEN** the item and its descendants move after that sibling and the moved item retains focus

#### Scenario: Reordering reaches a sibling boundary
- **WHEN** the user moves the first sibling upward or the last sibling downward
- **THEN** the outline remains unchanged and the item does not enter or leave another branch

### Requirement: Automatic local persistence
The application SHALL automatically save the current outline to IndexedDB after editing and structural changes without requiring an explicit save action.

#### Scenario: User changes the outline
- **WHEN** the user edits text or changes the outline structure and the pending storage write completes
- **THEN** IndexedDB contains the complete current outline

### Requirement: Saved outline restoration
On startup, the application SHALL restore the saved outline before initializing an empty workspace and SHALL NOT overwrite existing saved data with default content.

#### Scenario: User reloads after editing
- **WHEN** the user reloads or reopens the application after a successful save
- **THEN** the editor displays the saved items, text, order, and hierarchy

#### Scenario: No saved outline exists
- **WHEN** a user opens the application for the first time
- **THEN** the editor displays one empty item ready for editing

### Requirement: Persistence failure visibility
If IndexedDB is unavailable or a save fails, the application SHALL keep the current in-memory outline editable and visibly warn that changes may not persist.

#### Scenario: Browser storage fails
- **WHEN** IndexedDB cannot be opened or a storage write fails
- **THEN** the user can continue editing and sees a warning that changes may not persist

### Requirement: Local development server
The project SHALL provide a standard npm development command that serves the application for local browser development.

#### Scenario: Developer starts the application
- **WHEN** a developer installs dependencies and runs `npm run dev`
- **THEN** the development server provides a browser URL where the editor can be used

### Requirement: Static production deployment
The production build SHALL generate a static artifact that runs without application-server logic and uses asset URLs that work at both a server root and a subpath.

#### Scenario: Built application is hosted below a subpath
- **WHEN** a developer runs `npm run build` and serves `dist/` from a static HTTP server subpath
- **THEN** the editor loads its assets and operates without requiring backend endpoints
