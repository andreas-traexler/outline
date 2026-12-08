# Spec Delta

## Purpose

Lets a single document leave the browser as a markdown file and arrive from one, so outlines can be backed up, shared, and seeded from existing notes without any backend.

## ADDED Requirements

### Requirement: Active document export

The application SHALL provide an Export control that downloads the active document as one markdown file of nested bullet lists, with the filename derived from the document title.

#### Scenario: User exports a nested outline

- **WHEN** a user exports a document whose items are nested to several levels
- **THEN** the downloaded file contains one bullet per item, each child indented one bullet level beneath its parent, and sibling order preserved

#### Scenario: Export filename comes from the title

- **WHEN** a user exports a document titled `Roadmap`
- **THEN** the downloaded file is named after that title with a markdown extension and contains no title line of its own

#### Scenario: Empty item exports as an empty bullet

- **WHEN** a user exports an outline containing an item with no content
- **THEN** that item appears in the file as a list bullet with no text

### Requirement: Reference export form

An exported file SHALL represent each inline reference as literal `@` followed by the target document's current displayed title.

#### Scenario: User exports an item containing a reference

- **WHEN** a user exports an item containing a reference to a document titled `Security notes`
- **THEN** the item's text in the file reads `@Security notes` in place of the reference

### Requirement: Inline marker fidelity

Item text SHALL treat markdown inline markers as plain text in both directions: export SHALL NOT escape or transform them, and import SHALL NOT interpret them as formatting.

#### Scenario: Item text with markdown markers round-trips

- **WHEN** a user exports an item containing text like `**bold** and [a link](https://example.com)` and imports the resulting file
- **THEN** the imported item contains the same text with the markers intact and no applied formatting

### Requirement: File import as a new document

The application SHALL provide an Import control that reads a chosen markdown or plain-text file, creates one new document from it, appends it to the library, and makes it active without altering any existing document.

#### Scenario: Nested bullet lists import as a hierarchy

- **WHEN** a user imports a file of consistently indented bullet lists
- **THEN** the new document's items reproduce the lists' nesting and order, regardless of exact indent width

#### Scenario: Headings import as a hierarchy

- **WHEN** a user imports a file using ATX headings of varying levels
- **THEN** each heading becomes an item nested beneath the nearest preceding shallower heading

#### Scenario: Plain lines import as literal items

- **WHEN** a user imports a file whose lines are neither bullets nor headings
- **THEN** each non-empty line becomes a root item with the line's literal text

#### Scenario: Existing documents are untouched

- **WHEN** a user imports a file while other documents exist
- **THEN** every existing document's title, items, references, and order are unchanged and the imported document appears after them

#### Scenario: Empty file imports as an empty document

- **WHEN** a user imports a file containing no importable lines
- **THEN** the new document contains one empty item ready for editing

#### Scenario: Imported document persists

- **WHEN** a user imports a file and the pending save completes, then reloads the application
- **THEN** the imported document is restored with its title, items, and references like any saved document

### Requirement: Imported document title

The imported document's title SHALL be the chosen file's name without its final extension, adjusted when necessary to be non-empty and case-insensitively unique among existing documents.

#### Scenario: Title comes from the filename

- **WHEN** a user imports a file named `Roadmap.md`
- **THEN** the new document is titled `Roadmap`

#### Scenario: Title collides with an existing document

- **WHEN** a user imports a file whose derived title matches an existing document's title ignoring case
- **THEN** the new document receives a different valid title derived from the filename

#### Scenario: Filename yields no usable title

- **WHEN** a user imports a file whose name provides a blank or unusable title
- **THEN** the new document receives a valid default title

### Requirement: Reference import resolution

During import, an `@` token followed by text that matches an existing document's title SHALL become a live reference to that document; a token with no matching title SHALL remain literal text.

#### Scenario: Matching token becomes a live reference

- **WHEN** a user imports a file containing `@security NOTES` and a document titled `Security Notes` exists
- **THEN** the imported item contains a live reference to that document that displays its current title and opens it when activated

#### Scenario: Unmatched token stays literal

- **WHEN** a user imports a file containing `@todo` and no document's title matches it
- **THEN** the imported item contains the literal text `@todo` and no reference is created
