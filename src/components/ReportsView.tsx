import React, { useMemo, useState } from 'react';
import { Download, Printer, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ReportPrintModal } from './ReportPrintModal';
import {
  DEFAULT_APP_LOGO,
  DEFAULT_MANAGEMENT_CATEGORIES,
  LOG_TYPE_LABELS,
  ManagementCategory,
  ManagementCategoryOption,
  PRESENCE_LABELS,
  PRINT_LOGO_CLASSES,
  RESIDENCE_LABELS,
  RISK_LABELS,
  SECTOR_STATUS_LABELS,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  getWardFontSizeClass,
  normalizeLogoSize,
  resolveManagementCategoryLabel,
} from '../types';

export const ReportsView: React.FC = () => {
  const {
    subjects,
    sectors,
    officers,
    logs,
    settings,
    exportSubjectsToCsv,
    exportLogsToCsv,
    exportSubjectsToExcel,
    exportLogsToExcel,
  } = useApp();

  const availableCategories = useMemo<ManagementCategoryOption[]>(() => {
    const base = settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES;
    const map = new Map<string, ManagementCategoryOption>(base.map((c) => [c.key, c]));
    subjects.forEach((s) => {
      if (s.category && !map.has(s.category)) {
        map.set(s.category, {
          key: s.category,
          label: resolveManagementCategoryLabel(s.category, base),
        });
      }
    });
    return Array.from(map.values());
  }, [settings.managementCategories, subjects]);

  const [reportMode, setReportMode] = useState<'summary' | 'by_category'>('summary');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | ManagementCategory>(
    () => (settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES)[0]?.key || 'ALL'
  );
  const [printModalOpen, setPrintModalOpen] = useState(false);

  const effectiveSelectedCategory =
    selectedCategory === 'ALL' ||
    availableCategories.some((c) => c.key === selectedCategory)
      ? selectedCategory
      : availableCategories[0]?.key || 'ALL';

  const today = new Date();
  const dateString = `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;

  const categoryFilteredSubjects = useMemo(() => {
    if (effectiveSelectedCategory === 'ALL') return subjects;
    return subjects.filter((s) => s.category === effectiveSelectedCategory);
  }, [subjects, effectiveSelectedCategory]);

  const categorySlug =
    effectiveSelectedCategory === 'ALL'
      ? 'tat-ca-dien-quan-ly'
      : effectiveSelectedCategory.toLowerCase().replace(/_/g, '-');

  const categoryTitle =
    effectiveSelectedCategory === 'ALL'
      ? 'Tất cả các diện quản lý'
      : resolveManagementCategoryLabel(effectiveSelectedCategory, availableCategories);

  return (
    <div className="space-y-6">
      {/* Mode & Export Toolbar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setReportMode('summary')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                reportMode === 'summary'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Báo cáo tổng hợp địa bàn
            </button>
            <button
              type="button"
              onClick={() => setReportMode('by_category')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                reportMode === 'by_category'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Xuất danh sách theo loại đối tượng
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {reportMode === 'summary' ? (
              <>
                <button
                  type="button"
                  onClick={() => exportSubjectsToExcel()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Excel Đối tượng</span>
                </button>
                <button
                  type="button"
                  onClick={exportLogsToExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Excel Nhật ký</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportSubjectsToCsv()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>CSV Đối tượng</span>
                </button>
                <button
                  type="button"
                  onClick={exportLogsToCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>CSV Nhật ký</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <Printer className="h-4 w-4" />
                  <span>In Báo cáo A4</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    exportSubjectsToExcel(
                      categoryFilteredSubjects,
                      `danh-sach-${categorySlug}`,
                      effectiveSelectedCategory
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Xuất Excel ({categoryFilteredSubjects.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportSubjectsToCsv(
                      categoryFilteredSubjects,
                      `danh-sach-${categorySlug}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Xuất CSV ({categoryFilteredSubjects.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <Printer className="h-4 w-4" />
                  <span>In Danh sách A4</span>
                </button>
              </>
            )}
          </div>
        </div>

        {reportMode === 'by_category' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
              Chọn loại đối tượng quản lý:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                effectiveSelectedCategory === 'ALL'
                  ? 'bg-blue-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Tất cả ({subjects.length})
            </button>
            {availableCategories.map((opt) => {
              const count = subjects.filter((s) => s.category === opt.key).length;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedCategory(opt.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveSelectedCategory === opt.key
                      ? 'bg-blue-900 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Printable A4 Document */}
      <div className="print-surface rounded-xl border border-slate-200 bg-white p-8 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between text-center text-xs">
          <div className="flex items-center gap-3 text-left">
            <img
              src={settings.logoDataUrl || DEFAULT_APP_LOGO}
              alt={settings.unitName}
              referrerPolicy="no-referrer"
              className={`${PRINT_LOGO_CLASSES[normalizeLogoSize(settings.logoSize)]} object-contain`}
            />
            <div>
              <p
                className={`font-semibold uppercase ${getUnitFontSizeClass(settings.unitStyle, 'print')} ${getTextAppearanceClass(settings.unitStyle)}`}
                style={settings.unitStyle?.color ? { color: settings.unitStyle.color } : undefined}
              >
                {settings.unitName}
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">Tổ Cảnh sát khu vực</p>
            </div>
          </div>
          <div>
            <p className="font-semibold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
            <p className="mt-0.5 font-medium underline underline-offset-4">
              Độc lập - Tự do - Hạnh phúc
            </p>
            <p
              className={`mt-1 italic text-slate-500 dark:text-slate-400 ${getWardFontSizeClass(settings.wardStyle, 'print')}`}
            >
              {settings.wardName}, {dateString.toLowerCase()}
            </p>
          </div>
        </div>

        {reportMode === 'summary' ? (
          <>
            <div className="mt-6 text-center">
              <h3 className="text-lg font-bold uppercase tracking-wide">
                BÁO CÁO TỔNG HỢP TÌNH HÌNH ĐỐI TƯỢNG & ĐỊA BÀN
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Số liệu trích xuất trực tiếp từ cơ sở dữ liệu nội bộ tại đơn vị
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-200 py-4 sm:grid-cols-4 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tổng đối tượng</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">{subjects.length}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Nguy cơ cao</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                  {subjects.filter((s) => s.riskLevel === 'CAO').length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Đang vắng mặt</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                  {subjects.filter((s) => (s.presenceStatus || 'CO_MAT') === 'VANG_MAT').length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tổng nhật ký</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">{logs.length}</p>
              </div>
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-semibold">I. Thống kê theo Tổ dân phố & CSKV phụ trách</h4>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-200 text-xs dark:border-slate-800">
                  <thead>
                    <tr className="bg-slate-50 text-left dark:bg-slate-950">
                      <th className="border border-slate-200 px-3 py-2 dark:border-slate-800">Tổ dân phố</th>
                      <th className="border border-slate-200 px-3 py-2 dark:border-slate-800">CSKV phụ trách</th>
                      <th className="border border-slate-200 px-3 py-2 text-right dark:border-slate-800">Số hộ</th>
                      <th className="border border-slate-200 px-3 py-2 text-right dark:border-slate-800">Đối tượng</th>
                      <th className="border border-slate-200 px-3 py-2 text-right dark:border-slate-800">Nguy cơ cao</th>
                      <th className="border border-slate-200 px-3 py-2 dark:border-slate-800">Tình hình ANTT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectors.map((sec) => {
                      const off = officers.find((o) => o.id === sec.officerId);
                      const secSubs = subjects.filter((s) => s.sectorId === sec.id);
                      const high = secSubs.filter((s) => s.riskLevel === 'CAO').length;
                      return (
                        <tr key={sec.id}>
                          <td className="border border-slate-200 px-3 py-2 font-medium dark:border-slate-800">
                            {sec.name}
                          </td>
                          <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">
                            {off ? `${off.rank} ${off.fullName}` : 'Chưa phân công'}
                          </td>
                          <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums dark:border-slate-800">
                            {sec.householdsCount}
                          </td>
                          <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums dark:border-slate-800">
                            {secSubs.length}
                          </td>
                          <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums dark:border-slate-800">
                            {high}
                          </td>
                          <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">
                            {SECTOR_STATUS_LABELS[sec.securityStatus]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <h4 className="text-sm font-semibold">II. Phân loại theo diện quản lý</h4>
                <table className="mt-3 w-full border-collapse border border-slate-200 text-xs dark:border-slate-800">
                  <tbody>
                    {availableCategories.map((opt) => (
                      <tr key={opt.key}>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">
                          {opt.label}
                        </td>
                        <td className="border border-slate-200 px-3 py-2 text-right font-mono font-semibold tabular-nums dark:border-slate-800">
                          {subjects.filter((s) => s.category === opt.key).length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h4 className="text-sm font-semibold">III. Phân loại theo tình trạng cư trú & Nhật ký</h4>
                <table className="mt-3 w-full border-collapse border border-slate-200 text-xs dark:border-slate-800">
                  <tbody>
                    {Object.entries(RESIDENCE_LABELS).map(([k, label]) => (
                      <tr key={k}>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">
                          {label}
                        </td>
                        <td className="border border-slate-200 px-3 py-2 text-right font-mono font-semibold tabular-nums dark:border-slate-800">
                          {subjects.filter((s) => s.residenceStatus === k).length}
                        </td>
                      </tr>
                    ))}
                    {Object.entries(LOG_TYPE_LABELS).map(([k, label]) => (
                      <tr key={k}>
                        <td className="border border-slate-200 px-3 py-2 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                          Nhật ký: {label}
                        </td>
                        <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums dark:border-slate-800">
                          {logs.filter((l) => l.type === k).length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mt-6 text-center">
              <h3 className="text-lg font-bold uppercase tracking-wide">
                DANH SÁCH ĐỐI TƯỢNG DIỆN: {categoryTitle.toUpperCase()}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tổng số hồ sơ thuộc danh sách: {categoryFilteredSubjects.length} đối tượng
              </p>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full border-collapse border border-slate-200 text-xs dark:border-slate-800">
                <thead>
                  <tr className="bg-slate-50 text-left dark:bg-slate-950">
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">STT</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Họ và tên</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Năm sinh</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Số CCCD</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Nơi ĐKHKTT / Nơi ở</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Diện / Nguy cơ</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Hiện diện / Cư trú</th>
                    <th className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">Tổ / CSKV</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryFilteredSubjects.map((sub, idx) => {
                    const sec = sectors.find((s) => s.id === sub.sectorId);
                    const off = officers.find((o) => o.id === sub.officerId);
                    return (
                      <tr key={sub.id}>
                        <td className="border border-slate-200 px-2.5 py-2 font-mono tabular-nums dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 font-medium dark:border-slate-800">
                          {sub.fullName}
                          <div className="font-mono text-[11px] text-slate-500">{sub.fileCode}</div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 font-mono tabular-nums dark:border-slate-800">
                          {sub.birthDate || sub.birthYear || '—'}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 font-mono tabular-nums dark:border-slate-800">
                          {sub.cccd}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                          <div>ĐKHKTT: {sub.permanentAddress || '—'}</div>
                          <div className="text-slate-500">Hiện tại: {sub.currentAddress}</div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                          <div>
                            {resolveManagementCategoryLabel(
                              sub.category,
                              settings.managementCategories,
                              sub.customCategory,
                              false
                            )}
                          </div>
                          <div className="text-slate-500">{RISK_LABELS[sub.riskLevel]}</div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                          <div className="font-medium">
                            {PRESENCE_LABELS[sub.presenceStatus || 'CO_MAT']}
                          </div>
                          <div className="text-slate-500">
                            {RESIDENCE_LABELS[sub.residenceStatus]}
                          </div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                          <div>{sec?.name || '—'}</div>
                          <div className="text-slate-500">
                            {off ? `${off.rank} ${off.fullName}` : '—'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {categoryFilteredSubjects.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="border border-slate-200 px-4 py-8 text-center text-slate-500 dark:border-slate-800"
                      >
                        Không có đối tượng nào thuộc diện quản lý này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="mt-10 grid grid-cols-2 text-center text-xs">
          <div>
            <p className="font-semibold">NGƯỜI LẬP BÁO CÁO</p>
            <p className="mt-14 text-slate-500 dark:text-slate-400">(Ký, ghi rõ họ tên)</p>
          </div>
          <div>
            <p className="font-semibold">TRƯỞNG CÔNG AN PHƯỜNG</p>
            <p className="mt-14 text-slate-500 dark:text-slate-400">(Ký tên, đóng dấu)</p>
          </div>
        </div>
      </div>

      <ReportPrintModal
        open={printModalOpen}
        mode={reportMode}
        categoryTitle={categoryTitle}
        categorySlug={categorySlug}
        filteredSubjects={categoryFilteredSubjects}
        onClose={() => setPrintModalOpen(false)}
      />
    </div>
  );
};
