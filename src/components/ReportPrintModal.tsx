import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Download,
  FileDown,
  FileText,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Save,
  Square,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { downloadFile } from '../db/storage';
import { Subject } from '../types';
import { printHtmlDocumentA4 } from '../utils/printA4';
import { recordAuditEvent } from '../utils/activityAuditService';
import {
  PrintPreferences,
  getActivePrinterLabel,
  readPrintPreferences,
  writePrintPreferences,
} from '../utils/printerPrefs';
import { PrinterSettingsSidebar } from './PrinterSettingsSidebar';
import {
  A4Orientation,
  DEFAULT_VISIBLE_COLUMNS,
  SUBJECT_PRINT_COLUMNS,
  SubjectListColumnKey,
  buildReportA4Html,
  buildReportDocumentData,
  exportReportToDocx,
} from '../utils/reportExport';
import {
  ReportContentSettings,
  areReportSettingsEqual,
  formatCurrentReportDateText,
  loadPersistentReportSettings,
  readCachedReportSettings,
  resetPersistentReportSettings,
  savePersistentReportSettings,
} from '../utils/reportSettings';

export type { A4Orientation, SubjectListColumnKey };
export { SUBJECT_PRINT_COLUMNS, DEFAULT_VISIBLE_COLUMNS };

interface ReportPrintModalProps {
  open: boolean;
  mode: 'summary' | 'by_category';
  categoryTitle: string;
  categorySlug: string;
  filteredSubjects: Subject[];
  onClose: () => void;
}

const TIMES_NEW_ROMAN_FONT = '"Times New Roman", Times, Georgia, serif';

