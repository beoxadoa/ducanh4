import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  RotateCcw,
  Eye,
  User,
  FileSpreadsheet,
  Upload,
  Download,
  ShieldAlert,
  FileDown,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { downloadExcelImportTemplate } from '../db/excel';
import { findWantedMatches } from '../utils/wantedMatch';
import {
  DEFAULT_VISIBLE_COLUMNS,
  SUBJECT_PRINT_COLUMNS,
  buildReportDocumentData,
  exportReportToDocx,
} from '../utils/reportExport';
import {
  DEFAULT_MANAGEMENT_CATEGORIES,
  ManagementCategory,
  ManagementCategoryOption,
  PRESENCE_LABELS,
  PresenceStatus,
  RESIDENCE_LABELS,
  ResidenceStatus,
  RISK_LABELS,
  RiskLevel,
  resolveManagementCategoryLabel,
} from '../types';

interface SubjectsViewProps {
  onOpenSubject: (id: string) => void;
  onAddSubject: () => void;
  onImportExcel: () => void;
}

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  onOpenSubject,
  onAddSubject,
  onImportExcel,
}) => {
  const {
    subjects,
    wantedPersons,
    sectors,
    officers,
    logs,
    settings,
    selectedSectorFilter,
    setSelectedSectorFilter,
    exportSubjectsToExcel,
    exportSubjectsToCsv,
    hasPermission,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [subjectGroupFilter, setSubjectGroupFilter] = useState<'ALL' | string>('ALL');
  const [subjectTypeFilter, setSubjectTypeFilter] = useState<'ALL' | string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ManagementCategory>('ALL');
  const [presenceFilter, setPresenceFilter] = useState<'ALL' | PresenceStatus>('ALL');
  const [residenceFilter, setResidenceFilter] = useState<'ALL' | ResidenceStatus>('ALL');
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskLevel>('ALL');
  const [officerFilter, setOfficerFilter] = useState<'ALL' | string>('ALL');

  const availableGroupOptions = useMemo(() => {
    const set = new Set<string>(settings.subjectGroupOptions || []);
    subjects.forEach((s) => {
      if (s.subjectGroup?.trim()) set.add(s.subjectGroup.trim());
    });
    return Array.from(set);
  }, [settings.subjectGroupOptions, subjects]);

  const availableTypeOptions = useMemo(() => {
    const set = new Set<string>(settings.subjectTypeOptions || []);
    subjects.forEach((s) => {
      if (s.subjectClassification?.trim()) set.add(s.subjectClassification.trim());
    });
    return Array.from(set);
  }, [settings.subjectTypeOptions, subjects]);

  const availableCategoryOptions = useMemo<ManagementCategoryOption[]>(() => {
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

  const filteredSubjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subjects.filter((sub) => {
      if (selectedSectorFilter !== 'ALL' && sub.sectorId !== selectedSectorFilter) return false;
      if (subjectGroupFilter !== 'ALL' && (sub.subjectGroup || '') !== subjectGroupFilter) {
        return false;
      }
      if (
        subjectTypeFilter !== 'ALL' &&
        (sub.subjectClassification || '') !== subjectTypeFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'ALL' && sub.category !== categoryFilter) return false;
      if (presenceFilter !== 'ALL' && (sub.presenceStatus || 'CO_MAT') !== presenceFilter) {
        return false;
      }
      if (residenceFilter !== 'ALL' && sub.residenceStatus !== residenceFilter) return false;
      if (riskFilter !== 'ALL' && sub.riskLevel !== riskFilter) return false;
      if (officerFilter !== 'ALL' && sub.officerId !== officerFilter) return false;

      if (!q) return true;
      return (
        sub.fullName.toLowerCase().includes(q) ||
        (sub.otherName || '').toLowerCase().includes(q) ||
        sub.cccd.toLowerCase().includes(q) ||
        (sub.passportNumber || '').toLowerCase().includes(q) ||
        sub.fileCode.toLowerCase().includes(q) ||
        (sub.fatherName || '').toLowerCase().includes(q) ||
        (sub.motherName || '').toLowerCase().includes(q) ||
        (sub.otherRelatives || '').toLowerCase().includes(q) ||
        (sub.spouseName || '').toLowerCase().includes(q) ||
        sub.currentAddress.toLowerCase().includes(q) ||
        (sub.permanentAddress || '').toLowerCase().includes(q) ||
        (sub.vehicleInfo || '').toLowerCase().includes(q) ||
        (sub.locationNote || '').toLowerCase().includes(q)
      );
    });
  }, [
    subjects,
    query,
    selectedSectorFilter,
    subjectGroupFilter,
    subjectTypeFilter,
    categoryFilter,
    presenceFilter,
    residenceFilter,
    riskFilter,
    officerFilter,
  ]);

  const hasActiveFilter =
    query.trim() !== '' ||
    selectedSectorFilter !== 'ALL' ||
    subjectGroupFilter !== 'ALL' ||
    subjectTypeFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    presenceFilter !== 'ALL' ||
    residenceFilter !== 'ALL' ||
    riskFilter !== 'ALL' ||
    officerFilter !== 'ALL';

  const resetFilters = () => {
    setQuery('');
    setSelectedSectorFilter('ALL');
    setSubjectGroupFilter('ALL');
    setSubjectTypeFilter('ALL');
    setCategoryFilter('ALL');
    setPresenceFilter('ALL');
    setResidenceFilter('ALL');
    setRiskFilter('ALL');
    setOfficerFilter('ALL');
  };

  const handleExportFilteredDocx = async () => {
    if (isExportingDocx) return;
    setIsExportingDocx(true);
    try {
      const categoryLabel =
        categoryFilter === 'ALL'
          ? 'Tất cả diện quản lý (theo bộ lọc)'
          : resolveManagementCategoryLabel(categoryFilter, availableCategoryOptions);
      const activeColumns = SUBJECT_PRINT_COLUMNS.filter((c) =>
        DEFAULT_VISIBLE_COLUMNS.includes(c.key)
      );
      const reportData = buildReportDocumentData({
        mode: 'by_category',
        orientation: 'landscape',
        categoryTitle: categoryLabel,
        categorySlug: categoryFilter === 'ALL' ? 'ho_so_doi_tuong' : categoryFilter.toLowerCase(),
        activeColumns,
        filteredSubjects,
        subjects,
        sectors,
        officers,
        logs,
        settings,
      });
      await exportReportToDocx(reportData);
      showToast(`Đã xuất danh sách hồ sơ đối tượng ra Word (.docx)`);
    } catch {
      showToast('Không thể xuất danh sách ra tệp .docx. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo Họ tên, CMND/CCCD, Số hồ sơ, Biển số/Phương tiện, Tên cha/mẹ hoặc Nơi ở..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectGroupFilter}
            onChange={(e) => setSubjectGroupFilter(e.target.value)}
            aria-label="Lọc theo ĐỐI TƯỢNG"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả ĐỐI TƯỢNG</option>
            {availableGroupOptions.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>

          <select
            value={subjectTypeFilter}
            onChange={(e) => setSubjectTypeFilter(e.target.value)}
            aria-label="Lọc theo LOẠI"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả LOẠI</option>
            {availableTypeOptions.map((typ) => (
              <option key={typ} value={typ}>
                {typ}
              </option>
            ))}
          </select>

          <select
            value={selectedSectorFilter}
            onChange={(e) => setSelectedSectorFilter(e.target.value)}
            aria-label="Lọc theo tổ dân phố"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả Tổ dân phố</option>
            {sectors.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | ManagementCategory)
            }
            aria-label="Lọc theo diện quản lý"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả diện quản lý</option>
            {availableCategoryOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={presenceFilter}
            onChange={(e) =>
              setPresenceFilter(e.target.value as 'ALL' | PresenceStatus)
            }
            aria-label="Lọc theo tình trạng có mặt hoặc vắng mặt"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Có mặt / Vắng mặt</option>
            <option value="CO_MAT">Có mặt tại địa phương</option>
            <option value="VANG_MAT">Vắng mặt</option>
          </select>

          <select
            value={residenceFilter}
            onChange={(e) =>
              setResidenceFilter(e.target.value as 'ALL' | ResidenceStatus)
            }
            aria-label="Lọc theo tình trạng cư trú"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả tình trạng cư trú</option>
            {Object.entries(RESIDENCE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'ALL' | RiskLevel)}
            aria-label="Lọc theo mức độ nguy cơ"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Mọi mức nguy cơ</option>
            {Object.entries(RISK_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={officerFilter}
            onChange={(e) => setOfficerFilter(e.target.value)}
            aria-label="Lọc theo CSKV"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả CSKV</option>
            {officers.map((off) => (
              <option key={off.id} value={off.id}>
                {off.rank} {off.fullName}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Hiển thị{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {filteredSubjects.length}
            </strong>{' '}
            / <span className="font-mono tabular-nums">{subjects.length}</span> hồ sơ đối tượng
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {hasPermission('editSubjects') && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    downloadExcelImportTemplate(
                      sectors,
                      officers,
                      settings.subjectGroupOptions,
                      settings.subjectTypeOptions,
                      settings.managementCategories
                    );
                    showToast('Đã tải tệp Excel mẫu (mau-nhap-doi-tuong.xlsx)');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Tải mẫu Excel</span>
                </button>
                <button
                  type="button"
                  onClick={onImportExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900/25 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Nhập từ Excel</span>
                </button>
              </>
            )}
            {hasPermission('exportReports') && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    exportSubjectsToCsv(filteredSubjects, 'danh-sach-doi-tuong-loc')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Xuất CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportSubjectsToExcel(filteredSubjects, 'danh-sach-doi-tuong-loc')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Xuất Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportFilteredDocx}
                  disabled={isExportingDocx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-950/70 whitespace-nowrap"
                >
                  {isExportingDocx ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>{isExportingDocx ? 'Đang xuất...' : 'Xuất Word (.docx)'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredSubjects.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Hồ sơ / Đối tượng</th>
                  <th className="px-4 py-3 whitespace-nowrap">CCCD / Ngày sinh</th>
                  <th className="px-4 py-3 whitespace-nowrap">ĐỐI TƯỢNG / LOẠI</th>
                  <th className="px-4 py-3 whitespace-nowrap">Địa bàn & CSKV</th>
                  <th className="px-4 py-3 whitespace-nowrap">Hiện diện / Cư trú</th>
                  <th className="px-4 py-3 whitespace-nowrap">Nguy cơ</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSubjects.map((sub) => {
                  const sec = sectors.find((s) => s.id === sub.sectorId);
                  const off = officers.find((o) => o.id === sub.officerId);
                  const isAbsent = (sub.presenceStatus || 'CO_MAT') === 'VANG_MAT';
                  const wantedMatches = findWantedMatches(sub, wantedPersons);
                  const isWantedMatch = wantedMatches.length > 0;

                  const riskTextClass =
                    sub.riskLevel === 'CAO'
                      ? 'font-semibold text-red-600 dark:text-red-400'
                      : sub.riskLevel === 'TRUNG_BINH'
                        ? 'font-medium text-amber-600 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400';

                  const presenceTextClass = isAbsent
                    ? 'font-medium text-red-600 dark:text-red-400'
                    : 'font-medium text-emerald-700 dark:text-emerald-400';

                  const displayCategory = resolveManagementCategoryLabel(
                    sub.category,
                    settings.managementCategories,
                    sub.customCategory,
                    false
                  );

                  return (
                    <tr
                      key={sub.id}
                      onClick={() => onOpenSubject(sub.id)}
                      className={`cursor-pointer transition-colors ${
                        isWantedMatch
                          ? 'bg-red-50/70 hover:bg-red-100/70 dark:bg-red-950/25 dark:hover:bg-red-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                            {sub.photoDataUrl ? (
                              <img
                                src={sub.photoDataUrl}
                                alt={sub.fullName}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="h-4 w-4 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {sub.fullName}
                                {sub.otherName ? (
                                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                                    ({sub.otherName})
                                  </span>
                                ) : null}
                              </p>
                              {isWantedMatch && (
                                <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white dark:border-red-700">
                                  <ShieldAlert className="h-3 w-3" />
                                  <span>CẢNH BÁO: ĐỐI TƯỢNG TRUY NÃ</span>
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {sub.fileCode || 'Chưa có số HS'} · {displayCategory}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                          {sub.cccd || '—'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {sub.gender} ·{' '}
                          <span className="font-mono tabular-nums">
                            {sub.birthDate || sub.birthYear || '—'}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {sub.subjectGroup || '—'}
                        </p>
                        <p className="mt-0.5 truncate max-w-[200px] text-slate-500 dark:text-slate-400">
                          {sub.subjectClassification || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {sec?.name || 'Chưa phân tổ'}
                        </p>
                        <p className="mt-0.5 truncate max-w-[190px] text-xs text-slate-500 dark:text-slate-400">
                          {off ? `${off.rank} ${off.fullName}` : 'Chưa gán CSKV'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className={presenceTextClass}>
                          {PRESENCE_LABELS[sub.presenceStatus || 'CO_MAT']}
                        </p>
                        <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                          {RESIDENCE_LABELS[sub.residenceStatus]}
                        </p>
                      </td>
                      <td className={`px-4 py-3 text-xs whitespace-nowrap ${riskTextClass}`}>
                        {RISK_LABELS[sub.riskLevel]}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSubject(sub.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Không tìm thấy hồ sơ đối tượng phù hợp
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Thử thay đổi từ khóa tìm kiếm, đặt lại bộ lọc hoặc thêm hồ sơ mới vào địa bàn.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Xóa bộ lọc
                </button>
              )}
              {hasPermission('editSubjects') && (
                <button
                  type="button"
                  onClick={onAddSubject}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm hồ sơ mới</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
