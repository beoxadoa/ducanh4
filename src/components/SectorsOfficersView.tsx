import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Users,
  Edit2,
  X,
  ArrowRight,
  Phone,
  ShieldCheck,
  Printer,
  FileSpreadsheet,
  FileDown,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Officer,
  SECTOR_STATUS_LABELS,
  Sector,
  SectorSecurityStatus,
  Subject,
} from '../types';
import { exportSectorsOfficersToDocx } from '../utils/sectorsOfficersExport';
import { SectorsOfficersPrintModal } from './SectorsOfficersPrintModal';
import {
  clearDraft,
  hasAnyDrafts,
  readDraft,
  readLastWorkingRoute,
  registerBeforeAutoLogoutFlush,
  saveDraft,
  saveLastWorkingRoute,
} from '../utils/draftManager';

interface SectorCardProps {
  sec: Sector;
  officers: Officer[];
  secSubjects: Subject[];
  onEdit: (sec: Sector) => void;
  onAssignOfficer: (sec: Sector, officerId: string) => Promise<void>;
  onChangeStatus: (sec: Sector, status: SectorSecurityStatus) => Promise<void>;
  onSaveInlineFields: (sec: Sector, updates: Partial<Sector>) => Promise<void>;
  onViewSubjects: (sectorId: string) => void;
}

interface SectorInlineDraft {
  representativeBoard: string;
  representativePhone: string;
  pctpOfficerName: string;
  pctpOfficerPhone: string;
}

