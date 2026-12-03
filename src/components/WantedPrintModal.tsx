import React, { useEffect, useState } from 'react';
import {
  Printer,
  X,
  FileText,
  FileSpreadsheet,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_APP_LOGO,
  PRINT_LOGO_CLASSES,
  WantedPerson,
  getPrintHeaderFontSizePx,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  getWardFontSizeClass,
  normalizeLogoSize,
} from '../types';
import { escapePrintHtml, printHtmlDocumentA4, safePrintImageSrc } from '../utils/printA4';
import {
  PrintOrientation,
  PrintPreferences,
  getActivePrinterLabel,
  readPrintPreferences,
  writePrintPreferences,
} from '../utils/printerPrefs';
import { PrinterSettingsSidebar } from './PrinterSettingsSidebar';

interface WantedPrintModalProps {
  open: boolean;
  wantedList: WantedPerson[];
  filterSummary?: string;
  onClose: () => void;
}

export const WantedPrintModal: React.FC<WantedPrintModalProps> = ({
  open,
  wantedList,
  filterSummary,
  onClose,
}) => {
  const { settings, exportWantedToExcel, exportWantedToCsv, showToast } = useApp();
  const [printerPrefs, setPrinterPrefs] = useState<PrintPreferences>(() => readPrintPreferences());
  const [orientation, setOrientation] = useState<PrintOrientation>('landscape');
  const [showPrinterPanel, setShowPrinterPanel] = useState(true);
  const [fallbackPrintUrl, setFallbackPrintUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-profile');
    setFallbackPrintUrl(null);
    return () => {
      document.body.classList.remove('printing-profile');
    };
  }, [open]);

  if (!open) return null;

  const updatePrinterPrefs = (partial: Partial<PrintPreferences>) => {
    setPrinterPrefs((prev) => {
      const next = { ...prev, ...partial };
      writePrintPreferences(next);
      return next;
    });
  };

  const activePrinterLabel = getActivePrinterLabel(printerPrefs);
  const today = new Date();

  const handlePrintWantedA4 = () => {
    const safeLogo = safePrintImageSrc(settings.logoDataUrl || DEFAULT_APP_LOGO);
    const logoSizePx = normalizeLogoSize(settings.logoSize);
    const printLogoPx = Math.max(36, Math.min(76, Math.round(logoSizePx * 0.72)));
    const unitFontPx = getPrintHeaderFontSizePx(settings.unitStyle, 'unit');
    const wardFontPx = getPrintHeaderFontSizePx(settings.wardStyle, 'ward');

    const rowsHtml =
      wantedList.length === 0
        ? `<tr><td colspan="11" class="empty-row">Không có đối tượng truy nã nào phù hợp điều kiện lọc.</td></tr>`
        : wantedList
            .map(
              (w, idx) => `
          <tr>
            <td class="center num">${idx + 1}</td>
            <td><strong>${escapePrintHtml(w.fullName)}</strong></td>
            <td>${escapePrintHtml(w.otherName || '—')}</td>
            <td class="center num">${escapePrintHtml(w.birthDate || (w.birthYear > 0 ? String(w.birthYear) : '—'))}</td>
            <td class="center">${escapePrintHtml(w.gender)}</td>
            <td class="num">${escapePrintHtml(w.cccd || '—')}</td>
            <td>${escapePrintHtml(w.permanentAddress || '—')}</td>
            <td><strong>${escapePrintHtml(w.charge)}</strong></td>
            <td>${escapePrintHtml(w.wantedLocation || '—')}</td>
            <td>${escapePrintHtml(w.lastResidenceBeforeFleeing || '—')}</td>
            <td>${escapePrintHtml(w.notes || '—')}</td>
          </tr>
        `
            )
            .join('');

    const fullHtml = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Danh-sach-doi-tuong-truy-na</title>
  <style>
    @page { size: A4 ${orientation}; margin: 10mm 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 11.5px;
      line-height: 1.4;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .unit-block { display: flex; align-items: center; gap: 10px; }
    .unit-title { font-weight: 700; text-transform: uppercase; font-size: ${unitFontPx}px; }
    .unit-sub { color: #475569; margin-top: 2px; font-size: ${wardFontPx}px; }
    .nation-block { text-align: center; }
    .nation-title { font-weight: 700; text-transform: uppercase; }
    .nation-motto { font-weight: 700; text-decoration: underline; text-underline-offset: 4px; margin-top: 2px; }
    .doc-title-wrap { text-align: center; margin-top: 16px; margin-bottom: 12px; }
    .doc-title-wrap h1 { margin: 0; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; }
    .subtitle { margin: 4px 0 0 0; font-size: 11.5px; color: #475569; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { border: 1px solid #94a3b8; padding: 5px 6px; vertical-align: top; text-align: left; }
    thead { display: table-header-group; }
    th { background: #f1f5f9; font-weight: 700; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    .center { text-align: center; }
    .num { font-variant-numeric: tabular-nums; }
    .empty-row { text-align: center; padding: 20px; color: #64748b; }
    .signatures {
      margin-top: 24px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      text-align: center;
      font-size: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-title { font-weight: 700; text-transform: uppercase; margin-top: 2px; }
    .sig-italic { font-style: italic; color: #475569; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="unit-block">
      ${safeLogo ? `<img src="${escapePrintHtml(safeLogo)}" alt="Logo" style="height:${printLogoPx}px;width:${printLogoPx}px;object-fit:contain;" />` : ''}
      <div>
        <div class="unit-title">${escapePrintHtml(settings.unitName)}</div>
        <div class="unit-sub">${escapePrintHtml(settings.wardName)}</div>
      </div>
    </div>
    <div class="nation-block">
      <div class="nation-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="nation-motto">Độc lập - Tự do - Hạnh phúc</div>
    </div>
  </div>

  <div class="doc-title-wrap">
    <h1>DANH SÁCH ĐỐI TƯỢNG TRUY NÃ</h1>
    <p class="subtitle">
      Tổng số đối tượng truy nã: <strong>${wantedList.length}</strong>${filterSummary ? ` · Điều kiện lọc: ${escapePrintHtml(filterSummary)}` : ''}
    </p>
  </div>

  <table>
    <thead>
      <tr>
        <th class="center">STT</th>
        <th>Họ và tên</th>
        <th>Tên gọi khác</th>
        <th class="center">Ngày sinh</th>
        <th class="center">Giới tính</th>
        <th>Số CMND/CCCD</th>
        <th>Nơi thường trú</th>
        <th>Tội danh truy nã</th>
        <th>Nơi truy nã</th>
        <th>Nơi ở trước khi trốn</th>
        <th>Ghi chú</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="signatures">
    <div>
      <div class="sig-title">Cán bộ lập danh sách</div>
      <div class="sig-italic">(Ký, ghi rõ họ tên)</div>
    </div>
    <div>
      <div class="sig-italic">Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}</div>
      <div class="sig-title">Trưởng ${escapePrintHtml(settings.unitName)}</div>
      <div class="sig-italic">(Ký tên, đóng dấu)</div>
    </div>
  </div>
</body>
</html>`;

    printHtmlDocumentA4(fullHtml, {
      printerLabel: printerPrefs.printerMode === 'system' ? undefined : activePrinterLabel,
      copies: printerPrefs.copies,
      forceStandaloneTab: printerPrefs.forceStandaloneTab,
      onFallbackTab: (url) => {
        setFallbackPrintUrl(url);
        showToast('Đang mở hộp thoại chọn máy in ở tab in A4...');
      },
    });
  };

  return (
    <div className="profile-print-overlay fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2 sm:p-4 print:static print:block print:bg-white print:p-0">
      <div className="profile-print-container flex h-[94vh] max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 print:h-auto print:max-h-none print:max-w-none print:border-none print:shadow-none">
        {/* Preview Toolbar */}
        <div className="no-print shrink-0 border-b border-slate-200 px-4 py-3 sm:px-6 space-y-2 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <FileText className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <span className="font-medium">
                Báo cáo A4 — DANH SÁCH ĐỐI TƯỢNG TRUY NÃ ({wantedList.length} hồ sơ)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                  <PanelLeftClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                )}
                <span>{showPrinterPanel ? 'Ẩn chọn máy in' : 'Chọn máy in'}</span>
              </button>
              <button
                type="button"
                onClick={() => exportWantedToCsv(wantedList, 'danh-sach-doi-tuong-truy-na')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Xuất CSV</span>
              </button>
              <button
                type="button"
                onClick={() => exportWantedToExcel(wantedList, 'danh-sach-doi-tuong-truy-na')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Xuất Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handlePrintWantedA4}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Printer className="h-4 w-4" />
                <span>In danh sách (A4)</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
                <span>Đóng</span>
              </button>
            </div>
          </div>

          {fallbackPrintUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
              <span>
                Nếu hộp thoại chọn máy in chưa tự mở do trình duyệt chặn cửa sổ bật lên, bấm nút bên phải:
              </span>
              <a
                href={fallbackPrintUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Mở trang chọn máy in (A4)</span>
              </a>
            </div>
          )}
        </div>

        {/* Split Body: Left Printer Setup + Right Live Preview */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row print:block print:overflow-visible">
          {showPrinterPanel && (
            <PrinterSettingsSidebar
              prefs={printerPrefs}
              onUpdatePrefs={updatePrinterPrefs}
              orientation={orientation}
              onChangeOrientation={setOrientation}
              showMarginSelector={false}
              onPrintNow={handlePrintWantedA4}
            />
          )}

          {/* Printable Sheet */}
          <div className="min-h-0 flex-1 overflow-auto bg-[#f1f5f9] p-4 sm:p-6 dark:bg-slate-950 print:overflow-visible print:bg-white print:p-0">
            <div className="no-print mx-auto mb-3 flex max-w-[297mm] flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
              <span>
                Đang xem trước · Máy in:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {activePrinterLabel}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                {orientation === 'landscape' ? 'A4 Ngang' : 'A4 Dọc'} · {printerPrefs.copies} bản ·{' '}
                {printerPrefs.previewZoom}%
              </span>
            </div>

            <div
              style={{
                maxWidth: orientation === 'landscape' ? '297mm' : '210mm',
                zoom: printerPrefs.previewZoom / 100,
              }}
              className="print-surface mx-auto rounded-lg border border-slate-300 bg-white p-6 sm:p-8 text-slate-900 shadow-sm print:max-w-none print:border-none print:p-0 print:shadow-none"
            >
            {/* Institutional Header */}
            <div className="flex items-start justify-between gap-4 text-xs">
              <div className="flex items-center gap-2.5">
                <img
                  src={settings.logoDataUrl || DEFAULT_APP_LOGO}
                  alt="Logo đơn vị"
                  referrerPolicy="no-referrer"
                  className={`${PRINT_LOGO_CLASSES[normalizeLogoSize(settings.logoSize)]} object-contain`}
                />
                <div>
                  <p
                    className={`font-bold uppercase ${getUnitFontSizeClass(settings.unitStyle, 'print')} ${getTextAppearanceClass(settings.unitStyle)}`}
                    style={settings.unitStyle?.color ? { color: settings.unitStyle.color } : undefined}
                  >
                    {settings.unitName}
                  </p>
                  <p
                    className={`mt-0.5 text-slate-600 ${getWardFontSizeClass(settings.wardStyle, 'print')}`}
                  >
                    {settings.wardName}
                  </p>
                </div>
              </div>

              <div className="text-center">
                <p className="font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                <p className="mt-0.5 font-semibold underline underline-offset-4">
                  Độc lập - Tự do - Hạnh phúc
                </p>
              </div>
            </div>

            <div className="mt-5 text-center">
              <h1 className="text-lg font-bold uppercase tracking-wide">
                DANH SÁCH ĐỐI TƯỢNG TRUY NÃ
              </h1>
              <p className="mt-1 text-xs text-slate-600">
                Tổng số đối tượng truy nã: <strong>{wantedList.length}</strong>
                {filterSummary ? ` · Điều kiện lọc: ${filterSummary}` : ''}
              </p>
            </div>

            {/* Table */}
            <div className="mt-4 overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-400 px-2 py-1.5 text-center">STT</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Họ và tên</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Tên gọi khác</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">Ngày sinh</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">Giới tính</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Số CMND/CCCD</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Nơi thường trú</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Tội danh truy nã</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Nơi truy nã</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Nơi ở trước khi trốn</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {wantedList.map((w, idx) => (
                    <tr key={w.id}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                        {w.fullName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {w.otherName || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                        {w.birthDate || (w.birthYear > 0 ? String(w.birthYear) : '—')}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center whitespace-nowrap">
                        {w.gender}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono tabular-nums whitespace-nowrap">
                        {w.cccd || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {w.permanentAddress || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-medium">
                        {w.charge}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {w.wantedLocation || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {w.lastResidenceBeforeFleeing || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {w.notes || '—'}
                      </td>
                    </tr>
                  ))}
                  {wantedList.length === 0 && (
                    <tr>
                      <td
                        colSpan={11}
                        className="border border-slate-300 px-3 py-6 text-center text-slate-500"
                      >
                        Không có đối tượng truy nã nào phù hợp điều kiện lọc.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Signature block */}
            <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs">
              <div>
                <p className="font-bold uppercase">Cán bộ lập danh sách</p>
                <p className="mt-1 italic text-slate-500">(Ký, ghi rõ họ tên)</p>
              </div>
              <div>
                <p className="italic text-slate-600">
                  Ngày {today.getDate()} tháng {today.getMonth() + 1} năm {today.getFullYear()}
                </p>
                <p className="mt-0.5 font-bold uppercase">
                  Trưởng {settings.unitName === 'Quản lý đối tượng' ? 'đơn vị' : settings.unitName}
                </p>
                <p className="mt-1 italic text-slate-500">(Ký tên, đóng dấu)</p>
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
