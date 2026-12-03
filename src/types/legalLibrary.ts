export type LegalFileType = 'pdf' | 'docx' | 'xlsx' | 'csv';

export type LegalDocumentCategory =
  | 'BO_LUAT'
  | 'LUAT'
  | 'NGHI_DINH'
  | 'THONG_TU'
  | 'QUYET_DINH'
  | 'TAI_LIEU_KHAC';

export const LEGAL_CATEGORY_LABELS: Record<LegalDocumentCategory, string> = {
  BO_LUAT: 'Bộ luật',
  LUAT: 'Luật',
  NGHI_DINH: 'Nghị định',
  THONG_TU: 'Thông tư',
  QUYET_DINH: 'Quyết định / Chỉ thị',
  TAI_LIEU_KHAC: 'Tài liệu / Bảng tra cứu',
};

export const LEGAL_FILE_TYPE_LABELS: Record<LegalFileType, string> = {
  pdf: 'PDF (.pdf)',
  docx: 'Word (.docx)',
  xlsx: 'Excel (.xlsx)',
  csv: 'CSV (.csv)',
};

export type LegalBlockKind = 'heading' | 'article' | 'paragraph' | 'table' | 'page_break';

export interface LegalDocumentBlock {
  id: string;
  index: number;
  kind: LegalBlockKind;
  level?: 1 | 2 | 3 | 4;
  text: string;
  pageNumber?: number;
  sheetName?: string;
  headers?: string[];
  rows?: string[][];
}

export type LegalKeyPointKind = 'phan' | 'chuong' | 'muc' | 'dieu' | 'topic' | 'manual';

export const LEGAL_KEYPOINT_KIND_LABELS: Record<LegalKeyPointKind, string> = {
  phan: 'Phần',
  chuong: 'Chương',
  muc: 'Mục',
  dieu: 'Điều khoản',
  topic: 'Ý chính nổi bật',
  manual: 'Ghi chú thủ công',
};

export interface LegalKeyPoint {
  id: string;
  kind: LegalKeyPointKind;
  code: string;
  title: string;
  summary?: string;
  blockId: string;
  blockIndex: number;
  pageNumber?: number;
  chapterBlockId?: string;
  chapterLabel?: string;
  isManual?: boolean;
  keywords?: string[];
}

export interface LegalDocumentMeta {
  id: string;
  title: string;
  fileName: string;
  fileType: LegalFileType;
  fileSize: number;
  documentNumber?: string;
  issuedYear?: string;
  category: LegalDocumentCategory;
  summary: string;
  blockCount: number;
  keyPointCount: number;
  pageCount?: number;
  sheetCount?: number;
  importedAt: string;
  updatedAt: string;
  importedBy?: string;
}

export interface LegalDocumentRecord extends LegalDocumentMeta {
  blocks: LegalDocumentBlock[];
  keyPoints: LegalKeyPoint[];
}

export interface LegalLibraryBackupPayload {
  version: number;
  exportedAt: string;
  documents: LegalDocumentRecord[];
}
