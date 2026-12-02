import type { DocumentView, PageView } from "./types";

export type JobRecord = DocumentView & {
  pdf: Blob;
  docx: Blob | null;
  pages: PageView[];
};

const DB_NAME = "lekho";
const STORE = "jobs";
const VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser has no IndexedDB, so documents cannot be kept locally."));
  }
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("The local document database could not be opened."));
  });
  return dbPromise;
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = run(transaction.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("The local document store failed."));
  });
}

export async function putJob(job: JobRecord): Promise<JobRecord> {
  await withStore("readwrite", (store) => store.put(job));
  return job;
}

export async function getJob(id: string): Promise<JobRecord | null> {
  const job = await withStore<JobRecord | undefined>("readonly", (store) => store.get(id));
  return job ?? null;
}

export async function listJobs(): Promise<JobRecord[]> {
  const jobs = await withStore<JobRecord[]>("readonly", (store) => store.getAll());
  return jobs.sort((left, right) => right.createdAt - left.createdAt);
}

export async function removeJob(id: string): Promise<void> {
  await withStore("readwrite", (store) => store.delete(id));
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
