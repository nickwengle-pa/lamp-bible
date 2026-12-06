/**
 * Keeps an in-progress sermon recording (and the typed draft) in IndexedDB on
 * this device, so a crash, refresh, closed tab or phone lock does not lose a
 * whole service. Everything here is best effort: if IndexedDB is missing or
 * full, recording still works in memory exactly as before.
 *
 * Records are scoped by user id so a second person signing in on the same
 * device never sees someone else's draft, and old sessions expire after a week.
 */

const DB_NAME = "lamp-recordings";
const DB_VERSION = 1;
const SESSIONS = "sessions";
const CHUNKS = "chunks";
const DRAFTS = "drafts";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface RecordingSessionMeta {
  id: string;
  userId: string;
  mimeType: string;
  startedAt: string;
  updatedAt: string;
  seconds: number;
}

export interface RecoveredRecording extends RecordingSessionMeta {
  blob: Blob;
}

export interface SermonDraftFields {
  title: string;
  speaker: string;
  church: string;
  series: string;
  rawNotes: string;
  /** Formatted version of rawNotes (safe HTML). Absent in drafts saved before formatting existed. */
  rawNotesHtml?: string;
  liveTranscript: string;
}

interface DraftRecord extends SermonDraftFields {
  userId: string;
  updatedAt: string;
}

interface ChunkRecord {
  sessionId: string;
  seq: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SESSIONS)) {
          const sessions = db.createObjectStore(SESSIONS, { keyPath: "id" });
          sessions.createIndex("userId", "userId", { unique: false });
        }
        if (!db.objectStoreNames.contains(CHUNKS)) {
          const chunks = db.createObjectStore(CHUNKS, {
            keyPath: ["sessionId", "seq"],
          });
          chunks.createIndex("sessionId", "sessionId", { unique: false });
        }
        if (!db.objectStoreNames.contains(DRAFTS)) {
          db.createObjectStore(DRAFTS, { keyPath: "userId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  // If opening failed, allow a later retry.
  dbPromise.then((db) => {
    if (!db) dbPromise = null;
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<boolean> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

function requestValue<T>(req: IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(undefined);
  });
}

export async function startRecordingSession(
  userId: string,
  mimeType: string
): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  const now = new Date().toISOString();
  const meta: RecordingSessionMeta = {
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    userId,
    mimeType: mimeType || "audio/webm",
    startedAt: now,
    updatedAt: now,
    seconds: 0,
  };
  try {
    const tx = db.transaction(SESSIONS, "readwrite");
    tx.objectStore(SESSIONS).put(meta);
    return (await done(tx)) ? meta.id : null;
  } catch {
    return null;
  }
}

export async function appendRecordingChunk(
  sessionId: string,
  seq: number,
  blob: Blob,
  seconds: number
): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction([SESSIONS, CHUNKS], "readwrite");
    const chunk: ChunkRecord = { sessionId, seq, blob };
    tx.objectStore(CHUNKS).put(chunk);
    const sessions = tx.objectStore(SESSIONS);
    const meta = await requestValue(
      sessions.get(sessionId) as IDBRequest<RecordingSessionMeta | undefined>
    );
    if (meta) {
      sessions.put({ ...meta, seconds, updatedAt: new Date().toISOString() });
    }
    return await done(tx);
  } catch {
    return false;
  }
}

export async function updateRecordingSeconds(
  sessionId: string,
  seconds: number
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(SESSIONS, "readwrite");
    const store = tx.objectStore(SESSIONS);
    const meta = await requestValue(
      store.get(sessionId) as IDBRequest<RecordingSessionMeta | undefined>
    );
    if (meta) store.put({ ...meta, seconds, updatedAt: new Date().toISOString() });
    await done(tx);
  } catch {
    // best effort
  }
}

