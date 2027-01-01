import { redactUrl } from './diagnostics';
import { blobToDataUrl } from './screenshot';
import {
  BUGDROP_CONSTANTS,
  type BreadcrumbEntry,
  type BugCategory,
  type BugSeverity,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type NetworkErrorEntry,
  type ScreenshotContextEntry,
  type ScreenshotItem,
} from './types';

export const BUGDROP_DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const IDB_NAME = 'bugdrop_drafts';
const IDB_VERSION = 1;
const IDB_STORE = 'drafts';

export interface BugDropDraftScreenshotRecord {
  id: string;
  filename: string;
  mimeType: ScreenshotItem['mimeType'];
  blob: Blob;
  width: number;
  height: number;
  capturedAt?: string;
  pageUrl?: string;
  pagePath?: string;
  caption?: string;
  stepIndex?: number;
}

export interface BugDropDraft {
  id: string;
  projectKey: string;
  title: string;
  description: string;
  category: BugCategory;
  severity: BugSeverity;
  reporterName: string;
  reporterEmail: string;
  minimized: boolean;
  envInfo: EnvironmentInfo;
  consoleErrors: ConsoleErrorEntry[];
  networkErrors: NetworkErrorEntry[];
  breadcrumbs: BreadcrumbEntry[];
  screenshots: BugDropDraftScreenshotRecord[];
  updatedAt: number;
}

interface StoredDraftMeta {
  id: string;
  projectKey: string;
  title: string;
  description: string;
  category: BugCategory;
  severity: BugSeverity;
  reporterName: string;
  reporterEmail: string;
  minimized: boolean;
  envInfo: EnvironmentInfo;
  consoleErrors: ConsoleErrorEntry[];
  networkErrors: NetworkErrorEntry[];
  breadcrumbs: BreadcrumbEntry[];
  updatedAt: number;
}

interface StoredDraftBlobs {
  draftId: string;
  projectKey: string;
  updatedAt: number;
  screenshots: BugDropDraftScreenshotRecord[];
}

// Graceful fallback when IndexedDB or sessionStorage is unavailable (e.g. restricted iframes).
const memoryDraftMeta = new Map<string, StoredDraftMeta>();
const memoryDraftBlobs = new Map<string, StoredDraftBlobs>();

function draftMetaStorageKey(projectKey: string): string {
  return `bugdrop:draft-meta:${projectKey}`;
}

export function createDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function resolveMaxScreenshots(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 1) {
    return BUGDROP_CONSTANTS.MAX_SCREENSHOTS;
  }
  return Math.max(1, Math.min(20, Math.floor(limit)));
}

export function attachScreenshotContext(
  shot: ScreenshotItem,
  options?: { stepIndex?: number; pageUrl?: string; pagePath?: string; capturedAt?: string; caption?: string },
): ScreenshotItem {
  const hasWindow = typeof window !== 'undefined';
  const rawUrl = options?.pageUrl ?? (hasWindow ? window.location.href : undefined);
  const rawPath =
    options?.pagePath ?? (hasWindow ? `${window.location.pathname}${window.location.hash}` : undefined);

  return {
    ...shot,
    capturedAt: options?.capturedAt ?? shot.capturedAt ?? new Date().toISOString(),
    pageUrl: rawUrl ? redactUrl(rawUrl, 256) : shot.pageUrl,
    pagePath: rawPath ? rawPath.slice(0, 160) : shot.pagePath,
    caption: options?.caption ?? shot.caption,
    stepIndex: options?.stepIndex ?? shot.stepIndex,
  };
}

export function buildScreenshotContextMetadata(
  screenshots: ReadonlyArray<
    Pick<
      ScreenshotItem,
      'filename' | 'capturedAt' | 'pageUrl' | 'pagePath' | 'caption' | 'stepIndex'
    >
  >,
  existingMetadata?: Record<string, string | number | boolean | null>,
): Record<string, string | number | boolean | null> | undefined {
  if (screenshots.length === 0) return existingMetadata;

  const hasContext = screenshots.some(
    (s) => s.capturedAt || s.pageUrl || s.pagePath || s.caption || typeof s.stepIndex === 'number',
  );
  if (!hasContext) return existingMetadata;

  const entries: ScreenshotContextEntry[] = screenshots.map((s, idx) => {
    const entry: ScreenshotContextEntry = {
      index: idx + 1,
      filename: s.filename,
    };
    if (s.capturedAt) entry.capturedAt = s.capturedAt;
    if (s.pagePath) entry.pagePath = s.pagePath.slice(0, 160);
    if (s.pageUrl) entry.pageUrl = redactUrl(s.pageUrl, 256);
    if (s.caption && s.caption.trim()) {
      entry.caption = s.caption.trim().slice(0, BUGDROP_CONSTANTS.MAX_SCREENSHOT_CAPTION_LENGTH);
    }
    if (typeof s.stepIndex === 'number') entry.stepIndex = s.stepIndex;
    return entry;
  });

  const maxLen = BUGDROP_CONSTANTS.MAX_SCREENSHOT_CONTEXT_METADATA_LENGTH;
  let serialized = JSON.stringify(entries);

  // If payload is long, drop full pageUrl first (pagePath stays compact), then trim captions.
  if (serialized.length > maxLen) {
    const compact = entries.map(({ pageUrl: _pageUrl, ...rest }) => rest);
    serialized = JSON.stringify(compact);
    if (serialized.length > maxLen) {
      const minimal = compact.map((entry) => ({
        index: entry.index,
        filename: entry.filename,
        pagePath: entry.pagePath?.slice(0, 80),
        caption: entry.caption?.slice(0, 60),
        stepIndex: entry.stepIndex,
      }));
      serialized = JSON.stringify(minimal);
      if (serialized.length > maxLen) {
        serialized = JSON.stringify(
          minimal.map(({ index, pagePath, stepIndex }) => ({ index, pagePath, stepIndex })),
        ).slice(0, maxLen);
      }
    }
  }

  return {
    ...existingMetadata,
    screenshotContext: serialized,
  };
}

