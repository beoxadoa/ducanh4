import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Trash2, User, Plus, Save, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WantedPerson } from '../types';
import { extractBirthYear } from '../db/storage';
import {
  clearDraft,
  readDraft,
  registerBeforeAutoLogoutFlush,
  saveDraft,
} from '../utils/draftManager';

interface WantedPersonFormModalProps {
  open: boolean;
  editingPerson: WantedPerson | null;
  readOnly?: boolean;
  onClose: () => void;
}

interface WantedFormDraft {
  photoDataUrl?: string;
  fullName: string;
  otherName: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ' | 'Khác';
  cccd: string;
  permanentAddress: string;
  fatherName: string;
  motherName: string;
  otherRelatives: string;
  charge: string;
  wantedLocation: string;
  lastResidenceBeforeFleeing: string;
  notes: string;
}

async function compressPortraitToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const maxH = 600;
        let width = img.width;
        let height = img.height;

        if (width > maxW || height > maxH) {
          const ratio = Math.min(maxW / width, maxH / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Không thể tải tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

function ddmmyyyyToIso(val: string): string {
  const m = val.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}

function isoToDdmmyyyy(iso: string): string {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export const WantedPersonFormModal: React.FC<WantedPersonFormModalProps> = ({
  open,
  editingPerson,
  readOnly = false,
  onClose,
}) => {
  const { currentUser, saveWantedPersonItem } = useApp();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const draftReadyRef = useRef(false);
  const latestDraftRef = useRef<WantedFormDraft | null>(null);
  const initSignatureRef = useRef<string | null>(null);

  const [activeEditId, setActiveEditId] = useState<string | null>(null);
  const [createdAtRef, setCreatedAtRef] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [fullName, setFullName] = useState('');
  const [otherName, setOtherName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<'Nam' | 'Nữ' | 'Khác'>('Nam');
  const [cccd, setCccd] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [otherRelatives, setOtherRelatives] = useState('');
  const [charge, setCharge] = useState('');
  const [wantedLocation, setWantedLocation] = useState('');
  const [lastResidenceBeforeFleeing, setLastResidenceBeforeFleeing] = useState('');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState('');
  const [restoredFromDraftAt, setRestoredFromDraftAt] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const draftKey = `wanted_form:${editingPerson ? editingPerson.id : 'new'}`;
  const draftOwnerId = currentUser?.id;

  const resetBlankForm = () => {
    setActiveEditId(null);
    setCreatedAtRef('');
    setPhotoDataUrl(undefined);
    setFullName('');
    setOtherName('');
    setBirthDate('');
    setGender('Nam');
    setCccd('');
    setPermanentAddress('');
    setFatherName('');
    setMotherName('');
    setOtherRelatives('');
    setCharge('');
    setWantedLocation('');
    setLastResidenceBeforeFleeing('');
    setNotes('');
    setError('');
  };

  const populateFromPerson = (person: WantedPerson | null) => {
    setError('');
    if (person) {
      setActiveEditId(person.id);
      setCreatedAtRef(person.createdAt);
      setPhotoDataUrl(person.photoDataUrl);
      setFullName(person.fullName || '');
      setOtherName(person.otherName || '');
      setBirthDate(
        person.birthDate || (person.birthYear ? String(person.birthYear) : '')
      );
      setGender(person.gender || 'Nam');
      setCccd(person.cccd || '');
      setPermanentAddress(person.permanentAddress || '');
      setFatherName(person.fatherName || '');
      setMotherName(person.motherName || '');
      setOtherRelatives(person.otherRelatives || '');
      setCharge(person.charge || '');
      setWantedLocation(person.wantedLocation || '');
      setLastResidenceBeforeFleeing(person.lastResidenceBeforeFleeing || '');
      setNotes(person.notes || '');
    } else {
      resetBlankForm();
    }
  };

  useEffect(() => {
    if (!open) {
      initSignatureRef.current = null;
      draftReadyRef.current = false;
      setRestoredFromDraftAt(null);
      return;
    }

    const sig = `${draftOwnerId || 'local'}:${editingPerson ? editingPerson.id : 'new'}:${readOnly ? 'ro' : 'rw'}`;
    if (initSignatureRef.current === sig) return;
    initSignatureRef.current = sig;

    populateFromPerson(editingPerson);

    if (!readOnly) {
      const existingDraft = readDraft<Partial<WantedFormDraft>>(draftOwnerId, draftKey);
      if (existingDraft?.data) {
        const d = existingDraft.data;
        if ('photoDataUrl' in d) setPhotoDataUrl(d.photoDataUrl);
        if (typeof d.fullName === 'string') setFullName(d.fullName);
        if (typeof d.otherName === 'string') setOtherName(d.otherName);
        if (typeof d.birthDate === 'string') setBirthDate(d.birthDate);
        if (d.gender === 'Nam' || d.gender === 'Nữ' || d.gender === 'Khác') setGender(d.gender);
        if (typeof d.cccd === 'string') setCccd(d.cccd);
        if (typeof d.permanentAddress === 'string') setPermanentAddress(d.permanentAddress);
        if (typeof d.fatherName === 'string') setFatherName(d.fatherName);
        if (typeof d.motherName === 'string') setMotherName(d.motherName);
        if (typeof d.otherRelatives === 'string') setOtherRelatives(d.otherRelatives);
        if (typeof d.charge === 'string') setCharge(d.charge);
        if (typeof d.wantedLocation === 'string') setWantedLocation(d.wantedLocation);
        if (typeof d.lastResidenceBeforeFleeing === 'string')
          setLastResidenceBeforeFleeing(d.lastResidenceBeforeFleeing);
        if (typeof d.notes === 'string') setNotes(d.notes);
        setRestoredFromDraftAt(existingDraft.updatedAt);
      } else {
        setRestoredFromDraftAt(null);
      }
    }

    draftReadyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingPerson, readOnly, draftOwnerId, draftKey]);

  const currentDraftSnapshot: WantedFormDraft = {
    photoDataUrl,
    fullName,
    otherName,
    birthDate,
    gender,
    cccd,
    permanentAddress,
    fatherName,
    motherName,
    otherRelatives,
    charge,
    wantedLocation,
    lastResidenceBeforeFleeing,
    notes,
  };
  latestDraftRef.current = currentDraftSnapshot;

  useEffect(() => {
    if (!open || readOnly || !draftReadyRef.current) return;
    const timer = window.setTimeout(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.fullName || 'Đối tượng truy nã'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    open,
    readOnly,
    draftOwnerId,
    draftKey,
    photoDataUrl,
    fullName,
    otherName,
    birthDate,
    gender,
    cccd,
    permanentAddress,
    fatherName,
    motherName,
    otherRelatives,
    charge,
    wantedLocation,
    lastResidenceBeforeFleeing,
    notes,
  ]);

  useEffect(() => {
    if (!open || readOnly) return;
    return registerBeforeAutoLogoutFlush(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.fullName || 'Đối tượng truy nã'
        );
      }
    });
  }, [open, readOnly, draftOwnerId, draftKey]);

  const handleCancelClose = () => {
    if (!readOnly) {
      clearDraft(draftOwnerId, draftKey);
      setRestoredFromDraftAt(null);
    }
    onClose();
  };

  const handleDiscardDraft = () => {
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    populateFromPerson(editingPerson);
  };

  const handleResetBlankClick = () => {
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    resetBlankForm();
  };

  if (!open) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).');
      return;
    }
    setUploadingPhoto(true);
    setError('');
    try {
      const dataUrl = await compressPortraitToDataUrl(file);
      setPhotoDataUrl(dataUrl);
    } catch {
      setError('Không thể xử lý ảnh tải lên. Vui lòng thử ảnh khác.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    if (!fullName.trim()) {
      setError('Vui lòng nhập Họ và tên đối tượng truy nã.');
      return;
    }
    if (cccd.trim() && cccd.trim().length < 9) {
      setError('Số CMND/CCCD nếu nhập phải có ít nhất 9 chữ số.');
      return;
    }
    if (!charge.trim()) {
      setError('Vui lòng nhập Tội danh truy nã.');
      return;
    }

    const now = new Date().toISOString();
    const cleanBirthDate = birthDate.trim();
    const payload: WantedPerson = {
      id: activeEditId || `wnt-${Date.now()}`,
      photoDataUrl,
      fullName: fullName.trim(),
      otherName: otherName.trim(),
      birthDate: cleanBirthDate,
      birthYear: extractBirthYear(cleanBirthDate, editingPerson?.birthYear || 0),
      gender,
      cccd: cccd.trim(),
      permanentAddress: permanentAddress.trim(),
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      otherRelatives: otherRelatives.trim(),
      charge: charge.trim(),
      wantedLocation: wantedLocation.trim(),
      lastResidenceBeforeFleeing: lastResidenceBeforeFleeing.trim(),
      notes: notes.trim(),
      createdAt: createdAtRef || now,
      updatedAt: now,
    };

    await saveWantedPersonItem(payload);
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    onClose();
  };

  const isoDateValue = ddmmyyyyToIso(birthDate);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {readOnly
                  ? 'Chi tiết đối tượng truy nã'
                  : activeEditId
                    ? 'Cập nhật đối tượng truy nã'
                    : 'Thêm mới đối tượng truy nã'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Hồ sơ đối tượng truy nã đồng bộ đối chiếu cảnh báo trực tiếp trên địa bàn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelClose}
            aria-label="Đóng biểu mẫu đối tượng truy nã"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form id="wanted-person-form" onSubmit={handleSave} className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
            {restoredFromDraftAt && !readOnly && (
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

            {/* Top layout: 2-col personal info on left, portrait on top-right */}
            <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-start">
              {/* Nhóm thông tin nhân thân (2 cột) */}
              <div className="flex-1 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Thông tin nhân thân
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Họ và tên <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nhập đầy đủ họ và tên"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Tên gọi khác
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={otherName}
                      onChange={(e) => setOtherName(e.target.value)}
                      placeholder="Bí danh, tên thường gọi (nếu có)"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Ngày, tháng, năm sinh
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="text"
                        disabled={readOnly}
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        placeholder="dd/mm/yyyy"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                      />
                      {!readOnly && (
                        <input
                          type="date"
                          aria-label="Chọn ngày sinh từ lịch"
                          value={isoDateValue}
                          onChange={(e) => {
                            const converted = isoToDdmmyyyy(e.target.value);
                            if (converted) setBirthDate(converted);
                          }}
                          className="w-10 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white px-1.5 py-2 text-xs text-slate-700 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Giới tính
                    </label>
                    <select
                      disabled={readOnly}
                      value={gender}
                      onChange={(e) => setGender(e.target.value as 'Nam' | 'Nữ' | 'Khác')}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                      <option value="Khác">Khác</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Số CMND / CCCD
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={cccd}
                      onChange={(e) => setCccd(e.target.value.replace(/\D/g, ''))}
                      maxLength={12}
                      placeholder="9 hoặc 12 chữ số"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Nơi thường trú
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={permanentAddress}
                      onChange={(e) => setPermanentAddress(e.target.value)}
                      placeholder="Địa chỉ đăng ký thường trú"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Họ tên cha
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      placeholder="Họ và tên cha"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Họ tên mẹ
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={motherName}
                      onChange={(e) => setMotherName(e.target.value)}
                      placeholder="Họ và tên mẹ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Portrait Frame Top-Right */}
              <div className="flex shrink-0 flex-col items-center gap-2.5 lg:w-40 lg:pt-5">
                <div className="flex h-44 w-32 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                  {photoDataUrl ? (
                    <img
                      src={photoDataUrl}
                      alt={fullName || 'Ảnh đối tượng truy nã'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 px-2 text-center text-slate-400 dark:text-slate-500">
                      <User className="h-8 w-8" />
                      <span className="text-[11px] font-medium">Chưa có ảnh</span>
                    </div>
                  )}
                </div>

                {!readOnly && (
                  <>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {uploadingPhoto
                            ? 'Đang xử lý...'
                            : photoDataUrl
                              ? 'Thay ảnh'
                              : 'Tải ảnh lên'}
                        </span>
                      </button>
                      {photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoDataUrl(undefined)}
                          aria-label="Xóa ảnh đối tượng"
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Nhóm thông tin truy nã chi tiết (5 trường xếp dọc) */}
            <div className="border-t border-slate-200 pt-4 space-y-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Thông tin truy nã chi tiết
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Thân nhân khác
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={otherRelatives}
                  onChange={(e) => setOtherRelatives(e.target.value)}
                  placeholder="Vợ/chồng, anh chị em, họ hàng hoặc mối quan hệ thân quen..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tội danh truy nã <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={charge}
                  onChange={(e) => setCharge(e.target.value)}
                  placeholder="Ví dụ: Lừa đảo chiếm đoạt tài sản (Điều 174 BLHS)..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nơi truy nã
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={wantedLocation}
                  onChange={(e) => setWantedLocation(e.target.value)}
                  placeholder="Cơ quan CSĐT / địa phương ra quyết định truy nã, số quyết định nếu có..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nơi ở trước khi trốn
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={lastResidenceBeforeFleeing}
                  onChange={(e) => setLastResidenceBeforeFleeing(e.target.value)}
                  placeholder="Địa chỉ cư trú, tạm trú cuối cùng trước khi bỏ trốn..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ghi chú
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Đặc điểm nhận dạng, số quyết định truy nã, hướng di chuyển nghi vấn..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons: Thêm mới | Lưu | Đóng lại */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950">
            {!readOnly ? (
              <button
                type="button"
                onClick={handleResetBlankClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm mới</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Chế độ chỉ xem
              </span>
            )}

            <div className="flex items-center gap-2.5">
              {!readOnly && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Lưu</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCancelClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