async function readChunks(db: IDBDatabase, sessionId: string): Promise<ChunkRecord[]> {
  const tx = db.transaction(CHUNKS, "readonly");
  const index = tx.objectStore(CHUNKS).index("sessionId");
  const rows =
    (await requestValue(index.getAll(sessionId) as IDBRequest<ChunkRecord[]>)) || [];
  return rows.sort((a, b) => a.seq - b.seq);
}

/** The newest saved recording for this user that has audio, if any. */
export async function loadPendingRecording(
  userId: string
): Promise<RecoveredRecording | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    await pruneOldSessions(db);
    const tx = db.transaction(SESSIONS, "readonly");
    const index = tx.objectStore(SESSIONS).index("userId");
    const sessions =
      (await requestValue(
        index.getAll(userId) as IDBRequest<RecordingSessionMeta[]>
      )) || [];
    sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    for (const meta of sessions) {
      const chunks = await readChunks(db, meta.id);
      if (chunks.length === 0) {
        await deleteRecordingSession(meta.id);
        continue;
      }
      const blob = new Blob(
        chunks.map((c) => c.blob),
        { type: meta.mimeType || "audio/webm" }
      );
      return { ...meta, blob };
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteRecordingSession(sessionId: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const chunks = await readChunks(db, sessionId);
    const tx = db.transaction([SESSIONS, CHUNKS], "readwrite");
    const chunkStore = tx.objectStore(CHUNKS);
    for (const c of chunks) chunkStore.delete([c.sessionId, c.seq]);
    tx.objectStore(SESSIONS).delete(sessionId);
    await done(tx);
  } catch {
    // best effort
  }
}

/** Removes every saved recording for this user (after a sermon is saved). */
export async function clearUserRecordings(userId: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(SESSIONS, "readonly");
    const sessions =
      (await requestValue(
        tx.objectStore(SESSIONS).index("userId").getAll(userId) as IDBRequest<
          RecordingSessionMeta[]
        >
      )) || [];
    for (const meta of sessions) await deleteRecordingSession(meta.id);
  } catch {
    // best effort
  }
}

async function pruneOldSessions(db: IDBDatabase): Promise<void> {
  const cutoff = Date.now() - MAX_AGE_MS;
  const tx = db.transaction(SESSIONS, "readonly");
  const all =
    (await requestValue(
      tx.objectStore(SESSIONS).getAll() as IDBRequest<RecordingSessionMeta[]>
    )) || [];
  for (const meta of all) {
    if (Date.parse(meta.updatedAt) < cutoff) await deleteRecordingSession(meta.id);
  }
}

export async function saveSermonDraft(
  userId: string,
  fields: SermonDraftFields
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(DRAFTS, "readwrite");
    const store = tx.objectStore(DRAFTS);
    const empty = Object.values(fields).every((v) => !String(v || "").trim());
    if (empty) store.delete(userId);
    else {
      const record: DraftRecord = {
        ...fields,
        userId,
        updatedAt: new Date().toISOString(),
      };
      store.put(record);
    }
    await done(tx);
  } catch {
    // best effort
  }
}

export async function loadSermonDraft(
  userId: string
): Promise<(SermonDraftFields & { updatedAt: string }) | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(DRAFTS, "readonly");
    const record = await requestValue(
      tx.objectStore(DRAFTS).get(userId) as IDBRequest<DraftRecord | undefined>
    );
    if (!record) return null;
    if (Date.parse(record.updatedAt) < Date.now() - MAX_AGE_MS) {
      await clearSermonDraft(userId);
      return null;
    }
    return {
      title: record.title || "",
      speaker: record.speaker || "",
      church: record.church || "",
      series: record.series || "",
      rawNotes: record.rawNotes || "",
      rawNotesHtml: record.rawNotesHtml || "",
      liveTranscript: record.liveTranscript || "",
      updatedAt: record.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function clearSermonDraft(userId: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(DRAFTS, "readwrite");
    tx.objectStore(DRAFTS).delete(userId);
    await done(tx);
  } catch {
    // best effort
  }
}
