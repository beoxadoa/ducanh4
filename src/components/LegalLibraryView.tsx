import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  CheckSquare,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  ListTree,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteLegalDocuments,
  exportAllLegalLibraryRecords,
  getLegalDocumentById,
  importLegalLibraryBackupRecords,
  listLegalDocumentsMeta,
  saveLegalDocument,
  updateLegalDocumentKeyPoints,
} from '../db/legalLibraryStorage';
import {
  LEGAL_CATEGORY_LABELS,
  LEGAL_FILE_TYPE_LABELS,
  LegalDocumentBlock,
  LegalDocumentCategory,
  LegalDocumentMeta,
  LegalDocumentRecord,
  LegalFileType,
  LegalKeyPoint,
} from '../types/legalLibrary';
import { recordAuditEvent } from '../utils/activityAuditService';
import { normalizeVietnameseForSearch } from '../utils/legalAnalyzer';
import {
  exportLegalDocumentToDocx,
  exportLegalKeyPointsToSpreadsheet,
  exportLegalLibraryBackupJson,
  exportLegalSearchResultsToSpreadsheet,
} from '../utils/legalExport';
import { LegalParseProgress, parseAndAnalyzeLegalFile } from '../utils/legalParsers';

type KeyPointFilterTab = 'ALL' | 'STRUCTURE' | 'ARTICLES' | 'TOPICS' | 'MANUAL';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getFileTypeBadgeClass(fileType: LegalFileType): string {
  switch (fileType) {
    case 'pdf':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900';
    case 'docx':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900';
    case 'xlsx':
    case 'csv':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900';
  }
}

function blockContainsQuery(
  block: LegalDocumentBlock,
  trimmedQuery: string,
  accentInsensitive: boolean
): boolean {
  if (!trimmedQuery || block.kind === 'page_break') return false;
  if (!accentInsensitive) {
    return block.text.toLowerCase().includes(trimmedQuery.toLowerCase());
  }
  return normalizeVietnameseForSearch(block.text).includes(
    normalizeVietnameseForSearch(trimmedQuery)
  );
}

function findMatchRanges(
  text: string,
  query: string,
  accentInsensitive: boolean
): { start: number; end: number }[] {
  const q = query.trim();
  if (!q || !text) return [];

  if (!accentInsensitive) {
    const lowerText = text.toLowerCase();
    const lowerQ = q.toLowerCase();
    const ranges: { start: number; end: number }[] = [];
    let pos = 0;
    while (pos < lowerText.length) {
      const idx = lowerText.indexOf(lowerQ, pos);
      if (idx === -1) break;
      ranges.push({ start: idx, end: idx + lowerQ.length });
      pos = idx + Math.max(1, lowerQ.length);
    }
    return ranges;
  }

  // Build index mapping from normalized string back to original NFC string indices
  const nfcText = text.normalize('NFC');
  const normChars: string[] = [];
  const origIndices: number[] = [];

  for (let i = 0; i < nfcText.length; i++) {
    const ch = nfcText[i];
    const norm = normalizeVietnameseForSearch(ch);
    for (let k = 0; k < norm.length; k++) {
      normChars.push(norm[k]);
      origIndices.push(i);
    }
  }

  const normText = normChars.join('');
  const normQ = normalizeVietnameseForSearch(q);
  if (!normQ) return [];

  const ranges: { start: number; end: number }[] = [];
  let pos = 0;
  while (pos < normText.length) {
    const idx = normText.indexOf(normQ, pos);
    if (idx === -1) break;
    const origStart = origIndices[idx];
    const origEnd = origIndices[idx + normQ.length - 1] + 1;
    ranges.push({ start: origStart, end: origEnd });
    pos = idx + Math.max(1, normQ.length);
  }
  return ranges;
}

const HighlightedText: React.FC<{
  text: string;
  query: string;
  accentInsensitive: boolean;
  isCurrentMatchBlock?: boolean;
}> = ({ text, query, accentInsensitive, isCurrentMatchBlock }) => {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const nfcText = text.normalize('NFC');
  const ranges = findMatchRanges(nfcText, trimmed, accentInsensitive);
  if (ranges.length === 0) return <>{text}</>;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    if (r.start > cursor) {
      nodes.push(nfcText.slice(cursor, r.start));
    }
    nodes.push(
      <mark
        key={`${r.start}-${idx}`}
        className={`rounded px-0.5 ${
          isCurrentMatchBlock
            ? 'bg-amber-300 text-slate-950 ring-1 ring-amber-500'
            : 'bg-yellow-200 text-slate-900 dark:bg-amber-400/80 dark:text-slate-950'
        }`}
      >
        {nfcText.slice(r.start, r.end)}
      </mark>
    );
    cursor = r.end;
  });
  if (cursor < nfcText.length) {
    nodes.push(nfcText.slice(cursor));
  }
  return <>{nodes}</>;
};