export const ReportPrintModal: React.FC<ReportPrintModalProps> = ({
  open,
  mode,
  categoryTitle,
  categorySlug,
  filteredSubjects,
  onClose,
}) => {
  const { subjects, sectors, officers, logs, settings, showToast } = useApp();

  const initialCached = useMemo(() => readCachedReportSettings(), []);
  const [savedReportSettings, setSavedReportSettings] = useState<ReportContentSettings>(
    () => initialCached.settings
  );
  const [draftReportSettings, setDraftReportSettings] = useState<ReportContentSettings>(
    () => initialCached.settings
  );
  const [isSavingReportSettings, setIsSavingReportSettings] = useState(false);
  const [isResettingReportSettings, setIsResettingReportSettings] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [orientation, setOrientation] = useState<A4Orientation>(() =>
    initialCached.hasCustomSettings
      ? initialCached.settings.defaultOrientation
      : mode === 'by_category'
        ? 'landscape'
        : 'portrait'
  );
  const [visibleColumns, setVisibleColumns] = useState<SubjectListColumnKey[]>(
    DEFAULT_VISIBLE_COLUMNS
  );
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [fallbackPrintUrl, setFallbackPrintUrl] = useState<string | null>(null);
  const [printerPrefs, setPrinterPrefs] = useState<PrintPreferences>(() => readPrintPreferences());
  const [showPrinterPanel, setShowPrinterPanel] = useState(true);
  const printableRef = useRef<HTMLDivElement | null>(null);
  const isOpenRef = useRef(open);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const fallbackBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    isOpenRef.current = open;
  }, [open]);

  const revokeFallbackBlobUrl = () => {
    if (fallbackBlobUrlRef.current) {
      URL.revokeObjectURL(fallbackBlobUrlRef.current);
      fallbackBlobUrlRef.current = null;
    }
    setFallbackPrintUrl(null);
  };

  useEffect(() => {
    if (!saveSuccessNotice) return;
    const timer = window.setTimeout(() => setSaveSuccessNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [saveSuccessNotice]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setShowResetConfirm(false);
    setSaveSuccessNotice(null);

    const cached = readCachedReportSettings();
    setSavedReportSettings(cached.settings);
    setDraftReportSettings(cached.settings);
    setOrientation(
      cached.hasCustomSettings
        ? cached.settings.defaultOrientation
        : mode === 'by_category'
          ? 'landscape'
          : 'portrait'
    );

    void loadPersistentReportSettings().then((result) => {
      if (!active) return;
      setSavedReportSettings(result.settings);
      setDraftReportSettings(result.settings);
      setOrientation(
        result.hasCustomSettings
          ? result.settings.defaultOrientation
          : mode === 'by_category'
            ? 'landscape'
            : 'portrait'
      );
    });

    return () => {
      active = false;
    };
  }, [mode, open]);

  const isReportSettingsDirty = useMemo(
    () => !areReportSettingsEqual(draftReportSettings, savedReportSettings),
    [draftReportSettings, savedReportSettings]
  );

  const activeColumns = useMemo(
    () => SUBJECT_PRINT_COLUMNS.filter((c) => visibleColumns.includes(c.key)),
    [visibleColumns]
  );

  // Single source of truth for Print Preview, Direct A4 Print, A4 HTML Download, and .docx Export
  const reportData = useMemo(
    () =>
      buildReportDocumentData({
        mode,
        orientation,
        categoryTitle,
        categorySlug,
        activeColumns,
        filteredSubjects,
        subjects,
        sectors,
        officers,
        logs,
        settings,
        reportSettings: draftReportSettings,
      }),
    [
      mode,
      orientation,
      categoryTitle,
      categorySlug,
      activeColumns,
      filteredSubjects,
      subjects,
      sectors,
      officers,
      logs,
      settings,
      draftReportSettings,
    ]
  );

  const syncDynamicPageStyle = (
    targetOrientation: A4Orientation,
    margins: { top: number; right: number; bottom: number; left: number }
  ) => {
    let styleEl = document.getElementById('dynamic-a4-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-a4-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: A4 ${targetOrientation}; margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm; } }`;
  };

  useEffect(() => {
    revokeFallbackBlobUrl();
  }, [open, mode, orientation, visibleColumns]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-report');
    syncDynamicPageStyle(orientation, reportData.marginsMm);

    return () => {
      printCleanupRef.current?.();
      printCleanupRef.current = null;
      revokeFallbackBlobUrl();
      document.body.classList.remove('printing-report');
      document.getElementById('dynamic-a4-page-style')?.remove();
    };
  }, [open, orientation, reportData.marginsMm]);

  if (!open) return null;

  const updatePrinterPrefs = (partial: Partial<PrintPreferences>) => {
    setPrinterPrefs((prev) => {
      const next = { ...prev, ...partial };
      writePrintPreferences(next);
      return next;
    });
  };

  const updateDraftReportField = <K extends keyof ReportContentSettings>(
    key: K,
    value: ReportContentSettings[K]
  ) => {
    setSaveSuccessNotice(null);
    setDraftReportSettings((prev) => ({
      ...prev,
      [key]: value,
    }));
    if (key === 'defaultOrientation') {
      setOrientation(value as A4Orientation);
    }
  };

  const handleSaveReportDefaults = async () => {
    if (isSavingReportSettings || isResettingReportSettings) return;
    setIsSavingReportSettings(true);
    setShowResetConfirm(false);
    try {
      const result = await savePersistentReportSettings(draftReportSettings);
      setSavedReportSettings(result.settings);
      setDraftReportSettings(result.settings);
      setOrientation(result.settings.defaultOrientation);
      const noticeMsg = result.persistedToDisk
        ? '✓ Đã lưu cấu hình báo cáo vào ổ cứng'
        : '✓ Đã lưu cấu hình mặc định (bộ nhớ cục bộ)';
      setSaveSuccessNotice(noticeMsg);
      showToast(noticeMsg);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'SETTINGS_APPEARANCE',
        module: 'Báo cáo & Thống kê',
        targetLabel: 'Cấu hình nội dung báo cáo',
        summary: `Lưu mặc định nội dung báo cáo (${result.settings.coQuanChuQuan} — ${result.settings.donViThucHien}).`,
      });
    } catch {
      showToast('Không thể lưu cấu hình báo cáo. Vui lòng thử lại.', 'error');
    } finally {
      setIsSavingReportSettings(false);
    }
  };

  const handleConfirmResetReportDefaults = async () => {
    if (isResettingReportSettings || isSavingReportSettings) return;
    setIsResettingReportSettings(true);
    try {
      const result = await resetPersistentReportSettings();
      setSavedReportSettings(result.settings);
      setDraftReportSettings(result.settings);
      setOrientation(mode === 'by_category' ? 'landscape' : result.settings.defaultOrientation);
      setShowResetConfirm(false);
      setSaveSuccessNotice('✓ Đã khôi phục cấu hình mặc định ban đầu');
      showToast('Đã khôi phục cấu hình báo cáo mặc định.');
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'SETTINGS_APPEARANCE',
        module: 'Báo cáo & Thống kê',
        targetLabel: 'Cấu hình nội dung báo cáo',
        summary: 'Khôi phục cấu hình nội dung báo cáo về mặc định hệ thống.',
      });
    } catch {
      showToast('Không thể khôi phục cấu hình mặc định.', 'error');
    } finally {
      setIsResettingReportSettings(false);
    }
  };

  const activePrinterLabel = getActivePrinterLabel(printerPrefs);

  const toggleColumn = (key: SubjectListColumnKey) => {
    setVisibleColumns((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((k) => k !== key);
      }
      const next = [...prev, key];
      return SUBJECT_PRINT_COLUMNS.map((c) => c.key).filter((k) => next.includes(k));
    });
  };

  const handlePrintNowA4 = () => {
    const safeRowsCount =
      reportData.mode === 'summary'
        ? reportData.summary.sectorRows.length
        : reportData.list.rows.length;

    console.log('[ReportPrintModal] Bắt đầu In ngay (A4):', {
      mode: reportData.mode,
      orientation,
      marginsMm: reportData.marginsMm,
      rows: safeRowsCount,
      hasPrintableElement: Boolean(printableRef.current),
    });

    if (!printableRef.current) {
      showToast('Không tìm thấy vùng nội dung bản in A4.', 'error');
      return;
    }

    if (typeof window === 'undefined' || typeof window.print !== 'function') {
      showToast(
        'Trình duyệt hiện tại không hỗ trợ lệnh in trực tiếp. Vui lòng dùng nút "Tải bản in A4".',
        'error'
      );
      return;
    }

    if (printerPrefs.forceStandaloneTab || printerPrefs.copies > 1) {
      const rawHtml = buildReportA4Html(reportData, { showToolbar: false });
      printHtmlDocumentA4(rawHtml, {
        printerLabel: printerPrefs.printerMode === 'system' ? undefined : activePrinterLabel,
        copies: printerPrefs.copies,
        forceStandaloneTab: printerPrefs.forceStandaloneTab,
        onFallbackTab: (url) => {
          setFallbackPrintUrl(url);
          showToast('Đang mở hộp thoại chọn máy in ở tab in A4...');
        },
      });
      return;
    }

    // Ensure print classes and dynamic @page orientation/margins are active right before window.print()
    document.body.classList.add('printing-report');
    syncDynamicPageStyle(orientation, reportData.marginsMm);
    // Force synchronous layout/style recalculation so @page and print styles apply immediately
    void printableRef.current.offsetHeight;

    setIsPrinting(true);
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'PRINT_A4',
      module: 'Báo cáo & Thống kê',
      targetLabel: reportData.docAbstract,
      summary: `In ngay A4 báo cáo: "${reportData.docAbstract}" (Khổ ${orientation === 'landscape' ? 'Ngang' : 'Dọc'}${printerPrefs.printerMode === 'system' ? '' : `, máy in: ${activePrinterLabel}`}).`,
    });

    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    let printLifecycleStarted = false;
    let cleanedUp = false;
    let fallbackTimer: number | null = null;
    const prevOnAfterPrint = window.onafterprint;

    const cleanupAfterPrint = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      window.onafterprint = prevOnAfterPrint;
      printCleanupRef.current = null;
      setIsPrinting(false);
      if (isOpenRef.current) {
        document.body.classList.add('printing-report');
      } else {
        document.body.classList.remove('printing-report');
      }
    };

    printCleanupRef.current = cleanupAfterPrint;

    const handleBeforePrint = () => {
      printLifecycleStarted = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    };

    const handleAfterPrint = () => {
      printLifecycleStarted = true;
      cleanupAfterPrint();
    };

    window.addEventListener('beforeprint', handleBeforePrint, { once: true });
    window.addEventListener('afterprint', handleAfterPrint, { once: true });
    window.onafterprint = (ev: Event) => {
      handleAfterPrint();
      if (typeof prevOnAfterPrint === 'function') {
        prevOnAfterPrint.call(window, ev);
      }
    };

    const launchStandalonePrinterTab = () => {
      try {
        revokeFallbackBlobUrl();
        const standaloneHtml = buildReportA4Html(reportData, {
          showToolbar: true,
          autoPrint: true,
        });
        const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        fallbackBlobUrlRef.current = blobUrl;
        setFallbackPrintUrl(blobUrl);

        // Trigger new non-sandboxed tab synchronously within user click gesture so window.print() opens the printer selection UI
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        showToast('Đang mở hộp thoại chọn máy in ở tab in A4...');
      } catch (fallbackErr) {
        console.error('[ReportPrintModal] Không thể mở tab chọn máy in:', fallbackErr);
        showToast('Không thể mở tab chọn máy in. Vui lòng dùng nút "Tải bản in A4".', 'error');
      }
    };

    const startTime = Date.now();
    try {
      window.focus();
      window.print();
      const elapsed = Date.now() - startTime;

      if (isInIframe && !printLifecycleStarted && elapsed < 60) {
        console.warn(
          '[ReportPrintModal] window.print() bị chặn trong iframe, chuyển sang tab in độc lập để hiện hộp thoại chọn máy in.'
        );
        cleanupAfterPrint();
        launchStandalonePrinterTab();
      } else {
        fallbackTimer = window.setTimeout(cleanupAfterPrint, 1500);
      }
    } catch (error) {
      console.error('[ReportPrintModal] Lỗi khi gọi window.print():', error);
      cleanupAfterPrint();
      launchStandalonePrinterTab();
    }
  };

  const handleExportDocx = async () => {
    if (isExportingDocx) return;
    setIsExportingDocx(true);
    try {
      await exportReportToDocx(reportData);
      showToast(
        `Đã xuất file Word (${reportData.fileBaseName}.docx · A4 ${orientation === 'landscape' ? 'Ngang' : 'Dọc'})`
      );
    } catch (error) {
      console.error('Export docx failed:', error);
      showToast('Không thể xuất file Word (.docx). Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleDownloadA4Html = () => {
    const fullHtml = buildReportA4Html(reportData, { showToolbar: true });
    const fileName = `${reportData.fileBaseName}.html`;
    downloadFile(fileName, fullHtml, 'text/html;charset=utf-8');
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'PRINT_A4',
      module: 'Báo cáo & Thống kê',
      targetLabel: fileName,
      summary: `Tải tệp bản in A4 HTML: ${fileName} (${orientation === 'landscape' ? 'Khổ ngang' : 'Khổ dọc'}).`,
    });
    showToast(`Đã tải tệp bản in A4 (${orientation === 'landscape' ? 'Khổ ngang' : 'Khổ dọc'})`);
  };

  const { marginsMm, pageSizeMm, header, docType, docAbstract, docSubtitle } = reportData;

  const modalContent = (
    <div className="report-print-portal fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-2 sm:p-4">
      <div className="report-print-container flex h-[92vh] max-h-[95vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Top Controls Bar */}
        <div className="no-print shrink-0 border-b border-slate-200 px-4 py-3 sm:px-6 space-y-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <FileText className="h-4 w-4 shrink-0 text-blue-900 dark:text-blue-400" />
              <div>
                <span className="font-semibold">
                  {mode === 'summary'
                    ? 'Bản in A4 — Báo cáo tổng hợp địa bàn'
                    : `Bản in A4 — Danh sách đối tượng (${filteredSubjects.length} hồ sơ)`}
                </span>
                <span className="ml-2 hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400">
                  (Chuẩn NĐ 30/2020/NĐ-CP · Lề T:{marginsMm.left} P:{marginsMm.right} Trên:{marginsMm.top} Dưới:{marginsMm.bottom}mm)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* 1. Orientation Segmented Switch */}
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setOrientation('landscape')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    orientation === 'landscape'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  A4 Ngang
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation('portrait')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    orientation === 'portrait'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  A4 Dọc
                </button>
              </div>

              {/* 1b. Toggle Printer Panel */}
              <button
                type="button"
                onClick={() => setShowPrinterPanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  showPrinterPanel
                    ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                }`}
              >
                {showPrinterPanel ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
                <span>{showPrinterPanel ? 'Ẩn cài đặt in' : 'Cài đặt báo cáo & in'}</span>
              </button>

              {/* 2. Primary Print Now Button */}
              <button
                type="button"
                onClick={handlePrintNowA4}
                disabled={isPrinting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-70 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                <span>{isPrinting ? 'Đang mở lệnh in...' : 'In ngay (A4)'}</span>
              </button>

              {/* 3. Export .docx Button */}
              <button
                type="button"
                onClick={handleExportDocx}
                disabled={isExportingDocx}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900/30 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-500/40 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/50 whitespace-nowrap"
              >
                {isExportingDocx ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="h-4 w-4" />
                )}
                <span>{isExportingDocx ? 'Đang xuất...' : 'Xuất .docx'}</span>
              </button>

              {/* 4. Download Printable HTML Button */}
              <button
                type="button"
                onClick={handleDownloadA4Html}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Tải bản in A4</span>
              </button>

              {/* 5. Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <X className="h-4 w-4" />
                <span>Đóng</span>
              </button>
            </div>
          </div>

          {/* Column Visibility Controls (Subject List Mode) */}
          {mode === 'by_category' && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <span className="mr-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Chọn cột hiển thị ({activeColumns.length}/{SUBJECT_PRINT_COLUMNS.length}):
              </span>
              {SUBJECT_PRINT_COLUMNS.map((col) => {
                const active = visibleColumns.includes(col.key);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleColumn(col.key)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="h-3 w-3 shrink-0" />
                    ) : (
                      <Square className="h-3 w-3 shrink-0" />
                    )}
                    <span>{col.label}</span>
                  </button>
                );
              })}

              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVisibleColumns(SUBJECT_PRINT_COLUMNS.map((c) => c.key))}
                  className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Mặc định</span>
                </button>
              </div>
            </div>
          )}
          {/* Fallback Printer Dialog Banner (shown when embedded iframe blocks window.print) */}
          {fallbackPrintUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-950 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-100">
              <span>
                Nếu trình duyệt chưa tự mở cửa sổ chọn máy in do khung xem trước chặn popup, hãy bấm nút bên phải:
              </span>
              <a
                href={fallbackPrintUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Mở giao diện chọn máy in</span>
              </a>
            </div>
          )}
        </div>

        {/* Split Body: Printer Settings Sidebar + Scrollable A4 Print Preview Viewport */}
        <div className="report-print-body flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {showPrinterPanel && (
            <PrinterSettingsSidebar
              prefs={printerPrefs}
              onUpdatePrefs={updatePrinterPrefs}
              orientation={orientation}
              onChangeOrientation={setOrientation}
              showMarginSelector={false}
              isPrinting={isPrinting}
              onPrintNow={handlePrintNowA4}
              reportSettingsDirty={isReportSettingsDirty}
              defaultTab="content"
              reportContentPanel={
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-[#1E3A2F] dark:text-emerald-300">
                        Cài đặt nội dung báo cáo
                      </h4>
                      {isReportSettingsDirty && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          Chưa lưu
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Lưu xuống ổ cứng để tự động nạp sẵn cho các lần mở phần mềm sau.
                    </p>
                  </div>

                  {isReportSettingsDirty && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Có thay đổi chưa lưu mặc định</span>
                    </div>
                  )}

                  {saveSuccessNotice && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{saveSuccessNotice}</span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Cơ quan chủ quản
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.coQuanChuQuan}
                        onChange={(e) => updateDraftReportField('coQuanChuQuan', e.target.value)}
                        placeholder="VD: CÔNG AN PHƯỜNG..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Đơn vị thực hiện
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.donViThucHien}
                        onChange={(e) => updateDraftReportField('donViThucHien', e.target.value)}
                        placeholder="VD: TỔ CẢNH SÁT KHU VỰC"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Số báo cáo
                        </label>
                        <input
                          type="text"
                          value={draftReportSettings.soBaoCao}
                          onChange={(e) => updateDraftReportField('soBaoCao', e.target.value)}
                          placeholder=".../BC-CSKV"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Địa danh
                        </label>
                        <input
                          type="text"
                          value={draftReportSettings.diaDanh}
                          onChange={(e) => updateDraftReportField('diaDanh', e.target.value)}
                          placeholder="Địa bàn cơ sở"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-950/60">
                      <label className="flex cursor-pointer items-start gap-2 text-[11px] font-medium text-slate-800 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={draftReportSettings.autoDate}
                          onChange={(e) => updateDraftReportField('autoDate', e.target.checked)}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-[#1E3A2F]"
                        />
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#2E5A44]" />
                          <span>Tự động lấy ngày tháng hiện tại của máy</span>
                        </span>
                      </label>
                      {draftReportSettings.autoDate ? (
                        <p className="pl-5 text-[11px] italic text-slate-600 dark:text-slate-400">
                          Hiển thị hôm nay:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {draftReportSettings.diaDanh.trim() || 'Địa bàn cơ sở'},{' '}
                            {formatCurrentReportDateText()}
                          </strong>
                        </p>
                      ) : (
                        <input
                          type="text"
                          value={draftReportSettings.customDateText}
                          onChange={(e) =>
                            updateDraftReportField('customDateText', e.target.value)
                          }
                          placeholder={`VD: ${formatCurrentReportDateText()}`}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Quốc hiệu
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.quocHieu}
                        onChange={(e) => updateDraftReportField('quocHieu', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Tiêu ngữ
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.tieuNgu}
                        onChange={(e) => updateDraftReportField('tieuNgu', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Chức danh người ký
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.chucDanhNguoiKy}
                        onChange={(e) =>
                          updateDraftReportField('chucDanhNguoiKy', e.target.value)
                        }
                        placeholder="TRƯỞNG CÔNG AN PHƯỜNG"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Họ tên người ký
                      </label>
                      <input
                        type="text"
                        value={draftReportSettings.hoTenNguoiKy}
                        onChange={(e) => updateDraftReportField('hoTenNguoiKy', e.target.value)}
                        placeholder="VD: Trung tá Nguyễn Văn A (có thể để trống)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E3A2F] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Khổ giấy mặc định khi mở in
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'portrait', label: 'A4 Dọc' },
                            { id: 'landscape', label: 'A4 Ngang' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateDraftReportField('defaultOrientation', opt.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              draftReportSettings.defaultOrientation === opt.id
                                ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white dark:border-emerald-600 dark:bg-emerald-700'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Save Default & Reset Default Actions */}
                  <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={handleSaveReportDefaults}
                      disabled={isSavingReportSettings || isResettingReportSettings}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E3A2F] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2E5A44] disabled:opacity-65 dark:bg-emerald-700 dark:hover:bg-emerald-600"
                    >
                      {isSavingReportSettings ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isSavingReportSettings ? 'Đang lưu vào ổ cứng...' : 'Lưu mặc định'}
                      </span>
                    </button>

                    {!showResetConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowResetConfirm(true)}
                        disabled={isSavingReportSettings || isResettingReportSettings}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Khôi phục mặc định</span>
                      </button>
                    ) : (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 space-y-2 dark:border-rose-800 dark:bg-rose-950/40">
                        <p className="text-[11px] font-medium text-rose-900 dark:text-rose-200">
                          Đưa toàn bộ nội dung báo cáo về mặc định hệ thống và cập nhật tệp ổ cứng?
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={handleConfirmResetReportDefaults}
                            disabled={isResettingReportSettings}
                            className="rounded-md bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                          >
                            {isResettingReportSettings ? 'Đang đặt lại...' : 'Xác nhận đặt lại'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowResetConfirm(false)}
                            disabled={isResettingReportSettings}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              }
            />
          )}

          <div className="report-print-scroll min-h-0 flex-1 overflow-auto bg-[#f1f5f9] p-4 sm:p-6">
            <div className="no-print mx-auto mb-3 flex max-w-[297mm] flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs">
              <span>
                Đang xem trước · Máy in:{' '}
                <strong className="text-slate-900">{activePrinterLabel}</strong>
              </span>
              <span className="font-mono tabular-nums">
                {orientation === 'landscape' ? 'A4 Ngang' : 'A4 Dọc'} · Lề {marginsMm.top}/
                {marginsMm.right}/{marginsMm.bottom}/{marginsMm.left}mm · {printerPrefs.copies} bản ·{' '}
                {printerPrefs.previewZoom}%
              </span>
            </div>

            <div className="report-print-center mx-auto w-fit">
              <div
                id="printable-a4-content"
                ref={printableRef}
                className="border border-slate-300 bg-white shadow-md"
                style={{
                  width: `${pageSizeMm.width}mm`,
                  minHeight: `${pageSizeMm.height}mm`,
                  padding: `${marginsMm.top}mm ${marginsMm.right}mm ${marginsMm.bottom}mm ${marginsMm.left}mm`,
                  fontFamily: TIMES_NEW_ROMAN_FONT,
                  color: '#000000',
                  fontSize: '13pt',
                  lineHeight: 1.25,
                  zoom: printerPrefs.previewZoom / 100,
                }}
              >
            {/* NĐ 30/2020/NĐ-CP Administrative Header (2-Column Borderless Table) */}
            <table className="w-full border-collapse" style={{ marginBottom: '12pt' }}>
              <tbody>
                <tr>
                  <td
                    style={{
                      width: '44%',
                      verticalAlign: 'top',
                      textAlign: 'center',
                      padding: 0,
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '12pt',
                        fontWeight: 400,
                        textTransform: 'uppercase',
                        lineHeight: 1.2,
                      }}
                    >
                      {header.parentAgency}
                    </div>
                    <div
                      style={{
                        fontSize: '12.5pt',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        marginTop: '2pt',
                        lineHeight: 1.2,
                      }}
                    >
                      {header.issuingAgency}
                    </div>
                    <div
                      style={{
                        width: '42%',
                        height: '1px',
                        backgroundColor: '#000000',
                        margin: '3pt auto 0 auto',
                      }}
                    />
                  </td>
                  <td
                    style={{
                      width: '56%',
                      verticalAlign: 'top',
                      textAlign: 'center',
                      padding: 0,
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '12.5pt',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        lineHeight: 1.2,
                      }}
                    >
                      {header.nationTitle}
                    </div>
                    <div
                      style={{
                        fontSize: '13.5pt',
                        fontWeight: 700,
                        marginTop: '2pt',
                        lineHeight: 1.2,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-block',
                          borderBottom: '1px solid #000000',
                          paddingBottom: '2pt',
                        }}
                      >
                        {header.nationMotto}
                      </span>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td
                    style={{
                      textAlign: 'center',
                      verticalAlign: 'top',
                      paddingTop: '6pt',
                      fontSize: '13pt',
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    {header.docNumber}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      verticalAlign: 'top',
                      paddingTop: '6pt',
                      fontSize: '13pt',
                      fontStyle: 'italic',
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    {header.placeAndDate}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Document Name & Abstract */}
            <div style={{ textAlign: 'center', margin: '12pt 0 10pt 0' }}>
              <div
                style={{
                  fontSize: '14pt',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  fontFamily: TIMES_NEW_ROMAN_FONT,
                }}
              >
                {docType}
              </div>
              <div
                style={{
                  fontSize: '13.5pt',
                  fontWeight: 700,
                  marginTop: '3pt',
                  fontFamily: TIMES_NEW_ROMAN_FONT,
                }}
              >
                {docAbstract}
              </div>
              <div
                style={{
                  fontSize: '12pt',
                  fontStyle: 'italic',
                  marginTop: '3pt',
                  fontFamily: TIMES_NEW_ROMAN_FONT,
                }}
              >
                {docSubtitle}
              </div>
            </div>

            {reportData.mode === 'summary' ? (
              <>
                {/* KPI Overview Table */}
                <table
                  className="w-full border-collapse tabular-nums"
                  style={{
                    fontSize: '11.5pt',
                    lineHeight: 1.2,
                    marginBottom: '8pt',
                  }}
                >
                  <thead>
                    <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      {['Tổng đối tượng', 'Nguy cơ cao', 'Đang vắng mặt', 'Tổng nhật ký'].map(
                        (label) => (
                          <th
                            key={label}
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              fontWeight: 700,
                              textAlign: 'center',
                              backgroundColor: '#f8fafc',
                              color: '#000000',
                            }}
                          >
                            {label}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      {[
                        reportData.summary.totalSubjects,
                        reportData.summary.highRiskCount,
                        reportData.summary.absentCount,
                        reportData.summary.totalLogs,
                      ].map((val, idx) => (
                        <td
                          key={idx}
                          style={{
                            border: '1px solid #000000',
                            padding: '5pt 6pt',
                            textAlign: 'center',
                            fontSize: '14pt',
                            fontWeight: 700,
                            color: '#000000',
                          }}
                        >
                          {val}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>

                {/* Section I */}
                <div
                  style={{
                    margin: '12pt 0 6pt 0',
                    fontSize: '13pt',
                    fontWeight: 700,
                    fontFamily: TIMES_NEW_ROMAN_FONT,
                    pageBreakAfter: 'avoid',
                    breakAfter: 'avoid',
                  }}
                >
                  I. Thống kê theo Tổ dân phố và CSKV phụ trách
                </div>
                <table
                  className="w-full border-collapse tabular-nums"
                  style={{
                    fontSize: '11.5pt',
                    lineHeight: 1.2,
                    marginBottom: '8pt',
                  }}
                >
                  <thead>
                    <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      <th
                        style={{
                          width: '34pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        STT
                      </th>
                      <th
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Tổ dân phố
                      </th>
                      <th
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        CSKV phụ trách
                      </th>
                      <th
                        style={{
                          width: '56pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Số hộ
                      </th>
                      <th
                        style={{
                          width: '64pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Đối tượng
                      </th>
                      <th
                        style={{
                          width: '72pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Nguy cơ cao
                      </th>
                      <th
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Tình hình ANTT
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.summary.sectorRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            border: '1px solid #000000',
                            padding: '14pt',
                            textAlign: 'center',
                            fontStyle: 'italic',
                          }}
                        >
                          Chưa có dữ liệu tổ dân phố.
                        </td>
                      </tr>
                    ) : (
                      reportData.summary.sectorRows.map((row) => (
                        <tr
                          key={row.stt}
                          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                        >
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              textAlign: 'center',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.stt}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              fontWeight: 700,
                              verticalAlign: 'top',
                            }}
                          >
                            {row.sectorName}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.officerName}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              textAlign: 'right',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.householdsCount}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              textAlign: 'right',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.subjectsCount}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              textAlign: 'right',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.highRiskCount}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              verticalAlign: 'top',
                            }}
                          >
                            {row.securityStatus}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {/* Section II */}
                <div
                  style={{
                    margin: '12pt 0 6pt 0',
                    fontSize: '13pt',
                    fontWeight: 700,
                    fontFamily: TIMES_NEW_ROMAN_FONT,
                    pageBreakAfter: 'avoid',
                    breakAfter: 'avoid',
                  }}
                >
                  II. Phân loại theo diện quản lý
                </div>
                <table
                  className="w-full border-collapse tabular-nums"
                  style={{
                    fontSize: '11.5pt',
                    lineHeight: 1.2,
                    marginBottom: '8pt',
                  }}
                >
                  <thead>
                    <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      <th
                        style={{
                          width: '38pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        STT
                      </th>
                      <th
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Diện quản lý
                      </th>
                      <th
                        style={{
                          width: '60pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Số lượng
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.summary.categoryRows.map((row) => (
                      <tr
                        key={row.stt}
                        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                      >
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            textAlign: 'center',
                            verticalAlign: 'top',
                          }}
                        >
                          {row.stt}
                        </td>
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            verticalAlign: 'top',
                          }}
                        >
                          {row.label}
                        </td>
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            textAlign: 'right',
                            fontWeight: 700,
                            verticalAlign: 'top',
                          }}
                        >
                          {row.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Section III */}
                <div
                  style={{
                    margin: '12pt 0 6pt 0',
                    fontSize: '13pt',
                    fontWeight: 700,
                    fontFamily: TIMES_NEW_ROMAN_FONT,
                    pageBreakAfter: 'avoid',
                    breakAfter: 'avoid',
                  }}
                >
                  III. Phân loại theo cư trú và Nhật ký diễn biến
                </div>
                <table
                  className="w-full border-collapse tabular-nums"
                  style={{
                    fontSize: '11.5pt',
                    lineHeight: 1.2,
                    marginBottom: '8pt',
                  }}
                >
                  <thead>
                    <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      <th
                        style={{
                          width: '38pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        STT
                      </th>
                      <th
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Chỉ tiêu theo dõi
                      </th>
                      <th
                        style={{
                          width: '60pt',
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        Số lượng
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.summary.residenceAndLogRows.map((row) => (
                      <tr
                        key={row.stt}
                        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                      >
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            textAlign: 'center',
                            verticalAlign: 'top',
                          }}
                        >
                          {row.stt}
                        </td>
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            verticalAlign: 'top',
                          }}
                        >
                          {row.label}
                        </td>
                        <td
                          style={{
                            border: '1px solid #000000',
                            padding: '4.5pt 6pt',
                            textAlign: 'right',
                            fontWeight: 700,
                            verticalAlign: 'top',
                          }}
                        >
                          {row.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <table
                className="w-full border-collapse tabular-nums"
                style={{
                  fontSize: '11.5pt',
                  lineHeight: 1.2,
                  marginBottom: '8pt',
                }}
              >
                <thead>
                  <tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                    {reportData.list.columns.map((col) => (
                      <th
                        key={col.key}
                        style={{
                          border: '1px solid #000000',
                          padding: '4.5pt 6pt',
                          fontWeight: 700,
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                          color: '#000000',
                        }}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.list.rows.map((row) => (
                    <tr
                      key={row.id}
                      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                    >
                      {reportData.list.columns.map((col) => {
                        const cell = row.cells[col.key];
                        return (
                          <td
                            key={col.key}
                            style={{
                              border: '1px solid #000000',
                              padding: '4.5pt 6pt',
                              textAlign: cell.align,
                              verticalAlign: 'top',
                              color: '#000000',
                            }}
                          >
                            <div style={{ fontWeight: cell.boldPrimary ? 700 : 400 }}>
                              {cell.primary}
                            </div>
                            {cell.secondary && (
                              <div style={{ fontSize: '10.5pt', marginTop: '2pt' }}>
                                {cell.secondary}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {reportData.list.rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={reportData.list.columns.length}
                        style={{
                          border: '1px solid #000000',
                          padding: '14pt',
                          textAlign: 'center',
                          fontStyle: 'italic',
                        }}
                      >
                        Không có đối tượng nào thuộc diện quản lý này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {/* NĐ 30/2020/NĐ-CP 2-Column Signature Block */}
            <table
              className="w-full border-collapse"
              style={{
                marginTop: '20pt',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              <tbody>
                <tr>
                  <td
                    style={{
                      width: '50%',
                      textAlign: 'center',
                      verticalAlign: 'top',
                      padding: '4pt',
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '13pt',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                      }}
                    >
                      {reportData.signatures.leftTitle}
                    </div>
                    <div
                      style={{
                        fontSize: '12pt',
                        fontStyle: 'italic',
                        marginTop: '2pt',
                        marginBottom: '54pt',
                      }}
                    >
                      {reportData.signatures.leftNote}
                    </div>
                  </td>
                  <td
                    style={{
                      width: '50%',
                      textAlign: 'center',
                      verticalAlign: 'top',
                      padding: '4pt',
                      border: 'none',
                      color: '#000000',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '13pt',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                      }}
                    >
                      {reportData.signatures.rightTitle}
                    </div>
                    <div
                      style={{
                        fontSize: '12pt',
                        fontStyle: 'italic',
                        marginTop: '2pt',
                        marginBottom: '54pt',
                      }}
                    >
                      {reportData.signatures.rightNote}
                    </div>
                    {reportData.signatures.rightSignerName && (
                      <div
                        style={{
                          fontSize: '13pt',
                          fontWeight: 700,
                        }}
                      >
                        {reportData.signatures.rightSignerName}
                      </div>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
