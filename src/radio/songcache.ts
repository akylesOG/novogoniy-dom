/**
 * Cache of rendered built-in songs (WAV Blobs) — its own IndexedDB database 'cozy-ny-radio-songs', separate from
 * the player's own songs, so it can be cleared or trimmed without ever touching those.
 *
 *   'wav'  {key: '<song id>@<version>', id, version, blob, size, usedAt}
 *
 * The version changes whenever a song's note data or the renderer changes → old renders are simply never asked
 * for again and are dropped (same id, other version) when the new one is stored. Total size is capped (LRU).
 */

const DB_NAME = 'cozy-ny-radio-songs';
const STORE = 'wav';
/** Cap on all cached renders together (~16 songs at 16 kHz). */
export const CACHE_CAP = 80 * 1024 * 1024;

interface Entry { key: string; id: string; version: string; blob: Blob; size: number; usedAt: number }

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no IndexedDB'));
  if (!dbp) {
    dbp = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbp = null; };
        db.onclose = () => { dbp = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    let result: T;
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? req?.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));
  }));
}

const keyOf = (id: string, version: string) => `${id}@${version}`;

/** The cached render of this song version, or null. Marks it as recently used. */
export async function getSong(id: string, version: string): Promise<Blob | null> {
  try {
    const e = await run<Entry | undefined>('readonly', (s) => s.get(keyOf(id, version)) as IDBRequest<Entry | undefined>);
    if (!e?.blob) return null;
    void run('readwrite', (s) => { s.put({ ...e, usedAt: Date.now() }); }).catch(() => {});
    return e.blob;
  } catch {
    return null;
  }
}

/** Store a render; drops older versions of the song and the least recently used songs above the cap. */
export async function putSong(id: string, version: string, blob: Blob): Promise<void> {
  const key = keyOf(id, version);
  try {
    const all = (await run<Entry[]>('readonly', (s) => s.getAll() as IDBRequest<Entry[]>)) ?? [];
    const keep = all.filter((e) => e.key !== key && e.id !== id).sort((a, b) => b.usedAt - a.usedAt);
    const drop = all.filter((e) => e.key !== key && e.id === id).map((e) => e.key);
    let total = blob.size;
    for (const e of keep) { if (total + e.size > CACHE_CAP) drop.push(e.key); else total += e.size; }
    await run('readwrite', (s) => {
      for (const k of drop) s.delete(k);
      s.put({ key, id, version, blob, size: blob.size, usedAt: Date.now() } satisfies Entry);
    });
  } catch (e) {
    // full / private mode: the song still plays from memory, it just renders again next launch
    console.warn('[radio] could not cache song', id, e);
  }
}

/** For tests / debugging: what is cached. */
export async function cachedSongs(): Promise<{ id: string; version: string; size: number; usedAt: number }[]> {
  try {
    const all = (await run<Entry[]>('readonly', (s) => s.getAll() as IDBRequest<Entry[]>)) ?? [];
    return all.map(({ id, version, size, usedAt }) => ({ id, version, size, usedAt }));
  } catch {
    return [];
  }
}