const SectorCard: React.FC<SectorCardProps> = ({
  sec,
  officers,
  secSubjects,
  onEdit,
  onAssignOfficer,
  onChangeStatus,
  onSaveInlineFields,
  onViewSubjects,
}) => {
  const { currentUser } = useApp();
  const inlineDraftKey = `sector_inline:${sec.id}`;
  const draftOwnerId = currentUser?.id;

  const [repBoard, setRepBoard] = useState(() => {
    const saved = readDraft<Partial<SectorInlineDraft>>(draftOwnerId, inlineDraftKey);
    return typeof saved?.data?.representativeBoard === 'string'
      ? saved.data.representativeBoard
      : (sec.representativeBoard ?? '');
  });
  const [repPhone, setRepPhone] = useState(() => {
    const saved = readDraft<Partial<SectorInlineDraft>>(draftOwnerId, inlineDraftKey);
    return typeof saved?.data?.representativePhone === 'string'
      ? saved.data.representativePhone
      : (sec.representativePhone ?? '');
  });
  const [pctpName, setPctpName] = useState(() => {
    const saved = readDraft<Partial<SectorInlineDraft>>(draftOwnerId, inlineDraftKey);
    return typeof saved?.data?.pctpOfficerName === 'string'
      ? saved.data.pctpOfficerName
      : (sec.pctpOfficerName ?? '');
  });
  const [pctpPhone, setPctpPhone] = useState(() => {
    const saved = readDraft<Partial<SectorInlineDraft>>(draftOwnerId, inlineDraftKey);
    return typeof saved?.data?.pctpOfficerPhone === 'string'
      ? saved.data.pctpOfficerPhone
      : (sec.pctpOfficerPhone ?? '');
  });

  const latestInlineRef = useRef<SectorInlineDraft>({
    representativeBoard: repBoard,
    representativePhone: repPhone,
    pctpOfficerName: pctpName,
    pctpOfficerPhone: pctpPhone,
  });
  latestInlineRef.current = {
    representativeBoard: repBoard,
    representativePhone: repPhone,
    pctpOfficerName: pctpName,
    pctpOfficerPhone: pctpPhone,
  };

  useEffect(() => {
    const saved = readDraft<Partial<SectorInlineDraft>>(draftOwnerId, inlineDraftKey);
    setRepBoard(
      typeof saved?.data?.representativeBoard === 'string'
        ? saved.data.representativeBoard
        : (sec.representativeBoard ?? '')
    );
    setRepPhone(
      typeof saved?.data?.representativePhone === 'string'
        ? saved.data.representativePhone
        : (sec.representativePhone ?? '')
    );
    setPctpName(
      typeof saved?.data?.pctpOfficerName === 'string'
        ? saved.data.pctpOfficerName
        : (sec.pctpOfficerName ?? '')
    );
    setPctpPhone(
      typeof saved?.data?.pctpOfficerPhone === 'string'
        ? saved.data.pctpOfficerPhone
        : (sec.pctpOfficerPhone ?? '')
    );
  }, [
    draftOwnerId,
    inlineDraftKey,
    sec.representativeBoard,
    sec.representativePhone,
    sec.pctpOfficerName,
    sec.pctpOfficerPhone,
  ]);

  const isDirty =
    repBoard !== (sec.representativeBoard ?? '') ||
    repPhone !== (sec.representativePhone ?? '') ||
    pctpName !== (sec.pctpOfficerName ?? '') ||
    pctpPhone !== (sec.pctpOfficerPhone ?? '');

  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      saveDraft(draftOwnerId, inlineDraftKey, latestInlineRef.current, sec.name);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftOwnerId, inlineDraftKey, isDirty, repBoard, repPhone, pctpName, pctpPhone, sec.name]);

  useEffect(() => {
    return registerBeforeAutoLogoutFlush(() => {
      const d = latestInlineRef.current;
      const dirty =
        d.representativeBoard !== (sec.representativeBoard ?? '') ||
        d.representativePhone !== (sec.representativePhone ?? '') ||
        d.pctpOfficerName !== (sec.pctpOfficerName ?? '') ||
        d.pctpOfficerPhone !== (sec.pctpOfficerPhone ?? '');
      if (dirty) {
        saveDraft(draftOwnerId, inlineDraftKey, d, sec.name);
      }
    });
  }, [
    draftOwnerId,
    inlineDraftKey,
    sec.name,
    sec.representativeBoard,
    sec.representativePhone,
    sec.pctpOfficerName,
    sec.pctpOfficerPhone,
  ]);

  const highRiskCount = secSubjects.filter((s) => s.riskLevel === 'CAO').length;
  const assignedOfficer = officers.find((o) => o.id === sec.officerId);

  const statusColor =
    sec.securityStatus === 'TRONG_DIEM'
      ? 'text-red-600 dark:text-red-400'
      : sec.securityStatus === 'LUU_Y'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-700 dark:text-emerald-400';

  const commitField = (
    field: 'representativeBoard' | 'representativePhone' | 'pctpOfficerName' | 'pctpOfficerPhone',
    draftValue: string
  ) => {
    const trimmed = draftValue.trim();
    const current = (sec[field] ?? '').trim();
    const nextSnapshot: SectorInlineDraft = {
      ...latestInlineRef.current,
      [field]: trimmed,
    };
    const stillHasOtherChanges =
      nextSnapshot.representativeBoard.trim() !== (sec.representativeBoard ?? '').trim() ||
      nextSnapshot.representativePhone.trim() !== (sec.representativePhone ?? '').trim() ||
      nextSnapshot.pctpOfficerName.trim() !== (sec.pctpOfficerName ?? '').trim() ||
      nextSnapshot.pctpOfficerPhone.trim() !== (sec.pctpOfficerPhone ?? '').trim();

    if (!stillHasOtherChanges) {
      clearDraft(draftOwnerId, inlineDraftKey);
    } else if (trimmed === current) {
      saveDraft(draftOwnerId, inlineDraftKey, nextSnapshot, sec.name);
    }

    if (trimmed !== current) {
      clearDraft(draftOwnerId, inlineDraftKey);
      void onSaveInlineFields(sec, { [field]: trimmed });
    }
  };

  const handleEnterCommit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {sec.code} · {sec.householdsCount} hộ dân
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
              {sec.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onEdit(sec)}
            aria-label={`Sửa ${sec.name}`}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Edit2 className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 min-h-[36px] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {sec.areaNote || 'Chưa cập nhật đặc điểm địa bàn.'}
        </p>

        {/* Ban đại diện khu phố & Số điện thoại */}
        <div className="mt-3 space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ban đại diện khu phố
            </label>
            <input
              type="text"
              value={repBoard}
              onChange={(e) => setRepBoard(e.target.value)}
              onBlur={() => commitField('representativeBoard', repBoard)}
              onKeyDown={handleEnterCommit}
              placeholder="Tên đại diện khu phố / Tổ trưởng..."
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Phone className="h-3 w-3" />
              <span>Số điện thoại</span>
            </label>
            <input
              type="text"
              value={repPhone}
              onChange={(e) => setRepPhone(e.target.value)}
              onBlur={() => commitField('representativePhone', repPhone)}
              onKeyDown={handleEnterCommit}
              placeholder="Nhập số điện thoại liên hệ..."
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Cảnh sát khu vực phụ trách
              </label>
              {assignedOfficer?.phone && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {assignedOfficer.phone}
                </span>
              )}
            </div>
            <select
              value={sec.officerId}
              onChange={(e) => void onAssignOfficer(sec, e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">-- Chưa phân công --</option>
              {officers.map((off) => (
                <option key={off.id} value={off.id}>
                  {off.rank} {off.fullName}
                </option>
              ))}
            </select>
          </div>

          {/* Cán bộ PCTP phụ trách & Số điện thoại */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3 w-3 text-blue-700 dark:text-blue-400" />
                <span>Cán bộ PCTP phụ trách</span>
              </label>
              <input
                type="text"
                value={pctpName}
                onChange={(e) => setPctpName(e.target.value)}
                onBlur={() => commitField('pctpOfficerName', pctpName)}
                onKeyDown={handleEnterCommit}
                placeholder="Tên cán bộ PCTP..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Số điện thoại
              </label>
              <input
                type="text"
                value={pctpPhone}
                onChange={(e) => setPctpPhone(e.target.value)}
                onBlur={() => commitField('pctpOfficerPhone', pctpPhone)}
                onKeyDown={handleEnterCommit}
                placeholder="SĐT..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Đánh giá tình hình ANTT
            </label>
            <select
              value={sec.securityStatus}
              onChange={(e) =>
                void onChangeStatus(sec, e.target.value as SectorSecurityStatus)
              }
              className={`mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 ${statusColor}`}
            >
              {Object.entries(SECTOR_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k} className="text-slate-900 dark:text-slate-100">
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
          <Users className="h-3.5 w-3.5" />
          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {secSubjects.length}
          </strong>{' '}
          đối tượng
          {highRiskCount > 0 && (
            <span className="text-red-600 dark:text-red-400">
              ({highRiskCount} cao)
            </span>
          )}
        </span>

        <button
          type="button"
          onClick={() => onViewSubjects(sec.id)}
          className="inline-flex items-center gap-1 font-medium text-blue-900 hover:underline dark:text-blue-400 whitespace-nowrap"
        >
          <span>Xem danh sách</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

interface OfficerFormDraft {
  badgeCode: string;
  fullName: string;
  rank: string;
  phone: string;
  position: string;
  workUnit: string;
}

interface SectorFormDraft {
  secCode: string;
  secName: string;
  secHouseholds: string;
  secNote: string;
  secRepBoard: string;
  secRepPhone: string;
  secOfficerId: string;
  secPctpName: string;
  secPctpPhone: string;
  secStatus: SectorSecurityStatus;
}

export const SectorsOfficersView: React.FC = () => {
  const {
    currentUser,
    pendingRestoreRoute,
    sectors,
    officers,
    subjects,
    settings,
    saveSectorItem,
    saveSubjectItem,
    saveOfficerItem,
    setActiveSection,
    setSelectedSectorFilter,
    exportSectorsOfficersToExcel,
    showToast,
  } = useApp();

  const draftOwnerId = currentUser?.id;

  const [subTab, setSubTab] = useState<'sectors' | 'officers'>(() =>
    pendingRestoreRoute?.sectorsSubTab === 'officers' ? 'officers' : 'sectors'
  );
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  // Officer Modal State
  const [officerModalOpen, setOfficerModalOpen] = useState(false);
  const [editingOfficer, setEditingOfficer] = useState<Officer | null>(null);
  const [badgeCode, setBadgeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [rank, setRank] = useState('Đại úy');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState('Cảnh sát khu vực');
  const [workUnit, setWorkUnit] = useState('');

  // Sector Modal State
  const [sectorModalOpen, setSectorModalOpen] = useState(false);
  const [editingSector, setEditingSector] = useState<Sector | null>(null);
  const [secCode, setSecCode] = useState('');
  const [secName, setSecName] = useState('');
  const [secHouseholds, setSecHouseholds] = useState('250');
  const [secNote, setSecNote] = useState('');
  const [secRepBoard, setSecRepBoard] = useState('');
  const [secRepPhone, setSecRepPhone] = useState('');
  const [secOfficerId, setSecOfficerId] = useState('');
  const [secPctpName, setSecPctpName] = useState('');
  const [secPctpPhone, setSecPctpPhone] = useState('');
  const [secStatus, setSecStatus] = useState<SectorSecurityStatus>('ON_DINH');

  const officerDraftKey = `officer_form:${editingOfficer ? editingOfficer.id : 'new'}`;
  const sectorDraftKey = `sector_form:${editingSector ? editingSector.id : 'new'}`;
  const restoredModalDoneRef = useRef(false);

  const latestOfficerDraftRef = useRef<OfficerFormDraft | null>(null);
  latestOfficerDraftRef.current = {
    badgeCode,
    fullName,
    rank,
    phone,
    position,
    workUnit,
  };

  const latestSectorDraftRef = useRef<SectorFormDraft | null>(null);
  latestSectorDraftRef.current = {
    secCode,
    secName,
    secHouseholds,
    secNote,
    secRepBoard,
    secRepPhone,
    secOfficerId,
    secPctpName,
    secPctpPhone,
    secStatus,
  };

  // Debounced auto-save for Officer modal
  useEffect(() => {
    if (!officerModalOpen) return;
    const timer = window.setTimeout(() => {
      if (latestOfficerDraftRef.current) {
        saveDraft(
          draftOwnerId,
          officerDraftKey,
          latestOfficerDraftRef.current,
          latestOfficerDraftRef.current.fullName || 'Thông tin cán bộ'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    officerModalOpen,
    draftOwnerId,
    officerDraftKey,
    badgeCode,
    fullName,
    rank,
    phone,
    position,
    workUnit,
  ]);

  // Debounced auto-save for Sector modal
  useEffect(() => {
    if (!sectorModalOpen) return;
    const timer = window.setTimeout(() => {
      if (latestSectorDraftRef.current) {
        saveDraft(
          draftOwnerId,
          sectorDraftKey,
          latestSectorDraftRef.current,
          latestSectorDraftRef.current.secName || 'Thông tin Tổ dân phố'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    sectorModalOpen,
    draftOwnerId,
    sectorDraftKey,
    secCode,
    secName,
    secHouseholds,
    secNote,
    secRepBoard,
    secRepPhone,
    secOfficerId,
    secPctpName,
    secPctpPhone,
    secStatus,
  ]);

  // Flush open modals & subTab on beforeAutoLogout
  useEffect(() => {
    return registerBeforeAutoLogoutFlush(() => {
      if (officerModalOpen && latestOfficerDraftRef.current) {
        saveDraft(
          draftOwnerId,
          officerDraftKey,
          latestOfficerDraftRef.current,
          latestOfficerDraftRef.current.fullName || 'Thông tin cán bộ'
        );
      }
      if (sectorModalOpen && latestSectorDraftRef.current) {
        saveDraft(
          draftOwnerId,
          sectorDraftKey,
          latestSectorDraftRef.current,
          latestSectorDraftRef.current.secName || 'Thông tin Tổ dân phố'
        );
      }
      const existing = readLastWorkingRoute(draftOwnerId);
      const modalState = officerModalOpen
        ? ({ type: 'officer', entityId: editingOfficer?.id ?? null } as const)
        : sectorModalOpen
          ? ({ type: 'sector', entityId: editingSector?.id ?? null } as const)
          : null;
      saveLastWorkingRoute(draftOwnerId, {
        activeSection: existing?.activeSection || 'sectors',
        selectedSubjectId: existing?.selectedSubjectId ?? null,
        selectedSectorFilter: existing?.selectedSectorFilter || 'ALL',
        openModal: modalState ?? existing?.openModal ?? null,
        sectorsSubTab: subTab,
        settingsTab: existing?.settingsTab,
        hadDrafts: Boolean(modalState) || hasAnyDrafts(draftOwnerId),
        wasAutoLoggedOut: false,
      });
    });
  }, [
    draftOwnerId,
    subTab,
    officerModalOpen,
    editingOfficer,
    officerDraftKey,
    sectorModalOpen,
    editingSector,
    sectorDraftKey,
  ]);

  const handleAssignOfficerToSector = async (sector: Sector, newOfficerId: string) => {
    await saveSectorItem({ ...sector, officerId: newOfficerId });
    const affected = subjects.filter((s) => s.sectorId === sector.id);
    for (const sub of affected) {
      await saveSubjectItem({
        ...sub,
        officerId: newOfficerId,
        updatedAt: new Date().toISOString(),
      });
    }
    if (affected.length > 0) {
      showToast(
        `Đã điều chuyển CSKV phụ trách ${sector.name} và cập nhật ${affected.length} hồ sơ liên quan`
      );
    }
  };

  const handleChangeSectorStatus = async (
    sector: Sector,
    newStatus: SectorSecurityStatus
  ) => {
    await saveSectorItem({ ...sector, securityStatus: newStatus });
  };

  const handleSaveInlineSectorFields = async (
    sector: Sector,
    updates: Partial<Sector>
  ) => {
    await saveSectorItem({ ...sector, ...updates });
  };

  const openAddOfficer = () => {
    setEditingOfficer(null);
    const saved = readDraft<Partial<OfficerFormDraft>>(draftOwnerId, 'officer_form:new');
    const d = saved?.data;
    setBadgeCode(typeof d?.badgeCode === 'string' ? d.badgeCode : `CA-${2150 + officers.length}`);
    setFullName(typeof d?.fullName === 'string' ? d.fullName : '');
    setRank(typeof d?.rank === 'string' ? d.rank : 'Đại úy');
    setPhone(typeof d?.phone === 'string' ? d.phone : '');
    setPosition(typeof d?.position === 'string' ? d.position : 'Cảnh sát khu vực');
    setWorkUnit(typeof d?.workUnit === 'string' ? d.workUnit : '');
    setOfficerModalOpen(true);
  };

  const openEditOfficer = (off: Officer) => {
    setEditingOfficer(off);
    const saved = readDraft<Partial<OfficerFormDraft>>(draftOwnerId, `officer_form:${off.id}`);
    const d = saved?.data;
    setBadgeCode(typeof d?.badgeCode === 'string' ? d.badgeCode : off.badgeCode);
    setFullName(typeof d?.fullName === 'string' ? d.fullName : off.fullName);
    setRank(typeof d?.rank === 'string' ? d.rank : off.rank);
    setPhone(typeof d?.phone === 'string' ? d.phone : off.phone);
    setPosition(typeof d?.position === 'string' ? d.position : off.position);
    setWorkUnit(typeof d?.workUnit === 'string' ? d.workUnit : (off.workUnit ?? ''));
    setOfficerModalOpen(true);
  };

  const closeOfficerModalAndDiscard = () => {
    clearDraft(draftOwnerId, officerDraftKey);
    setOfficerModalOpen(false);
  };

  const submitOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await saveOfficerItem({
      id: editingOfficer ? editingOfficer.id : `off-${Date.now()}`,
      badgeCode: badgeCode.trim() || `CA-${Date.now().toString().slice(-4)}`,
      fullName: fullName.trim(),
      rank: rank.trim() || 'Đại úy',
      phone: phone.trim(),
      position: position.trim() || 'Cảnh sát khu vực',
      workUnit: workUnit.trim(),
      active: editingOfficer ? editingOfficer.active : true,
    });
    clearDraft(draftOwnerId, officerDraftKey);
    setOfficerModalOpen(false);
  };

  const openAddSector = () => {
    setEditingSector(null);
    const nextNum = sectors.length + 1;
    const saved = readDraft<Partial<SectorFormDraft>>(draftOwnerId, 'sector_form:new');
    const d = saved?.data;
    setSecCode(typeof d?.secCode === 'string' ? d.secCode : `TDP-${String(nextNum).padStart(2, '0')}`);
    setSecName(typeof d?.secName === 'string' ? d.secName : `Tổ dân phố ${nextNum}`);
    setSecHouseholds(typeof d?.secHouseholds === 'string' ? d.secHouseholds : '240');
    setSecNote(typeof d?.secNote === 'string' ? d.secNote : '');
    setSecRepBoard(typeof d?.secRepBoard === 'string' ? d.secRepBoard : '');
    setSecRepPhone(typeof d?.secRepPhone === 'string' ? d.secRepPhone : '');
    setSecOfficerId(typeof d?.secOfficerId === 'string' ? d.secOfficerId : (officers[0]?.id || ''));
    setSecPctpName(typeof d?.secPctpName === 'string' ? d.secPctpName : '');
    setSecPctpPhone(typeof d?.secPctpPhone === 'string' ? d.secPctpPhone : '');
    setSecStatus(d?.secStatus || 'ON_DINH');
    setSectorModalOpen(true);
  };

  const openEditSector = (sec: Sector) => {
    setEditingSector(sec);
    const saved = readDraft<Partial<SectorFormDraft>>(draftOwnerId, `sector_form:${sec.id}`);
    const d = saved?.data;
    setSecCode(typeof d?.secCode === 'string' ? d.secCode : sec.code);
    setSecName(typeof d?.secName === 'string' ? d.secName : sec.name);
    setSecHouseholds(
      typeof d?.secHouseholds === 'string' ? d.secHouseholds : String(sec.householdsCount)
    );
    setSecNote(typeof d?.secNote === 'string' ? d.secNote : sec.areaNote);
    setSecRepBoard(
      typeof d?.secRepBoard === 'string' ? d.secRepBoard : (sec.representativeBoard ?? '')
    );
    setSecRepPhone(
      typeof d?.secRepPhone === 'string' ? d.secRepPhone : (sec.representativePhone ?? '')
    );
    setSecOfficerId(typeof d?.secOfficerId === 'string' ? d.secOfficerId : sec.officerId);
    setSecPctpName(
      typeof d?.secPctpName === 'string' ? d.secPctpName : (sec.pctpOfficerName ?? '')
    );
    setSecPctpPhone(
      typeof d?.secPctpPhone === 'string' ? d.secPctpPhone : (sec.pctpOfficerPhone ?? '')
    );
    setSecStatus(d?.secStatus || sec.securityStatus);
    setSectorModalOpen(true);
  };

  const closeSectorModalAndDiscard = () => {
    clearDraft(draftOwnerId, sectorDraftKey);
    setSectorModalOpen(false);
  };

  // Reopen Officer or Sector modal automatically if restored after auto-logout
  useEffect(() => {
    if (restoredModalDoneRef.current) return;
    if (pendingRestoreRoute?.sectorsSubTab) {
      setSubTab(pendingRestoreRoute.sectorsSubTab);
    }
    const modal = pendingRestoreRoute?.openModal;
    if (modal?.type === 'officer') {
      restoredModalDoneRef.current = true;
      const target = modal.entityId ? officers.find((o) => o.id === modal.entityId) : null;
      if (target) openEditOfficer(target);
      else openAddOfficer();
    } else if (modal?.type === 'sector') {
      restoredModalDoneRef.current = true;
      const target = modal.entityId ? sectors.find((s) => s.id === modal.entityId) : null;
      if (target) openEditSector(target);
      else openAddSector();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRestoreRoute]);

  const submitSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secName.trim()) return;
    await saveSectorItem({
      id: editingSector ? editingSector.id : `sec-${Date.now()}`,
      code: secCode.trim() || 'TDP',
      name: secName.trim(),
      householdsCount: Number(secHouseholds) || 0,
      areaNote: secNote.trim(),
      representativeBoard: secRepBoard.trim(),
      representativePhone: secRepPhone.trim(),
      officerId: secOfficerId,
      pctpOfficerName: secPctpName.trim(),
      pctpOfficerPhone: secPctpPhone.trim(),
      securityStatus: secStatus,
    });
    clearDraft(draftOwnerId, sectorDraftKey);
    setSectorModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('sectors')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'sectors'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Tổ dân phố & Địa bàn ({sectors.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('officers')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'officers'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Danh sách cán bộ ({officers.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSectorsOfficersToExcel(subTab)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Xuất Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                setIsExportingDocx(true);
                await exportSectorsOfficersToDocx({
                  scope: subTab,
                  orientation: 'landscape',
                  marginMode: 'nd30',
                  settings,
                  sectors,
                  officers,
                  subjects,
                });
                showToast('Đã xuất danh sách ra file Word (.docx) chuẩn NĐ 30/2020/NĐ-CP');
              } catch (err) {
                console.error('Export sectors/officers docx failed:', err);
                showToast('Không thể xuất file Word (.docx). Vui lòng thử lại.', 'error');
              } finally {
                setIsExportingDocx(false);
              }
            }}
            disabled={isExportingDocx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900 transition-colors hover:bg-blue-100 disabled:opacity-60 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-950/70 whitespace-nowrap"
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
            onClick={() => setPrintModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900/30 bg-blue-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:border-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>In &amp; Xem trước</span>
          </button>

          <button
            type="button"
            onClick={subTab === 'sectors' ? openAddSector : openAddOfficer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{subTab === 'sectors' ? 'Thêm Tổ dân phố' : 'Thêm cán bộ'}</span>
          </button>
        </div>
      </div>

      {subTab === 'sectors' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sectors.map((sec) => {
            const secSubjects = subjects.filter((s) => s.sectorId === sec.id);
            return (
              <SectorCard
                key={sec.id}
                sec={sec}
                officers={officers}
                secSubjects={secSubjects}
                onEdit={openEditSector}
                onAssignOfficer={handleAssignOfficerToSector}
                onChangeStatus={handleChangeSectorStatus}
                onSaveInlineFields={handleSaveInlineSectorFields}
                onViewSubjects={(sectorId) => {
                  setSelectedSectorFilter(sectorId);
                  setActiveSection('subjects');
                }}
              />
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Số hiệu / Cán bộ</th>
                  <th className="px-4 py-3 whitespace-nowrap">Chức vụ</th>
                  <th className="px-4 py-3 whitespace-nowrap">Đơn vị công tác</th>
                  <th className="px-4 py-3 whitespace-nowrap">Điện thoại</th>
                  <th className="px-4 py-3 whitespace-nowrap">Tổ dân phố phụ trách</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Số đối tượng</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Trạng thái</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {officers.map((off) => {
                  const assignedSectors = sectors.filter((s) => s.officerId === off.id);
                  const managedSubjects = subjects.filter((s) => s.officerId === off.id);
                  const highRiskCount = managedSubjects.filter(
                    (s) => s.riskLevel === 'CAO'
                  ).length;

                  return (
                    <tr
                      key={off.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {off.rank} {off.fullName}
                        </p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {off.badgeCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {off.position}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {off.workUnit || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {off.phone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {assignedSectors.length > 0
                          ? assignedSectors.map((s) => s.name).join(', ')
                          : 'Chưa giao tổ'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                        {managedSubjects.length}
                        {highRiskCount > 0 && (
                          <span className="text-red-600 dark:text-red-400">
                            {' '}
                            ({highRiskCount} cao)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            saveOfficerItem({ ...off, active: !off.active })
                          }
                          className={`font-medium ${
                            off.active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {off.active ? 'Đang công tác' : 'Tạm nghỉ / Điều chuyển'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditOfficer(off)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Sửa</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Officer Add/Edit Modal */}
      {officerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingOfficer ? 'Cập nhật cán bộ' : 'Thêm cán bộ'}
              </h3>
              <button
                type="button"
                onClick={closeOfficerModalAndDiscard}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitOfficer} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số hiệu CAND
                  </label>
                  <input
                    type="text"
                    value={badgeCode}
                    onChange={(e) => setBadgeCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Cấp bậc
                  </label>
                  <input
                    type="text"
                    value={rank}
                    onChange={(e) => setRank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Chức vụ / Nhiệm vụ
                </label>
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Đơn vị công tác
                </label>
                <input
                  type="text"
                  value={workUnit}
                  onChange={(e) => setWorkUnit(e.target.value)}
                  placeholder="Nhập đơn vị công tác (VD: Tổ CSKV, Đội PCTP...)"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={closeOfficerModalAndDiscard}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white dark:bg-blue-600"
                >
                  Lưu thông tin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sector Add/Edit Modal */}
      {sectorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingSector ? 'Cập nhật Tổ dân phố' : 'Thêm Tổ dân phố mới'}
              </h3>
              <button
                type="button"
                onClick={closeSectorModalAndDiscard}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitSector} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mã tổ
                  </label>
                  <input
                    type="text"
                    value={secCode}
                    onChange={(e) => setSecCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số hộ dân
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={secHouseholds}
                    onChange={(e) => setSecHouseholds(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tên Tổ dân phố / Khu vực *
                </label>
                <input
                  type="text"
                  required
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ban đại diện khu phố
                  </label>
                  <input
                    type="text"
                    value={secRepBoard}
                    onChange={(e) => setSecRepBoard(e.target.value)}
                    placeholder="Tên đại diện / Tổ trưởng..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={secRepPhone}
                    onChange={(e) => setSecRepPhone(e.target.value)}
                    placeholder="Số điện thoại liên hệ..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums placeholder:font-sans dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Cảnh sát khu vực phụ trách
                </label>
                <select
                  value={secOfficerId}
                  onChange={(e) => setSecOfficerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">-- Chưa phân công --</option>
                  {officers.map((off) => (
                    <option key={off.id} value={off.id}>
                      {off.rank} {off.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Cán bộ PCTP phụ trách
                  </label>
                  <input
                    type="text"
                    value={secPctpName}
                    onChange={(e) => setSecPctpName(e.target.value)}
                    placeholder="Họ tên cán bộ PCTP..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={secPctpPhone}
                    onChange={(e) => setSecPctpPhone(e.target.value)}
                    placeholder="SĐT cán bộ PCTP..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums placeholder:font-sans dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Đặc điểm địa bàn
                </label>
                <textarea
                  rows={2}
                  value={secNote}
                  onChange={(e) => setSecNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={closeSectorModalAndDiscard}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white dark:bg-blue-600"
                >
                  Lưu địa bàn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SectorsOfficersPrintModal
        open={printModalOpen}
        initialScope={subTab}
        onClose={() => setPrintModalOpen(false)}
      />
    </div>
  );
};
