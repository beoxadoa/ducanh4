import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  History,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  TimerOff,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeAutoLogoutMinutes } from '../types';
import {
  AUDIT_GROUP_LABELS,
  AUDIT_STATUS_LABELS,
  AuditEventGroup,
  AuditEventStatus,
  AuditLogRecord,
  clearOldAuditLogs,
  exportAuditLogsToCsv,
  exportAuditLogsToExcel,
  formatDurationVi,
  formatStopwatchClock,
  getActiveAuditSession,
  getAuditLogs,
  subscribeAuditLogs,
} from '../utils/activityAuditService';
import { readLastActivityTimestamp } from '../utils/draftManager';
import { CollapsibleSection } from './CollapsibleSection';

interface AuditActivityPanelProps {
  isSectionOpen: (id: string) => boolean;
  onToggleSection: (id: string) => void;
}

const PAGE_SIZE = 25;

function formatDateTimeDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
}

function getStatusBadgeClass(status: AuditEventStatus): string {
  switch (status) {
    case 'SUCCESS':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/70';
    case 'FAILED':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/70';
    case 'WARNING':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/70';
    case 'INFO':
    default:
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/70';
  }
}

function getGroupBadgeClass(group: AuditEventGroup): string {
  switch (group) {
    case 'AUTH_SESSION':
      return 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300';
    case 'TIME_IDLE':
      return 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
    case 'DATA_ACTION':
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export const AuditActivityPanel: React.FC<AuditActivityPanelProps> = ({
  isSectionOpen,
  onToggleSection,
}) => {
  const { users, settings, currentUser, showToast } = useApp();

  const [records, setRecords] = useState<AuditLogRecord[]>(() => getAuditLogs());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeSession, setActiveSession] = useState(() => getActiveAuditSession());
  const [lastActivityMs, setLastActivityMs] = useState<number>(() =>
    readLastActivityTimestamp()
  );

  // Filters
  const [groupFilter, setGroupFilter] = useState<'ALL' | AuditEventGroup>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [fromDateTime, setFromDateTime] = useState<string>('');
  const [toDateTime, setToDateTime] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // Detail & cleanup modals
  const [selectedRecord, setSelectedRecord] = useState<AuditLogRecord | null>(null);
  const [cleanupModalOpen, setCleanupModalOpen] = useState<boolean>(false);
  const [cleanupDays, setCleanupDays] = useState<number>(30);

  useEffect(() => {
    const sync = () => {
      setRecords(getAuditLogs());
      setActiveSession(getActiveAuditSession());
      setLastActivityMs(readLastActivityTimestamp());
    };
    const unsubscribe = subscribeAuditLogs(sync);
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
      setActiveSession(getActiveAuditSession());
      setLastActivityMs(readLastActivityTimestamp());
    }, 1000);
    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
    };
  }, []);

  const handleRefresh = () => {
    setRecords(getAuditLogs());
    setActiveSession(getActiveAuditSession());
    setLastActivityMs(readLastActivityTimestamp());
    setNowMs(Date.now());
    showToast('Đã làm mới nhật ký đăng nhập & thao tác', 'info');
  };

  // Distinct accounts for filter dropdown
  const accountOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.username, `${u.fullName} (${u.username})`);
    }
    for (const r of records) {
      if (r.username && !map.has(r.username)) {
        map.set(
          r.username,
          r.userFullName && r.userFullName !== r.username
            ? `${r.userFullName} (${r.username})`
            : r.username
        );
      }
    }
    return Array.from(map.entries()).map(([username, label]) => ({ username, label }));
  }, [users, records]);

  // Top Summary Stats
  const stats = useMemo(() => {
    let loginSuccess = 0;
    let loginFailed = 0;
    let autoLogoutIdle = 0;
    let dataActions = 0;
    for (const r of records) {
      if (r.type === 'LOGIN_SUCCESS') loginSuccess++;
      else if (r.type === 'LOGIN_FAILED') loginFailed++;
      else if (r.type === 'AUTO_LOGOUT_IDLE') autoLogoutIdle++;
      if (r.group === 'DATA_ACTION') dataActions++;
    }
    return {
      loginSuccess,
      loginFailed,
      autoLogoutIdle,
      dataActions,
      totalRecords: records.length,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const fromMs = fromDateTime ? Date.parse(fromDateTime) : NaN;
    const toMs = toDateTime ? Date.parse(toDateTime) : NaN;

    return records.filter((r) => {
      if (groupFilter !== 'ALL' && r.group !== groupFilter) return false;
      if (accountFilter !== 'ALL' && r.username !== accountFilter) return false;
      const ts = Date.parse(r.timestamp);
      if (!Number.isNaN(fromMs) && !Number.isNaN(ts) && ts < fromMs) return false;
      if (!Number.isNaN(toMs) && !Number.isNaN(ts) && ts > toMs) return false;
      if (q) {
        const haystack = [
          r.username,
          r.userFullName,
          r.actionLabel,
          r.module,
          r.targetLabel || '',
          r.targetId || '',
          r.summary,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [records, groupFilter, accountFilter, fromDateTime, toDateTime, keyword]);

  useEffect(() => {
    setPage(1);
  }, [groupFilter, accountFilter, fromDateTime, toDateTime, keyword]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, safePage]);

  const configuredIdleMinutes = normalizeAutoLogoutMinutes(settings.autoLogoutMinutes);
  const currentSessionDurationMs = activeSession
    ? Math.max(0, nowMs - activeSession.startedAtMs)
    : undefined;

  const hasActiveFilter =
    groupFilter !== 'ALL' ||
    accountFilter !== 'ALL' ||
    Boolean(fromDateTime) ||
    Boolean(toDateTime) ||
    Boolean(keyword.trim());

  const resetFilters = () => {
    setGroupFilter('ALL');
    setAccountFilter('ALL');
    setFromDateTime('');
    setToDateTime('');
    setKeyword('');
  };

  const countRecordsToRemove = useMemo(() => {
    if (cleanupDays <= 0) return records.length;
    const cutoff = Date.now() - cleanupDays * 24 * 60 * 60 * 1000;
    return records.filter((r) => {
      const ts = Date.parse(r.timestamp);
      return !Number.isNaN(ts) && ts < cutoff;
    }).length;
  }, [records, cleanupDays]);

  const handleConfirmCleanup = () => {
    const removed = clearOldAuditLogs(cleanupDays);
    setCleanupModalOpen(false);
    setRecords(getAuditLogs());
    showToast(
      removed > 0
        ? `Đã dọn sạch ${removed} bản ghi nhật ký cũ`
        : 'Không có bản ghi nào cũ hơn mốc đã chọn',
      removed > 0 ? 'info' : 'info'
    );
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Overview Stat Cards & Current Session */}
      <CollapsibleSection
        id="audit-overview"
        title="Theo dõi phiên đăng nhập & Thời gian sử dụng"
        subtitle="Thống kê nhanh lượt truy cập, cảnh báo tự động thoát khi nhàn rỗi và thời lượng phiên đang hoạt động"
        icon={
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
            <Clock className="h-4 w-4" />
          </div>
        }
        badge={
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${
              activeSession
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {activeSession ? `Phiên: ${formatStopwatchClock(currentSessionDurationMs)}` : 'Chế độ mở'}
          </span>
        }
        isOpen={isSectionOpen('audit-overview')}
        onToggle={() => onToggleSection('audit-overview')}
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tổng lượt đăng nhập
              </span>
              <LogIn className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.loginSuccess}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {stats.loginFailed > 0 ? (
                <span className="font-medium text-red-600 dark:text-red-400">
                  {stats.loginFailed} lượt đăng nhập thất bại
                </span>
              ) : (
                'Không có lượt đăng nhập lỗi'
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tự động thoát (Nhàn rỗi)
              </span>
              <TimerOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.autoLogoutIdle}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Hẹn giờ hiện tại:{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {configuredIdleMinutes === 0 ? 'Đang tắt' : `${configuredIdleMinutes} phút`}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Thao tác đã ghi nhận
              </span>
              <Activity className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.dataActions}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Tổng cộng{' '}
              <span className="font-mono font-semibold tabular-nums">{stats.totalRecords}</span>{' '}
              bản ghi lưu trữ
            </p>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-blue-900 dark:text-blue-200">
                Thời gian phiên hiện tại
              </span>
              <Clock className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-950 dark:text-blue-100">
              {activeSession ? formatStopwatchClock(currentSessionDurationMs) : '—'}
            </p>
            <p className="mt-1 truncate text-[11px] text-blue-900/80 dark:text-blue-300/80">
              {activeSession
                ? `${activeSession.userFullName} (${activeSession.username})`
                : currentUser
                  ? `${currentUser.fullName} (${currentUser.username})`
                  : 'Đang tắt khóa đăng nhập'}
              {lastActivityMs > 0 && (
                <>
                  {' '}
                  · Hoạt động:{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(lastActivityMs).toTimeString().slice(0, 8)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
      </CollapsibleSection>

      {/* Section 2: Filter, Toolbar & Detailed Audit Table */}
      <CollapsibleSection
        id="audit-logs-table"
        title="Quản lý nhật ký đăng nhập, thời gian & thao tác"
        subtitle="Tra cứu lịch sử phiên làm việc, cấu hình tự động đăng xuất và thao tác thêm/sửa/xóa/in A4/xuất tệp trên phần mềm"
        icon={
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
            <History className="h-4 w-4" />
          </div>
        }
        badge={
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
            {filteredRecords.length} bản ghi
          </span>
        }
        isOpen={isSectionOpen('audit-logs-table')}
        onToggle={() => onToggleSection('audit-logs-table')}
      >
        <div className="space-y-4">
          {/* Group Filter Tabs + Admin Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'AUTH_SESSION', label: 'Đăng nhập / Phiên' },
                  { id: 'TIME_IDLE', label: 'Thời gian / Tự động thoát' },
                  { id: 'DATA_ACTION', label: 'Thao tác dữ liệu & In/Xuất' },
                ] as const
              ).map((item) => {
                const active = groupFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGroupFilter(item.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Làm mới</span>
              </button>
              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => {
                  exportAuditLogsToExcel(filteredRecords);
                  showToast(`Đã xuất ${filteredRecords.length} bản ghi nhật ký ra Excel (.xlsx)`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-45 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Xuất Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => {
                  exportAuditLogsToCsv(filteredRecords);
                  showToast(`Đã xuất ${filteredRecords.length} bản ghi nhật ký ra CSV`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Xuất CSV</span>
              </button>
              <button
                type="button"
                disabled={records.length === 0}
                onClick={() => setCleanupModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-45 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa nhật ký cũ</span>
              </button>
            </div>
          </div>

          {/* Search + Account + Date Range Filters */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Tìm kiếm từ khóa
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Mã hồ sơ, tài khoản, loại thao tác, mô tả..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Tài khoản thực hiện
              </label>
              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="ALL">Tất cả tài khoản</option>
                {accountOptions.map((opt) => (
                  <option key={opt.username} value={opt.username}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Từ ngày / giờ
              </label>
              <input
                type="datetime-local"
                value={fromDateTime}
                onChange={(e) => setFromDateTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Đến ngày / giờ
              </label>
              <input
                type="datetime-local"
                value={toDateTime}
                onChange={(e) => setToDateTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-end lg:col-span-1">
              <button
                type="button"
                disabled={!hasActiveFilter}
                onClick={resetFilters}
                title="Xóa toàn bộ bộ lọc"
                className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Filter className="h-3.5 w-3.5" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>

          {/* Audit Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-3 whitespace-nowrap">Thời gian</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Tài khoản</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Nhóm / Loại sự kiện</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Phân hệ</th>
                  <th className="px-3.5 py-3">Chi tiết thao tác & Thời lượng</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Trạng thái</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">Xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800/80 dark:bg-slate-900">
                {pagedRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3.5 py-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatDateTimeDisplay(rec.timestamp)}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {rec.userFullName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        @{rec.username}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${getGroupBadgeClass(
                          rec.group
                        )}`}
                      >
                        {AUDIT_GROUP_LABELS[rec.group]}
                      </span>
                      <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                        {rec.actionLabel}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {rec.module}
                    </td>
                    <td className="px-3.5 py-3 max-w-md">
                      <p className="line-clamp-2 text-slate-800 dark:text-slate-200">
                        {rec.summary}
                      </p>
                      {(rec.targetLabel || rec.durationMs !== undefined) && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.targetLabel && (
                            <span className="font-mono text-slate-600 dark:text-slate-300">
                              Đối tượng: {rec.targetLabel}
                            </span>
                          )}
                          {rec.durationMs !== undefined && (
                            <span className="font-medium text-blue-900 dark:text-blue-300">
                              Thời lượng: {formatDurationVi(rec.durationMs)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                          rec.status
                        )}`}
                      >
                        {AUDIT_STATUS_LABELS[rec.status]}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(rec)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Chi tiết</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {pagedRecords.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      {records.length === 0
                        ? 'Chưa có bản ghi nhật ký đăng nhập hoặc thao tác nào được ghi nhận.'
                        : 'Không tìm thấy bản ghi nào khớp với bộ lọc hiện tại.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {filteredRecords.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
              <p>
                Hiển thị{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredRecords.length)}
                </span>{' '}
                trên tổng{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {filteredRecords.length}
                </span>{' '}
                bản ghi
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Trước
                </button>
                <span className="px-2 font-mono tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Record Detail Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Chi tiết bản ghi nhật ký hệ thống
                </h3>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  ID: {selectedRecord.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Thời gian ghi nhận
                  </span>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatDateTimeDisplay(selectedRecord.timestamp)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tài khoản thực hiện
                  </span>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {selectedRecord.userFullName} (@{selectedRecord.username})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Nhóm & Loại sự kiện
                  </span>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {AUDIT_GROUP_LABELS[selectedRecord.group]} · {selectedRecord.actionLabel}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Phân hệ & Trạng thái
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedRecord.module}
                    </span>
                    <span
                      className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getStatusBadgeClass(
                        selectedRecord.status
                      )}`}
                    >
                      {AUDIT_STATUS_LABELS[selectedRecord.status]}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tóm tắt hành động
                </span>
                <p className="mt-1 leading-relaxed text-slate-900 dark:text-slate-100">
                  {selectedRecord.summary}
                </p>
              </div>

              {(selectedRecord.targetLabel ||
                selectedRecord.targetId ||
                selectedRecord.durationMs !== undefined ||
                selectedRecord.idleMinutesConfigured !== undefined ||
                selectedRecord.lastActivityAt ||
                selectedRecord.sessionId) && (
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-[11px] sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
                  {selectedRecord.targetLabel && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Đối tượng / Mã: </span>
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                        {selectedRecord.targetLabel}
                      </span>
                    </div>
                  )}
                  {selectedRecord.durationMs !== undefined && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Thời lượng phiên: </span>
                      <span className="font-semibold text-blue-900 dark:text-blue-300">
                        {formatDurationVi(selectedRecord.durationMs)}
                      </span>
                    </div>
                  )}
                  {selectedRecord.idleMinutesConfigured !== undefined && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">
                        Cấu hình hẹn giờ nhàn rỗi:{' '}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {selectedRecord.idleMinutesConfigured === 0
                          ? 'Đang tắt'
                          : `${selectedRecord.idleMinutesConfigured} phút`}
                      </span>
                    </div>
                  )}
                  {selectedRecord.lastActivityAt && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">
                        Hoạt động gần nhất:{' '}
                      </span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {formatDateTimeDisplay(selectedRecord.lastActivityAt)}
                      </span>
                    </div>
                  )}
                  {selectedRecord.sessionId && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 dark:text-slate-400">Mã phiên: </span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {selectedRecord.sessionId}
                      </span>
                    </div>
                  )}
                  {selectedRecord.metadata &&
                    Object.keys(selectedRecord.metadata).length > 0 && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 dark:text-slate-400">Ghi chú bổ sung: </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {Object.entries(selectedRecord.metadata)
                            .map(([k, v]) => `${k}=${String(v)}`)
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 px-5 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Cleanup Old Audit Logs Modal */}
      {cleanupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setCleanupModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Xác nhận xóa nhật ký cũ
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Chọn mốc thời gian để dọn dẹp bộ nhớ nhật ký. Thao tác này không ảnh hưởng đến hồ sơ đối tượng hay dữ liệu nghiệp vụ.
                </p>
              </div>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs">
              <div className="space-y-2">
                {[
                  { days: 30, label: 'Xóa bản ghi cũ hơn 30 ngày (Khuyên dùng)' },
                  { days: 7, label: 'Xóa bản ghi cũ hơn 7 ngày' },
                  { days: 0, label: 'Xóa toàn bộ nhật ký hiện có' },
                ].map((opt) => (
                  <label
                    key={opt.days}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 transition-colors ${
                      cleanupDays === opt.days
                        ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                      <input
                        type="radio"
                        name="cleanup-days"
                        checked={cleanupDays === opt.days}
                        onChange={() => setCleanupDays(opt.days)}
                        className="accent-blue-900 dark:accent-blue-500"
                      />
                      {opt.label}
                    </span>
                  </label>
                ))}
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                Sẽ xóa{' '}
                <strong className="font-mono tabular-nums">{countRecordsToRemove}</strong> /{' '}
                <strong className="font-mono tabular-nums">{records.length}</strong> bản ghi hiện có.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCleanupModalOpen(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={countRecordsToRemove === 0}
                onClick={handleConfirmCleanup}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-45"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
