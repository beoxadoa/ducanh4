import {
  LEGAL_CATEGORY_LABELS,
  LegalDocumentBlock,
  LegalDocumentCategory,
  LegalDocumentMeta,
  LegalDocumentRecord,
  LegalFileType,
  LegalKeyPoint,
  LegalLibraryBackupPayload,
} from '../types/legalLibrary';

const LEGAL_DB_NAME = 'ward_police_legal_library_v1';
const LEGAL_DB_VERSION = 1;
const META_STORE = 'legal_meta';
const CONTENT_STORE = 'legal_content';

interface StoredLegalContent {
  id: string;
  blocks: LegalDocumentBlock[];
  keyPoints: LegalKeyPoint[];
}

let legalDbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

function openLegalDb(): Promise<IDBDatabase> {
  if (legalDbPromise) return legalDbPromise;

  legalDbPromise = new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu thư viện pháp luật.'));
      return;
    }

    const req = indexedDB.open(LEGAL_DB_NAME, LEGAL_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        const store = db.createObjectStore(META_STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(CONTENT_STORE)) {
        db.createObjectStore(CONTENT_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        legalDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      legalDbPromise = null;
      reject(req.error || new Error('Không thể mở cơ sở dữ liệu thư viện pháp luật.'));
    };
  });

  return legalDbPromise;
}

function normalizeFileType(value: unknown): LegalFileType {
  if (value === 'pdf' || value === 'docx' || value === 'xlsx' || value === 'csv') {
    return value;
  }
  return 'docx';
}

function normalizeCategory(value: unknown): LegalDocumentCategory {
  if (typeof value === 'string' && value in LEGAL_CATEGORY_LABELS) {
    return value as LegalDocumentCategory;
  }
  return 'TAI_LIEU_KHAC';
}

function normalizeMeta(raw: Partial<LegalDocumentMeta>): LegalDocumentMeta | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const now = new Date().toISOString();
  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Văn bản pháp luật',
    fileName: typeof raw.fileName === 'string' ? raw.fileName : 'van_ban',
    fileType: normalizeFileType(raw.fileType),
    fileSize: typeof raw.fileSize === 'number' && Number.isFinite(raw.fileSize) ? raw.fileSize : 0,
    documentNumber: typeof raw.documentNumber === 'string' ? raw.documentNumber : undefined,
    issuedYear: typeof raw.issuedYear === 'string' ? raw.issuedYear : undefined,
    category: normalizeCategory(raw.category),
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    blockCount: typeof raw.blockCount === 'number' ? raw.blockCount : 0,
    keyPointCount: typeof raw.keyPointCount === 'number' ? raw.keyPointCount : 0,
    pageCount: typeof raw.pageCount === 'number' ? raw.pageCount : undefined,
    sheetCount: typeof raw.sheetCount === 'number' ? raw.sheetCount : undefined,
    importedAt: typeof raw.importedAt === 'string' ? raw.importedAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    importedBy: typeof raw.importedBy === 'string' ? raw.importedBy : undefined,
  };
}

export async function listLegalDocumentsMeta(): Promise<LegalDocumentMeta[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openLegalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      const normalized = rows
        .map((row) => normalizeMeta(row as Partial<LegalDocumentMeta>))
        .filter((item): item is LegalDocumentMeta => item !== null)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      resolve(normalized);
    };
    req.onerror = () => reject(req.error || new Error('Không thể đọc danh sách văn bản pháp luật.'));
  });
}

export async function getLegalDocumentById(id: string): Promise<LegalDocumentRecord | null> {
  if (!isIndexedDbAvailable() || !id) return null;
  const db = await openLegalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, CONTENT_STORE], 'readonly');
    let metaRaw: Partial<LegalDocumentMeta> | undefined;
    let contentRaw: Partial<StoredLegalContent> | undefined;

    const metaReq = tx.objectStore(META_STORE).get(id);
    const contentReq = tx.objectStore(CONTENT_STORE).get(id);

    metaReq.onsuccess = () => {
      metaRaw = metaReq.result as Partial<LegalDocumentMeta> | undefined;
    };
    contentReq.onsuccess = () => {
      contentRaw = contentReq.result as Partial<StoredLegalContent> | undefined;
    };

    tx.oncomplete = () => {
      const meta = metaRaw ? normalizeMeta(metaRaw) : null;
      if (!meta) {
        resolve(null);
        return;
      }
      const blocks = Array.isArray(contentRaw?.blocks) ? contentRaw.blocks : [];
      const keyPoints = Array.isArray(contentRaw?.keyPoints) ? contentRaw.keyPoints : [];
      resolve({
        ...meta,
        blocks,
        keyPoints,
        blockCount: blocks.length || meta.blockCount,
        keyPointCount: keyPoints.length || meta.keyPointCount,
      });
    };
    tx.onerror = () => reject(tx.error || new Error('Không thể tải nội dung văn bản.'));
  });
}

