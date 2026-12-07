import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { OutlineNode } from './model/document';
import type { EditResult } from './model/operations';
import { OutlineController } from './state/outline-controller';

@customElement('outline-app')
export class OutlineApp extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: #17231d;
    }

    * {
      box-sizing: border-box;
    }

    .shell {
      width: min(100%, 58rem);
      margin: 0 auto;
      padding: clamp(1.25rem, 4vw, 3.5rem) clamp(1rem, 4vw, 2.5rem);
    }

    header {
      margin-bottom: 1.75rem;
    }

    .eyebrow {
      margin: 0 0 0.5rem;
      color: #52705f;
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
      color: #5b6a61;
      line-height: 1.6;
    }

    .workspace {
      overflow: hidden;
      border: 1px solid #dce4de;
      border-radius: 1rem;
      background: #ffffff;
      box-shadow: 0 1.25rem 3.5rem rgb(28 53 38 / 7%);
    }

    .editor {
      min-height: 14rem;
      padding: clamp(1rem, 3vw, 1.75rem);
    }

    .loading,
    .empty {
      margin: 1rem 0;
      color: #68776e;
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
      border: 1.5px solid #6d8c78;
      border-radius: 50%;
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

    .outline-input:hover {
      background: #f7faf8;
    }

    .outline-input:focus {
      border-color: #8cab96;
      background: #f5faf7;
      box-shadow: 0 0 0 3px rgb(102 143 116 / 12%);
    }

    .persistence-status {
      margin: 0;
      padding: 0.8rem 1.75rem;
      border-top: 1px solid #edf1ee;
      background: #fafcfa;
      color: #68776e;
      font-size: 0.82rem;
    }

    .persistence-status.warning {
      background: #fff6e5;
      color: #85510b;
    }

    .shortcuts {
      margin-top: 1.5rem;
      padding: 1.25rem 1.4rem;
      border: 1px solid #dce4de;
      border-radius: 0.85rem;
      background: rgb(255 255 255 / 55%);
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
      color: #5b6a61;
      font-size: 0.8rem;
      line-height: 1.5;
    }

    kbd {
      flex: 0 0 auto;
      padding: 0.12rem 0.35rem;
      border: 1px solid #ccd8cf;
      border-bottom-width: 2px;
      border-radius: 0.3rem;
      background: #ffffff;
      color: #31483a;
      font-family: inherit;
      font-size: 0.72rem;
      white-space: nowrap;
    }

    .privacy-note {
      margin: 1.25rem 0 0;
      color: #728078;
      font-size: 0.75rem;
      text-align: center;
    }

    @media (max-width: 38rem) {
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

  render() {
    return html`
      <main class="shell">
        <header>
          <p class="eyebrow">Your local workspace</p>
          <h1>Outline</h1>
          <p class="intro">
            Capture ideas, give them structure, and keep everything in this browser.
          </p>
        </header>

        <section class="workspace" aria-label="Outline workspace">
          <div class="editor" aria-busy=${this.outline.loading ? 'true' : 'false'}>
            ${this.outline.loading
              ? html`<p class="loading" role="status">Loading your outline…</p>`
              : this.renderDocument()}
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
                <input
                  class="outline-input"
                  type="text"
                  .value=${item.text}
                  data-item-id=${item.id}
                  data-depth=${depth}
                  aria-label="Outline item"
                  autocomplete="off"
                  @input=${(event: InputEvent) => this.handleInput(event, item.id)}
                  @keydown=${(event: KeyboardEvent) =>
                    this.handleKeydown(event, item.id)}
                />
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

  private handleInput(event: InputEvent, id: string): void {
    const input = event.currentTarget as HTMLInputElement;
    this.outline.updateText(id, input.value);
  }

  private handleKeydown(event: KeyboardEvent, id: string): void {
    if (event.isComposing) {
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
      void this.focusAfterUpdate(result);
    }
  }

  private async focusAfterUpdate(result: EditResult): Promise<void> {
    if (!result.focusId) {
      return;
    }
    await this.updateComplete;
    this.renderRoot
      .querySelector<HTMLInputElement>(
        `input[data-item-id="${CSS.escape(result.focusId)}"]`,
      )
      ?.focus();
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
