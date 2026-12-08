import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import {
  getInlineCaret,
  insertPlainTextAtCaret,
  renderInlineEditor,
  serializeInlineEditor,
  setInlineCaret,
} from './editor/inline-editor';
import type { DocumentTitleError, OutlineNode } from './model/document';
import type { EditResult } from './model/operations';
import {
  findReferenceTrigger,
  insertDocumentReference,
  matchReferenceTargets,
  type ReferenceTrigger,
} from './model/references';
import { OutlineController } from './state/outline-controller';
import { ThemeController } from './state/theme-controller';

@customElement('outline-app')
export class OutlineApp extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--text);
    }

    * {
      box-sizing: border-box;
    }

    .shell {
      width: min(100%, 72rem);
      margin: 0 auto;
      padding: clamp(1.25rem, 4vw, 3.5rem) clamp(1rem, 4vw, 2.5rem);
    }

    .hero {
      margin-bottom: 1.75rem;
    }

    .eyebrow {
      margin: 0 0 0.5rem;
      color: var(--accent);
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.13em;
      text-transform: uppercase;
    }

    h1 {
      margin: 0;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(2.5rem, 8vw, 4.5rem);
      font-weight: 500;
      letter-spacing: -0.045em;
      line-height: 1;
    }

    .intro {
      max-width: 34rem;
      margin: 0.9rem 0 0;
      color: var(--text-muted);
      line-height: 1.6;
    }

    .theme-control {
      display: inline-flex;
      gap: 0.2rem;
      padding: 0.25rem;
      border: 1px solid var(--border-strong);
      border-radius: 0.65rem;
      background: var(--surface);
    }

    .hero-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
      margin-top: 1.25rem;
    }

    .transfer-control {
      display: inline-flex;
      gap: 0.2rem;
      padding: 0.25rem;
      border: 1px solid var(--border-strong);
      border-radius: 0.65rem;
      background: var(--surface);
    }

    .transfer-button {
      border: 0;
      border-radius: 0.45rem;
      background: transparent;
      color: var(--text-soft);
      padding: 0.32rem 0.7rem;
      font: inherit;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 120ms ease, color 120ms ease;
    }

    .transfer-button:hover {
      background: var(--surface-hover);
      color: var(--text);
    }

    .transfer-button:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }

    .import-input {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      border: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .theme-option {
      position: relative;
      display: inline-flex;
      align-items: center;
    }

    .theme-option input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .theme-option span {
      padding: 0.32rem 0.7rem;
      border-radius: 0.45rem;
      color: var(--text-soft);
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 120ms ease, color 120ms ease;
    }

    .theme-option:hover span {
      color: var(--text);
    }

    .theme-option input:checked + span {
      background: var(--surface-selected);
      color: var(--accent-deep);
      font-weight: 700;
    }

    .theme-option input:focus-visible + span {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }

    .workspace {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: 1rem;
      background: var(--surface);
      box-shadow: 0 1.25rem 3.5rem var(--shadow-soft);
    }

    .workspace-layout {
      display: grid;
      grid-template-columns: minmax(11rem, 15rem) minmax(0, 1fr);
    }

    .document-sidebar {
      padding: 1.25rem 0.85rem;
      border-inline-end: 1px solid var(--border-soft);
      background: var(--surface-raised);
    }

    .sidebar-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin: 0 0 1rem;
      padding-inline: 0.35rem;
    }

    .sidebar-heading h2 {
      margin: 0;
      color: var(--accent);
      font-size: 0.75rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .new-document {
      border: 1px solid var(--border-strong);
      border-radius: 0.45rem;
      background: var(--surface);
      color: var(--accent-strong);
      padding: 0.4rem 0.55rem;
      font-size: 0.75rem;
      font-weight: 650;
      cursor: pointer;
    }

    .new-document:hover,
    .new-document:focus-visible {
      border-color: var(--accent-hover);
      background: var(--surface-hover);
    }

    .document-list {
      display: grid;
      gap: 0.3rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .document-select {
      width: 100%;
      overflow: hidden;
      border: 1px solid transparent;
      border-radius: 0.5rem;
      background: transparent;
      color: var(--text-muted);
      padding: 0.6rem 0.65rem;
      font: inherit;
      font-size: 0.86rem;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
    }

    .document-select:hover,
    .document-select:focus-visible {
      background: var(--surface-hover);
      color: var(--text);
    }

    .document-select[aria-current='page'] {
      border-color: var(--border-selected);
      background: var(--surface-selected);
      color: var(--accent-deep);
      font-weight: 700;
    }

    .active-document {
      min-width: 0;
    }

    .document-header {
      padding: 1.4rem clamp(1rem, 3vw, 1.75rem) 0;
    }

    .document-title-label {
      display: block;
      margin-bottom: 0.4rem;
      color: var(--text-soft);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .document-title {
      width: 100%;
      border: 1px solid transparent;
      border-radius: 0.5rem;
      background: transparent;
      color: var(--text);
      padding: 0.35rem 0.45rem;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(1.45rem, 4vw, 2rem);
      font-weight: 500;
      line-height: 1.25;
    }

    .document-title:hover,
    .document-title:focus {
      border-color: var(--border-selected);
      background: var(--surface-raised);
      outline: none;
    }

    .document-title[aria-invalid='true'] {
      border-color: var(--warning-border);
    }

    .title-error {
      margin: 0.35rem 0 0;
      color: var(--warning-strong);
      font-size: 0.8rem;
    }

    .editor {
      min-height: 14rem;
      padding: clamp(1rem, 3vw, 1.75rem);
    }

    .loading,
    .empty {
      margin: 1rem 0;
      color: var(--text-soft);
    }

    .outline-level {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .item-row {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      min-height: 2.75rem;
      margin-inline-start: calc(var(--depth) * clamp(0.85rem, 3.5vw, 1.75rem));
    }

    .bullet {
      flex: 0 0 auto;
      width: 0.45rem;
      height: 0.45rem;
      border: 1.5px solid var(--accent-hover);
      border-radius: 50%;
    }

    .item-editor {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    .reference-picker {
      position: absolute;
      z-index: 5;
      top: calc(100% + 0.25rem);
      inset-inline: 0.3rem;
      overflow: hidden;
      border: 1px solid var(--border-strong);
      border-radius: 0.65rem;
      background: var(--surface);
      box-shadow: 0 0.75rem 2rem var(--shadow-raised);
    }

    .reference-options {
      max-height: 14rem;
      overflow-y: auto;
      margin: 0;
      padding: 0.3rem;
      list-style: none;
    }

    .reference-option {
      display: block;
      width: 100%;
      border: 0;
      border-radius: 0.4rem;
      background: transparent;
      color: var(--reference-text);
      padding: 0.55rem 0.65rem;
      font: inherit;
      font-size: 0.86rem;
      text-align: start;
      cursor: pointer;
    }

    .reference-option:hover,
    .reference-option[aria-selected='true'] {
      background: var(--surface-selected);
      color: var(--accent-deep);
    }

    .reference-empty {
      margin: 0;
      padding: 0.65rem;
      color: var(--text-soft);
      font-size: 0.82rem;
    }

    .outline-input {
      width: 100%;
      min-width: 0;
      border: 1px solid transparent;
      border-radius: 0.45rem;
      outline: none;
      background: transparent;
      color: inherit;
      font: inherit;
      line-height: 1.5;
      padding: 0.45rem 0.55rem;
      transition: border-color 120ms ease, background 120ms ease;
    }

    .outline-input {
      min-height: 1.5rem;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }

    .outline-input:hover {
      background: var(--surface-raised);
    }

    .document-reference {
      border-radius: 0.25rem;
      color: var(--link);
      font-weight: 650;
      text-decoration: underline;
      text-decoration-color: var(--link-underline);
      text-underline-offset: 0.15em;
      cursor: pointer;
    }

    .document-reference:focus {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }

    .outline-input:focus {
      border-color: var(--focus-ring);
      background: var(--surface-raised);
      box-shadow: 0 0 0 3px var(--focus-glow);
    }

    .persistence-status {
      margin: 0;
      padding: 0.8rem 1.75rem;
      border-top: 1px solid var(--border-soft);
      background: var(--surface-subtle);
      color: var(--text-soft);
      font-size: 0.82rem;
    }

    .persistence-status.warning {
      background: var(--warning-surface);
      color: var(--warning-text);
    }

    .shortcuts {
      margin-top: 1.5rem;
      padding: 1.25rem 1.4rem;
      border: 1px solid var(--border);
      border-radius: 0.85rem;
      background: var(--surface-veil);
    }

    .shortcuts h2 {
      margin: 0 0 0.9rem;
      font-size: 0.85rem;
      letter-spacing: 0.02em;
    }

    .shortcuts ul {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.7rem 1.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .shortcuts li {
      display: flex;
      align-items: baseline;
      gap: 0.55rem;
      color: var(--text-muted);
      font-size: 0.8rem;
      line-height: 1.5;
    }

    kbd {
      flex: 0 0 auto;
      padding: 0.12rem 0.35rem;
      border: 1px solid var(--kbd-border);
      border-bottom-width: 2px;
      border-radius: 0.3rem;
      background: var(--surface);
      color: var(--kbd-text);
      font-family: inherit;
      font-size: 0.72rem;
      white-space: nowrap;
    }

    .privacy-note {
      margin: 1.25rem 0 0;
      color: var(--text-soft);
      font-size: 0.75rem;
      text-align: center;
    }

    @media (max-width: 38rem) {
      .workspace-layout {
        grid-template-columns: 1fr;
      }

      .document-sidebar {
        border-inline-end: 0;
        border-bottom: 1px solid var(--border-soft);
        padding: 0.85rem;
      }

      .document-list {
        display: flex;
        overflow-x: auto;
        padding-bottom: 0.2rem;
      }

      .document-select {
        width: max-content;
        max-width: 12rem;
      }

      .shortcuts ul {
        grid-template-columns: 1fr;
      }

      .shortcuts {
        padding: 1rem;
      }

      .editor {
        padding-inline: 0.65rem;
      }

      .persistence-status {
        padding-inline: 1rem;
      }
    }
  `;

  private readonly outline = new OutlineController(this);
  private readonly theme = new ThemeController(this);
  private focusGeneration = 0;
  private titleDraft: string | null = null;
  private titleDraftDocumentId: string | null = null;
  private titleError: DocumentTitleError | null = null;
  private referenceTrigger: ReferenceTrigger | null = null;
  private referenceSelection = 0;

  updated(): void {
    const library = this.outline.library;
    const document = this.outline.document;
    if (!library || !document) {
      return;
    }

    const items = new Map<string, OutlineNode>();
    const collect = (nodes: OutlineNode[]) => {
      for (const node of nodes) {
        items.set(node.id, node);
        collect(node.children);
      }
    };
    collect(document.items);
    const activeElement = (this.renderRoot as ShadowRoot).activeElement;

    this.renderRoot
      .querySelectorAll<HTMLElement>('.outline-input[data-item-id]')
      .forEach((editor) => {
        if (activeElement === editor) {
          return;
        }
        const item = items.get(editor.dataset.itemId ?? '');
        if (item) {
          renderInlineEditor(editor, item.content, (targetDocumentId) =>
            library.documents.find(
              (candidate) => candidate.id === targetDocumentId,
            )?.title,
          );
        }
      });
  }

  render() {
    return html`
      <main class="shell" @click=${this.handleOutsideClick}>
        <header class="hero">
          <p class="eyebrow">Your local workspace</p>
          <h1>Outline</h1>
          <p class="intro">
            Capture ideas, give them structure, and keep everything in this browser.
          </p>
          <div class="hero-controls">
            ${this.renderThemeControl()}
            <div
              class="transfer-control"
              role="group"
              aria-label="Import and export"
            >
              <button
                type="button"
                class="transfer-button"
                @click=${this.handleImportClick}
              >
                Import
              </button>
              <button
                type="button"
                class="transfer-button"
                @click=${this.handleExportClick}
              >
                Export
              </button>
            </div>
            <input
              class="import-input"
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              aria-hidden="true"
              tabindex="-1"
              @change=${this.handleImportFile}
            />
          </div>
        </header>

        <section class="workspace" aria-label="Outline workspace">
          <div class="workspace-layout">
            ${this.renderSidebar()}
            <div class="active-document">
              ${this.outline.loading ? nothing : this.renderDocumentHeader()}
              <div
                class="editor"
                aria-busy=${this.outline.loading ? 'true' : 'false'}
              >
                ${this.outline.loading
                  ? html`<p class="loading" role="status">Loading your outline…</p>`
                  : this.renderDocument()}
              </div>
            </div>
          </div>
          ${this.renderPersistenceStatus()}
        </section>

        <aside class="shortcuts" aria-labelledby="shortcuts-title">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <ul>
            <li><kbd>Enter</kbd><span>New item below</span></li>
            <li><kbd>Backspace</kbd><span>Delete an empty leaf</span></li>
            <li><kbd>Tab</kbd><span>Indent item</span></li>
            <li><kbd>Shift + Tab</kbd><span>Outdent item</span></li>
            <li><kbd>Shift + ↑</kbd><span>Move item up</span></li>
            <li><kbd>Shift + ↓</kbd><span>Move item down</span></li>
          </ul>
        </aside>

        <p class="privacy-note">No account. No server. Just your browser.</p>
      </main>
    `;
  }

  private renderThemeControl() {
    const mode = this.theme.mode;
    return html`
      <div class="theme-control" role="radiogroup" aria-label="Theme">
        <label class="theme-option">
          <input
            type="radio"
            name="theme"
            value="light"
            .checked=${mode === 'light'}
            @change=${() => this.theme.setMode('light')}
          />
          <span>Light</span>
        </label>
        <label class="theme-option">
          <input
            type="radio"
            name="theme"
            value="dark"
            .checked=${mode === 'dark'}
            @change=${() => this.theme.setMode('dark')}
          />
          <span>Dark</span>
        </label>
        <label class="theme-option">
          <input
            type="radio"
            name="theme"
            value="system"
            .checked=${mode === 'system'}
            @change=${() => this.theme.setMode('system')}
          />
          <span>System</span>
        </label>
      </div>
    `;
  }

  private renderSidebar() {
    const library = this.outline.library;
    if (this.outline.loading || !library) {
      return nothing;
    }
    return html`
      <nav class="document-sidebar" aria-label="Documents">
        <div class="sidebar-heading">
          <h2>Documents</h2>
          <button
            type="button"
            class="new-document"
            @click=${this.handleNewDocument}
          >
            New document
          </button>
        </div>
        <ol class="document-list">
          ${repeat(
            library.documents,
            (document) => document.id,
            (document) => html`
              <li>
                <button
                  type="button"
                  class="document-select"
                  data-document-id=${document.id}
                  aria-current=${document.id === library.activeDocumentId
                    ? 'page'
                    : nothing}
                  @click=${() => this.selectDocument(document.id)}
                >
                  ${document.title}
                </button>
              </li>
            `,
          )}
        </ol>
      </nav>
    `;
  }

  private renderDocumentHeader() {
    const document = this.outline.document;
    if (!document) {
      return nothing;
    }
    const draft =
      this.titleDraftDocumentId === document.id && this.titleDraft !== null
        ? this.titleDraft
        : document.title;
    const errorMessage =
      this.titleError === 'blank'
        ? 'Document title cannot be blank.'
        : this.titleError === 'duplicate'
          ? 'Document titles must be unique.'
          : nothing;
    return html`
      <header class="document-header">
        <label class="document-title-label" for="document-title">
          Document title
        </label>
        <input
          id="document-title"
          class="document-title"
          type="text"
          aria-label="Document title"
          aria-invalid=${this.titleError ? 'true' : 'false'}
          aria-describedby=${this.titleError ? 'title-error' : nothing}
          autocomplete="off"
          .value=${draft}
          @input=${(event: InputEvent) => this.handleTitleInput(event)}
          @keydown=${(event: KeyboardEvent) => this.handleTitleKeydown(event)}
          @blur=${(event: FocusEvent) => this.commitTitle(event)}
        />
        ${this.titleError
          ? html`<p class="title-error" id="title-error" role="alert">
              ${errorMessage}
            </p>`
          : nothing}
      </header>
    `;
  }

  private resetTitleDraft(): void {
    this.titleDraft = null;
    this.titleDraftDocumentId = null;
    this.titleError = null;
  }

  private handleNewDocument(): void {
    this.focusGeneration += 1;
    this.resetTitleDraft();
    this.closeReferencePicker();
    this.outline.createDocument();
  }

  private handleImportClick(): void {
    this.renderRoot.querySelector<HTMLInputElement>('.import-input')?.click();
  }

  private async handleImportFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const text = await file.text();
    this.focusGeneration += 1;
    this.resetTitleDraft();
    this.closeReferencePicker();
    this.outline.importDocument(file.name, text);
  }

  private handleExportClick(): void {
    const exported = this.outline.exportActiveDocument();
    if (!exported) {
      return;
    }
    const url = URL.createObjectURL(
      new Blob([exported.markdown], { type: 'text/markdown' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = exported.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private selectDocument(id: string): void {
    if (id === this.outline.library?.activeDocumentId) {
      return;
    }
    this.focusGeneration += 1;
    this.resetTitleDraft();
    this.closeReferencePicker();
    this.outline.selectDocument(id);
  }

  private handleTitleInput(event: InputEvent): void {
    const input = event.currentTarget as HTMLInputElement;
    this.titleDraft = input.value;
    this.titleDraftDocumentId = this.outline.library?.activeDocumentId ?? null;
    if (this.titleError) {
      this.titleError = null;
      this.requestUpdate();
    }
  }

  private handleTitleKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.commitTitle(event);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.resetTitleDraft();
      input.value = this.outline.document?.title ?? '';
      this.requestUpdate();
    }
  }

  private commitTitle(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const document = this.outline.document;
    if (!document) {
      return;
    }
    const draft =
      this.titleDraftDocumentId === document.id && this.titleDraft !== null
        ? this.titleDraft
        : input.value;
    const error = this.outline.renameDocument(document.id, draft);
    this.titleError = error;
    if (!error) {
      this.resetTitleDraft();
    } else {
      this.titleDraft = draft;
      this.titleDraftDocumentId = document.id;
    }
    this.requestUpdate();
  }

  private renderDocument() {
    const document = this.outline.document;
    if (!document || document.items.length === 0) {
      return html`<p class="empty">This outline is empty.</p>`;
    }
    return this.renderItems(document.items, 0);
  }

  private renderItems(items: OutlineNode[], depth: number): TemplateResult {
    return html`
      <ol class="outline-level">
        ${repeat(
          items,
          (item) => item.id,
          (item) => html`
            <li>
              <div class="item-row" style="--depth: ${depth}" data-depth=${depth}>
                <span class="bullet" aria-hidden="true"></span>
                <div class="item-editor">
                  <div
                    class="outline-input"
                    contenteditable="true"
                    role="textbox"
                    aria-label="Outline item"
                    aria-multiline="false"
                    aria-autocomplete="list"
                    aria-expanded=${this.isReferenceEditor(item.id)
                      ? 'true'
                      : 'false'}
                    aria-controls=${this.isReferenceEditor(item.id)
                      ? `reference-picker-${item.id}`
                      : nothing}
                    aria-activedescendant=${this.activeReferenceOptionId(item.id) ??
                    nothing}
                    spellcheck="false"
                    data-item-id=${item.id}
                    data-depth=${depth}
                    @input=${(event: InputEvent) => this.handleInput(event, item.id)}
                    @compositionstart=${this.handleCompositionStart}
                    @compositionend=${(event: CompositionEvent) =>
                      this.handleInput(event, item.id)}
                    @beforeinput=${this.handleBeforeInput}
                    @paste=${(event: ClipboardEvent) =>
                      this.handlePaste(event, item.id)}
                    @click=${(event: MouseEvent) =>
                      this.handleEditorClick(event, item.id)}
                    @focusout=${this.closeReferencePicker}
                    @keyup=${(event: KeyboardEvent) =>
                      this.handleEditorKeyup(event, item.id)}
                    @keydown=${(event: KeyboardEvent) =>
                      this.handleKeydown(event, item.id)}
                  ></div>
                  ${this.renderReferencePicker(item.id)}
                </div>
              </div>
              ${item.children.length > 0
                ? this.renderItems(item.children, depth + 1)
                : nothing}
            </li>
          `,
        )}
      </ol>
    `;
  }

  private isReferenceEditor(itemId: string): boolean {
    return (
      this.referenceTrigger?.itemId === itemId &&
      this.referenceTrigger.documentId === this.outline.library?.activeDocumentId
    );
  }

  private activeReferenceOptionId(itemId: string): string | undefined {
    if (!this.isReferenceEditor(itemId)) {
      return undefined;
    }
    const selected = this.referenceMatches()[this.referenceSelection];
    return selected
      ? `reference-option-${itemId}-${selected.id}`
      : undefined;
  }

  private referenceMatches() {
    const library = this.outline.library;
    if (!library || !this.referenceTrigger) {
      return [];
    }
    return matchReferenceTargets(
      library.documents,
      library.activeDocumentId,
      this.referenceTrigger.query,
    );
  }

  private renderReferencePicker(itemId: string) {
    if (!this.isReferenceEditor(itemId)) {
      return nothing;
    }
    const matches = this.referenceMatches();
    if (this.referenceSelection >= matches.length) {
      this.referenceSelection = Math.max(0, matches.length - 1);
    }
    return html`
      <div
        class="reference-picker"
        id="reference-picker-${itemId}"
        data-document-picker
      >
        ${matches.length > 0
          ? html`
              <ul class="reference-options" role="listbox" aria-label="Document references">
                ${matches.map(
                  (document, index) => html`
                    <li>
                      <button
                        type="button"
                        class="reference-option"
                        role="option"
                        id="reference-option-${itemId}-${document.id}"
                        aria-selected=${index === this.referenceSelection
                          ? 'true'
                          : 'false'}
                        data-reference-target=${document.id}
                        @mousedown=${(event: MouseEvent) => event.preventDefault()}
                        @mouseenter=${() => {
                          this.referenceSelection = index;
                          this.requestUpdate();
                        }}
                        @click=${() => this.chooseReference(document.id)}
                      >
                        ${document.title}
                      </button>
                    </li>
                  `,
                )}
              </ul>
            `
          : html`<p class="reference-empty">No matching documents</p>`}
      </div>
    `;
  }

  private closeReferencePicker(): void {
    if (this.referenceTrigger) {
      this.referenceTrigger = null;
      this.referenceSelection = 0;
      this.requestUpdate();
    }
  }

  private updateReferenceTrigger(editor: HTMLElement, itemId: string): void {
    const documentId = this.outline.library?.activeDocumentId;
    if (!documentId) {
      this.closeReferencePicker();
      return;
    }
    this.referenceTrigger = findReferenceTrigger(
      serializeInlineEditor(editor),
      getInlineCaret(editor),
      documentId,
      itemId,
    );
    this.referenceSelection = 0;
    this.requestUpdate();
  }

  private chooseReference(targetDocumentId: string): void {
    const trigger = this.referenceTrigger;
    const library = this.outline.library;
    if (
      !trigger ||
      !library ||
      trigger.documentId !== library.activeDocumentId ||
      targetDocumentId === library.activeDocumentId
    ) {
      return;
    }
    const editor = this.renderRoot.querySelector<HTMLElement>(
      `.outline-input[data-item-id="${CSS.escape(trigger.itemId)}"]`,
    );
    if (!editor) {
      this.closeReferencePicker();
      return;
    }

    const insertion = insertDocumentReference(
      serializeInlineEditor(editor),
      trigger,
      targetDocumentId,
    );
    this.referenceTrigger = null;
    this.referenceSelection = 0;
    this.outline.updateContent(trigger.itemId, insertion.content);
    renderInlineEditor(editor, insertion.content, (targetId) =>
      library.documents.find((document) => document.id === targetId)?.title,
    );
    editor.focus();
    setInlineCaret(editor, insertion.caret);
    this.requestUpdate();
  }

  private handleCompositionStart(): void {
    this.closeReferencePicker();
  }

  private handleEditorKeyup(event: KeyboardEvent, itemId: string): void {
    if (
      event.isComposing ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'Enter' ||
      event.key === 'Escape'
    ) {
      return;
    }
    this.updateReferenceTrigger(event.currentTarget as HTMLElement, itemId);
  }

  private handleOutsideClick(event: MouseEvent): void {
    if (
      this.referenceTrigger &&
      event.target instanceof HTMLElement &&
      !event.target.closest('.item-editor')
    ) {
      this.closeReferencePicker();
    }
  }

  private handleInput(event: Event, id: string): void {
    if ((event as InputEvent).isComposing) {
      this.closeReferencePicker();
      return;
    }
    const editor = event.currentTarget as HTMLElement;
    this.serializeEditor(editor, id);
    if (event.type === 'compositionend') {
      this.closeReferencePicker();
    } else {
      this.updateReferenceTrigger(editor, id);
    }
  }

  private serializeEditor(editor: HTMLElement, id: string): void {
    const content = serializeInlineEditor(editor);
    if (/[\r\n]/.test(editor.textContent ?? '')) {
      const caret = getInlineCaret(editor);
      renderInlineEditor(editor, content, (targetDocumentId) =>
        this.outline.library?.documents.find(
          (document) => document.id === targetDocumentId,
        )?.title,
      );
      setInlineCaret(editor, caret);
    }
    this.outline.updateContent(id, content);
  }

  private handleBeforeInput(event: InputEvent): void {
    if (
      event.inputType === 'insertParagraph' ||
      event.inputType === 'insertLineBreak'
    ) {
      event.preventDefault();
    }
  }

  private handlePaste(event: ClipboardEvent, id: string): void {
    event.preventDefault();
    const editor = event.currentTarget as HTMLElement;
    insertPlainTextAtCaret(
      editor,
      event.clipboardData?.getData('text/plain') ?? '',
    );
    this.serializeEditor(editor, id);
  }

  private referenceFromEvent(event: Event): HTMLElement | null {
    return event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>('[data-target-document-id]')
      : null;
  }

  private activateReference(reference: HTMLElement): void {
    const targetDocumentId = reference.dataset.targetDocumentId;
    if (targetDocumentId) {
      this.selectDocument(targetDocumentId);
    }
  }

  private handleEditorClick(event: MouseEvent, itemId: string): void {
    const reference = this.referenceFromEvent(event);
    if (reference) {
      event.preventDefault();
      event.stopPropagation();
      this.activateReference(reference);
      return;
    }
    this.updateReferenceTrigger(event.currentTarget as HTMLElement, itemId);
  }

  private handleKeydown(event: KeyboardEvent, id: string): void {
    const reference = this.referenceFromEvent(event);
    if (reference) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        this.activateReference(reference);
      }
      return;
    }
    if (event.isComposing) {
      return;
    }
    if (
      this.isReferenceEditor(id) &&
      (event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'Enter' ||
        event.key === 'Escape')
    ) {
      event.preventDefault();
      event.stopPropagation();
      const matches = this.referenceMatches();
      if (event.key === 'Escape') {
        this.closeReferencePicker();
      } else if (event.key === 'Enter') {
        const selected = matches[this.referenceSelection];
        if (selected) {
          this.chooseReference(selected.id);
        } else {
          this.closeReferencePicker();
        }
      } else if (matches.length > 0) {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        this.referenceSelection =
          (this.referenceSelection + direction + matches.length) % matches.length;
        this.requestUpdate();
      }
      return;
    }

    if (event.key === 'Enter') {
      this.completeStructuralEdit(event, this.outline.insertAfter(id));
    } else if (event.key === 'Backspace') {
      this.completeStructuralEdit(event, this.outline.deleteLeaf(id));
    } else if (
      event.key === 'Tab' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      const result = event.shiftKey
        ? this.outline.outdent(id)
        : this.outline.indent(id);
      if (result?.changed) {
        this.completeStructuralEdit(event, result);
      } else if (result) {
        event.preventDefault();
      }
    } else if (
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      this.completeStructuralEdit(
        event,
        this.outline.reorder(id, event.key === 'ArrowUp' ? 'up' : 'down'),
      );
    }
  }

  private completeStructuralEdit(
    event: KeyboardEvent,
    result: EditResult | null,
  ): void {
    if (result?.changed) {
      event.preventDefault();
      const editor = event.currentTarget as HTMLElement;
      const sourceId = editor.dataset.itemId;
      const caret =
        result.focusId === sourceId
          ? getInlineCaret(editor)
          : event.key === 'Backspace'
            ? Number.MAX_SAFE_INTEGER
            : 0;
      const documentId = this.outline.library?.activeDocumentId;
      const generation = ++this.focusGeneration;
      void this.focusAfterUpdate(result, documentId, generation, caret);
    }
  }

  private async focusAfterUpdate(
    result: EditResult,
    documentId: string | undefined,
    generation: number,
    caret: number,
  ): Promise<void> {
    if (!result.focusId) {
      return;
    }
    await this.updateComplete;
    if (
      generation !== this.focusGeneration ||
      !documentId ||
      documentId !== this.outline.library?.activeDocumentId
    ) {
      return;
    }
    const editor = this.renderRoot.querySelector<HTMLElement>(
      `.outline-input[data-item-id="${CSS.escape(result.focusId)}"]`,
    );
    editor?.focus();
    if (editor) {
      setInlineCaret(editor, caret);
    }
  }

  private renderPersistenceStatus() {
    if (this.outline.loading) {
      return html`<p class="persistence-status" role="status">
        Restoring locally saved changes…
      </p>`;
    }

    const warning =
      this.outline.persistenceStatus === 'unavailable' ||
      this.outline.persistenceStatus === 'error';
    const messages = {
      loading: 'Restoring locally saved changes…',
      ready: 'Changes save automatically in this browser.',
      saving: 'Saving changes…',
      saved: 'All changes saved in this browser.',
      unavailable: 'Browser storage is unavailable. Changes may not persist.',
      error: 'Changes could not be saved. Changes may not persist.',
    };

    return html`
      <p
        class="persistence-status ${warning ? 'warning' : ''}"
        role=${warning ? 'alert' : 'status'}
      >
        ${messages[this.outline.persistenceStatus]}
      </p>
    `;
  }
}
