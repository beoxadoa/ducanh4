import React from 'react';
import { useApp } from '../context/AppContext';
import { findWantedMatches } from '../utils/wantedMatch';
import {
  DEFAULT_MANAGEMENT_CATEGORIES,
  LOG_TYPE_LABELS,
  RESIDENCE_LABELS,
  SECTOR_STATUS_LABELS,
  resolveManagementCategoryLabel,
} from '../types';

interface DashboardViewProps {
  onOpenSubject: (id: string) => void;
  onAddSubject: () => void;
}

const RESIDENCE_COLORS: Record<string, { hex: string; labelClass: string }> = {
  THUONG_TRU: { hex: '#2E5A44', labelClass: 'bg-[#2E5A44]' },
  TAM_TRU: { hex: '#0D9488', labelClass: 'bg-[#0D9488]' },
  TAM_VANG: { hex: '#DD6B20', labelClass: 'bg-[#DD6B20]' },
  VANG_MAT_KHONG_RO: { hex: '#E53E3E', labelClass: 'bg-[#E53E3E]' },
};

const LOG_TIMELINE_DOT_CLASSES: Record<string, string> = {
  KIEM_DANH: 'bg-[#2E5A44] ring-4 ring-emerald-100 dark:ring-emerald-950/60',
  CU_TRU: 'bg-[#3182CE] ring-4 ring-blue-100 dark:ring-blue-950/60',
  DIEN_BIEN: 'bg-[#E53E3E] ring-4 ring-red-100 dark:ring-red-950/60',
  TIEP_XUC: 'bg-[#DD6B20] ring-4 ring-amber-100 dark:ring-amber-950/60',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenSubject,
  onAddSubject,
}) => {
  const {
    subjects,
    wantedPersons,
    sectors,
    officers,
    logs,
    settings,
    setActiveSection,
    setSelectedSectorFilter,
    hasPermission,
  } = useApp();

  const todayIso = new Date().toISOString().slice(0, 10);
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 7);
  const soonCutoffIso = soonDate.toISOString().slice(0, 10);

  const highRiskCount = subjects.filter((s) => s.riskLevel === 'CAO').length;
  const absentCount = subjects.filter(
    (s) => (s.presenceStatus || 'CO_MAT') === 'VANG_MAT'
  ).length;
  const missingUnknownCount = subjects.filter(
    (s) => s.residenceStatus === 'VANG_MAT_KHONG_RO'
  ).length;

  const currentMonthPrefix = todayIso.slice(0, 7);
  const monthlyLogsCount = logs.filter((l) =>
    l.dateTime.startsWith(currentMonthPrefix)
  ).length;

  const upcomingChecks = [...subjects]
    .filter((s) => s.nextCheckDate)
    .sort((a, b) => a.nextCheckDate.localeCompare(b.nextCheckDate))
    .slice(0, 6);

  const recentLogs = [...logs]
    .sort((a, b) => b.dateTime.localeCompare(a.dateTime))
    .slice(0, 5);

  const matchedWantedSubjects = subjects.filter(
    (s) => findWantedMatches(s, wantedPersons).length > 0
  );

  const sectorStats = sectors.map((sec) => {
    const count = subjects.filter((s) => s.sectorId === sec.id).length;
    const highCount = subjects.filter(
      (s) => s.sectorId === sec.id && s.riskLevel === 'CAO'
    ).length;
    const officer = officers.find((o) => o.id === sec.officerId);
    return { sector: sec, count, highCount, officer };
  });

  const maxSectorSubjects = Math.max(1, ...sectorStats.map((item) => item.count));

  const configuredCategories =
    settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES;
  const categoryBreakdownMap = new Map<
    string,
    { key: string; label: string; count: number }
  >(
    configuredCategories.map((opt) => [
      opt.key,
      { key: opt.key, label: opt.label, count: 0 },
    ])
  );
  subjects.forEach((s) => {
    const existing = categoryBreakdownMap.get(s.category);
    if (existing) {
      existing.count += 1;
    } else if (s.category) {
      categoryBreakdownMap.set(s.category, {
        key: s.category,
        label: resolveManagementCategoryLabel(s.category, configuredCategories),
        count: 1,
      });
    }
  });
  const categoryBreakdown = Array.from(categoryBreakdownMap.values());

  const residenceBreakdown = Object.entries(RESIDENCE_LABELS).map(([key, label]) => ({
    key,
    label,
    count: subjects.filter((s) => s.residenceStatus === key).length,
  }));

  const handleJumpToSector = (sectorId: string) => {
    setSelectedSectorFilter(sectorId);
    setActiveSection('subjects');
  };

  if (subjects.length === 0 && sectors.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center font-['Segoe_UI',system-ui,sans-serif] dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Chưa có dữ liệu địa bàn
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Hệ thống đang ở trạng thái trống. Bạn có thể thêm hồ sơ đối tượng đầu tiên hoặc vào mục An toàn &amp; Sao lưu để khôi phục dữ liệu.
        </p>
        <button
          type="button"
          onClick={onAddSubject}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#2E5A44] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A2F] cursor-pointer"
        >
          Thêm hồ sơ đối tượng đầu tiên
        </button>
      </div>
    );
  }

  // Donut chart geometry (pure inline SVG)
  const totalSubjectsCount = subjects.length;
  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeArc = 0;
  const donutSegments =
    totalSubjectsCount > 0
      ? residenceBreakdown
          .filter((item) => item.count > 0)
          .map((item) => {
            const fraction = item.count / totalSubjectsCount;
            const arcLength = fraction * donutCircumference;
            const offset = -cumulativeArc;
            cumulativeArc += arcLength;
            return {
              ...item,
              arcLength,
              offset,
              color: RESIDENCE_COLORS[item.key]?.hex || '#64748B',
            };
          })
      : [];

  return (
    <div className="space-y-6 font-['Segoe_UI',system-ui,-apple-system,sans-serif]">
      {/* Top Alert Banner: Đối tượng truy nã */}
      {wantedPersons.length > 0 && hasPermission('viewWanted') && (
        <div
          className="flex flex-col gap-3 rounded-[8px] border border-[#FEB2B2] bg-[linear-gradient(90deg,#FFF5F5_0%,#FED7D7_100%)] p-4 text-[#742A2A] shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-red-800 dark:bg-none dark:bg-red-950/60 dark:text-red-100"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#C53030] shadow-2xs dark:bg-red-900/60 dark:text-red-300">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4.5 w-4.5"
                aria-hidden="true"
              >
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </span>
            <div className="text-xs leading-relaxed">
              <p className="text-[13px] font-bold text-[#9B2C2C] dark:text-red-100">
                Theo dõi Đối tượng truy nã:{' '}
                <span className="font-mono tabular-nums">{wantedPersons.length}</span> hồ sơ đang lưu trữ
                {matchedWantedSubjects.length > 0 && (
                  <span className="ml-2 inline-block rounded bg-[#C53030] px-2 py-0.5 text-[11px] font-bold text-white">
                    CẢNH BÁO: {matchedWantedSubjects.length} hồ sơ địa bàn trùng khớp!
                  </span>
                )}
              </p>
              {matchedWantedSubjects.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {matchedWantedSubjects.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onOpenSubject(sub.id)}
                      className="rounded border border-[#FC8181] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#9B2C2C] transition-colors hover:bg-[#FFF5F5] cursor-pointer dark:border-red-700 dark:bg-slate-900 dark:text-red-200"
                    >
                      {sub.fullName} ({sub.cccd || sub.birthDate || sub.birthYear})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('wanted')}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#C53030] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#9B2C2C] whitespace-nowrap sm:self-center cursor-pointer"
          >
            <span>Danh sách truy nã</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        </div>
      )}

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Tổng đối tượng quản lý */}
        <div className="rounded-[10px] border border-slate-200/80 border-l-4 border-l-[#2E5A44] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)] dark:border-slate-800 dark:border-l-[#2E5A44] dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Tổng đối tượng quản lý
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#1E3A2F] dark:text-emerald-300">
                {subjects.length}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6F4EC] text-[#2E5A44] dark:bg-emerald-950/60 dark:text-emerald-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Trên <span className="font-semibold text-slate-700 dark:text-slate-300">{sectors.length}</span> tổ dân phố ·{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {officers.filter((o) => o.active).length}
            </span>{' '}
            CSKV
          </p>
        </div>

        {/* Card 2: Diện nguy cơ cao / Trọng điểm */}
        <div className="rounded-[10px] border border-slate-200/80 border-l-4 border-l-[#E53E3E] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)] dark:border-slate-800 dark:border-l-[#E53E3E] dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Diện nguy cơ cao (Trọng điểm)
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#E53E3E] dark:text-red-400">
                {highRiskCount}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FED7D7]/80 text-[#E53E3E] dark:bg-red-950/60 dark:text-red-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Chiếm{' '}
            <span className="font-mono font-semibold tabular-nums text-[#9B2C2C] dark:text-red-300">
              {subjects.length ? Math.round((highRiskCount / subjects.length) * 100) : 0}%
            </span>{' '}
            tổng hồ sơ đang theo dõi
          </p>
        </div>

        {/* Card 3: Đang vắng mặt tại địa phương */}
        <div className="rounded-[10px] border border-slate-200/80 border-l-4 border-l-[#DD6B20] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)] dark:border-slate-800 dark:border-l-[#DD6B20] dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Đang vắng mặt tại địa phương
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#DD6B20] dark:text-amber-400">
                {absentCount}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEEBC8] text-[#DD6B20] dark:bg-amber-950/60 dark:text-amber-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Vắng mặt không rõ lý do:{' '}
            <span className="font-mono font-semibold tabular-nums text-[#9C4221] dark:text-amber-300">
              {missingUnknownCount}
            </span>
          </p>
        </div>

        {/* Card 4: Nhật ký ghi nhận trong tháng */}
        <div className="rounded-[10px] border border-slate-200/80 border-l-4 border-l-[#3182CE] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)] dark:border-slate-800 dark:border-l-[#3182CE] dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Nhật ký ghi nhận trong tháng
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#3182CE] dark:text-blue-400">
                {monthlyLogsCount}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EBF8FF] text-[#3182CE] dark:bg-blue-950/60 dark:text-blue-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Tổng cộng{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {logs.length}
            </span>{' '}
            lượt nhật ký lưu trữ
          </p>
        </div>
      </div>

      {/* Main 2-column operational grid (~58% left / ~42% right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Khối trái (~58%): Phân bố đối tượng theo Tổ dân phố */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_2px_6px_rgba(0,0,0,0.03)] xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#1E3A2F] dark:text-slate-100">
                Phân bố đối tượng theo Tổ dân phố
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Nhấn vào từng tổ để lọc nhanh danh sách đối tượng thuộc địa bàn
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('sectors')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E5A44]/25 bg-[#F0F7F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A2F] transition-colors hover:bg-[#E1EFE8] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Phân công CSKV</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>

          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {sectorStats.map(({ sector, count, highCount, officer }) => {
              const barPct = Math.round((count / maxSectorSubjects) * 100);
              const badgeClass =
                sector.securityStatus === 'TRONG_DIEM'
                  ? 'bg-[#FED7D7] text-[#9B2C2C] dark:bg-red-950/70 dark:text-red-300'
                  : sector.securityStatus === 'LUU_Y'
                    ? 'bg-[#FEEBC8] text-[#9C4221] dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-[#C6F6D5] text-[#22543D] dark:bg-emerald-950/70 dark:text-emerald-300';

              const barFillClass =
                sector.securityStatus === 'TRONG_DIEM'
                  ? 'bg-[#E53E3E]'
                  : sector.securityStatus === 'LUU_Y'
                    ? 'bg-[#DD6B20]'
                    : 'bg-[#2E5A44]';

              return (
                <button
                  key={sector.id}
                  type="button"
                  onClick={() => handleJumpToSector(sector.id)}
                  className="group flex w-full cursor-pointer flex-col gap-2.5 rounded-lg px-3 py-3 text-left transition-colors hover:bg-[#F0F7F4] sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/60"
                >
                  <div className="min-w-0 sm:w-64">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900 group-hover:text-[#1E3A2F] dark:text-slate-100 dark:group-hover:text-emerald-300">
                        {sector.name}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                      >
                        {SECTOR_STATUS_LABELS[sector.securityStatus]}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {officer ? `${officer.rank} ${officer.fullName}` : 'Chưa phân công'} ·{' '}
                      <span className="font-mono tabular-nums">{sector.householdsCount}</span> hộ
                    </p>
                  </div>

                  <div className="flex flex-1 items-center gap-4 sm:max-w-xs">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
                        style={{ width: `${count === 0 ? 0 : Math.max(8, barPct)}%` }}
                      />
                    </div>
                    <div className="w-28 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {count}
                      </span>{' '}
                      hồ sơ
                      {highCount > 0 && (
                        <span className="font-semibold text-[#E53E3E] dark:text-red-400">
                          {' '}
                          ({highCount} cao)
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Khối phải (~42%): Cơ cấu Diện quản lý & Cư trú */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_2px_6px_rgba(0,0,0,0.03)] xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 pb-4 text-base font-bold text-[#1E3A2F] dark:text-slate-100">
            Cơ cấu Diện quản lý &amp; Cư trú
          </h2>

          <div className="mt-4 space-y-6">
            {/* Nửa trên: Theo diện quản lý nghiệp vụ + thanh tỷ lệ ngang mảnh */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Theo diện quản lý nghiệp vụ
              </p>
              <div className="mt-3 space-y-2.5">
                {categoryBreakdown.map((row) => {
                  const pct =
                    totalSubjectsCount > 0
                      ? Math.round((row.count / totalSubjectsCount) * 100)
                      : 0;
                  return (
                    <div key={row.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                          {row.label}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          <span className="font-bold">{row.count}</span>
                          <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#2E5A44] transition-all duration-300 dark:bg-emerald-500"
                          style={{ width: `${row.count === 0 ? 0 : Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Nửa dưới: Biểu đồ tròn khuyết SVG thuần + Chú thích màu */}
            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Theo tình trạng cư trú hiện nay
              </p>

              <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
                {/* Inline SVG Donut Chart */}
                <div className="relative h-36 w-36 shrink-0">
                  <svg viewBox="0 0 140 140" className="h-full w-full" aria-label="Biểu đồ tình trạng cư trú">
                    <circle
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="16"
                      className="dark:stroke-slate-800"
                    />
                    <g transform="rotate(-90 70 70)">
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.key}
                          cx="70"
                          cy="70"
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="16"
                          strokeDasharray={`${seg.arcLength} ${donutCircumference}`}
                          strokeDashoffset={seg.offset}
                        >
                          <title>{`${seg.label}: ${seg.count}`}</title>
                        </circle>
                      ))}
                    </g>
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {totalSubjectsCount}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Hồ sơ
                    </span>
                  </div>
                </div>

                {/* Legend Column */}
                <div className="w-full flex-1 space-y-2.5">
                  {residenceBreakdown.map((row) => {
                    const pct =
                      totalSubjectsCount > 0
                        ? Math.round((row.count / totalSubjectsCount) * 100)
                        : 0;
                    const dotColor =
                      RESIDENCE_COLORS[row.key]?.labelClass || 'bg-slate-400';
                    return (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                            {row.label}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          <span className="font-bold">{row.count}</span>
                          <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 2-column Timeline operational feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Timeline 1: Lịch kiểm danh / kiểm diện sắp tới */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_2px_6px_rgba(0,0,0,0.03)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F4EC] text-[#2E5A44] dark:bg-emerald-950/60 dark:text-emerald-400">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </span>
              <h2 className="text-base font-bold text-[#1E3A2F] dark:text-slate-100">
                Lịch kiểm danh / kiểm diện sắp tới
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedSectorFilter('ALL');
                setActiveSection('subjects');
              }}
              className="text-xs font-semibold text-[#1E3A2F] hover:underline dark:text-emerald-400 whitespace-nowrap cursor-pointer"
            >
              Xem tất cả →
            </button>
          </div>

          <div className="mt-4">
            {upcomingChecks.length > 0 ? (
              <div className="relative space-y-4 pl-6">
                <div
                  aria-hidden="true"
                  className="absolute bottom-3 left-[7px] top-2 w-px bg-slate-200 dark:bg-slate-800"
                />
                {upcomingChecks.map((sub) => {
                  const sec = sectors.find((s) => s.id === sub.sectorId);
                  const isOverdue = sub.nextCheckDate < todayIso;
                  const isDueSoon = !isOverdue && sub.nextCheckDate <= soonCutoffIso;

                  const dotClass = isOverdue
                    ? 'bg-[#E53E3E] ring-4 ring-red-100 dark:ring-red-950/60'
                    : isDueSoon
                      ? 'bg-[#DD6B20] ring-4 ring-amber-100 dark:ring-amber-950/60'
                      : 'bg-[#2E5A44] ring-4 ring-emerald-100 dark:ring-emerald-950/60';

                  const statusTextClass = isOverdue
                    ? 'bg-[#FED7D7] text-[#9B2C2C] dark:bg-red-950/70 dark:text-red-300'
                    : isDueSoon
                      ? 'bg-[#FEEBC8] text-[#9C4221] dark:bg-amber-950/70 dark:text-amber-300'
                      : 'bg-[#C6F6D5] text-[#22543D] dark:bg-emerald-950/70 dark:text-emerald-300';

                  return (
                    <div
                      key={sub.id}
                      className="relative flex flex-col justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3 transition-colors hover:bg-[#F0F7F4]/70 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800/50"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[22px] top-4 h-3 w-3 rounded-full ${dotClass}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {sub.fullName}
                          </p>
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusTextClass}`}
                          >
                            {isOverdue
                              ? 'Quá hạn kiểm tra'
                              : isDueSoon
                                ? 'Đến hạn tuần này'
                                : 'Theo kế hoạch'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                          {sec?.name || 'Chưa rõ'} ·{' '}
                          {resolveManagementCategoryLabel(
                            sub.category,
                            settings.managementCategories,
                            sub.customCategory,
                            false
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {sub.nextCheckDate}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenSubject(sub.id)}
                          className="rounded-md border border-[#2E5A44]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E3A2F] transition-colors hover:bg-[#2E5A44] hover:text-white dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
                        >
                          Kiểm diện
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Chưa có lịch hẹn kiểm tra nào được thiết lập.
              </p>
            )}
          </div>
        </section>

        {/* Timeline 2: Diễn biến mới nhất trên địa bàn */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_2px_6px_rgba(0,0,0,0.03)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF8FF] text-[#3182CE] dark:bg-blue-950/60 dark:text-blue-400">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              </span>
              <h2 className="text-base font-bold text-[#1E3A2F] dark:text-slate-100">
                Diễn biến mới nhất trên địa bàn
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('logs')}
              className="text-xs font-semibold text-[#1E3A2F] hover:underline dark:text-emerald-400 whitespace-nowrap cursor-pointer"
            >
              Mở nhật ký →
            </button>
          </div>

          <div className="mt-4">
            {recentLogs.length > 0 ? (
              <div className="relative space-y-4 pl-6">
                <div
                  aria-hidden="true"
                  className="absolute bottom-3 left-[7px] top-2 w-px bg-slate-200 dark:bg-slate-800"
                />
                {recentLogs.map((log) => {
                  const sec = sectors.find((s) => s.id === log.sectorId);
                  const off = officers.find((o) => o.id === log.officerId);
                  const dotClass =
                    LOG_TIMELINE_DOT_CLASSES[log.type] ||
                    'bg-slate-400 ring-4 ring-slate-100 dark:ring-slate-800';

                  return (
                    <div
                      key={log.id}
                      className="relative flex flex-col justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3 transition-colors hover:bg-slate-50 sm:flex-row sm:items-start dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800/50"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[22px] top-4 h-3 w-3 rounded-full ${dotClass}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#1E3A2F] ring-1 ring-slate-200 dark:bg-slate-900 dark:text-emerald-300 dark:ring-slate-700">
                            {LOG_TYPE_LABELS[log.type]}
                          </span>
                          {sec?.name && (
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              {sec.name}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {log.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {log.detail}
                        </p>
                        {off && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Thực hiện: {off.rank} {off.fullName}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end shrink-0">
                        <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                          {log.dateTime.replace('T', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            log.subjectId
                              ? onOpenSubject(log.subjectId)
                              : setActiveSection('logs')
                          }
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#2E5A44]/40 hover:text-[#1E3A2F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-emerald-300 cursor-pointer whitespace-nowrap"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Chưa có nhật ký diễn biến nào được ghi nhận.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