export const LegalLibraryView: React.FC = () => {
  const { currentUser, hasPermission, showToast } = useApp();
  const canManage = hasPermission('manageLegalLibrary');

  const [docsMeta, setDocsMeta] = useState<LegalDocumentMeta[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<LegalDocumentRecord | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Library list filters & bulk selection
  const [listSearch, setListSearch] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState<'ALL' | LegalFileType>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | LegalDocumentCategory>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showLibraryShelf, setShowLibraryShelf] = useState(true);

  // Import & backup states
  const [importing, setImporting] = useState(false);
  const [parseProgress, setParseProgress] = useState<LegalParseProgress | null>(null);
  const [importBatchInfo, setImportBatchInfo] = useState<{ current: number; total: number } | null>(
    null
  );
  const [isDragOver, setIsDragOver] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Reader & Search states
  const [fontSize, setFontSize] = useState<number>(15);
  const [showKeyPointsPanel, setShowKeyPointsPanel] = useState(true);
  const [keyPointTab, setKeyPointTab] = useState<KeyPointFilterTab>('ALL');
  const [keyPointFilterText, setKeyPointFilterText] = useState('');
  const [chapterFilterId, setChapterFilterId] = useState<string>('ALL');
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [accentInsensitiveSearch, setAccentInsensitiveSearch] = useState(true);
  const [currentMatchPos, setCurrentMatchPos] = useState(0);
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);
  const [visibleBlockLimit, setVisibleBlockLimit] = useState(250);

  // Manual key point composer
  const [addingManualKeyPoint, setAddingManualKeyPoint] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualTargetBlockId, setManualTargetBlockId] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Backup restore confirmation modal
  const [pendingBackupPayload, setPendingBackupPayload] = useState<unknown | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const blockRefsMap = useRef<Map<string, HTMLElement>>(new Map());
  const pendingScrollBlockIdRef = useRef<string | null>(null);
  const lastLoggedSearchRef = useRef<string>('');
  const printCleanupRef = useRef<(() => void) | null>(null);

  const refreshLibraryList = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listLegalDocumentsMeta();
      setDocsMeta(list);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể đọc danh sách Thư viện pháp luật.',
        'error'
      );
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  useEffect(() => {
    void refreshLibraryList();
  }, [refreshLibraryList]);

  // Listen to TopBar trigger for importing legal documents
  useEffect(() => {
    const handler = () => {
      if (canManage && fileInputRef.current) {
        fileInputRef.current.click();
      }
    };
    window.addEventListener('legal-library:trigger-import', handler);
    return () => window.removeEventListener('legal-library:trigger-import', handler);
  }, [canManage]);

  // Clean up print class on unmount
  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      document.body.classList.remove('printing-legal-doc');
    };
  }, []);

  const openDocument = useCallback(
    async (meta: LegalDocumentMeta) => {
      setSelectedDocId(meta.id);
      setLoadingDoc(true);
      setDocSearchQuery('');
      setChapterFilterId('ALL');
      setKeyPointFilterText('');
      setKeyPointTab('ALL');
      setCurrentMatchPos(0);
      setHighlightedBlockId(null);
      setVisibleBlockLimit(250);
      setAddingManualKeyPoint(false);

      try {
        const full = await getLegalDocumentById(meta.id);
        if (!full) {
          showToast('Không tìm thấy nội dung văn bản trong IndexedDB.', 'error');
          setActiveDoc(null);
          return;
        }
        setActiveDoc(full);
        recordAuditEvent({
          group: 'DATA_ACTION',
          type: 'LEGAL_DOC_VIEW',
          module: 'Thư viện pháp luật',
          targetId: full.id,
          targetLabel: full.title,
          summary: `Mở xem văn bản pháp luật "${full.title}" (${full.fileName}).`,
        });
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Lỗi khi tải văn bản từ IndexedDB.',
          'error'
        );
      } finally {
        setLoadingDoc(false);
      }
    },
    [showToast]
  );

  const handleFilesImport = useCallback(
    async (fileList: FileList | File[]) => {
      if (!canManage) {
        showToast('Tài khoản hiện tại không có quyền nhập văn bản vào thư viện.', 'error');
        return;
      }
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setImporting(true);
      let successCount = 0;
      const errors: string[] = [];
      let lastImported: LegalDocumentRecord | null = null;
      const importerName = currentUser?.fullName || currentUser?.username || 'Quản trị viên';

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setImportBatchInfo({ current: i + 1, total: files.length });
        try {
          const parsedDoc = await parseAndAnalyzeLegalFile(file, importerName, (progress) => {
            setParseProgress(progress);
          });
          await saveLegalDocument(parsedDoc);
          successCount++;
          lastImported = parsedDoc;

          recordAuditEvent({
            group: 'DATA_ACTION',
            type: 'LEGAL_DOC_IMPORT',
            module: 'Thư viện pháp luật',
            targetId: parsedDoc.id,
            targetLabel: parsedDoc.title,
            summary: `Nhập tệp ${parsedDoc.fileType.toUpperCase()} "${parsedDoc.fileName}" (${parsedDoc.keyPointCount} ý chính, ${parsedDoc.blockCount} đoạn).`,
          });
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Không thể xử lý tệp.'}`
          );
        }
      }

      setImporting(false);
      setParseProgress(null);
      setImportBatchInfo(null);

      await refreshLibraryList();
      if (lastImported) {
        setSelectedDocId(lastImported.id);
        setActiveDoc(lastImported);
        setVisibleBlockLimit(250);
        setChapterFilterId('ALL');
        setDocSearchQuery('');
      }

      if (successCount > 0 && errors.length === 0) {
        showToast(`Đã nhập và bóc tách thành công ${successCount} văn bản pháp luật.`);
      } else if (successCount > 0 && errors.length > 0) {
        showToast(
          `Đã nhập ${successCount} tệp; ${errors.length} tệp lỗi: ${errors[0]}`,
          'error'
        );
      } else if (errors.length > 0) {
        showToast(errors[0], 'error');
      }
    },
    [canManage, currentUser, refreshLibraryList, showToast]
  );

  const filteredDocsMeta = useMemo(() => {
    const q = normalizeVietnameseForSearch(listSearch.trim());
    return docsMeta.filter((doc) => {
      if (fileTypeFilter !== 'ALL' && doc.fileType !== fileTypeFilter) return false;
      if (categoryFilter !== 'ALL' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = normalizeVietnameseForSearch(
        `${doc.title} ${doc.fileName} ${doc.documentNumber || ''} ${doc.summary}`
      );
      return haystack.includes(q);
    });
  }, [docsMeta, listSearch, fileTypeFilter, categoryFilter]);

  const chapterOptions = useMemo(() => {
    if (!activeDoc) return [];
    return activeDoc.keyPoints.filter((kp) => kp.kind === 'phan' || kp.kind === 'chuong');
  }, [activeDoc]);

  const blocksInActiveChapter = useMemo(() => {
    if (!activeDoc) return [];
    if (chapterFilterId === 'ALL') return activeDoc.blocks;

    const chapterIdx = chapterOptions.findIndex((c) => c.blockId === chapterFilterId);
    if (chapterIdx === -1) return activeDoc.blocks;
    const selectedChapter = chapterOptions[chapterIdx];
    const startBlockIdx = selectedChapter.blockIndex;

    // Find next chapter of same or higher level
    let endBlockIdx = Infinity;
    for (let i = chapterIdx + 1; i < chapterOptions.length; i++) {
      const nextChap = chapterOptions[i];
      if (selectedChapter.kind === 'phan' && nextChap.kind === 'phan') {
        endBlockIdx = nextChap.blockIndex;
        break;
      }
      if (selectedChapter.kind === 'chuong') {
        endBlockIdx = nextChap.blockIndex;
        break;
      }
    }

    return activeDoc.blocks.filter(
      (b) => b.index >= startBlockIdx && b.index < endBlockIdx
    );
  }, [activeDoc, chapterFilterId, chapterOptions]);

  const searchMatches = useMemo(() => {
    const trimmed = docSearchQuery.trim();
    if (!trimmed) return [];
    return blocksInActiveChapter.filter((blk) =>
      blockContainsQuery(blk, trimmed, accentInsensitiveSearch)
    );
  }, [blocksInActiveChapter, docSearchQuery, accentInsensitiveSearch]);

  // Log substantial search queries in audit log (debounced)
  useEffect(() => {
    const trimmed = docSearchQuery.trim();
    if (!activeDoc || trimmed.length < 2) return;
    const signature = `${activeDoc.id}:${trimmed}`;
    if (lastLoggedSearchRef.current === signature) return;

    const timer = window.setTimeout(() => {
      lastLoggedSearchRef.current = signature;
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'LEGAL_DOC_VIEW',
        module: 'Thư viện pháp luật',
        targetId: activeDoc.id,
        targetLabel: activeDoc.title,
        summary: `Tra cứu từ khóa "${trimmed}" trong "${activeDoc.title}" (${searchMatches.length} đoạn khớp).`,
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeDoc, docSearchQuery, searchMatches.length]);

  const scrollToBlock = useCallback(
    (blockId: string) => {
      if (!activeDoc) return;
      const targetPosition = blocksInActiveChapter.findIndex((b) => b.id === blockId);
      if (targetPosition === -1) {
        // Target may be outside current chapter filter: reset chapter filter to ALL
        setChapterFilterId('ALL');
        const globalPos = activeDoc.blocks.findIndex((b) => b.id === blockId);
        if (globalPos >= visibleBlockLimit) {
          setVisibleBlockLimit(globalPos + 80);
        }
        pendingScrollBlockIdRef.current = blockId;
        setHighlightedBlockId(blockId);
        return;
      }

      if (targetPosition >= visibleBlockLimit) {
        setVisibleBlockLimit(targetPosition + 80);
        pendingScrollBlockIdRef.current = blockId;
      } else {
        const el = blockRefsMap.current.get(blockId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          pendingScrollBlockIdRef.current = blockId;
        }
      }
      setHighlightedBlockId(blockId);
    },
    [activeDoc, blocksInActiveChapter, visibleBlockLimit]
  );

  // Flush deferred scroll once newly expanded blocks mount
  useEffect(() => {
    const pendingId = pendingScrollBlockIdRef.current;
    if (!pendingId) return;
    const raf = requestAnimationFrame(() => {
      const el = blockRefsMap.current.get(pendingId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pendingScrollBlockIdRef.current = null;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [visibleBlockLimit, chapterFilterId, activeDoc]);

  const jumpToSearchResult = useCallback(
    (nextPos: number) => {
      if (searchMatches.length === 0) return;
      const wrapped = ((nextPos % searchMatches.length) + searchMatches.length) % searchMatches.length;
      setCurrentMatchPos(wrapped);
      const target = searchMatches[wrapped];
      if (target) {
        scrollToBlock(target.id);
      }
    },
    [searchMatches, scrollToBlock]
  );

  useEffect(() => {
    setCurrentMatchPos(0);
    if (searchMatches.length > 0 && docSearchQuery.trim()) {
      setHighlightedBlockId(searchMatches[0].id);
    } else if (!docSearchQuery.trim()) {
      setHighlightedBlockId(null);
    }
  }, [docSearchQuery, chapterFilterId, accentInsensitiveSearch, searchMatches]);

  const filteredKeyPoints = useMemo(() => {
    if (!activeDoc) return [];
    const q = normalizeVietnameseForSearch(keyPointFilterText.trim());
    return activeDoc.keyPoints.filter((kp) => {
      if (
        chapterFilterId !== 'ALL' &&
        kp.chapterBlockId &&
        kp.chapterBlockId !== chapterFilterId &&
        kp.blockId !== chapterFilterId
      ) {
        return false;
      }
      if (keyPointTab === 'STRUCTURE' && !['phan', 'chuong', 'muc'].includes(kp.kind)) {
        return false;
      }
      if (keyPointTab === 'ARTICLES' && kp.kind !== 'dieu') return false;
      if (keyPointTab === 'TOPICS' && kp.kind !== 'topic') return false;
      if (keyPointTab === 'MANUAL' && !kp.isManual) return false;

      if (!q) return true;
      const text = normalizeVietnameseForSearch(
        `${kp.code} ${kp.title} ${kp.summary || ''} ${kp.chapterLabel || ''}`
      );
      return text.includes(q);
    });
  }, [activeDoc, chapterFilterId, keyPointTab, keyPointFilterText]);

  const handleOpenManualKeyPointForm = (targetBlock?: LegalDocumentBlock) => {
    if (!activeDoc || !canManage) return;
    const chosen =
      targetBlock ||
      (highlightedBlockId
        ? activeDoc.blocks.find((b) => b.id === highlightedBlockId)
        : undefined) ||
      blocksInActiveChapter.find((b) => b.kind !== 'page_break') ||
      activeDoc.blocks[0];
    if (!chosen) return;
    setManualTargetBlockId(chosen.id);
    setManualTitle(
      chosen.kind === 'article' || chosen.kind === 'heading'
        ? chosen.text.slice(0, 120)
        : ''
    );
    setManualSummary(
      chosen.kind === 'paragraph' || chosen.kind === 'table'
        ? chosen.text.slice(0, 200)
        : ''
    );
    setAddingManualKeyPoint(true);
    setShowKeyPointsPanel(true);
  };

  const handleSaveManualKeyPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !canManage) return;
    const cleanTitle = manualTitle.trim();
    if (!cleanTitle) {
      showToast('Vui lòng nhập tiêu đề ý chính cần ghi nhớ.', 'error');
      return;
    }

    const targetBlock =
      activeDoc.blocks.find((b) => b.id === manualTargetBlockId) ||
      blocksInActiveChapter.find((b) => b.kind !== 'page_break') ||
      activeDoc.blocks[0];
    if (!targetBlock) return;

    const newKeyPoint: LegalKeyPoint = {
      id: `kp-manual-${Date.now()}`,
      kind: 'manual',
      code: 'Ghi chú',
      title: cleanTitle,
      summary: manualSummary.trim() || undefined,
      blockId: targetBlock.id,
      blockIndex: targetBlock.index,
      pageNumber: targetBlock.pageNumber,
      isManual: true,
    };

    const nextKeyPoints = [...activeDoc.keyPoints, newKeyPoint].sort(
      (a, b) => a.blockIndex - b.blockIndex
    );
    const updatedMeta = await updateLegalDocumentKeyPoints(activeDoc.id, nextKeyPoints);
    setActiveDoc({ ...activeDoc, keyPoints: nextKeyPoints, keyPointCount: nextKeyPoints.length });
    if (updatedMeta) {
      setDocsMeta((prev) => prev.map((m) => (m.id === updatedMeta.id ? updatedMeta : m)));
    }
    setAddingManualKeyPoint(false);
    setManualTitle('');
    setManualSummary('');
    showToast('Đã thêm ý chính vào văn bản');
  };

  const handleDeleteManualKeyPoint = async (kpId: string) => {
    if (!activeDoc || !canManage) return;
    const nextKeyPoints = activeDoc.keyPoints.filter((k) => k.id !== kpId);
    const updatedMeta = await updateLegalDocumentKeyPoints(activeDoc.id, nextKeyPoints);
    setActiveDoc({ ...activeDoc, keyPoints: nextKeyPoints, keyPointCount: nextKeyPoints.length });
    if (updatedMeta) {
      setDocsMeta((prev) => prev.map((m) => (m.id === updatedMeta.id ? updatedMeta : m)));
    }
    showToast('Đã xóa ý chính thủ công', 'info');
  };

  const handleConfirmDeleteDocs = async () => {
    if (!deleteConfirmIds || deleteConfirmIds.length === 0) return;
    setDeleting(true);
    try {
      const deletedTitles = docsMeta
        .filter((d) => deleteConfirmIds.includes(d.id))
        .map((d) => d.title);
      await deleteLegalDocuments(deleteConfirmIds);

      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'LEGAL_DOC_DELETE',
        module: 'Thư viện pháp luật',
        targetLabel: deletedTitles.slice(0, 3).join(', '),
        summary: `Xóa ${deleteConfirmIds.length} văn bản khỏi Thư viện pháp luật (${deletedTitles.join('; ')}).`,
        status: 'WARNING',
      });

      if (selectedDocId && deleteConfirmIds.includes(selectedDocId)) {
        setSelectedDocId(null);
        setActiveDoc(null);
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        deleteConfirmIds.forEach((id) => next.delete(id));
        return next;
      });
      await refreshLibraryList();
      showToast(`Đã xóa ${deleteConfirmIds.length} văn bản khỏi IndexedDB.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xóa văn bản đã chọn.',
        'error'
      );
    } finally {
      setDeleting(false);
      setDeleteConfirmIds(null);
    }
  };

  const handlePrintActiveDocument = () => {
    if (!activeDoc) return;
    printCleanupRef.current?.();

    const cleanup = () => {
      document.body.classList.remove('printing-legal-doc');
      window.removeEventListener('afterprint', cleanup);
    };
    printCleanupRef.current = cleanup;
    window.addEventListener('afterprint', cleanup);
    document.body.classList.add('printing-legal-doc');

    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'PRINT_A4',
      module: 'Thư viện pháp luật',
      targetId: activeDoc.id,
      targetLabel: activeDoc.title,
      summary: `In văn bản pháp luật "${activeDoc.title}"${chapterFilterId !== 'ALL' ? ' (theo Chương/Phần đang lọc)' : ''}.`,
    });

    requestAnimationFrame(() => {
      window.print();
    });
  };

  const handleExportDocx = async (docOverride?: LegalDocumentMeta) => {
    setExportingDocx(true);
    try {
      const targetDoc =
        docOverride && docOverride.id !== activeDoc?.id
          ? await getLegalDocumentById(docOverride.id)
          : activeDoc;
      if (!targetDoc) {
        showToast('Không tải được nội dung văn bản để xuất Word.', 'error');
        return;
      }
      await exportLegalDocumentToDocx(targetDoc, { includeKeyPoints: true });
      showToast(`Đã xuất file Word: ${targetDoc.title}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Lỗi khi xuất văn bản ra Word (.docx).',
        'error'
      );
    } finally {
      setExportingDocx(false);
    }
  };

  const handleBackupLibrary = async () => {
    try {
      const payload = await exportAllLegalLibraryRecords();
      if (payload.documents.length === 0) {
        showToast('Thư viện pháp luật hiện chưa có văn bản nào để sao lưu.', 'info');
        return;
      }
      exportLegalLibraryBackupJson(payload);
      showToast(`Đã sao lưu ${payload.documents.length} văn bản ra tệp .json`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể sao lưu Thư viện pháp luật.',
        'error'
      );
    }
  };

  const handlePickBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { documents?: unknown }).documents)) {
        showToast('Tệp sao lưu thư viện pháp luật không đúng định dạng.', 'error');
        return;
      }
      setPendingBackupPayload(parsed);
    } catch {
      showToast('Không thể đọc tệp sao lưu JSON.', 'error');
    }
  };

  const handleConfirmRestoreBackup = async (mode: 'merge' | 'replace') => {
    if (!pendingBackupPayload) return;
    setRestoringBackup(true);
    try {
      const { importedCount } = await importLegalLibraryBackupRecords(pendingBackupPayload, mode);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'LEGAL_LIBRARY_BACKUP',
        module: 'Thư viện pháp luật',
        summary: `Khôi phục ${importedCount} văn bản pháp luật (chế độ ${mode === 'replace' ? 'thay thế toàn bộ' : 'gộp thêm'}).`,
      });
      await refreshLibraryList();
      if (mode === 'replace') {
        setSelectedDocId(null);
        setActiveDoc(null);
      }
      showToast(`Đã khôi phục ${importedCount} văn bản vào Thư viện pháp luật.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể khôi phục tệp sao lưu.',
        'error'
      );
    } finally {
      setRestoringBackup(false);
      setPendingBackupPayload(null);
    }
  };

  const toggleSelectAllVisible = () => {
    if (filteredDocsMeta.length === 0) return;
    const allSelected = filteredDocsMeta.every((d) => selectedIds.has(d.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredDocsMeta.forEach((d) => next.delete(d.id));
      } else {
        filteredDocsMeta.forEach((d) => next.add(d.id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalStorageBytes = useMemo(
    () => docsMeta.reduce((sum, d) => sum + d.fileSize, 0),
    [docsMeta]
  );
  const totalKeyPointsCount = useMemo(
    () => docsMeta.reduce((sum, d) => sum + d.keyPointCount, 0),
    [docsMeta]
  );

  const visibleBlocks = useMemo(
    () => blocksInActiveChapter.slice(0, visibleBlockLimit),
    [blocksInActiveChapter, visibleBlockLimit]
  );
  const activeSearchMatchBlockId = searchMatches[currentMatchPos]?.id || null;

  return (
    <div className="no-print space-y-5">
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFilesImport(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={backupInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => void handlePickBackupFile(e)}
      />

      {/* Top Header & Offline Library Controls */}
      <section
        onDragOver={(e) => {
          if (!canManage) return;
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          if (!canManage) return;
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void handleFilesImport(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border bg-white p-5 shadow-xs transition-colors dark:bg-slate-900 ${
          isDragOver
            ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/40'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-900 text-white dark:bg-blue-600">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Thư viện pháp luật (100% Offline)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Nhập trực tiếp văn bản pháp luật (PDF, Word .docx, Excel .xlsx/.csv), tự động phân
                tích mục lục &amp; ý chính, tra cứu nhanh, in A4 và lưu trữ hoàn toàn cục bộ trong
                IndexedDB.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>Nhập PDF / Word / Excel</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleBackupLibrary()}
              disabled={docsMeta.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FolderArchive className="h-3.5 w-3.5" />
              <span>Sao lưu (.json)</span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Khôi phục</span>
              </button>
            )}

            {canManage && selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setDeleteConfirmIds(Array.from(selectedIds))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa đã chọn ({selectedIds.size})</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Văn bản lưu trữ
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {docsMeta.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Mục lục &amp; Ý chính
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-900 dark:text-blue-400">
              {totalKeyPointsCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tổng dung lượng nguồn
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatFileSize(totalStorageBytes)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Định dạng hỗ trợ
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              .pdf · .docx · .xlsx · .csv
            </p>
          </div>
        </div>

        {/* Live Parsing Progress Banner */}
        {importing && parseProgress && (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/90 p-3.5 dark:border-blue-900 dark:bg-blue-950/50">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-blue-900 dark:text-blue-200">
              <span className="flex items-center gap-2 truncate">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span className="truncate">
                  {importBatchInfo && importBatchInfo.total > 1
                    ? `[Tệp ${importBatchInfo.current}/${importBatchInfo.total}] `
                    : ''}
                  {parseProgress.fileName} — {parseProgress.stage}
                </span>
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {Math.min(
                  100,
                  Math.round((parseProgress.current / Math.max(1, parseProgress.total)) * 100)
                )}
                %
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900">
              <div
                className="h-full rounded-full bg-blue-700 transition-all dark:bg-blue-400"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((parseProgress.current / Math.max(1, parseProgress.total)) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Main Split Area: Document Shelf + Document Reader */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Document List / Shelf */}
        {showLibraryShelf && (
          <section
            className={`${
              activeDoc ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-12'
            } rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Kho văn bản ({filteredDocsMeta.length})
                </h3>
              </div>
              {activeDoc && (
                <button
                  type="button"
                  onClick={() => setShowLibraryShelf(false)}
                  title="Thu gọn danh sách văn bản để mở rộng khung đọc"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                  <span>Thu gọn</span>
                </button>
              )}
            </div>

            {/* Search & Filters */}
            <div className="mt-3 space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Tìm tên văn bản, số hiệu..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {listSearch && (
                  <button
                    type="button"
                    onClick={() => setListSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={fileTypeFilter}
                  onChange={(e) => setFileTypeFilter(e.target.value as 'ALL' | LegalFileType)}
                  aria-label="Lọc theo định dạng tệp"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="ALL">Mọi định dạng</option>
                  {(['pdf', 'docx', 'xlsx', 'csv'] as LegalFileType[]).map((ft) => (
                    <option key={ft} value={ft}>
                      {LEGAL_FILE_TYPE_LABELS[ft]}
                    </option>
                  ))}
                </select>

                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'ALL' | LegalDocumentCategory)
                  }
                  aria-label="Lọc theo loại văn bản"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="ALL">Mọi phân loại</option>
                  {(Object.keys(LEGAL_CATEGORY_LABELS) as LegalDocumentCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {LEGAL_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              {canManage && filteredDocsMeta.length > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="inline-flex items-center gap-1.5 font-medium hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {filteredDocsMeta.every((d) => selectedIds.has(d.id)) ? (
                      <CheckSquare className="h-3.5 w-3.5 text-blue-800 dark:text-blue-400" />
                    ) : (
                      <Square className="h-3.5 w-3.5" />
                    )}
                    <span>Chọn tất cả ({filteredDocsMeta.length})</span>
                  </button>
                  {selectedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* List Body */}
            <div className="mt-3 space-y-2 max-h-[68vh] overflow-y-auto pr-0.5">
              {loadingList ? (
                <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Đang tải kho văn bản...
                </div>
              ) : filteredDocsMeta.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-950/40">
                  <Scale className="mx-auto h-9 w-9 text-slate-400" />
                  <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {docsMeta.length === 0
                      ? 'Chưa có văn bản pháp luật nào trong thư viện'
                      : 'Không tìm thấy văn bản khớp bộ lọc'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Kéo thả hoặc nhấn &ldquo;Nhập PDF / Word / Excel&rdquo; để nạp Bộ luật Hình sự,
                    BLTTHS, Luật Cư trú... hoàn toàn offline.
                  </p>
                  {canManage && docsMeta.length === 0 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Tải lên văn bản đầu tiên</span>
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    activeDoc
                      ? 'space-y-2'
                      : 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'
                  }
                >
                  {filteredDocsMeta.map((doc) => {
                    const isCurrent = selectedDocId === doc.id;
                    const isChecked = selectedIds.has(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className={`group rounded-lg border p-3 transition-colors ${
                          isCurrent
                            ? 'border-blue-700 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => toggleSelectOne(doc.id)}
                              aria-label={`Chọn ${doc.title}`}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-blue-800 dark:hover:text-blue-400 cursor-pointer"
                            >
                              {isChecked ? (
                                <CheckSquare className="h-4 w-4 text-blue-800 dark:text-blue-400" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>
                          )}

                          <div
                            onClick={() => void openDocument(doc)}
                            className="min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${getFileTypeBadgeClass(
                                  doc.fileType
                                )}`}
                              >
                                {doc.fileType}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {LEGAL_CATEGORY_LABELS[doc.category]}
                              </span>
                              {doc.documentNumber && (
                                <span className="font-mono text-[10px] font-semibold text-blue-800 dark:text-blue-300">
                                  {doc.documentNumber}
                                </span>
                              )}
                            </div>

                            <h4 className="mt-1.5 line-clamp-2 text-xs font-bold leading-snug text-slate-900 dark:text-slate-100">
                              {doc.title}
                            </h4>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              {doc.summary}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-400 dark:text-slate-500">
                              <span>{formatFileSize(doc.fileSize)}</span>
                              {doc.pageCount && <span>{doc.pageCount} trang</span>}
                              {doc.sheetCount && <span>{doc.sheetCount} sheet</span>}
                              <span>{doc.keyPointCount} ý chính</span>
                              <span>{formatDateTimeShort(doc.importedAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => void openDocument(doc)}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 cursor-pointer"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>Mở đọc</span>
                          </button>
                          <button
                            type="button"
                            disabled={exportingDocx}
                            onClick={() => void handleExportDocx(doc)}
                            title="Xuất văn bản ra Word (.docx)"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                          >
                            <FileText className="h-3 w-3" />
                            <span>Word</span>
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmIds([doc.id])}
                              title="Xóa văn bản"
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Active Document Reader + Key Points Panel */}
        {(activeDoc || loadingDoc) && (
          <section
            className={`${
              showLibraryShelf ? 'lg:col-span-8 xl:col-span-9' : 'lg:col-span-12'
            } space-y-4`}
          >
            {loadingDoc ? (
              <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-2 text-center">
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-blue-800 dark:text-blue-400" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Đang tải toàn văn từ IndexedDB...
                  </p>
                </div>
              </div>
            ) : (
              activeDoc && (
                <>
                  {/* Document Toolbar */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!showLibraryShelf && (
                            <button
                              type="button"
                              onClick={() => setShowLibraryShelf(true)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                            >
                              <PanelLeftOpen className="h-3.5 w-3.5" />
                              <span>Kho văn bản</span>
                            </button>
                          )}
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${getFileTypeBadgeClass(
                              activeDoc.fileType
                            )}`}
                          >
                            {activeDoc.fileType}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {LEGAL_CATEGORY_LABELS[activeDoc.category]}
                          </span>
                          {activeDoc.documentNumber && (
                            <span className="font-mono text-xs font-semibold text-blue-800 dark:text-blue-300">
                              {activeDoc.documentNumber}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
                          {activeDoc.title}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Tệp nguồn: <span className="font-medium">{activeDoc.fileName}</span> ·{' '}
                          {activeDoc.summary}
                        </p>
                      </div>

                      {/* Reader Controls: Font size, Key Points toggle, Print, Export, Delete */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                          <button
                            type="button"
                            onClick={() => setFontSize((s) => Math.max(12, s - 1))}
                            title="Thu nhỏ cỡ chữ"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ZoomOut className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-2 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                            {fontSize}px
                          </span>
                          <button
                            type="button"
                            onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                            title="Phóng to cỡ chữ"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowKeyPointsPanel((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            showKeyPointsPanel
                              ? 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                          }`}
                        >
                          <ListTree className="h-3.5 w-3.5" />
                          <span>Ý chính ({activeDoc.keyPoints.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={handlePrintActiveDocument}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>In văn bản</span>
                        </button>

                        <button
                          type="button"
                          disabled={exportingDocx}
                          onClick={() => void handleExportDocx(activeDoc)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200 cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Xuất .docx</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            exportLegalKeyPointsToSpreadsheet(
                              activeDoc,
                              filteredKeyPoints,
                              'xlsx'
                            )
                          }
                          title="Xuất danh sách ý chính ra Excel (.xlsx)"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          <span>Ý chính (.xlsx)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            exportLegalKeyPointsToSpreadsheet(
                              activeDoc,
                              filteredKeyPoints,
                              'csv'
                            )
                          }
                          title="Xuất danh sách ý chính ra CSV"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                        >
                          <span>.csv</span>
                        </button>

                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmIds([activeDoc.id])}
                            title="Xóa văn bản này"
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Search & Chapter Filter Bar */}
                    <div className="mt-3.5 flex flex-col gap-2 border-t border-slate-100 pt-3.5 lg:flex-row lg:items-center dark:border-slate-800">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={docSearchQuery}
                          onChange={(e) => setDocSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              jumpToSearchResult(
                                e.shiftKey ? currentMatchPos - 1 : currentMatchPos + 1
                              );
                            }
                          }}
                          placeholder="Tra cứu nhanh từ khóa, điều khoản, tội danh, mức phạt (nhấn Enter để chuyển kết quả)..."
                          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        {docSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setDocSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 select-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={accentInsensitiveSearch}
                            onChange={(e) => setAccentInsensitiveSearch(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-800"
                          />
                          <span>Tìm không dấu</span>
                        </label>

                        {chapterOptions.length > 0 && (
                          <select
                            value={chapterFilterId}
                            onChange={(e) => setChapterFilterId(e.target.value)}
                            aria-label="Lọc theo Phần hoặc Chương"
                            className="max-w-[230px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          >
                            <option value="ALL">Tất cả Phần / Chương</option>
                            {chapterOptions.map((ch) => (
                              <option key={ch.id} value={ch.blockId}>
                                {ch.code} — {ch.title.slice(0, 50)}
                              </option>
                            ))}
                          </select>
                        )}

                        {docSearchQuery.trim() && (
                          <div className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                            <span className="font-mono tabular-nums px-1">
                              {searchMatches.length > 0
                                ? `${currentMatchPos + 1}/${searchMatches.length}`
                                : '0 kết quả'}
                            </span>
                            <button
                              type="button"
                              disabled={searchMatches.length === 0}
                              onClick={() => jumpToSearchResult(currentMatchPos - 1)}
                              title="Kết quả trước (Shift+Enter)"
                              className="rounded p-1 hover:bg-amber-200/70 disabled:opacity-40 dark:hover:bg-amber-900 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={searchMatches.length === 0}
                              onClick={() => jumpToSearchResult(currentMatchPos + 1)}
                              title="Kết quả tiếp theo (Enter)"
                              className="rounded p-1 hover:bg-amber-200/70 disabled:opacity-40 dark:hover:bg-amber-900 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {searchMatches.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  exportLegalSearchResultsToSpreadsheet(
                                    activeDoc,
                                    docSearchQuery.trim(),
                                    searchMatches,
                                    'xlsx'
                                  )
                                }
                                title="Xuất các đoạn khớp từ khóa ra Excel (.xlsx)"
                                className="ml-1 inline-flex items-center gap-1 rounded bg-amber-200/80 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-300 dark:bg-amber-900 dark:text-amber-100 cursor-pointer"
                              >
                                <Download className="h-3 w-3" />
                                <span>Xuất KQ</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Reader Split: Key Points + Document Body */}
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                    {/* Key Points / Outline Sidebar */}
                    {showKeyPointsPanel && (
                      <aside className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                              Ý chính &amp; Mục lục ({filteredKeyPoints.length})
                            </h4>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleOpenManualKeyPointForm()}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-200 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Thêm ý chính</span>
                            </button>
                          )}
                        </div>

                        {/* Manual Key Point Composer */}
                        {addingManualKeyPoint && canManage && (
                          <form
                            onSubmit={handleSaveManualKeyPoint}
                            className="mt-3 space-y-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/40"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-900 dark:text-blue-200">
                              <span>Ghim ý chính thủ công</span>
                              <button
                                type="button"
                                onClick={() => setAddingManualKeyPoint(false)}
                                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={manualTitle}
                              onChange={(e) => setManualTitle(e.target.value)}
                              placeholder="Tiêu đề ý chính (VD: Thẩm quyền tạm giữ người...)"
                              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <textarea
                              rows={2}
                              value={manualSummary}
                              onChange={(e) => setManualSummary(e.target.value)}
                              placeholder="Tóm tắt nội dung cần lưu ý..."
                              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAddingManualKeyPoint(false)}
                                className="rounded px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 cursor-pointer"
                              >
                                Hủy
                              </button>
                              <button
                                type="submit"
                                className="rounded bg-blue-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 cursor-pointer"
                              >
                                Lưu ý chính
                              </button>
                            </div>
                          </form>
                        )}

                        {/* Key Point Filter Tabs */}
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {(
                            [
                              { id: 'ALL', label: 'Tất cả' },
                              { id: 'STRUCTURE', label: 'Chương/Phần' },
                              { id: 'ARTICLES', label: 'Điều' },
                              { id: 'TOPICS', label: 'Ý nổi bật' },
                              { id: 'MANUAL', label: 'Ghi chú' },
                            ] as { id: KeyPointFilterTab; label: string }[]
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setKeyPointTab(tab.id)}
                              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                keyPointTab === tab.id
                                  ? 'bg-blue-900 text-white dark:bg-blue-600'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        <div className="relative mt-2.5">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={keyPointFilterText}
                            onChange={(e) => setKeyPointFilterText(e.target.value)}
                            placeholder="Lọc nhanh số Điều hoặc chủ đề..."
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          {keyPointFilterText && (
                            <button
                              type="button"
                              onClick={() => setKeyPointFilterText('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Key Point List */}
                        <div className="mt-3 max-h-[64vh] space-y-1.5 overflow-y-auto pr-1">
                          {filteredKeyPoints.length === 0 ? (
                            <p className="py-8 text-center text-xs text-slate-400">
                              Không có mục nào phù hợp bộ lọc.
                            </p>
                          ) : (
                            filteredKeyPoints.map((kp) => {
                              const isHighlighted = highlightedBlockId === kp.blockId;
                              return (
                                <div
                                  key={kp.id}
                                  className={`group flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                                    isHighlighted
                                      ? 'border-amber-400 bg-amber-50/90 dark:border-amber-600 dark:bg-amber-950/40'
                                      : 'border-slate-100 bg-slate-50/60 hover:border-blue-200 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => scrollToBlock(kp.blockId)}
                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                          kp.kind === 'phan' || kp.kind === 'chuong'
                                            ? 'bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                            : kp.kind === 'dieu'
                                              ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300'
                                              : kp.kind === 'manual'
                                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                                                : 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                                        }`}
                                      >
                                        {kp.code}
                                      </span>
                                      {kp.pageNumber && (
                                        <span className="font-mono text-[10px] text-slate-400">
                                          Tr.{kp.pageNumber}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1 text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
                                      {kp.title}
                                    </p>
                                    {kp.summary && (
                                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                                        {kp.summary}
                                      </p>
                                    )}
                                  </button>

                                  <div className="flex shrink-0 items-center gap-1">
                                    {kp.isManual && canManage && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteManualKeyPoint(kp.id)}
                                        title="Xóa ghi chú"
                                        className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-700 cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    )}
                                    <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-blue-700" />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </aside>
                    )}

                    {/* Main Document Content Reader */}
                    <div
                      className={`${
                        showKeyPointsPanel ? 'xl:col-span-8' : 'xl:col-span-12'
                      } rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900`}
                    >
                      <div className="max-h-[72vh] space-y-2.5 overflow-y-auto pr-2">
                        {visibleBlocks.map((block) => {
                          if (block.kind === 'page_break') {
                            return (
                              <div
                                key={block.id}
                                className="my-4 flex items-center gap-3 text-[11px] font-medium text-slate-400 select-none"
                              >
                                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                                <span className="font-mono">{block.text}</span>
                                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                              </div>
                            );
                          }

                          const isActiveTarget = highlightedBlockId === block.id;
                          const isCurrentMatch = activeSearchMatchBlockId === block.id;
                          const isMatchedByQuery =
                            Boolean(docSearchQuery.trim()) &&
                            blockContainsQuery(block, docSearchQuery.trim(), accentInsensitiveSearch);

                          const highlightBoxClass = isActiveTarget
                            ? 'ring-2 ring-amber-400 bg-amber-50/90 dark:bg-amber-950/35'
                            : isMatchedByQuery
                              ? 'bg-yellow-50/70 dark:bg-amber-950/20'
                              : '';

                          if (block.kind === 'table') {
                            return (
                              <div
                                key={block.id}
                                ref={(el) => {
                                  if (el) blockRefsMap.current.set(block.id, el);
                                  else blockRefsMap.current.delete(block.id);
                                }}
                                className={`group relative rounded-lg p-2 transition-colors ${highlightBoxClass}`}
                              >
                                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                                  <table className="w-full border-collapse text-left text-xs">
                                    {block.headers && block.headers.length > 0 && (
                                      <thead className="bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                                        <tr>
                                          {block.headers.map((h, hIdx) => (
                                            <th
                                              key={hIdx}
                                              className="border-b border-r border-slate-200 px-3 py-2 font-semibold last:border-r-0 dark:border-slate-700"
                                            >
                                              <HighlightedText
                                                text={h}
                                                query={docSearchQuery}
                                                accentInsensitive={accentInsensitiveSearch}
                                                isCurrentMatchBlock={isCurrentMatch}
                                              />
                                            </th>
                                          ))}
                                        </tr>
                                      </thead>
                                    )}
                                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                      {(block.rows || []).map((row, rIdx) => (
                                        <tr
                                          key={rIdx}
                                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                                        >
                                          {row.map((cell, cIdx) => (
                                            <td
                                              key={cIdx}
                                              className="border-r border-slate-200 px-3 py-2 align-top whitespace-pre-line text-slate-800 last:border-r-0 dark:border-slate-800 dark:text-slate-200"
                                              style={{ fontSize: `${Math.max(12, fontSize - 2)}px` }}
                                            >
                                              <HighlightedText
                                                text={cell}
                                                query={docSearchQuery}
                                                accentInsensitive={accentInsensitiveSearch}
                                                isCurrentMatchBlock={isCurrentMatch}
                                              />
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={block.id}
                              ref={(el) => {
                                if (el) blockRefsMap.current.set(block.id, el);
                                else blockRefsMap.current.delete(block.id);
                              }}
                              className={`group relative rounded-lg px-3 py-1.5 transition-colors ${highlightBoxClass}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div
                                  className={`min-w-0 flex-1 whitespace-pre-line leading-relaxed ${
                                    block.kind === 'heading'
                                      ? block.level === 1
                                        ? 'text-center font-bold uppercase tracking-wide text-red-800 dark:text-red-300'
                                        : block.level === 2
                                          ? 'font-bold text-blue-900 dark:text-blue-300'
                                          : 'font-semibold text-slate-900 dark:text-slate-100'
                                      : block.kind === 'article'
                                        ? 'font-semibold text-slate-950 dark:text-white'
                                        : 'text-slate-800 dark:text-slate-200'
                                  }`}
                                  style={{
                                    fontSize:
                                      block.kind === 'heading'
                                        ? `${fontSize + (block.level === 1 ? 3 : 1)}px`
                                        : `${fontSize}px`,
                                  }}
                                >
                                  <HighlightedText
                                    text={block.text}
                                    query={docSearchQuery}
                                    accentInsensitive={accentInsensitiveSearch}
                                    isCurrentMatchBlock={isCurrentMatch}
                                  />
                                </div>

                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenManualKeyPointForm(block)}
                                    title="Ghim đoạn này thành ý chính"
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0 rounded p-1 text-slate-400 transition-opacity hover:bg-blue-50 hover:text-blue-800 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <BookmarkPlus className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {blocksInActiveChapter.length > visibleBlockLimit && (
                          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                            <span className="text-xs text-slate-500">
                              Đang hiển thị {visibleBlockLimit} / {blocksInActiveChapter.length} đoạn
                            </span>
                            <button
                              type="button"
                              onClick={() => setVisibleBlockLimit((n) => n + 250)}
                              className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 cursor-pointer"
                            >
                              Tải thêm 250 đoạn
                            </button>
                            <button
                              type="button"
                              onClick={() => setVisibleBlockLimit(blocksInActiveChapter.length)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                            >
                              Hiển thị toàn bộ
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )
            )}
          </section>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmIds && deleteConfirmIds.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Xác nhận xóa văn bản pháp luật
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Bạn có chắc muốn xóa{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {deleteConfirmIds.length} văn bản
                  </strong>{' '}
                  đã chọn khỏi bộ nhớ IndexedDB? Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteConfirmIds(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteDocs()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Xóa vĩnh viễn</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Backup Confirmation Modal */}
      {pendingBackupPayload !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Khôi phục Thư viện pháp luật
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Chọn cách nhập dữ liệu từ tệp sao lưu: <strong>Gộp thêm</strong> vào thư viện hiện có
              hoặc <strong>Thay thế toàn bộ</strong> dữ liệu hiện tại.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => setPendingBackupPayload(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => void handleConfirmRestoreBackup('replace')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Thay thế toàn bộ</span>
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => void handleConfirmRestoreBackup('merge')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 cursor-pointer"
              >
                {restoringBackup && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Gộp thêm vào thư viện</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean A4 Print Portal (visible only during window.print()) */}
      {activeDoc &&
        createPortal(
          <div className="legal-print-portal hidden print:block">
            <div className="mb-4 border-b-2 border-slate-900 pb-3 text-center">
              <h1 className="text-lg font-bold uppercase">{activeDoc.title}</h1>
              <p className="mt-1 text-xs text-slate-700">
                {[
                  LEGAL_CATEGORY_LABELS[activeDoc.category],
                  activeDoc.documentNumber ? `Số hiệu: ${activeDoc.documentNumber}` : '',
                  activeDoc.issuedYear ? `Năm: ${activeDoc.issuedYear}` : '',
                  `Nguồn: ${activeDoc.fileName}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div className="space-y-2 text-[13pt] leading-relaxed">
              {blocksInActiveChapter.map((block) => {
                if (block.kind === 'page_break') return null;
                if (block.kind === 'table') {
                  return (
                    <table key={`print-${block.id}`} className="my-3 w-full text-[10.5pt]">
                      {block.headers && block.headers.length > 0 && (
                        <thead>
                          <tr>
                            {block.headers.map((h, i) => (
                              <th key={i} className="bg-slate-100 font-bold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {(block.rows || []).map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="whitespace-pre-line">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                }

                return (
                  <p
                    key={`print-${block.id}`}
                    className={
                      block.kind === 'heading'
                        ? block.level === 1 || block.level === 2
                          ? 'mt-4 text-center font-bold uppercase'
                          : 'mt-3 font-bold'
                        : block.kind === 'article'
                          ? 'mt-2.5 font-bold'
                          : 'text-justify'
                    }
                  >
                    {block.text}
                  </p>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