export function dehydrateScreenshots(screenshots: ScreenshotItem[]): BugDropDraftScreenshotRecord[] {
  return screenshots.map((s) => ({
    id: s.id,
    filename: s.filename,
    mimeType: s.mimeType,
    blob: s.blob,
    width: s.width,
    height: s.height,
    capturedAt: s.capturedAt,
    pageUrl: s.pageUrl,
    pagePath: s.pagePath,
    caption: s.caption,
    stepIndex: s.stepIndex,
  }));
}

export async function hydrateDraftScreenshots(
  records: BugDropDraftScreenshotRecord[],
): Promise<ScreenshotItem[]> {
  const result: ScreenshotItem[] = [];
  for (const record of records) {
    try {
      const dataUrl = await blobToDataUrl(record.blob);
      result.push({
        id: record.id,
        filename: record.filename,
        mimeType: record.mimeType,
        dataUrl,
        blob: record.blob,
        width: record.width,
        height: record.height,
        capturedAt: record.capturedAt,
        pageUrl: record.pageUrl,
        pagePath: record.pagePath,
        caption: record.caption,
        stepIndex: record.stepIndex,
      });
    } catch {
      // Skip any unreadable blob rather than failing the whole draft restore.
    }
  }
  return result;
}

function getIndexedDB(): IDBFactory | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.indexedDB ?? null;
  } catch {
    return null;
  }
}

function openDraftDb(): Promise<IDBDatabase | null> {
  const idb = getIndexedDB();
  if (!idb) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const req = idb.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'draftId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutBlobs(record: StoredDraftBlobs): Promise<boolean> {
  const db = await openDraftDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGetBlobs(draftId: string): Promise<StoredDraftBlobs | null> {
  const db = await openDraftDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(draftId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredDraftBlobs | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbDeleteBlobs(draftId: string): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(draftId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function readMeta(projectKey: string): StoredDraftMeta | null {
  const key = draftMetaStorageKey(projectKey);
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw) {
        return JSON.parse(raw) as StoredDraftMeta;
      }
    } catch {
      // Fall through to in-memory store.
    }
  }
  return memoryDraftMeta.get(projectKey) ?? null;
}

function writeMeta(meta: StoredDraftMeta): void {
  const key = draftMetaStorageKey(meta.projectKey);
  memoryDraftMeta.set(meta.projectKey, meta);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(meta));
    } catch {
      // Keep in-memory copy when sessionStorage is unavailable/full.
    }
  }
}

function removeMeta(projectKey: string): void {
  memoryDraftMeta.delete(projectKey);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(draftMetaStorageKey(projectKey));
    } catch {
      // Ignore storage errors.
    }
  }
}

export async function saveDraft(draft: BugDropDraft): Promise<void> {
  const meta: StoredDraftMeta = {
    id: draft.id,
    projectKey: draft.projectKey,
    title: draft.title,
    description: draft.description,
    category: draft.category,
    severity: draft.severity,
    reporterName: draft.reporterName,
    reporterEmail: draft.reporterEmail,
    minimized: draft.minimized,
    envInfo: draft.envInfo,
    consoleErrors: draft.consoleErrors,
    networkErrors: draft.networkErrors,
    breadcrumbs: draft.breadcrumbs,
    updatedAt: draft.updatedAt,
  };
  writeMeta(meta);

  const blobRecord: StoredDraftBlobs = {
    draftId: draft.id,
    projectKey: draft.projectKey,
    updatedAt: draft.updatedAt,
    screenshots: draft.screenshots,
  };
  memoryDraftBlobs.set(draft.id, blobRecord);

  if (draft.screenshots.length > 0) {
    const saved = await idbPutBlobs(blobRecord);
    if (saved) {
      memoryDraftBlobs.delete(draft.id);
    }
  } else {
    memoryDraftBlobs.delete(draft.id);
    await idbDeleteBlobs(draft.id);
  }
}

export async function loadDraft(
  projectKey: string,
  maxAgeMs: number = BUGDROP_DRAFT_TTL_MS,
): Promise<BugDropDraft | null> {
  const meta = readMeta(projectKey);
  if (!meta) return null;

  if (Date.now() - meta.updatedAt > maxAgeMs) {
    await clearDraft(projectKey);
    return null;
  }

  const blobRecord = (await idbGetBlobs(meta.id)) ?? memoryDraftBlobs.get(meta.id) ?? null;
  return {
    ...meta,
    screenshots: blobRecord?.screenshots ?? [],
  };
}

export async function clearDraft(projectKey: string): Promise<void> {
  const meta = readMeta(projectKey);
  removeMeta(projectKey);
  if (meta) {
    memoryDraftBlobs.delete(meta.id);
    await idbDeleteBlobs(meta.id);
  }
}

export async function purgeStaleDrafts(maxAgeMs: number = BUGDROP_DRAFT_TTL_MS): Promise<void> {
  const cutoff = Date.now() - maxAgeMs;
  for (const [key, val] of memoryDraftBlobs.entries()) {
    if (val.updatedAt < cutoff) memoryDraftBlobs.delete(key);
  }
  for (const [key, val] of memoryDraftMeta.entries()) {
    if (val.updatedAt < cutoff) memoryDraftMeta.delete(key);
  }

  const db = await openDraftDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as StoredDraftBlobs | undefined;
        if (!val || typeof val.updatedAt !== 'number' || val.updatedAt < cutoff) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
