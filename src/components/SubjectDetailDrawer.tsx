import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Edit2,
  Trash2,
  Printer,
  Plus,
  User,
  RefreshCw,
  ShieldAlert,
  Home,
  Car,
  MapPin,
  Copy,
  Check,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { openExternalUrl } from '../utils/desktopBridge';
import { exportSubjectProfileToDocx } from '../utils/subjectProfileDocx';
import { findWantedMatches } from '../utils/wantedMatch';
import {
  clearDraft,
  readDraft,
  registerBeforeAutoLogoutFlush,
  saveDraft,
} from '../utils/draftManager';
import {
  CriminalRecordItem,
  LOG_TYPE_LABELS,
  PRESENCE_LABELS,
  PresenceStatus,
  RESIDENCE_LABELS,
  ResidenceStatus,
  RISK_LABELS,
  Subject,
  getSubjectPhotos,
  resolveManagementCategoryLabel,
} from '../types';
import { formatRecordsSummary } from '../db/storage';

interface SubjectDetailDrawerProps {
  subject: Subject | null;
  onClose: () => void;
  onEdit: (subject: Subject) => void;
  onQuickLog: (subjectId: string) => void;
  onPrintProfile: (subject: Subject) => void;
}

type DetailTab = 'profile' | 'records' | 'logs';

