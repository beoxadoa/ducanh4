import React from 'react';
import { Clock, LogOut, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const IdleTimeoutWarningModal: React.FC = () => {
  const { idleWarningSeconds, extendActiveSession, triggerAutoLogoutNow } = useApp();

  if (idleWarningSeconds === null || idleWarningSeconds <= 0) return null;

  const progressPct = Math.max(0, Math.min(100, (idleWarningSeconds / 30) * 100));

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="idle-timeout-title"
      className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-amber-300/80 bg-white p-6 shadow-2xl dark:border-amber-700/70 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400">
            <Clock className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="idle-timeout-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Cảnh báo sắp tự động đăng xuất
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Phần mềm sẽ tự động thoát tài khoản sau{' '}
              <span className="inline-block min-w-[2.25rem] rounded bg-amber-100 px-1.5 py-0.5 text-center font-mono text-sm font-bold tabular-nums text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {String(idleWarningSeconds).padStart(2, '0')}
              </span>{' '}
              giây do không sử dụng. Tài liệu đang sửa sẽ được tự động lưu nháp.
            </p>
          </div>
        </div>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-amber-500 transition-all duration-700 ease-linear dark:bg-amber-400"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={triggerAutoLogoutNow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Thoát ngay</span>
          </button>
          <button
            type="button"
            onClick={extendActiveSession}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Tiếp tục làm việc</span>
          </button>
        </div>
      </div>
    </div>
  );
};