export async function saveLegalDocument(doc: LegalDocumentRecord): Promise<LegalDocumentMeta> {
  const db = await openLegalDb();
  const now = new Date().toISOString();
  const meta: LegalDocumentMeta = {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    documentNumber: doc.documentNumber,
    issuedYear: doc.issuedYear,
    category: doc.category,
    summary: doc.summary,
    blockCount: doc.blocks.length,
    keyPointCount: doc.keyPoints.length,
    pageCount: doc.pageCount,
    sheetCount: doc.sheetCount,
    importedAt: doc.importedAt || now,
    updatedAt: doc.updatedAt || now,
    importedBy: doc.importedBy,
  };
  const content: StoredLegalContent = {
    id: doc.id,
    blocks: doc.blocks,
    keyPoints: doc.keyPoints,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, CONTENT_STORE], 'readwrite');
    tx.objectStore(META_STORE).put(meta);
    tx.objectStore(CONTENT_STORE).put(content);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Không thể lưu văn bản vào IndexedDB.'));
  });

  return meta;
}

export async function updateLegalDocumentKeyPoints(
  id: string,
  keyPoints: LegalKeyPoint[],
  metaPatch?: Partial<Pick<LegalDocumentMeta, 'title' | 'category' | 'documentNumber' | 'issuedYear'>>
): Promise<LegalDocumentMeta | null> {
  const existing = await getLegalDocumentById(id);
  if (!existing) return null;
  const updated: LegalDocumentRecord = {
    ...existing,
    ...metaPatch,
    keyPoints,
    keyPointCount: keyPoints.length,
    updatedAt: new Date().toISOString(),
  };
  return saveLegalDocument(updated);
}

export async function deleteLegalDocuments(ids: string[]): Promise<void> {
  if (!isIndexedDbAvailable() || ids.length === 0) return;
  const db = await openLegalDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, CONTENT_STORE], 'readwrite');
    const metaStore = tx.objectStore(META_STORE);
    const contentStore = tx.objectStore(CONTENT_STORE);
    for (const id of ids) {
      metaStore.delete(id);
      contentStore.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Không thể xóa văn bản khỏi IndexedDB.'));
  });
}

export async function exportAllLegalLibraryRecords(): Promise<LegalLibraryBackupPayload> {
  const metas = await listLegalDocumentsMeta();
  const docs: LegalDocumentRecord[] = [];
  for (const meta of metas) {
    const full = await getLegalDocumentById(meta.id);
    if (full) docs.push(full);
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: docs,
  };
}

export async function importLegalLibraryBackupRecords(
  payload: unknown,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedCount: number }> {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Tệp sao lưu thư viện pháp luật không hợp lệ.');
  }
  const rawDocs = (payload as { documents?: unknown }).documents;
  if (!Array.isArray(rawDocs)) {
    throw new Error('Không tìm thấy danh sách văn bản trong tệp sao lưu.');
  }

  const validDocs: LegalDocumentRecord[] = [];
  for (const item of rawDocs) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<LegalDocumentRecord>;
    const meta = normalizeMeta(raw);
    if (!meta) continue;
    const blocks = Array.isArray(raw.blocks) ? raw.blocks : [];
    const keyPoints = Array.isArray(raw.keyPoints) ? raw.keyPoints : [];
    validDocs.push({
      ...meta,
      blocks,
      keyPoints,
      blockCount: blocks.length,
      keyPointCount: keyPoints.length,
    });
  }

  const db = await openLegalDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, CONTENT_STORE], 'readwrite');
    const metaStore = tx.objectStore(META_STORE);
    const contentStore = tx.objectStore(CONTENT_STORE);
    if (mode === 'replace') {
      metaStore.clear();
      contentStore.clear();
    }
    for (const doc of validDocs) {
      const meta: LegalDocumentMeta = {
        id: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        documentNumber: doc.documentNumber,
        issuedYear: doc.issuedYear,
        category: doc.category,
        summary: doc.summary,
        blockCount: doc.blocks.length,
        keyPointCount: doc.keyPoints.length,
        pageCount: doc.pageCount,
        sheetCount: doc.sheetCount,
        importedAt: doc.importedAt,
        updatedAt: doc.updatedAt,
        importedBy: doc.importedBy,
      };
      metaStore.put(meta);
      contentStore.put({
        id: doc.id,
        blocks: doc.blocks,
        keyPoints: doc.keyPoints,
      });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Không thể khôi phục dữ liệu thư viện.'));
  });

  return { importedCount: validDocs.length };
}