export const SubjectDetailDrawer: React.FC<SubjectDetailDrawerProps> = ({
  subject,
  onClose,
  onEdit,
  onQuickLog,
  onPrintProfile,
}) => {
  const {
    currentUser,
    wantedPersons,
    sectors,
    officers,
    logs,
    settings,
    saveSubjectItem,
    deleteSubjectItem,
    setActiveSection,
    hasPermission,
    showToast,
  } = useApp();

  const canEdit = hasPermission('editSubjects');
  const canDelete = hasPermission('deleteSubjects');
  const canLog = hasPermission('manageLogs');

  const [tab, setTab] = useState<DetailTab>('profile');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [zoomGallery, setZoomGallery] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  // Inline criminal record form
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recYear, setRecYear] = useState('2026');
  const [recType, setRecType] = useState<'TIEN_AN' | 'TIEN_SU'>('TIEN_SU');
  const [recOffense, setRecOffense] = useState('');
  const [recPenalty, setRecPenalty] = useState('');
  const [recAuthority, setRecAuthority] = useState('');
  const [recStatus, setRecStatus] = useState('');

  const recordDraftKey = subject ? `subject_record_form:${subject.id}` : '';
  const draftOwnerId = currentUser?.id;

  interface RecordFormDraft {
    tab: DetailTab;
    showRecordForm: boolean;
    recYear: string;
    recType: 'TIEN_AN' | 'TIEN_SU';
    recOffense: string;
    recPenalty: string;
    recAuthority: string;
    recStatus: string;
  }

  const latestRecordDraftRef = useRef<RecordFormDraft>({
    tab,
    showRecordForm,
    recYear,
    recType,
    recOffense,
    recPenalty,
    recAuthority,
    recStatus,
  });
  latestRecordDraftRef.current = {
    tab,
    showRecordForm,
    recYear,
    recType,
    recOffense,
    recPenalty,
    recAuthority,
    recStatus,
  };

  useEffect(() => {
    if (!subject || !recordDraftKey) return;
    const saved = readDraft<Partial<RecordFormDraft>>(draftOwnerId, recordDraftKey);
    if (saved?.data) {
      const d = saved.data;
      if (d.tab === 'profile' || d.tab === 'records' || d.tab === 'logs') setTab(d.tab);
      if (typeof d.showRecordForm === 'boolean') setShowRecordForm(d.showRecordForm);
      if (typeof d.recYear === 'string') setRecYear(d.recYear);
      if (d.recType === 'TIEN_AN' || d.recType === 'TIEN_SU') setRecType(d.recType);
      if (typeof d.recOffense === 'string') setRecOffense(d.recOffense);
      if (typeof d.recPenalty === 'string') setRecPenalty(d.recPenalty);
      if (typeof d.recAuthority === 'string') setRecAuthority(d.recAuthority);
      if (typeof d.recStatus === 'string') setRecStatus(d.recStatus);
    } else {
      setTab('profile');
      setShowRecordForm(false);
      setRecYear('2026');
      setRecType('TIEN_SU');
      setRecOffense('');
      setRecPenalty('');
      setRecAuthority('');
      setRecStatus('');
    }
  }, [subject?.id, draftOwnerId, recordDraftKey]);

  useEffect(() => {
    if (!subject || !recordDraftKey || !showRecordForm) return;
    const timer = window.setTimeout(() => {
      saveDraft(
        draftOwnerId,
        recordDraftKey,
        latestRecordDraftRef.current,
        `Tiền án tiền sự - ${subject.fullName}`
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    subject,
    draftOwnerId,
    recordDraftKey,
    tab,
    showRecordForm,
    recYear,
    recType,
    recOffense,
    recPenalty,
    recAuthority,
    recStatus,
  ]);

  useEffect(() => {
    if (!subject || !recordDraftKey) return;
    return registerBeforeAutoLogoutFlush(() => {
      if (latestRecordDraftRef.current.showRecordForm) {
        saveDraft(
          draftOwnerId,
          recordDraftKey,
          latestRecordDraftRef.current,
          `Tiền án tiền sự - ${subject.fullName}`
        );
      }
    });
  }, [subject, draftOwnerId, recordDraftKey]);

  if (!subject) return null;

  const wantedMatches = findWantedMatches(subject, wantedPersons);
  const sector = sectors.find((s) => s.id === subject.sectorId);
  const officer = officers.find((o) => o.id === subject.officerId);
  const subjectLogs = logs
    .filter((l) => l.subjectId === subject.id)
    .sort((a, b) => b.dateTime.localeCompare(a.dateTime));

  const handleResidenceQuickChange = async (newStatus: ResidenceStatus) => {
    await saveSubjectItem({
      ...subject,
      residenceStatus: newStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  const handlePresenceQuickChange = async (newPresence: PresenceStatus) => {
    await saveSubjectItem({
      ...subject,
      presenceStatus: newPresence,
      updatedAt: new Date().toISOString(),
    });
  };

  const displayCategory = resolveManagementCategoryLabel(
    subject.category,
    settings.managementCategories,
    subject.customCategory,
    true
  );

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recOffense.trim() || !recPenalty.trim()) return;
    const newItem: CriminalRecordItem = {
      id: `rec-${Date.now()}`,
      year: recYear.trim() || '2026',
      type: recType,
      offense: recOffense.trim(),
      sentenceOrPenalty: recPenalty.trim(),
      authority: recAuthority.trim() || settings.unitName,
      status: recStatus.trim() || 'Đang theo dõi',
    };
    const nextRecords = [newItem, ...subject.records];
    await saveSubjectItem({
      ...subject,
      records: nextRecords,
      criminalHistoryText: formatRecordsSummary(nextRecords),
      updatedAt: new Date().toISOString(),
    });
    setRecOffense('');
    setRecPenalty('');
    setRecAuthority('');
    setRecStatus('');
    setShowRecordForm(false);
    clearDraft(draftOwnerId, recordDraftKey);
  };

  const handleRemoveRecord = async (recordId: string) => {
    const nextRecords = subject.records.filter((r) => r.id !== recordId);
    await saveSubjectItem({
      ...subject,
      records: nextRecords,
      criminalHistoryText: formatRecordsSummary(nextRecords),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSyncRecordsToText = async () => {
    await saveSubjectItem({
      ...subject,
      criminalHistoryText: formatRecordsSummary(subject.records),
      updatedAt: new Date().toISOString(),
    });
    showToast('Đã đồng bộ mục Tiền án tiền sự với danh sách vi phạm');
  };

  const handleDeleteSubject = async () => {
    await deleteSubjectItem(subject.id);
    setConfirmDelete(false);
    onClose();
  };

  const handleExportDocx = async () => {
    if (isExportingDocx) return;
    setIsExportingDocx(true);
    try {
      const fileName = await exportSubjectProfileToDocx({
        subject,
        sector,
        officer,
        settings,
      });
      showToast(`Đã xuất hồ sơ Word (${fileName})`);
    } catch {
      showToast('Không thể tạo tệp Word (.docx). Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const riskColor =
    subject.riskLevel === 'CAO'
      ? 'text-red-600 dark:text-red-400'
      : subject.riskLevel === 'TRUNG_BINH'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-700 dark:text-emerald-400';

  const otherRelativesDisplay =
    subject.otherRelatives?.trim() ||
    (subject.spouseName && subject.spouseName !== 'Chưa kết hôn'
      ? `Vợ/chồng: ${subject.spouseName}`
      : '');

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/50">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-medium tabular-nums">
                {subject.fileCode || 'Chưa có số HS'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{sector?.name || 'Chưa phân tổ'}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${riskColor}`}>
                Nguy cơ {RISK_LABELS[subject.riskLevel]}
              </span>
            </div>
            <h2 className="mt-1 truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
              {subject.fullName}
              {subject.otherName ? (
                <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                  ({subject.otherName})
                </span>
              ) : null}
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportDocx}
              disabled={isExportingDocx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-950/70 whitespace-nowrap"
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
              onClick={() => onPrintProfile(subject)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>In lý lịch</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(subject)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Sửa</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết hồ sơ"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 border-b border-slate-200 px-6 py-2.5 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'profile', label: 'Lý lịch & Nội dung quản lý' },
              { id: 'records', label: `Tiền án & Vi phạm (${subject.records.length})` },
              { id: 'logs', label: `Nhật ký (${subjectLogs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {wantedMatches.length > 0 && (
            <div className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                      CẢNH BÁO: ĐỐI TƯỢNG TRUY NÃ
                    </p>
                    {wantedMatches.map((w) => (
                      <div key={w.id} className="space-y-0.5 leading-relaxed">
                        <p>
                          <strong>{w.fullName}</strong>
                          {w.cccd ? ` · CCCD: ${w.cccd}` : ''}
                          {w.birthDate ? ` · Sinh: ${w.birthDate}` : ''}
                        </p>
                        <p>
                          Tội danh truy nã: <strong>{w.charge}</strong>
                        </p>
                        {w.wantedLocation && (
                          <p>Nơi truy nã: {w.wantedLocation}</p>
                        )}
                        {w.notes && (
                          <p className="text-red-700 dark:text-red-300">Ghi chú: {w.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                {hasPermission('viewWanted') && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setActiveSection('wanted');
                    }}
                    className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                  >
                    Mở DS Truy nã
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {/* Group A: Portrait & Demographic */}
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <div className="flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                  {subject.photoDataUrl ? (
                    <img
                      src={subject.photoDataUrl}
                      alt={subject.fullName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-400 dark:text-slate-600">
                      <User className="h-7 w-7" />
                      <span className="text-[10px]">Chưa có ảnh</span>
                    </div>
                  )}
                </div>

                <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ngày, tháng, năm sinh / Giới tính
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      <span className="font-mono tabular-nums">
                        {subject.birthDate || subject.birthYear || '—'}
                      </span>{' '}
                      · {subject.gender}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Số CMND / CCCD</p>
                    <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {subject.cccd || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Số hộ chiếu</p>
                    <p className="mt-0.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                      {subject.passportNumber || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Số điện thoại</p>
                    <p className="mt-0.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                      {subject.phone || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Dân tộc / Quốc tịch / Tôn giáo
                    </p>
                    <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                      {[subject.ethnicity, subject.nationality, subject.religion]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Hôn nhân / Học vấn / Nghề nghiệp
                    </p>
                    <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                      {[subject.maritalStatus, subject.educationLevel, subject.occupation]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-3 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Quê quán</p>
                  <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                    {subject.hometown || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Nơi thường trú</p>
                  <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                    {subject.permanentAddress || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Nơi ở hiện tại</p>
                  <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                    {subject.currentAddress || '—'}
                  </p>
                </div>
              </div>

              {/* Group B: Management details */}
              <div className="border-t border-slate-200 pt-4 space-y-4 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Nội dung đối tượng quản lý
                </p>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">ĐỐI TƯỢNG</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {subject.subjectGroup || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">LOẠI</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {subject.subjectClassification || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">DANH MỤC / HỆ</p>
                    <p className="mt-0.5 font-mono text-sm text-slate-900 dark:text-slate-100">
                      {subject.catalogCode || '—'} / {subject.systemCode || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">HỒ SƠ SỐ</p>
                    <p className="mt-0.5 font-mono text-sm text-slate-900 dark:text-slate-100">
                      {subject.fileCode || '—'}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tiền án tiền sự (nếu có)
                  </p>
                  <p className="mt-1 whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    {subject.criminalHistoryText ||
                      formatRecordsSummary(subject.records) ||
                      'Chưa ghi nhận tiền án, tiền sự.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Đặc điểm, mối quan hệ cần chú ý
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {subject.characteristicsAndRelations || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Biểu hiện hoạt động và phân loại đối tượng
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {subject.activityAndClassification || '—'}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Các thay đổi khác</p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {subject.otherChanges || '—'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tên cha</p>
                    <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                      {subject.fatherName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tên mẹ</p>
                    <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                      {subject.motherName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Thân nhân khác</p>
                    <p className="mt-0.5 whitespace-pre-line text-sm text-slate-900 dark:text-slate-100">
                      {otherRelativesDisplay || '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* House photo, Vehicle & Living GPS Location */}
              <div className="border-t border-slate-200 pt-4 space-y-4 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Ảnh nhà ở, Phương tiện & Định vị nơi sinh sống
                </p>

                {(() => {
                  const houseList = getSubjectPhotos(subject, 'house');
                  const vehicleList = getSubjectPhotos(subject, 'vehicle');
                  return (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {/* Ảnh nhà ở */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Home className="h-3.5 w-3.5 text-blue-900 dark:text-blue-400" />
                            <span>Ảnh nhà ở / Nơi sinh sống</span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {houseList.length} ảnh
                          </span>
                        </div>
                        {houseList.length > 0 ? (
                          <div className="grid grid-cols-3 gap-1.5">
                            {houseList.map((src, idx) => (
                              <button
                                key={`detail-house-${idx}`}
                                type="button"
                                onClick={() =>
                                  setZoomGallery({
                                    images: houseList,
                                    index: idx,
                                    title: `Ảnh nhà ở — ${subject.fullName}`,
                                  })
                                }
                                className="group relative aspect-[4/3] overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800"
                              >
                                <img
                                  src={src}
                                  alt={`Ảnh nhà ở ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                                <span className="absolute bottom-0.5 left-0.5 rounded bg-slate-950/65 px-1 text-[10px] font-mono tabular-nums text-white">
                                  {idx + 1}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="flex aspect-[16/9] items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
                            Chưa có ảnh nhà ở
                          </div>
                        )}
                      </div>

                      {/* Ảnh phương tiện & Thông tin xe */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Car className="h-3.5 w-3.5 text-blue-900 dark:text-blue-400" />
                            <span>Phương tiện di chuyển</span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {vehicleList.length} ảnh
                          </span>
                        </div>
                        {vehicleList.length > 0 ? (
                          <div className="grid grid-cols-3 gap-1.5">
                            {vehicleList.map((src, idx) => (
                              <button
                                key={`detail-vehicle-${idx}`}
                                type="button"
                                onClick={() =>
                                  setZoomGallery({
                                    images: vehicleList,
                                    index: idx,
                                    title: `Ảnh phương tiện — ${subject.fullName}`,
                                  })
                                }
                                className="group relative aspect-[4/3] overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800"
                              >
                                <img
                                  src={src}
                                  alt={`Ảnh phương tiện ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                                <span className="absolute bottom-0.5 left-0.5 rounded bg-slate-950/65 px-1 text-[10px] font-mono tabular-nums text-white">
                                  {idx + 1}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="flex aspect-[16/9] items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
                            Chưa có ảnh phương tiện
                          </div>
                        )}
                        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                          {subject.vehicleInfo?.trim() || 'Chưa ghi nhận thông tin phương tiện.'}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* Vị trí định vị GPS */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-900 dark:text-blue-400" />
                      <div>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Vị trí định vị nơi đối tượng đang sinh sống
                        </p>
                        {typeof subject.latitude === 'number' &&
                        typeof subject.longitude === 'number' ? (
                          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {subject.latitude.toFixed(6)}, {subject.longitude.toFixed(6)}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Chưa cập nhật tọa độ GPS
                          </p>
                        )}
                        {subject.locationUpdatedAt && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            Cập nhật: {subject.locationUpdatedAt.slice(0, 16).replace('T', ' ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {typeof subject.latitude === 'number' &&
                      typeof subject.longitude === 'number' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  `${subject.latitude!.toFixed(6)}, ${subject.longitude!.toFixed(6)}`
                                );
                                setCopiedCoords(true);
                                window.setTimeout(() => setCopiedCoords(false), 2000);
                              } catch {
                                setCopiedCoords(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            {copiedCoords ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Đã chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Sao chép</span>
                              </>
                            )}
                          </button>

                          <a
                            href={`https://www.openstreetmap.org/?mlat=${subject.latitude}&mlon=${subject.longitude}#map=17/${subject.latitude}/${subject.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.preventDefault();
                              openExternalUrl(
                                `https://www.openstreetmap.org/?mlat=${subject.latitude}&mlon=${subject.longitude}#map=17/${subject.latitude}/${subject.longitude}`
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-900/30 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Xem vị trí</span>
                          </a>
                        </div>
                      )}
                  </div>

                  {subject.locationNote?.trim() && (
                    <p className="mt-2 border-t border-slate-200 pt-2 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                      Mô tả thực địa: {subject.locationNote}
                    </p>
                  )}
                </div>
              </div>

              {/* Quick Operational Controls */}
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Diện quản lý tổng hợp
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {displayCategory}
                  </p>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Hiện diện tại địa phương
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    {(['CO_MAT', 'VANG_MAT'] as PresenceStatus[]).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => canEdit && handlePresenceQuickChange(statusKey)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-75 ${
                          (subject.presenceStatus || 'CO_MAT') === statusKey
                            ? statusKey === 'VANG_MAT'
                              ? 'bg-red-600 text-white shadow-sm'
                              : 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {PRESENCE_LABELS[statusKey]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Cập nhật nhanh tình trạng cư trú
                  </label>
                  <select
                    value={subject.residenceStatus}
                    disabled={!canEdit}
                    onChange={(e) =>
                      canEdit && handleResidenceQuickChange(e.target.value as ResidenceStatus)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-75 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                  >
                    {Object.entries(RESIDENCE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CSKV phụ trách</p>
                  <p className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                    {officer ? `${officer.rank} ${officer.fullName}` : 'Chưa phân công'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Kiểm tra gần nhất / Hẹn tới
                  </p>
                  <p className="mt-1 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                    {subject.lastCheckDate || '—'} → {subject.nextCheckDate || '—'}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Ghi chú nghiệp vụ</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {subject.notes || 'Không có ghi chú bổ sung.'}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-5 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {canLog && (
                  <button
                    type="button"
                    onClick={() => onQuickLog(subject.id)}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Ghi nhận kiểm danh / diễn biến</span>
                  </button>
                )}

                {canDelete &&
                  (!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa hồ sơ</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-red-600 dark:text-red-400">Xác nhận xóa?</span>
                      <button
                        type="button"
                        onClick={handleDeleteSubject}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Xóa vĩnh viễn
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Hủy
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === 'records' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Lịch sử tiền án, tiền sự và vi phạm hành chính
                </p>
                <div className="flex items-center gap-2">
                  {canEdit && subject.records.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSyncRecordsToText}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Đồng bộ lý lịch</span>
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowRecordForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Thêm mục mới</span>
                    </button>
                  )}
                </div>
              </div>

              {canEdit && showRecordForm && (
                <form
                  onSubmit={handleAddRecord}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-400">Năm</label>
                      <input
                        type="text"
                        value={recYear}
                        onChange={(e) => setRecYear(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-600 dark:text-slate-400">
                        Phân loại
                      </label>
                      <select
                        value={recType}
                        onChange={(e) => setRecType(e.target.value as 'TIEN_AN' | 'TIEN_SU')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="TIEN_AN">Tiền án (Hình sự)</option>
                        <option value="TIEN_SU">Tiền sự (Xử phạt hành chính)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      Tội danh / Hành vi vi phạm *
                    </label>
                    <input
                      type="text"
                      value={recOffense}
                      onChange={(e) => setRecOffense(e.target.value)}
                      placeholder="Ví dụ: Trộm cắp tài sản / Gây rối trật tự công cộng"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      Bản án / Hình thức xử phạt *
                    </label>
                    <input
                      type="text"
                      value={recPenalty}
                      onChange={(e) => setRecPenalty(e.target.value)}
                      placeholder="Ví dụ: 18 tháng tù giam / Phạt tiền 2.500.000đ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-400">
                        Cơ quan ra quyết định
                      </label>
                      <input
                        type="text"
                        value={recAuthority}
                        onChange={(e) => setRecAuthority(e.target.value)}
                        placeholder="TAND / Công an..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-400">
                        Tình trạng chấp hành
                      </label>
                      <input
                        type="text"
                        value={recStatus}
                        onChange={(e) => setRecStatus(e.target.value)}
                        placeholder="Đã chấp hành xong / Đang thử thách"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowRecordForm(false);
                        clearDraft(draftOwnerId, recordDraftKey);
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-blue-600"
                    >
                      Lưu & Đồng bộ lý lịch
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {subject.records.map((rec) => (
                  <div key={rec.id} className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{rec.year}</span> ·{' '}
                          <span
                            className={
                              rec.type === 'TIEN_AN'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {rec.type === 'TIEN_AN' ? 'Tiền án' : 'Tiền sự'}
                          </span>{' '}
                          · {rec.authority}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rec.offense}
                        </p>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                          Hình thức: {rec.sentenceOrPenalty}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Tình trạng: {rec.status}
                        </p>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRecord(rec.id)}
                          aria-label="Xóa mục tiền án tiền sự"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {subject.records.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Chưa ghi nhận tiền án hoặc tiền sự nào trong mục chi tiết.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'logs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Nhật ký kiểm danh, cư trú & tiếp xúc
                </p>
                {canLog && (
                  <button
                    type="button"
                    onClick={() => onQuickLog(subject.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ghi nhật ký mới</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {subjectLogs.map((log) => {
                  const off = officers.find((o) => o.id === log.officerId);
                  return (
                    <div key={log.id} className="py-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {LOG_TYPE_LABELS[log.type]}
                        </span>
                        <span className="font-mono tabular-nums">
                          {log.dateTime.replace('T', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {log.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {log.detail}
                      </p>
                      {off && (
                        <p className="mt-1 text-xs text-slate-500">
                          Cán bộ: {off.rank} {off.fullName}
                        </p>
                      )}
                    </div>
                  );
                })}
                {subjectLogs.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Chưa có nhật ký nào gắn với đối tượng này.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {zoomGallery && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setZoomGallery(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs font-medium text-slate-200">
              <span>
                {zoomGallery.title} ({zoomGallery.index + 1}/{zoomGallery.images.length})
              </span>
              <button
                type="button"
                onClick={() => setZoomGallery(null)}
                aria-label="Đóng xem ảnh"
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative flex items-center justify-center bg-black">
              <img
                src={zoomGallery.images[zoomGallery.index]}
                alt={`${zoomGallery.title} - ảnh ${zoomGallery.index + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] w-full object-contain"
              />
              {zoomGallery.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomGallery((prev) =>
                        prev
                          ? {
                              ...prev,
                              index:
                                (prev.index - 1 + prev.images.length) % prev.images.length,
                            }
                          : null
                      )
                    }
                    aria-label="Ảnh trước"
                    className="absolute left-3 rounded-full bg-slate-900/80 p-2 text-white hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomGallery((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % prev.images.length,
                            }
                          : null
                      )
                    }
                    aria-label="Ảnh tiếp theo"
                    className="absolute right-3 rounded-full bg-slate-900/80 p-2 text-white hover:bg-slate-800"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
