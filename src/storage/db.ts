import { STORAGE_NAMESPACE } from '../channel';

const DB_NAME = STORAGE_NAMESPACE;
/** Version 2 added the studio store. */
const DB_VERSION = 2;

export const STORES = {
  /** Lightweight per-project info for the gallery. */
  meta: 'meta',
  /** Puzzle geometry, settings and the original photo. Written once. */
  data: 'data',
  /** Fill state, rewritten on every change. */
  progress: 'progress',
  /** Small progress image for the gallery. */
  thumbs: 'thumbs',
  /** Coins and showcase decorations; one wallet record, not tied to a project. */
  studio: 'studio',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

const KEY_PATH = 'id';

let dbPromise: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const store of Object.values(STORES)) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: KEY_PATH });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

export async function dbGet<T>(store: StoreName, id: string): Promise<T | undefined> {
  const db = await openDb();
  return requestToPromise(db.transaction(store).objectStore(store).get(id)) as Promise<T | undefined>;
}

export async function dbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return requestToPromise(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

export async function dbPut(store: StoreName, value: { id: string }): Promise<void> {
  const db = await openDb();
  await requestToPromise(db.transaction(store, 'readwrite').objectStore(store).put(value));
}

/** Writes several records atomically across stores. */
export async function dbPutMany(entries: { store: StoreName; value: { id: string } }[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([...new Set(entries.map((entry) => entry.store))], 'readwrite');
  for (const { store, value } of entries) tx.objectStore(store).put(value);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function dbDeleteEverywhere(id: string): Promise<void> {
  const db = await openDb();
  const stores = Object.values(STORES);
  const tx = db.transaction(stores, 'readwrite');
  for (const store of stores) tx.objectStore(store).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
