import { describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import {
  textContent,
  type DocumentLibrary,
} from '../../src/model/document';
import type { OutlineStorage } from '../../src/storage/indexed-db';
import {
  exportFilenameForTitle,
  serializeDocumentToMarkdown,
} from '../../src/model/markdown';
import { OutlineController } from '../../src/state/outline-controller';

function createHost(): ReactiveControllerHost {
  return {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

function libraryFixture(): DocumentLibrary {
  return {
    version: 2,
    documents: [
      {
        id: 'one',
        title: 'Untitled document',
        items: [{ id: 'one-item', content: textContent('One'), children: [] }],
      },
      {
        id: 'two',
        title: 'Untitled document 2',
        items: [{ id: 'two-item', content: textContent('Two'), children: [] }],
      },
    ],
    activeDocumentId: 'one',
  };
}

async function createController(initial = libraryFixture()) {
  const storage: OutlineStorage = {
    load: vi.fn(async () => ({ library: initial, migrationRequired: false })),
    save: vi.fn(async () => {}),
  };
  const controller = new OutlineController(createHost(), storage);
  await controller.initialize();
  return { controller, storage };
}

describe('outline controller document library', () => {
  it('creates a uniquely titled document after existing documents and selects it', async () => {
    const { controller, storage } = await createController();
    const originalLibrary = controller.library!;
    const originalDocuments = [...originalLibrary.documents];

    const created = controller.createDocument()!;
    await controller.whenIdle();

    expect(created.title).toBe('Untitled document 3');
    expect(created.items).toHaveLength(1);
    expect(created.items[0].content).toEqual(textContent(''));
    expect(controller.library).toEqual({
      version: 2,
      documents: [...originalDocuments, created],
      activeDocumentId: created.id,
    });
    expect(controller.library).not.toBe(originalLibrary);
    expect(controller.library?.documents[0]).toBe(originalDocuments[0]);
    expect(controller.library?.documents[1]).toBe(originalDocuments[1]);
    expect(vi.mocked(storage.save).mock.calls.at(-1)?.[0].activeDocumentId).toBe(
      created.id,
    );
  });

  it('switches only the active selection and rejects missing or current IDs', async () => {
    const { controller } = await createController();
    const documents = controller.library?.documents;

    expect(controller.selectDocument('two')).toBe(true);
    await controller.whenIdle();

    expect(controller.library?.documents).toBe(documents);
    expect(controller.document?.id).toBe('two');
    expect(controller.document?.items[0].content).toEqual(textContent('Two'));
    expect(controller.selectDocument('two')).toBe(false);
    expect(controller.selectDocument('missing')).toBe(false);
  });

  it('trims valid renames without changing position, identity, or items', async () => {
    const { controller } = await createController();
    const document = controller.document!;
    const originalLibrary = controller.library!;

    expect(controller.renameActiveDocument('  Project Ω / notes  ')).toBeNull();
    await controller.whenIdle();

    expect(controller.library).toEqual({
      ...originalLibrary,
      documents: [
        { ...document, title: 'Project Ω / notes' },
        originalLibrary.documents[1],
      ],
    });
    expect(controller.document?.id).toBe('one');
    expect(controller.document?.items).toBe(document.items);
  });

  it('rejects blank and normalized duplicate titles without changing or saving state', async () => {
    const { controller, storage } = await createController();
    const original = controller.library;

    expect(controller.renameActiveDocument(' \t ')).toBe('blank');
    expect(controller.renameActiveDocument(' untitled DOCUMENT 2 ')).toBe(
      'duplicate',
    );
    expect(controller.library).toBe(original);
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('allows a document to change its own capitalization', async () => {
    const { controller } = await createController();

    expect(controller.renameDocument('one', 'UNTITLED DOCUMENT')).toBeNull();
    expect(controller.document?.title).toBe('UNTITLED DOCUMENT');
  });

  it('keeps edits and structural operations scoped to the active document', async () => {
    const { controller } = await createController();
    const second = controller.library?.documents[1];

    controller.updateText('one-item', 'One edited');
    const firstEdit = controller.library?.documents[0];
    controller.selectDocument('two');
    const insertion = controller.insertAfter('two-item');
    await controller.whenIdle();

    expect(controller.library?.documents[0]).toBe(firstEdit);
    expect(controller.library?.documents[0].items[0].content).toEqual(
      textContent('One edited'),
    );
    expect(controller.library?.documents[1].items.map((item) => item.id)).toEqual([
      'two-item',
      insertion?.focusId,
    ]);
    expect(controller.library?.documents[1].items[0]).toBe(second?.items[0]);
  });

  it('preserves a document with zero items across selection changes', async () => {
    const { controller } = await createController();

    controller.updateText('one-item', '');
    controller.deleteLeaf('one-item');
    expect(controller.document?.items).toEqual([]);
    controller.selectDocument('two');
    controller.selectDocument('one');

    expect(controller.document?.id).toBe('one');
    expect(controller.document?.items).toEqual([]);
  });
});

describe('outline controller markdown import and export', () => {
  it('imports a file as a new active document appended after existing documents', async () => {
    const { controller, storage } = await createController();
    const originalLibrary = controller.library!;
    const existingDocuments = [...originalLibrary.documents];

    const imported = controller.importDocument(
      'Roadmap.md',
      '- First\n  - Nested\n- See @untitled document',
    );
    await controller.whenIdle();

    expect(imported?.title).toBe('Roadmap');
    expect(imported?.items).toHaveLength(2);
    expect(imported?.items[0].children).toHaveLength(1);
    expect(imported?.items[1].content).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'reference', targetDocumentId: 'one' },
    ]);
    expect(controller.library).toEqual({
      ...originalLibrary,
      documents: [...existingDocuments, imported],
      activeDocumentId: imported?.id,
    });
    expect(controller.library?.documents[0]).toBe(existingDocuments[0]);
    expect(controller.library?.documents[1]).toBe(existingDocuments[1]);
    expect(controller.document?.id).toBe(imported?.id);
    expect(vi.mocked(storage.save).mock.calls.at(-1)?.[0].activeDocumentId).toBe(
      imported?.id,
    );
  });

  it('derives colliding and unusable imported titles through the existing rules', async () => {
    const { controller } = await createController();

    const colliding = controller.importDocument(
      'untitled DOCUMENT.md',
      '- collision',
    );
    const blank = controller.importDocument('.md', '- blank name');

    expect(colliding?.title).toBe('untitled DOCUMENT 3');
    expect(blank?.title).toBe('Untitled document 4');
  });

  it('imports a file with nothing importable as an empty active document', async () => {
    const { controller } = await createController();

    const imported = controller.importDocument('Empty.md', '');

    expect(imported?.title).toBe('Empty');
    expect(imported?.items).toHaveLength(1);
    expect(imported?.items[0].content).toEqual(textContent(''));
    expect(controller.document?.id).toBe(imported?.id);
  });

  it('exports the active document as markdown plus filename without touching the library', async () => {
    const { controller, storage } = await createController();
    controller.updateText('one-item', 'Edited');
    await controller.whenIdle();
    const updatedLibrary = controller.library;
    const savesBefore = vi.mocked(storage.save).mock.calls.length;

    const exported = controller.exportActiveDocument();

    expect(exported).toEqual({
      filename: exportFilenameForTitle('Untitled document'),
      markdown: serializeDocumentToMarkdown(
        controller.document!,
        updatedLibrary!.documents,
      ),
    });
    expect(exported?.markdown).toBe('- Edited');
    expect(exported?.filename).toBe('Untitled document.md');
    expect(controller.library).toBe(updatedLibrary);
    expect(vi.mocked(storage.save).mock.calls.length).toBe(savesBefore);
  });
});
