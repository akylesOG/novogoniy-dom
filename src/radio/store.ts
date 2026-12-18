import { audioType, parseSongName } from './names';

/**
 * Song storage: IndexedDB on the phone only (DB 'cozy-ny-radio'). Songs never touch the repo, the site or the
 * service-worker cache — the player picks them from the Files app and they are kept here.
 *
 *   'tracks'  {id, title, artist?, name, type, size, addedAt, order}   small metadata records
 *   'audio'   {id, blob}                                               the song bytes, written once
 *
 * Two stores so reordering rewrites only the tiny metadata records, never megabytes of audio. Reading the blobs
 * back is cheap: browsers hand out file-backed Blob handles, the bytes are only read while the <audio> element plays.
 */

export interface Track {
  id: string;
  title: string;
  artist?: string;
  /** Original file name (duplicate check: same name + size). */
  name: string;
  blob: Blob;
  type: string;
  size: number;
  addedAt: number;
  order: number;
}

export interface AddResult {
  added: Track[];
  duplicates: number;
  notAudio: number;
  failed: number;
  /** The phone ran out of space (the rest of the files were not tried). */
  quota: boolean;
}

const DB_NAME = 'cozy-ny-radio';
const STORE = 'tracks';
const AUDIO = 'audio';

let dbp: Promise<IDBDatabase> | null = null;

export function idbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        // another tab upgraded / the browser closed it: reopen next time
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

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore, a: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction([STORE, AUDIO], mode);
    const req = fn(t.objectStore(STORE), t.objectStore(AUDIO));
    let result: T;
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? req?.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));
  }));
}

export async function listTracks(): Promise<Track[]> {
  if (!idbAvailable()) return [];
  let blobs: { id: string; blob: Blob }[] = [];
  const meta = (await tx<Omit<Track, 'blob'>[]>('readonly', (s, a) => {
    const r = a.getAll() as IDBRequest<{ id: string; blob: Blob }[]>;
    r.onsuccess = () => { blobs = r.result ?? []; };
    return s.getAll() as IDBRequest<Omit<Track, 'blob'>[]>;
  })) ?? [];
  const byId = new Map(blobs.map((b) => [b.id, b.blob]));
  return meta
    .filter((t) => t && byId.get(t.id))
    .map((t) => ({ ...t, blob: byId.get(t.id)! }))
    .sort((a, b) => a.order - b.order || a.addedAt - b.addedAt);
}

export function isQuotaError(e: unknown): boolean {
  const n = (e as { name?: string } | null)?.name ?? '';
  const msg = String((e as { message?: string } | null)?.message ?? e);
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota|space|disk/i.test(msg);
}

let persistAsked = false;
/** Ask the browser not to evict our storage (Safari may otherwise clear it after weeks without use). Once per launch. */
export async function askPersist(): Promise<boolean> {
  if (persistAsked || typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  persistAsked = true;
  try {
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Store picked files one by one (each in its own transaction, so a quota error keeps what already fit).
 * Skips non-audio files and duplicates (same file name + size as a stored song).
 */
export async function addFiles(files: File[], existing: Track[], onProgress?: (done: number, total: number) => void): Promise<AddResult> {
  const res: AddResult = { added: [], duplicates: 0, notAudio: 0, failed: 0, quota: false };
  const seen = new Set(existing.map((t) => `${t.name}|${t.size}`));
  let order = existing.reduce((m, t) => Math.max(m, t.order), -1) + 1;
  if (existing.length === 0 && files.length) void askPersist();
  for (let i = 0; i < files.length; i++) {
    onProgress?.(i, files.length);
    const f = files[i];
    const type = audioType(f.name, f.type);
    if (!type) { res.notAudio++; continue; }
    const key = `${f.name}|${f.size}`;
    if (seen.has(key)) { res.duplicates++; continue; }
    try {
      // Copy into a plain Blob: older iOS WebKit can't keep a File from <input> inside IndexedDB.
      const blob = new Blob([await f.arrayBuffer()], { type });
      const { title, artist } = parseSongName(f.name);
      const t: Track = { id: newId(), title, artist, name: f.name, blob, type, size: f.size, addedAt: Date.now(), order: order++ };
      const { blob: _b, ...meta } = t;
      await tx('readwrite', (s, a) => { a.put({ id: t.id, blob }); s.put(meta); });
      seen.add(key);
      res.added.push(t);
    } catch (e) {
      if (isQuotaError(e)) { res.quota = true; break; }
      console.warn('[radio] could not store', f.name, e);
      res.failed++;
    }
  }
  onProgress?.(files.length, files.length);
  return res;
}

export async function removeTrack(id: string): Promise<void> {
  await tx('readwrite', (s, a) => { s.delete(id); a.delete(id); });
}

/** Rewrite `order` (metadata only) so it matches the array order. */
export async function saveOrder(tracks: Track[]): Promise<void> {
  await tx('readwrite', (s) => {
    tracks.forEach((t, i) => { t.order = i; const { blob: _b, ...meta } = t; s.put(meta); });
  });
}
