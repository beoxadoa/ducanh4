import React, { useState } from 'react';
import { X, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open,
  onClose,
}) => {
  const { currentUser, passwordRequests, submitPasswordChangeRequest } = useApp();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open || !currentUser) return null;

  const myRequests = passwordRequests
    .filter((r) => r.userId === currentUser.id)
    .slice(0, 5);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới nhập lại không khớp.');
      return;
    }
    setSubmitting(true);
    const res = await submitPasswordChangeRequest(currentPassword, newPassword, note);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Không thể gửi yêu cầu đổi mật khẩu.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNote('');
    if (res.immediate) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Đổi mật khẩu tài khoản
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Tài khoản: <strong className="text-slate-900 dark:text-slate-100">{currentUser.fullName}</strong>{' '}
            (<span className="font-mono">{currentUser.username}</span>).{' '}
            {currentUser.role === 'ADMIN'
              ? 'Mật khẩu của Admin sẽ được cập nhật ngay lập tức.'
              : 'Yêu cầu đổi mật khẩu của thành viên sẽ được gửi tới Admin phê duyệt trước khi có hiệu lực.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mật khẩu hiện tại *
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mật khẩu mới (tối thiểu 6 ký tự) *
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nhập lại mật khẩu mới *
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {currentUser.role !== 'ADMIN' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Lý do đổi mật khẩu (tùy chọn)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Đổi mật khẩu định kỳ"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600"
              >
                {currentUser.role === 'ADMIN' ? 'Cập nhật mật khẩu' : 'Gửi Admin phê duyệt'}
              </button>
            </div>
          </form>

          {currentUser.role !== 'ADMIN' && myRequests.length > 0 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Lịch sử yêu cầu đổi mật khẩu của bạn
              </p>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {myRequests.map((req) => (
                  <div key={req.id} className="py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono tabular-nums text-slate-500">
                        {req.requestedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      <span
                        className={`font-medium ${
                          req.status === 'APPROVED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : req.status === 'REJECTED'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {req.status === 'PENDING'
                          ? 'Chờ Admin duyệt'
                          : req.status === 'APPROVED'
                            ? 'Đã phê duyệt'
                            : 'Bị từ chối'}
                      </span>
                    </div>
                    {req.reviewNote && (
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        Phản hồi: {req.reviewNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
