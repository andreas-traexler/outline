# outline-editor Specification

## Purpose

Provides a focused browser-based outliner for organizing and reordering hierarchical notes while keeping the user's work locally available across sessions.

## Requirements

### Requirement: Document sidebar navigation
The application SHALL present a left sidebar that lists documents in creation order, identifies the active document, and allows users to switch the visible title and outline to another document.

#### Scenario: Documents appear in the sidebar
- **WHEN** a user opens the application with several saved documents
- **THEN** the sidebar lists them in creation order and marks the active document

#### Scenario: User switches documents
- **WHEN** a user selects an inactive document in the sidebar
- **THEN** that document becomes active and its title and outline replace the previously visible document without changing either document's content

### Requirement: Document creation
The application SHALL allow users to create a document with a unique default title and one empty outline item, make it active immediately, and leave every existing document unchanged.

#### Scenario: User creates a document
- **WHEN** a user activates the New document control
- **THEN** a document with a unique default title and one empty item appears after the existing documents and becomes active

#### Scenario: Default title already exists
- **WHEN** a user creates a document and the initial default title is already in use
- **THEN** the new document receives a different valid default title

### Requirement: Document titles
The application SHALL allow users to rename a document to a non-empty, case-insensitively unique title, using the trimmed title consistently in the sidebar and editor without changing its creation-order position.

#### Scenario: User renames a document
- **WHEN** a user commits a valid new title with leading or trailing whitespace
- **THEN** the trimmed title appears in the sidebar and active document header while the document retains its position and outline

#### Scenario: Title is blank
- **WHEN** a user attempts to commit a title containing only whitespace
- **THEN** the previous valid title remains in use and the user sees a title validation message

#### Scenario: Title duplicates another document
- **WHEN** a user attempts to commit a title that matches another document's title ignoring case
- **THEN** the previous valid title remains in use and the user sees a title validation message

### Requirement: Document-scoped outline editing
Outline text edits and structural operations SHALL affect only the active document, and switching documents SHALL preserve each document's items, hierarchy, order, and empty state.

#### Scenario: User edits one of several documents
- **WHEN** a user edits or reorganizes items in the active document and then selects another document
- **THEN** only the originally active document contains those changes

#### Scenario: User returns to an empty document
- **WHEN** a user switches away from a document whose last item was deleted and later selects it again
- **THEN** the document remains present and displays its empty outline rather than gaining a replacement item

### Requirement: Reference completion
When a user types `@` in an outline item, the application SHALL provide a title-filtered picker of other documents and insert the selected document as inline reference content at the caret.

#### Scenario: User filters reference targets
- **WHEN** a user types `@` followed by part of a document title
- **THEN** the picker lists matching documents other than the active document and narrows the matches as the query changes

#### Scenario: User inserts a reference
- **WHEN** a user chooses a document from the picker with the mouse or keyboard
- **THEN** an inline reference appears at the caret, the caret moves after it, and no new outline item is created

#### Scenario: User cancels reference completion
- **WHEN** a user dismisses the picker without choosing a document
- **THEN** no reference is inserted and the item's existing text and outline structure remain unchanged

### Requirement: Reference navigation
The application SHALL display inserted references as identifiable inline links and SHALL open the target document when a user activates a reference.

#### Scenario: User follows a reference
- **WHEN** a user activates an inline document reference
- **THEN** the target document becomes active and its title and outline are displayed

### Requirement: Rename-safe document references
A reference SHALL remain associated with its target document across target renames and application reloads, and its displayed title SHALL reflect the target's current title.

#### Scenario: Referenced document is renamed
- **WHEN** a user renames a document referenced by another document
- **THEN** the reference displays the new title and still opens the same target document

#### Scenario: References are restored
- **WHEN** a user reloads the application after inserting references
- **THEN** the references retain their targets, inline positions, and current displayed titles

### Requirement: Reference picker keyboard isolation
While the reference picker is open, completion navigation and selection keys SHALL NOT trigger outline insertion, deletion, indentation, or reordering.

#### Scenario: User chooses a completion with the keyboard
- **WHEN** the picker is open and the user presses ArrowUp, ArrowDown, or Enter to navigate and choose a target
- **THEN** only the picker selection and reference insertion occur, without moving or adding outline items

#### Scenario: User cancels with Escape
- **WHEN** the picker is open and the user presses Escape
- **THEN** the picker closes without inserting a reference or changing the outline structure

### Requirement: Legacy outline migration
On startup with a saved version 1 single-outline snapshot and no document library, the application SHALL migrate the snapshot into one selected document titled `Untitled document` without altering its outline data.

#### Scenario: Existing outline migrates
- **WHEN** a user opens the upgraded application with a saved version 1 outline
- **THEN** one `Untitled document` contains the original item IDs, text, order, and hierarchy and is active

#### Scenario: Empty legacy outline migrates
- **WHEN** the saved version 1 outline contains zero items
- **THEN** the migrated `Untitled document` remains present with zero items

#### Scenario: Migrated library is reopened
- **WHEN** a user reopens the application after the migrated library has been saved
- **THEN** no additional document is created and the migrated document retains its title and content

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
The application SHALL automatically save the complete document library and active document selection to IndexedDB after document, title, reference, text, structural, or selection changes without requiring an explicit save action.

#### Scenario: User changes the outline
- **WHEN** a user creates, renames, selects, or edits a document and the pending storage write completes
- **THEN** IndexedDB contains every document, its complete current outline and references, and the active document selection

#### Scenario: User switches during pending edits
- **WHEN** edits from more than one document are pending while the user switches the active document
- **THEN** the saved library retains each edit against its correct document

### Requirement: Saved outline restoration
On startup, the application SHALL restore the saved document library and active selection before initializing a default library and SHALL NOT overwrite existing saved data with default content.

#### Scenario: User reloads after editing
- **WHEN** a user reloads or reopens the application after a successful save
- **THEN** the editor displays all saved documents, titles, items, references, order, hierarchy, and the saved active document

#### Scenario: No saved outline exists
- **WHEN** a user opens the application for the first time
- **THEN** one `Untitled document` is active and displays one empty item ready for editing

### Requirement: Persistence failure visibility
If IndexedDB is unavailable or a save fails, the application SHALL keep the current in-memory document library editable and visibly warn that changes may not persist.

#### Scenario: Browser storage fails
- **WHEN** IndexedDB cannot be opened or a storage write fails
- **THEN** the user can continue creating, selecting, renaming, referencing, and editing documents in memory and sees a warning that changes may not persist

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
