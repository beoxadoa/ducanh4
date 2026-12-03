import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActivityLog, LOG_TYPE_LABELS, LogType } from '../types';
import {
  clearDraft,
  readDraft,
  registerBeforeAutoLogoutFlush,
  saveDraft,
} from '../utils/draftManager';

interface LogFormModalProps {
  open: boolean;
  defaultSubjectId?: string;
  onClose: () => void;
}

interface LogFormDraft {
  type: LogType;
  dateTime: string;
  subjectId: string;
  sectorId: string;
  officerId: string;
  title: string;
  detail: string;
  updateNextCheck: boolean;
}

export const LogFormModal: React.FC<LogFormModalProps> = ({
  open,
  defaultSubjectId,
  onClose,
}) => {
  const { currentUser, subjects, sectors, officers, saveLogItem, saveSubjectItem } = useApp();
  const draftReadyRef = useRef(false);
  const latestDraftRef = useRef<LogFormDraft | null>(null);
  const initSignatureRef = useRef<string | null>(null);

  const [type, setType] = useState<LogType>('KIEM_DANH');
  const [dateTime, setDateTime] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [sectorId, setSectorId] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [updateNextCheck, setUpdateNextCheck] = useState(true);
  const [error, setError] = useState('');
  const [restoredFromDraftAt, setRestoredFromDraftAt] = useState<string | null>(null);

  const draftKey = `log_form:${defaultSubjectId || 'general'}`;
  const draftOwnerId = currentUser?.id;

  const populateDefaults = () => {
    setError('');
    const now = new Date();
    const localIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setDateTime(localIso);
    setType('KIEM_DANH');
    setTitle('');
    setDetail('');
    setUpdateNextCheck(true);

    if (defaultSubjectId) {
      const sub = subjects.find((s) => s.id === defaultSubjectId);
      setSubjectId(defaultSubjectId);
      setSectorId(sub?.sectorId || sectors[0]?.id || '');
      setOfficerId(sub?.officerId || officers[0]?.id || '');
    } else {
      setSubjectId('');
      setSectorId(sectors[0]?.id || '');
      setOfficerId(officers[0]?.id || '');
    }
  };

  useEffect(() => {
    if (!open) {
      initSignatureRef.current = null;
      draftReadyRef.current = false;
      setRestoredFromDraftAt(null);
      return;
    }

    const sig = `${draftOwnerId || 'local'}:${defaultSubjectId || 'general'}`;
    if (initSignatureRef.current === sig) return;
    initSignatureRef.current = sig;

    populateDefaults();

    const existingDraft = readDraft<Partial<LogFormDraft>>(draftOwnerId, draftKey);
    if (existingDraft?.data) {
      const d = existingDraft.data;
      if (d.type) setType(d.type);
      if (typeof d.dateTime === 'string' && d.dateTime) setDateTime(d.dateTime);
      if (typeof d.subjectId === 'string') setSubjectId(d.subjectId);
      if (typeof d.sectorId === 'string') setSectorId(d.sectorId);
      if (typeof d.officerId === 'string') setOfficerId(d.officerId);
      if (typeof d.title === 'string') setTitle(d.title);
      if (typeof d.detail === 'string') setDetail(d.detail);
      if (typeof d.updateNextCheck === 'boolean') setUpdateNextCheck(d.updateNextCheck);
      setRestoredFromDraftAt(existingDraft.updatedAt);
    } else {
      setRestoredFromDraftAt(null);
    }

    draftReadyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultSubjectId, draftOwnerId, draftKey]);

  const currentDraftSnapshot: LogFormDraft = {
    type,
    dateTime,
    subjectId,
    sectorId,
    officerId,
    title,
    detail,
    updateNextCheck,
  };
  latestDraftRef.current = currentDraftSnapshot;

  useEffect(() => {
    if (!open || !draftReadyRef.current) return;
    const timer = window.setTimeout(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.title || 'Nhật ký diễn biến'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    open,
    draftOwnerId,
    draftKey,
    type,
    dateTime,
    subjectId,
    sectorId,
    officerId,
    title,
    detail,
    updateNextCheck,
  ]);

  useEffect(() => {
    if (!open) return;
    return registerBeforeAutoLogoutFlush(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.title || 'Nhật ký diễn biến'
        );
      }
    });
  }, [open, draftOwnerId, draftKey]);

  const handleCancelClose = () => {
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    onClose();
  };

  const handleDiscardDraft = () => {
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    populateDefaults();
  };

  if (!open) return null;

  const handleSubjectChange = (id: string) => {
    setSubjectId(id);
    if (id) {
      const sub = subjects.find((s) => s.id === id);
      if (sub) {
        setSectorId(sub.sectorId);
        setOfficerId(sub.officerId);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề sự việc hoặc nội dung chính.');
      return;
    }
    if (!detail.trim()) {
      setError('Vui lòng mô tả chi tiết diễn biến hoặc kết quả kiểm tra.');
      return;
    }
    if (!sectorId || !officerId) {
      setError('Vui lòng chọn Tổ dân phố và Cán bộ thực hiện.');
      return;
    }

    const log: ActivityLog = {
      id: `log-${Date.now()}`,
      dateTime: dateTime || new Date().toISOString().slice(0, 16),
      type,
      subjectId: subjectId || undefined,
      sectorId,
      officerId,
      title: title.trim(),
      detail: detail.trim(),
    };
    await saveLogItem(log);

    if (subjectId && type === 'KIEM_DANH' && updateNextCheck) {
      const sub = subjects.find((s) => s.id === subjectId);
      if (sub) {
        const checkDay = (dateTime || new Date().toISOString()).slice(0, 10);
        const nextDate = new Date(new Date(checkDay).getTime() + 30 * 86400000)
          .toISOString()
          .slice(0, 10);
        await saveSubjectItem({
          ...sub,
          lastCheckDate: checkDay,
          nextCheckDate: nextDate,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Ghi nhận nhật ký diễn biến & cư trú
          </h2>
          <button
            type="button"
            onClick={handleCancelClose}
            aria-label="Đóng biểu mẫu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {restoredFromDraftAt && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
              <span>
                Đã khôi phục bản nháp tự động lưu lúc{' '}
                <strong className="font-mono">
                  {new Date(restoredFromDraftAt).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>
                .
              </span>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-700 dark:bg-slate-900 dark:text-blue-200 dark:hover:bg-slate-800"
              >
                Hủy bản nháp
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Loại nhật ký
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as LogType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {Object.entries(LOG_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Thời gian ghi nhận
              </label>
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Đối tượng liên quan (không bắt buộc nếu là diễn biến chung)
            </label>
            <select
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">-- Diễn biến chung trên địa bàn --</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.fullName} ({sub.fileCode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tổ dân phố
              </label>
              <select
                value={sectorId}
                onChange={(e) => setSectorId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {sectors.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Cán bộ thực hiện
              </label>
              <select
                value={officerId}
                onChange={(e) => setOfficerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {officers.map((off) => (
                  <option key={off.id} value={off.id}>
                    {off.rank} {off.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tiêu đề sự việc *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Kiểm diện định kỳ tháng 11 / Rà soát nhà trọ..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nội dung chi tiết *
            </label>
            <textarea
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Ghi rõ kết quả kiểm tra, thái độ chấp hành hoặc biện pháp xử lý..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {subjectId && type === 'KIEM_DANH' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={updateNextCheck}
                onChange={(e) => setUpdateNextCheck(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-800"
              />
              <span>Tự động cập nhật ngày kiểm tra gần nhất và hẹn kiểm tra kỳ tới (+30 ngày)</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={handleCancelClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Lưu nhật ký
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
