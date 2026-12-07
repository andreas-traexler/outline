import {
  migrateLegacyDocument,
  validateLegacyDocument,
  validateLibrary,
  type DocumentLibrary,
} from '../model/document';

export const DATABASE_NAME = 'outline-editor';
export const DATABASE_VERSION = 1;
export const STORE_NAME = 'workspace';
export const WORKSPACE_KEY = 'outline';
export const LIBRARY_KEY = 'library';

export interface LibraryLoadResult {
  library: DocumentLibrary;
  migrationRequired: boolean;
}

export interface OutlineStorage {
  load(): Promise<LibraryLoadResult | null>;
  save(library: DocumentLibrary): Promise<void>;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open IndexedDB'));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed'));
  });
}

export function createIndexedDbAdapter(
  factory: IDBFactory = globalThis.indexedDB,
): OutlineStorage {
  return {
    async load() {
      const database = await openDatabase(factory);
      try {
        const transaction = database.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const storedLibrary = await requestResult(store.get(LIBRARY_KEY));
        if (storedLibrary !== undefined) {
          return {
            library: validateLibrary(storedLibrary),
            migrationRequired: false,
          };
        }

        const storedLegacy = await requestResult(store.get(WORKSPACE_KEY));
        if (storedLegacy === undefined) {
          return null;
        }
        const legacy = validateLegacyDocument(storedLegacy);
        return {
          library: migrateLegacyDocument(legacy),
          migrationRequired: true,
        };
      } finally {
        database.close();
      }
    },

    async save(library) {
      const snapshot = validateLibrary(library);
      const database = await openDatabase(factory);
      try {
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).put(snapshot, LIBRARY_KEY);
        await transactionComplete(transaction);
      } finally {
        database.close();
      }
    },
  };
}
