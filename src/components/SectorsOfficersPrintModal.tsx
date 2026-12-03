import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SECTOR_STATUS_LABELS } from '../types';
import { printHtmlDocumentA4 } from '../utils/printA4';
import {
  PrintOrientation,
  PrintPreferences,
  getActivePrinterLabel,
  readPrintPreferences,
  writePrintPreferences,
} from '../utils/printerPrefs';
import {
  SectorsOfficersPrintScope,
  buildSectorsOfficersPrintHtml,
  exportSectorsOfficersToDocx,
  getSectorsOfficersMarginsMm,
} from '../utils/sectorsOfficersExport';
import { PrinterSettingsSidebar } from './PrinterSettingsSidebar';

interface SectorsOfficersPrintModalProps {
  open: boolean;
  initialScope: 'sectors' | 'officers';
  onClose: () => void;
}

const TIMES_NEW_ROMAN_FONT = '"Times New Roman", Times, Georgia, serif';

export const SectorsOfficersPrintModal: React.FC<SectorsOfficersPrintModalProps> = ({
  open,
  initialScope,
  onClose,
}) => {
  const { sectors, officers, subjects, settings, exportSectorsOfficersToExcel, showToast } =
    useApp();

  const [scope, setScope] = useState<SectorsOfficersPrintScope>(initialScope);
  const [orientation, setOrientation] = useState<PrintOrientation>('landscape');
  const [printerPrefs, setPrinterPrefs] = useState<PrintPreferences>(() => readPrintPreferences());
  const [showPrinterPanel, setShowPrinterPanel] = useState(true);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [fallbackPrintUrl, setFallbackPrintUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setFallbackPrintUrl(null);
  }, [open, initialScope]);

  if (!open) return null;

  const updatePrinterPrefs = (partial: Partial<PrintPreferences>) => {
    setPrinterPrefs((prev) => {
      const next = { ...prev, ...partial };
      writePrintPreferences(next);
      return next;
    });
  };

  const activePrinterLabel = getActivePrinterLabel(printerPrefs);
  const marginsMm = getSectorsOfficersMarginsMm(orientation, printerPrefs.marginMode);
  const officerMap = new Map(officers.map((o) => [o.id, o]));
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();

  const unitUpper = (settings.unitName || 'CÔNG AN PHƯỜNG / XÃ').trim().toUpperCase();
  const wardClean = (settings.wardName || 'ĐỊA BÀN CƠ SỞ').trim();
  const docNumber =
    scope === 'officers'
      ? 'Số: .../DS-CB'
      : scope === 'sectors'
        ? 'Số: .../DS-KP'
        : 'Số: .../DS-CBKP';
  const docAbstract =
    scope === 'officers'
      ? `Danh sách cán bộ (${officers.length} đồng chí)`
      : scope === 'sectors'
        ? `Danh sách Tổ dân phố / Khu phố và phân công phụ trách (${sectors.length} khu phố)`
        : `Tổng hợp danh sách Cán bộ (${officers.length}) và Khu phố phụ trách (${sectors.length})`;

  const handlePrintNowA4 = () => {
    const html = buildSectorsOfficersPrintHtml({
      scope,
      orientation,
      marginMode: printerPrefs.marginMode,
      settings,
      sectors,
      officers,
      subjects,
    });

    printHtmlDocumentA4(html, {
      printerLabel: printerPrefs.printerMode === 'system' ? undefined : activePrinterLabel,
      copies: printerPrefs.copies,
      forceStandaloneTab: printerPrefs.forceStandaloneTab,
      onFallbackTab: (url) => {
        setFallbackPrintUrl(url);
        showToast('Đang mở hộp thoại chọn máy in ở tab in A4...');
      },
    });
  };

  const handleExportDocx = async () => {
    try {
      setIsExportingDocx(true);
      await exportSectorsOfficersToDocx({
        scope,
        orientation,
        marginMode: printerPrefs.marginMode,
        settings,
        sectors,
        officers,
        subjects,
      });
      showToast('Đã xuất file Word (.docx) chuẩn NĐ 30/2020/NĐ-CP');
    } catch (err) {
      console.error('Export sectors/officers docx error:', err);
      showToast('Không thể tạo tệp Word (.docx). Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-2 sm:p-4">
      <div className="flex h-[94vh] max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header Toolbar */}
        <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <FileText className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                <span className="font-semibold">
                  Bản in A4 — Cán bộ &amp; Khu phố
                </span>
              </div>

              {/* Scope Switcher */}
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    { id: 'sectors', label: `Khu phố (${sectors.length})` },
                    { id: 'officers', label: `Cán bộ (${officers.length})` },
                    { id: 'both', label: 'Cả 2 danh sách' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScope(item.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      scope === item.id
                        ? 'bg-white text-blue-900 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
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
                onClick={() =>
                  exportSectorsOfficersToExcel(scope === 'officers' ? 'officers' : 'sectors')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Xuất Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={handleExportDocx}
                disabled={isExportingDocx}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200 whitespace-nowrap"
              >
                {isExportingDocx ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>{isExportingDocx ? 'Đang xuất...' : 'Xuất .docx'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintNowA4}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                <span>In ngay (A4)</span>
              </button>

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

        {/* Split Body: Left Printer Sidebar + Right A4 Live Preview */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {showPrinterPanel && (
            <PrinterSettingsSidebar
              prefs={printerPrefs}
              onUpdatePrefs={updatePrinterPrefs}
              orientation={orientation}
              onChangeOrientation={setOrientation}
              showMarginSelector
              onPrintNow={handlePrintNowA4}
            />
          )}

          <div className="min-h-0 flex-1 overflow-auto bg-[#f1f5f9] p-4 sm:p-6 dark:bg-slate-950">
            <div className="mx-auto mb-3 flex max-w-[297mm] flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
              <span>
                Đang xem trước · Máy in:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {activePrinterLabel}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                {orientation === 'landscape' ? 'A4 Ngang (297×210mm)' : 'A4 Dọc (210×297mm)'} ·{' '}
                {printerPrefs.copies} bản · {printerPrefs.previewZoom}%
              </span>
            </div>

            <div
              style={{
                width: orientation === 'landscape' ? '297mm' : '210mm',
                minHeight: orientation === 'landscape' ? '210mm' : '297mm',
                padding: `${marginsMm.top}mm ${marginsMm.right}mm ${marginsMm.bottom}mm ${marginsMm.left}mm`,
                fontFamily: TIMES_NEW_ROMAN_FONT,
                zoom: printerPrefs.previewZoom / 100,
              }}
              className="mx-auto bg-white text-black shadow-lg ring-1 ring-slate-300"
            >
              {/* NĐ 30/2020/NĐ-CP Header */}
              <table className="w-full border-collapse">
                <tbody>
                  <tr>
                    <td className="w-[44%] align-top text-center">
                      <p className="text-[12pt] uppercase leading-snug">
                        CÔNG AN TỈNH / THÀNH PHỐ
                      </p>
                      <p className="mt-0.5 inline-block border-b border-black pb-0.5 text-[12.5pt] font-bold uppercase leading-snug">
                        {unitUpper}
                      </p>
                      <p className="mt-2 text-[13pt]">{docNumber}</p>
                    </td>
                    <td className="w-[56%] align-top text-center">
                      <p className="text-[12.5pt] font-bold uppercase leading-snug">
                        CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                      </p>
                      <p className="mt-0.5 inline-block border-b border-black pb-0.5 text-[13.5pt] font-bold leading-snug">
                        Độc lập - Tự do - Hạnh phúc
                      </p>
                      <p className="mt-2 text-[13pt] italic">
                        {wardClean}, ngày {dd} tháng {mm} năm {yyyy}
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Title & Abstract */}
              <div className="mt-5 mb-4 text-center">
                <h1 className="text-[14pt] font-bold uppercase">DANH SÁCH</h1>
                <p className="mt-1 text-[13.5pt] font-bold">{docAbstract}</p>
              </div>

              {/* Sectors Table */}
              {(scope === 'sectors' || scope === 'both') && (
                <div className="mb-4">
                  {scope === 'both' && (
                    <h2 className="mb-2 text-[13pt] font-bold">
                      I. Danh sách Khu phố / Tổ dân phố và phân công phụ trách
                    </h2>
                  )}
                  <table className="w-full border-collapse border border-black text-[11pt] leading-[1.2]">
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          STT
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Mã tổ
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Tên Tổ dân phố / Khu phố
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Số hộ
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Ban đại diện khu phố
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          CSKV phụ trách
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Cán bộ PCTP
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Đối tượng
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Tình hình ANTT
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectors.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="border border-black px-2 py-4 text-center">
                            Chưa có dữ liệu khu phố / tổ dân phố.
                          </td>
                        </tr>
                      ) : (
                        sectors.map((sec, idx) => {
                          const off = officerMap.get(sec.officerId);
                          const secSubjects = subjects.filter((s) => s.sectorId === sec.id);
                          const highRisk = secSubjects.filter((s) => s.riskLevel === 'CAO').length;
                          return (
                            <tr key={sec.id}>
                              <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                                {sec.code}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                <span className="font-bold">{sec.name}</span>
                                {sec.areaNote && (
                                  <div className="text-[10pt]">{sec.areaNote}</div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-right tabular-nums">
                                {sec.householdsCount}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {sec.representativeBoard || '—'}
                                {sec.representativePhone && (
                                  <div className="text-[10pt] tabular-nums">
                                    {sec.representativePhone}
                                  </div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {off ? `${off.rank} ${off.fullName}` : 'Chưa phân công'}
                                {off?.phone && (
                                  <div className="text-[10pt] tabular-nums">{off.phone}</div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {sec.pctpOfficerName || '—'}
                                {sec.pctpOfficerPhone && (
                                  <div className="text-[10pt] tabular-nums">
                                    {sec.pctpOfficerPhone}
                                  </div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-right tabular-nums">
                                {secSubjects.length}
                                {highRisk > 0 && (
                                  <div className="text-[10pt]">{highRisk} cao</div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-center">
                                {SECTOR_STATUS_LABELS[sec.securityStatus] || '—'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Officers Table */}
              {(scope === 'officers' || scope === 'both') && (
                <div className="mb-4">
                  {scope === 'both' && (
                    <h2 className="mt-4 mb-2 text-[13pt] font-bold">II. Danh sách Cán bộ</h2>
                  )}
                  <table className="w-full border-collapse border border-black text-[11pt] leading-[1.2]">
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          STT
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Số hiệu CAND
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Cấp bậc, Họ và tên
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Chức vụ / Nhiệm vụ
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Đơn vị công tác
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Số điện thoại
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Khu phố phụ trách
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Đối tượng
                        </th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">
                          Trạng thái
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {officers.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="border border-black px-2 py-4 text-center">
                            Chưa có dữ liệu cán bộ.
                          </td>
                        </tr>
                      ) : (
                        officers.map((off, idx) => {
                          const assignedSectors = sectors.filter((s) => s.officerId === off.id);
                          const managedSubjects = subjects.filter((s) => s.officerId === off.id);
                          const highRisk = managedSubjects.filter(
                            (s) => s.riskLevel === 'CAO'
                          ).length;
                          return (
                            <tr key={off.id}>
                              <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                                {off.badgeCode || '—'}
                              </td>
                              <td className="border border-black px-1.5 py-1 font-bold">
                                {off.rank} {off.fullName}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {off.position || '—'}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {off.workUnit || '—'}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                                {off.phone || '—'}
                              </td>
                              <td className="border border-black px-1.5 py-1">
                                {assignedSectors.length > 0
                                  ? assignedSectors.map((s) => s.name).join(', ')
                                  : 'Chưa giao khu phố'}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-right tabular-nums">
                                {managedSubjects.length}
                                {highRisk > 0 && (
                                  <div className="text-[10pt]">{highRisk} cao</div>
                                )}
                              </td>
                              <td className="border border-black px-1.5 py-1 text-center">
                                {off.active ? 'Đang công tác' : 'Tạm nghỉ / Điều chuyển'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Signature Block */}
              <table className="mt-6 w-full border-collapse text-[12.5pt]">
                <tbody>
                  <tr>
                    <td className="w-1/2 text-center align-top">
                      <p className="font-bold uppercase">CÁN BỘ LẬP DANH SÁCH</p>
                      <p className="mt-1 text-[12pt] italic">(Ký, ghi rõ họ tên)</p>
                    </td>
                    <td className="w-1/2 text-center align-top">
                      <p className="font-bold uppercase">TRƯỞNG {unitUpper}</p>
                      <p className="mt-1 text-[12pt] italic">(Ký tên, đóng dấu)</p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
