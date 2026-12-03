import React, { useState } from 'react';
import { ShieldAlert, Copy, Check, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const RecoveryCodeModal: React.FC = () => {
  const { newlyIssuedRecoveryCode, dismissIssuedRecoveryCode } = useApp();
  const [copied, setCopied] = useState(false);

  if (!newlyIssuedRecoveryCode) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(newlyIssuedRecoveryCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Mã khôi phục tài khoản Quản trị (Admin)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Hãy sao chép và lưu giữ mã này ở nơi an toàn. Dùng mã này tại mục{' '}
              <strong>Quên mật khẩu</strong> trên màn hình đăng nhập nếu bạn quên mật khẩu Admin khi sử dụng ngoại tuyến.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
          <span className="font-mono text-lg font-bold tracking-wider tabular-nums text-slate-900 dark:text-slate-100 select-all">
            {newlyIssuedRecoveryCode}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Đã sao chép</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Sao chép</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Vì lý do bảo mật, mã khôi phục chỉ hiển thị một lần duy nhất và được lưu dưới dạng mã băm. Bạn có thể tạo mã mới bất kỳ lúc nào trong mục Quản trị người dùng.
          </span>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={dismissIssuedRecoveryCode}
            className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Tôi đã lưu mã khôi phục an toàn
          </button>
        </div>
      </div>
    </div>
  );
};
