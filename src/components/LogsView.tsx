import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LOG_TYPE_LABELS, LogType } from '../types';

interface LogsViewProps {
  onAddLog: () => void;
  onOpenSubject: (subjectId: string) => void;
}

export const LogsView: React.FC<LogsViewProps> = ({ onAddLog, onOpenSubject }) => {
  const { logs, subjects, sectors, officers, deleteLogItem } = useApp();

  const [typeFilter, setTypeFilter] = useState<'ALL' | LogType>('ALL');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | string>('ALL');
  const [query, setQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...logs]
      .sort((a, b) => b.dateTime.localeCompare(a.dateTime))
      .filter((log) => {
        if (typeFilter !== 'ALL' && log.type !== typeFilter) return false;
        if (sectorFilter !== 'ALL' && log.sectorId !== sectorFilter) return false;
        if (!q) return true;
        const sub = log.subjectId
          ? subjects.find((s) => s.id === log.subjectId)
          : undefined;
        return (
          log.title.toLowerCase().includes(q) ||
          log.detail.toLowerCase().includes(q) ||
          (sub?.fullName.toLowerCase().includes(q) ?? false)
        );
      });
  }, [logs, subjects, typeFilter, sectorFilter, query]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTypeFilter('ALL')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Tất cả ({logs.length})
            </button>
            {(Object.entries(LOG_TYPE_LABELS) as [LogType, string][]).map(
              ([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTypeFilter(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    typeFilter === key
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={onAddLog}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Ghi nhật ký mới</span>
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tiêu đề, nội dung diễn biến hoặc tên đối tượng..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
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
        </div>
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {filteredLogs.map((log) => {
          const sec = sectors.find((s) => s.id === log.sectorId);
          const off = officers.find((o) => o.id === log.officerId);
          const sub = log.subjectId
            ? subjects.find((s) => s.id === log.subjectId)
            : undefined;

          const typeColor =
            log.type === 'DIEN_BIEN'
              ? 'text-red-600 dark:text-red-400'
              : log.type === 'CU_TRU'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-blue-800 dark:text-blue-400';

          return (
            <div
              key={log.id}
              className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
                    {log.dateTime.replace('T', ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${typeColor}`}>
                    {LOG_TYPE_LABELS[log.type]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{sec?.name || 'Địa bàn phường'}</span>
                  {off && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {off.rank} {off.fullName}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {log.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {log.detail}
                </p>

                {sub && (
                  <button
                    type="button"
                    onClick={() => onOpenSubject(sub.id)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline dark:text-blue-400"
                  >
                    <span>
                      Hồ sơ liên quan: {sub.fullName} ({sub.fileCode})
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => deleteLogItem(log.id)}
                aria-label="Xóa nhật ký"
                className="self-end rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 sm:self-start dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          );
        })}

        {filteredLogs.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Không có nhật ký nào phù hợp bộ lọc
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Nhấn nút Ghi nhật ký mới để lưu kiểm danh, biến động cư trú hoặc diễn biến địa bàn.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
