import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Trash2,
  User,
  Printer,
  RefreshCw,
  AlertTriangle,
  Home,
  Car,
  MapPin,
  Crosshair,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { openExternalUrl } from '../utils/desktopBridge';
import { findWantedMatches } from '../utils/wantedMatch';
import {
  clearDraft,
  readDraft,
  registerBeforeAutoLogoutFlush,
  saveDraft,
} from '../utils/draftManager';
import {
  DEFAULT_MANAGEMENT_CATEGORIES,
  MARITAL_STATUS_OPTIONS,
  MAX_GALLERY_PHOTOS,
  ManagementCategory,
  MaritalStatus,
  PRESENCE_LABELS,
  PresenceStatus,
  RESIDENCE_LABELS,
  ResidenceStatus,
  RISK_LABELS,
  RiskLevel,
  Subject,
  getSubjectPhotos,
  resolveManagementCategoryLabel,
} from '../types';
import { extractBirthYear, formatRecordsSummary } from '../db/storage';

interface SubjectFormModalProps {
  open: boolean;
  editingSubject: Subject | null;
  onClose: () => void;
  onPrintProfile: (subject: Subject) => void;
}

interface SubjectFormDraft {
  activeTab: 'A' | 'B' | 'C';
  photoDataUrl?: string;
  fullName: string;
  otherName: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ' | 'Khác';
  ethnicity: string;
  nationality: string;
  religion: string;
  hometown: string;
  permanentAddress: string;
  currentAddress: string;
  cccd: string;
  passportNumber: string;
  maritalStatus: MaritalStatus;
  educationLevel: string;
  occupation: string;
  phone: string;
  subjectGroup: string;
  catalogCode: string;
  systemCode: string;
  subjectClassification: string;
  fileCode: string;
  criminalHistoryText: string;
  characteristicsAndRelations: string;
  activityAndClassification: string;
  otherChanges: string;
  fatherName: string;
  motherName: string;
  otherRelatives: string;
  notes: string;
  housePhotos: string[];
  vehicleInfo: string;
  vehiclePhotos: string[];
  latInput: string;
  lngInput: string;
  locationNote: string;
  locationUpdatedAt?: string;
  sectorId: string;
  officerId: string;
  category: ManagementCategory;
  customCategory: string;
  presenceStatus: PresenceStatus;
  residenceStatus: ResidenceStatus;
  riskLevel: RiskLevel;
  lastCheckDate: string;
  nextCheckDate: string;
}

async function compressImageToDataUrl(
  file: File,
  maxW = 480,
  maxH = 600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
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
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Không thể tải tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

export const SubjectFormModal: React.FC<SubjectFormModalProps> = ({
  open,
  editingSubject,
  onClose,
  onPrintProfile,
}) => {
  const {
    currentUser,
    sectors,
    officers,
    subjects,
    wantedPersons,
    settings,
    saveSubjectItem,
  } = useApp();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const housePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const vehiclePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const draftReadyRef = useRef(false);
  const latestDraftRef = useRef<SubjectFormDraft | null>(null);
  const initSignatureRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<'A' | 'B' | 'C'>('A');

  // Nhóm A: Thông tin nhân khẩu & Ảnh chân dung
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [fullName, setFullName] = useState('');
  const [otherName, setOtherName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<'Nam' | 'Nữ' | 'Khác'>('Nam');
  const [ethnicity, setEthnicity] = useState('Kinh');
  const [nationality, setNationality] = useState('Việt Nam');
  const [religion, setReligion] = useState('Không');
  const [hometown, setHometown] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [currentAddress, setCurrentAddress] = useState('');
  const [cccd, setCccd] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>('');
  const [educationLevel, setEducationLevel] = useState('');
  const [occupation, setOccupation] = useState('');
  const [phone, setPhone] = useState('');

  // Nhóm B: Nội dung đối tượng quản lý
  const [subjectGroup, setSubjectGroup] = useState('');
  const [catalogCode, setCatalogCode] = useState('');
  const [systemCode, setSystemCode] = useState('');
  const [subjectClassification, setSubjectClassification] = useState('');
  const [fileCode, setFileCode] = useState('');
  const [criminalHistoryText, setCriminalHistoryText] = useState('');
  const [characteristicsAndRelations, setCharacteristicsAndRelations] = useState('');
  const [activityAndClassification, setActivityAndClassification] = useState('');
  const [otherChanges, setOtherChanges] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [otherRelatives, setOtherRelatives] = useState('');
  const [notes, setNotes] = useState('');

  // Nhóm C: Ảnh nhà (tối đa 10 ảnh), Phương tiện (tối đa 10 ảnh) & Định vị nơi ở
  const [housePhotos, setHousePhotos] = useState<string[]>([]);
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [vehiclePhotos, setVehiclePhotos] = useState<string[]>([]);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [locationUpdatedAt, setLocationUpdatedAt] = useState<string | undefined>(undefined);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Địa bàn, CSKV & Trạng thái quản lý
  const [sectorId, setSectorId] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [category, setCategory] = useState<ManagementCategory>(
    () => settings.managementCategories?.[0]?.key || 'TIEN_AN'
  );
  const [customCategory, setCustomCategory] = useState('');
  const [presenceStatus, setPresenceStatus] = useState<PresenceStatus>('CO_MAT');
  const [residenceStatus, setResidenceStatus] = useState<ResidenceStatus>('THUONG_TRU');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('TRUNG_BINH');
  const [lastCheckDate, setLastCheckDate] = useState('');
  const [nextCheckDate, setNextCheckDate] = useState('');

  const [error, setError] = useState('');
  const [restoredFromDraftAt, setRestoredFromDraftAt] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState<'portrait' | 'house' | 'vehicle' | null>(
    null
  );

  const draftKey = `subject_form:${editingSubject ? editingSubject.id : 'new'}`;
  const draftOwnerId = currentUser?.id;

  const populateBaseFields = (target: Subject | null) => {
    setError('');
    setGpsStatusMsg('');
    setCopiedCoords(false);
    setActiveTab('A');

    if (target) {
      setPhotoDataUrl(target.photoDataUrl);
      setFullName(target.fullName || '');
      setOtherName(target.otherName || '');
      setBirthDate(
        target.birthDate || (target.birthYear ? String(target.birthYear) : '')
      );
      setGender(target.gender || 'Nam');
      setEthnicity(target.ethnicity || '');
      setNationality(target.nationality || '');
      setReligion(target.religion || '');
      setHometown(target.hometown || '');
      setPermanentAddress(target.permanentAddress || '');
      setCurrentAddress(target.currentAddress || '');
      setCccd(target.cccd || '');
      setPassportNumber(target.passportNumber || '');
      setMaritalStatus(target.maritalStatus || '');
      setEducationLevel(target.educationLevel || '');
      setOccupation(target.occupation || '');
      setPhone(target.phone || '');

      setSubjectGroup(target.subjectGroup || '');
      setCatalogCode(target.catalogCode || '');
      setSystemCode(target.systemCode || '');
      setSubjectClassification(target.subjectClassification || '');
      setFileCode(target.fileCode || '');
      setCriminalHistoryText(
        target.criminalHistoryText || formatRecordsSummary(target.records)
      );
      setCharacteristicsAndRelations(target.characteristicsAndRelations || '');
      setActivityAndClassification(target.activityAndClassification || '');
      setOtherChanges(target.otherChanges || '');
      setFatherName(target.fatherName || '');
      setMotherName(target.motherName || '');
      setOtherRelatives(
        target.otherRelatives ||
          (target.spouseName && target.spouseName !== 'Chưa kết hôn'
            ? `Vợ/chồng: ${target.spouseName}`
            : '')
      );
      setNotes(target.notes || '');

      setHousePhotos(getSubjectPhotos(target, 'house'));
      setVehicleInfo(target.vehicleInfo || '');
      setVehiclePhotos(getSubjectPhotos(target, 'vehicle'));
      setLatInput(
        typeof target.latitude === 'number' ? String(target.latitude) : ''
      );
      setLngInput(
        typeof target.longitude === 'number' ? String(target.longitude) : ''
      );
      setLocationNote(target.locationNote || '');
      setLocationUpdatedAt(target.locationUpdatedAt);

      setSectorId(target.sectorId || '');
      setOfficerId(target.officerId || '');
      setCategory(target.category || settings.managementCategories?.[0]?.key || '');
      setCustomCategory(target.customCategory || '');
      setPresenceStatus(target.presenceStatus || 'CO_MAT');
      setResidenceStatus(target.residenceStatus || 'THUONG_TRU');
      setRiskLevel(target.riskLevel || 'TRUNG_BINH');
      setLastCheckDate(target.lastCheckDate || '');
      setNextCheckDate(target.nextCheckDate || '');
    } else {
      const nextIndex = subjects.length + 1;
      const defaultSector = sectors[0];
      const today = new Date().toISOString().slice(0, 10);
      const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

      setPhotoDataUrl(undefined);
      setFullName('');
      setOtherName('');
      setBirthDate('');
      setGender('Nam');
      setEthnicity('Kinh');
      setNationality('Việt Nam');
      setReligion('Không');
      setHometown('');
      setPermanentAddress('');
      setCurrentAddress('');
      setCccd('');
      setPassportNumber('');
      setMaritalStatus('');
      setEducationLevel('');
      setOccupation('');
      setPhone('');

      setSubjectGroup(settings.subjectGroupOptions[0] || '');
      setCatalogCode('');
      setSystemCode('');
      setSubjectClassification(settings.subjectTypeOptions[0] || '');
      setFileCode(`HS-2026-${String(nextIndex).padStart(3, '0')}`);
      setCriminalHistoryText('');
      setCharacteristicsAndRelations('');
      setActivityAndClassification('');
      setOtherChanges('');
      setFatherName('');
      setMotherName('');
      setOtherRelatives('');
      setNotes('');

      setHousePhotos([]);
      setVehicleInfo('');
      setVehiclePhotos([]);
      setLatInput('');
      setLngInput('');
      setLocationNote('');
      setLocationUpdatedAt(undefined);

      setSectorId(defaultSector?.id || '');
      setOfficerId(defaultSector?.officerId || officers[0]?.id || '');
      setCategory(settings.managementCategories?.[0]?.key || '');
      setCustomCategory('');
      setPresenceStatus('CO_MAT');
      setResidenceStatus('THUONG_TRU');
      setRiskLevel('TRUNG_BINH');
      setLastCheckDate(today);
      setNextCheckDate(nextMonth);
    }
  };

  useEffect(() => {
    if (!open) {
      initSignatureRef.current = null;
      draftReadyRef.current = false;
      setRestoredFromDraftAt(null);
      return;
    }

    const sig = `${draftOwnerId || 'local'}:${editingSubject ? editingSubject.id : 'new'}`;
    if (initSignatureRef.current === sig) return;
    initSignatureRef.current = sig;

    populateBaseFields(editingSubject);

    const existingDraft = readDraft<Partial<SubjectFormDraft>>(draftOwnerId, draftKey);
    if (existingDraft?.data) {
      const d = existingDraft.data;
      if (d.activeTab === 'A' || d.activeTab === 'B' || d.activeTab === 'C') {
        setActiveTab(d.activeTab);
      }
      if ('photoDataUrl' in d) setPhotoDataUrl(d.photoDataUrl);
      if (typeof d.fullName === 'string') setFullName(d.fullName);
      if (typeof d.otherName === 'string') setOtherName(d.otherName);
      if (typeof d.birthDate === 'string') setBirthDate(d.birthDate);
      if (d.gender === 'Nam' || d.gender === 'Nữ' || d.gender === 'Khác') setGender(d.gender);
      if (typeof d.ethnicity === 'string') setEthnicity(d.ethnicity);
      if (typeof d.nationality === 'string') setNationality(d.nationality);
      if (typeof d.religion === 'string') setReligion(d.religion);
      if (typeof d.hometown === 'string') setHometown(d.hometown);
      if (typeof d.permanentAddress === 'string') setPermanentAddress(d.permanentAddress);
      if (typeof d.currentAddress === 'string') setCurrentAddress(d.currentAddress);
      if (typeof d.cccd === 'string') setCccd(d.cccd);
      if (typeof d.passportNumber === 'string') setPassportNumber(d.passportNumber);
      if (typeof d.maritalStatus === 'string') setMaritalStatus(d.maritalStatus as MaritalStatus);
      if (typeof d.educationLevel === 'string') setEducationLevel(d.educationLevel);
      if (typeof d.occupation === 'string') setOccupation(d.occupation);
      if (typeof d.phone === 'string') setPhone(d.phone);
      if (typeof d.subjectGroup === 'string') setSubjectGroup(d.subjectGroup);
      if (typeof d.catalogCode === 'string') setCatalogCode(d.catalogCode);
      if (typeof d.systemCode === 'string') setSystemCode(d.systemCode);
      if (typeof d.subjectClassification === 'string')
        setSubjectClassification(d.subjectClassification);
      if (typeof d.fileCode === 'string') setFileCode(d.fileCode);
      if (typeof d.criminalHistoryText === 'string')
        setCriminalHistoryText(d.criminalHistoryText);
      if (typeof d.characteristicsAndRelations === 'string')
        setCharacteristicsAndRelations(d.characteristicsAndRelations);
      if (typeof d.activityAndClassification === 'string')
        setActivityAndClassification(d.activityAndClassification);
      if (typeof d.otherChanges === 'string') setOtherChanges(d.otherChanges);
      if (typeof d.fatherName === 'string') setFatherName(d.fatherName);
      if (typeof d.motherName === 'string') setMotherName(d.motherName);
      if (typeof d.otherRelatives === 'string') setOtherRelatives(d.otherRelatives);
      if (typeof d.notes === 'string') setNotes(d.notes);
      if (Array.isArray(d.housePhotos)) setHousePhotos(d.housePhotos);
      if (typeof d.vehicleInfo === 'string') setVehicleInfo(d.vehicleInfo);
      if (Array.isArray(d.vehiclePhotos)) setVehiclePhotos(d.vehiclePhotos);
      if (typeof d.latInput === 'string') setLatInput(d.latInput);
      if (typeof d.lngInput === 'string') setLngInput(d.lngInput);
      if (typeof d.locationNote === 'string') setLocationNote(d.locationNote);
      if ('locationUpdatedAt' in d) setLocationUpdatedAt(d.locationUpdatedAt);
      if (typeof d.sectorId === 'string') setSectorId(d.sectorId);
      if (typeof d.officerId === 'string') setOfficerId(d.officerId);
      if (d.category) setCategory(d.category);
      if (typeof d.customCategory === 'string') setCustomCategory(d.customCategory);
      if (d.presenceStatus) setPresenceStatus(d.presenceStatus);
      if (d.residenceStatus) setResidenceStatus(d.residenceStatus);
      if (d.riskLevel) setRiskLevel(d.riskLevel);
      if (typeof d.lastCheckDate === 'string') setLastCheckDate(d.lastCheckDate);
      if (typeof d.nextCheckDate === 'string') setNextCheckDate(d.nextCheckDate);
      setRestoredFromDraftAt(existingDraft.updatedAt);
    } else {
      setRestoredFromDraftAt(null);
    }

    draftReadyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingSubject, draftOwnerId, draftKey]);

  const currentDraftSnapshot: SubjectFormDraft = {
    activeTab,
    photoDataUrl,
    fullName,
    otherName,
    birthDate,
    gender,
    ethnicity,
    nationality,
    religion,
    hometown,
    permanentAddress,
    currentAddress,
    cccd,
    passportNumber,
    maritalStatus,
    educationLevel,
    occupation,
    phone,
    subjectGroup,
    catalogCode,
    systemCode,
    subjectClassification,
    fileCode,
    criminalHistoryText,
    characteristicsAndRelations,
    activityAndClassification,
    otherChanges,
    fatherName,
    motherName,
    otherRelatives,
    notes,
    housePhotos,
    vehicleInfo,
    vehiclePhotos,
    latInput,
    lngInput,
    locationNote,
    locationUpdatedAt,
    sectorId,
    officerId,
    category,
    customCategory,
    presenceStatus,
    residenceStatus,
    riskLevel,
    lastCheckDate,
    nextCheckDate,
  };
  latestDraftRef.current = currentDraftSnapshot;

  // Debounced auto-save whenever any field changes while modal is open
  useEffect(() => {
    if (!open || !draftReadyRef.current) return;
    const timer = window.setTimeout(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.fullName || 'Hồ sơ đối tượng'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    draftOwnerId,
    draftKey,
    activeTab,
    photoDataUrl,
    fullName,
    otherName,
    birthDate,
    gender,
    ethnicity,
    nationality,
    religion,
    hometown,
    permanentAddress,
    currentAddress,
    cccd,
    passportNumber,
    maritalStatus,
    educationLevel,
    occupation,
    phone,
    subjectGroup,
    catalogCode,
    systemCode,
    subjectClassification,
    fileCode,
    criminalHistoryText,
    characteristicsAndRelations,
    activityAndClassification,
    otherChanges,
    fatherName,
    motherName,
    otherRelatives,
    notes,
    housePhotos,
    vehicleInfo,
    vehiclePhotos,
    latInput,
    lngInput,
    locationNote,
    locationUpdatedAt,
    sectorId,
    officerId,
    category,
    customCategory,
    presenceStatus,
    residenceStatus,
    riskLevel,
    lastCheckDate,
    nextCheckDate,
  ]);

  // Synchronous flush right before auto-logout
  useEffect(() => {
    if (!open) return;
    return registerBeforeAutoLogoutFlush(() => {
      if (latestDraftRef.current) {
        saveDraft(
          draftOwnerId,
          draftKey,
          latestDraftRef.current,
          latestDraftRef.current.fullName || 'Hồ sơ đối tượng'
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
    populateBaseFields(editingSubject);
  };

  if (!open) return null;

  const wantedMatches = findWantedMatches(
    { cccd, fullName, birthDate },
    wantedPersons
  );

  const groupOptions =
    subjectGroup && !settings.subjectGroupOptions.includes(subjectGroup)
      ? [subjectGroup, ...settings.subjectGroupOptions]
      : settings.subjectGroupOptions;

  const typeOptions =
    subjectClassification && !settings.subjectTypeOptions.includes(subjectClassification)
      ? [subjectClassification, ...settings.subjectTypeOptions]
      : settings.subjectTypeOptions;

  const configuredCategories =
    settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES;
  const categoryOptions =
    category && !configuredCategories.some((c) => c.key === category)
      ? [
          {
            key: category,
            label: resolveManagementCategoryLabel(category, configuredCategories),
          },
          ...configuredCategories,
        ]
      : configuredCategories;

  const handleSectorChange = (newSectorId: string) => {
    setSectorId(newSectorId);
    const sec = sectors.find((s) => s.id === newSectorId);
    if (sec?.officerId) {
      setOfficerId(sec.officerId);
    }
  };

  const handlePortraitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).');
      return;
    }
    setUploadingPhoto('portrait');
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 600, 0.82);
      setPhotoDataUrl(dataUrl);
    } catch {
      setError('Không thể xử lý ảnh tải lên. Vui lòng thử ảnh khác.');
    } finally {
      setUploadingPhoto(null);
      e.target.value = '';
    }
  };

  const handleGalleryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'house' | 'vehicle'
  ) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    const currentList = target === 'house' ? housePhotos : vehiclePhotos;
    const remainingSlots = MAX_GALLERY_PHOTOS - currentList.length;
    if (remainingSlots <= 0) {
      setError(
        `Đã đạt giới hạn tối đa ${MAX_GALLERY_PHOTOS} ảnh ${target === 'house' ? 'nhà ở' : 'phương tiện'}. Vui lòng xóa bớt trước khi thêm.`
      );
      e.target.value = '';
      return;
    }

    const imageFiles = selectedFiles.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setError('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    const exceededCount = imageFiles.length - filesToProcess.length;

    setUploadingPhoto(target);
    setError('');
    try {
      const compressed = await Promise.all(
        filesToProcess.map((file) => compressImageToDataUrl(file, 800, 600, 0.78))
      );
      if (target === 'house') {
        setHousePhotos((prev) => [...prev, ...compressed].slice(0, MAX_GALLERY_PHOTOS));
      } else {
        setVehiclePhotos((prev) => [...prev, ...compressed].slice(0, MAX_GALLERY_PHOTOS));
      }
      if (exceededCount > 0) {
        setError(
          `Chỉ thêm được ${filesToProcess.length} ảnh để đảm bảo tối đa ${MAX_GALLERY_PHOTOS} ảnh ${
            target === 'house' ? 'nhà ở' : 'phương tiện'
          }.`
        );
      }
    } catch {
      setError('Không thể xử lý một số ảnh tải lên. Vui lòng thử lại.');
    } finally {
      setUploadingPhoto(null);
      e.target.value = '';
    }
  };

  const handleLatChange = (value: string) => {
    // Hỗ trợ dán nhanh chuỗi "lat, lng" vào ô Vĩ độ
    const pairMatch = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (pairMatch) {
      setLatInput(pairMatch[1]);
      setLngInput(pairMatch[2]);
      setLocationUpdatedAt(new Date().toISOString());
      return;
    }
    setLatInput(value);
  };

  const handleCaptureCurrentGps = () => {
    setError('');
    setGpsStatusMsg('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Thiết bị hoặc trình duyệt này không hỗ trợ định vị GPS.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLngInput(String(lng));
        setLocationUpdatedAt(new Date().toISOString());
        setLocatingGps(false);
        setGpsStatusMsg(
          `Đã lấy tọa độ GPS thành công (sai số ±${Math.round(pos.coords.accuracy)}m).`
        );
      },
      (geoErr) => {
        setLocatingGps(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            'Trình duyệt chưa được cấp quyền truy cập vị trí. Vui lòng cho phép quyền Vị trí hoặc nhập tọa độ thủ công.'
          );
        } else {
          setError('Không thể xác định tọa độ GPS hiện tại. Vui lòng thử lại hoặc nhập thủ công.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const parsedLat = latInput.trim() !== '' ? Number(latInput.trim()) : undefined;
  const parsedLng = lngInput.trim() !== '' ? Number(lngInput.trim()) : undefined;
  const hasValidCoords =
    typeof parsedLat === 'number' &&
    typeof parsedLng === 'number' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const handleCopyCoords = async () => {
    if (!hasValidCoords) return;
    try {
      await navigator.clipboard.writeText(`${parsedLat!.toFixed(6)}, ${parsedLng!.toFixed(6)}`);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 2000);
    } catch {
      setCopiedCoords(false);
    }
  };

  const buildDraftPayload = (): Subject => {
    const now = new Date().toISOString();
    const cleanBirthDate = birthDate.trim();
    return {
      id: editingSubject ? editingSubject.id : `sub-${Date.now()}`,
      photoDataUrl,
      fullName: fullName.trim(),
      otherName: otherName.trim(),
      birthDate: cleanBirthDate,
      birthYear: extractBirthYear(cleanBirthDate, editingSubject?.birthYear || 1990),
      gender,
      ethnicity: ethnicity.trim(),
      nationality: nationality.trim(),
      religion: religion.trim(),
      hometown: hometown.trim(),
      permanentAddress: permanentAddress.trim(),
      currentAddress: currentAddress.trim() || permanentAddress.trim(),
      cccd: cccd.trim(),
      passportNumber: passportNumber.trim(),
      maritalStatus,
      educationLevel: educationLevel.trim(),
      occupation: occupation.trim(),
      phone: phone.trim(),

      subjectGroup: subjectGroup.trim(),
      catalogCode: catalogCode.trim(),
      systemCode: systemCode.trim(),
      subjectClassification: subjectClassification.trim(),
      fileCode: fileCode.trim(),
      criminalHistoryText: criminalHistoryText.trim(),
      characteristicsAndRelations: characteristicsAndRelations.trim(),
      activityAndClassification: activityAndClassification.trim(),
      otherChanges: otherChanges.trim(),
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      spouseName: editingSubject?.spouseName || '',
      otherRelatives: otherRelatives.trim(),
      notes: notes.trim(),

      housePhotoDataUrl: housePhotos[0],
      housePhotos,
      vehicleInfo: vehicleInfo.trim(),
      vehiclePhotoDataUrl: vehiclePhotos[0],
      vehiclePhotos,
      latitude: hasValidCoords ? parsedLat : undefined,
      longitude: hasValidCoords ? parsedLng : undefined,
      locationNote: locationNote.trim(),
      locationUpdatedAt: hasValidCoords ? locationUpdatedAt || now : undefined,

      sectorId,
      officerId,
      category,
      customCategory: category === 'KHAC' ? customCategory.trim() : undefined,
      presenceStatus,
      residenceStatus,
      riskLevel,
      lastCheckDate,
      nextCheckDate,
      records: editingSubject ? editingSubject.records : [],
      createdAt: editingSubject ? editingSubject.createdAt : now,
      updatedAt: now,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setActiveTab('A');
      setError('Vui lòng nhập Họ và tên đối tượng (trường bắt buộc).');
      return;
    }
    if (cccd.trim() && cccd.trim().length < 9) {
      setActiveTab('A');
      setError('Số CMND/CCCD nếu nhập phải có ít nhất 9 chữ số.');
      return;
    }
    if (category === 'KHAC' && !customCategory.trim()) {
      setActiveTab('B');
      setError('Vui lòng nhập tên diện quản lý khác cụ thể.');
      return;
    }
    if (!sectorId || !officerId) {
      setActiveTab('B');
      setError('Vui lòng chọn Tổ dân phố và Cảnh sát khu vực phụ trách.');
      return;
    }
    if ((latInput.trim() !== '' || lngInput.trim() !== '') && !hasValidCoords) {
      setActiveTab('C');
      setError(
        'Tọa độ định vị không hợp lệ. Vui lòng nhập đầy đủ Vĩ độ (-90 đến 90) và Kinh độ (-180 đến 180).'
      );
      return;
    }

    const payload = buildDraftPayload();
    await saveSubjectItem(payload);
    clearDraft(draftOwnerId, draftKey);
    setRestoredFromDraftAt(null);
    onClose();
  };

  const handleSyncFromRecords = () => {
    if (!editingSubject || editingSubject.records.length === 0) return;
    const summary = formatRecordsSummary(editingSubject.records);
    setCriminalHistoryText((prev) => (prev.trim() ? `${prev.trim()}\n${summary}` : summary));
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingSubject ? 'Cập nhật hồ sơ đối tượng' : 'Thêm hồ sơ đối tượng mới'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Biểu mẫu chuẩn hóa gồm Thông tin nhân khẩu (Nhóm A) và Nội dung đối tượng quản lý (Nhóm B)
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancelClose}
            aria-label="Đóng biểu mẫu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Group Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('A')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'A'
                ? 'bg-blue-900 text-white shadow-sm dark:bg-blue-600'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            Nhóm A: Nhân khẩu & Chân dung
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('B')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'B'
                ? 'bg-blue-900 text-white shadow-sm dark:bg-blue-600'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            Nhóm B: Quản lý & Phân công
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('C')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'C'
                ? 'bg-blue-900 text-white shadow-sm dark:bg-blue-600'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            Nhóm C: Ảnh nhà, Phương tiện & Định vị
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="subject-full-form" onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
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
                  . Mọi chỉnh sửa đang tiếp tục được bảo vệ tự động.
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

            {wantedMatches.length > 0 && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <div className="space-y-1">
                    <p className="font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                      CẢNH BÁO: ĐỐI TƯỢNG TRUY NÃ
                    </p>
                    {wantedMatches.map((w) => (
                      <p key={w.id} className="leading-relaxed">
                        Trùng khớp hồ sơ truy nã: <strong>{w.fullName}</strong>
                        {w.cccd ? ` (CCCD: ${w.cccd})` : ''} — Tội danh:{' '}
                        <strong>{w.charge}</strong>
                        {w.wantedLocation ? ` · Nơi truy nã: ${w.wantedLocation}` : ''}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* NHÓM A */}
            <div className={activeTab === 'A' ? 'space-y-5' : 'hidden'}>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                {/* Portrait Box */}
                <div className="flex shrink-0 flex-col items-center gap-2.5 sm:w-36">
                  <div className="flex h-44 w-32 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                    {photoDataUrl ? (
                      <img
                        src={photoDataUrl}
                        alt={fullName || 'Ảnh chân dung'}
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

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePortraitUpload}
                    className="hidden"
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingPhoto === 'portrait'}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingPhoto === 'portrait'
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
                        aria-label="Xóa ảnh chân dung"
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Demographic Grid */}
                <div className="flex-1 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Họ và tên <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Văn An"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Tên gọi khác
                      </label>
                      <input
                        type="text"
                        value={otherName}
                        onChange={(e) => setOtherName(e.target.value)}
                        placeholder="Bí danh, tên thường gọi (nếu có)"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Ngày, tháng, năm sinh (dd/mm/yyyy)
                      </label>
                      <input
                        type="text"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        placeholder="Ví dụ: 15/08/1990"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Giới tính
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as 'Nam' | 'Nữ' | 'Khác')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value="Nam">Nam</option>
                        <option value="Nữ">Nữ</option>
                        <option value="Khác">Khác</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Số điện thoại
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09xxxxxxxx"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Dân tộc
                      </label>
                      <input
                        type="text"
                        value={ethnicity}
                        onChange={(e) => setEthnicity(e.target.value)}
                        placeholder="Kinh"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Quốc tịch
                      </label>
                      <input
                        type="text"
                        value={nationality}
                        onChange={(e) => setNationality(e.target.value)}
                        placeholder="Việt Nam"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Tôn giáo
                      </label>
                      <input
                        type="text"
                        value={religion}
                        onChange={(e) => setReligion(e.target.value)}
                        placeholder="Không"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Documents, Marital Status, Education, Occupation */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số CMND / CCCD
                  </label>
                  <input
                    type="text"
                    value={cccd}
                    onChange={(e) => setCccd(e.target.value.replace(/\D/g, ''))}
                    maxLength={12}
                    placeholder="12 chữ số"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số hộ chiếu
                  </label>
                  <input
                    type="text"
                    value={passportNumber}
                    onChange={(e) => setPassportNumber(e.target.value.toUpperCase())}
                    placeholder="Nếu có"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Trình trạng hôn nhân
                  </label>
                  <select
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">-- Chọn trình trạng --</option>
                    {MARITAL_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Trình độ học vấn
                  </label>
                  <input
                    type="text"
                    value={educationLevel}
                    onChange={(e) => setEducationLevel(e.target.value)}
                    placeholder="Ví dụ: 12/12, Đại học..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nghề nghiệp
                  </label>
                  <input
                    type="text"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    placeholder="Ví dụ: Lao động tự do, Sửa xe..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Quê quán
                  </label>
                  <input
                    type="text"
                    value={hometown}
                    onChange={(e) => setHometown(e.target.value)}
                    placeholder="Xã/Phường, Tỉnh/Thành phố"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Addresses */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Nơi thường trú
                    </label>
                    {currentAddress.trim() && (
                      <button
                        type="button"
                        onClick={() => setPermanentAddress(currentAddress)}
                        className="text-[11px] font-medium text-blue-900 hover:underline dark:text-blue-400"
                      >
                        Lấy theo nơi ở hiện tại
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={permanentAddress}
                    onChange={(e) => setPermanentAddress(e.target.value)}
                    placeholder="Số nhà, đường, xã/phường, tỉnh/thành..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nơi ở hiện tại
                  </label>
                  <input
                    type="text"
                    value={currentAddress}
                    onChange={(e) => setCurrentAddress(e.target.value)}
                    placeholder="Số nhà, ngõ, khu trọ hiện đang sinh sống..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('B')}
                  className="text-xs font-medium text-blue-900 hover:underline dark:text-blue-400"
                >
                  Tiếp tục sang Nhóm B: Nội dung đối tượng quản lý →
                </button>
              </div>
            </div>

            {/* NHÓM B */}
            <div className={activeTab === 'B' ? 'space-y-5' : 'hidden'}>
              {/* Classification codes */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    ĐỐI TƯỢNG
                  </label>
                  <select
                    value={subjectGroup}
                    onChange={(e) => setSubjectGroup(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">-- Chọn nhóm đối tượng --</option>
                    {groupOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    DANH MỤC
                  </label>
                  <input
                    type="text"
                    value={catalogCode}
                    onChange={(e) => setCatalogCode(e.target.value)}
                    placeholder="Mã/ký hiệu"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    HỆ
                  </label>
                  <input
                    type="text"
                    value={systemCode}
                    onChange={(e) => setSystemCode(e.target.value)}
                    placeholder="Ký hiệu hệ"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    HỒ SƠ SỐ (Nếu có)
                  </label>
                  <input
                    type="text"
                    value={fileCode}
                    onChange={(e) => setFileCode(e.target.value)}
                    placeholder="HS-2026-..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    LOẠI
                  </label>
                  <select
                    value={subjectClassification}
                    onChange={(e) => setSubjectClassification(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">-- Chọn loại đối tượng --</option>
                    {typeOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Diện quản lý tổng hợp (Thống kê)
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ManagementCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {categoryOptions.length === 0 && (
                      <option value="">-- Chưa có diện quản lý --</option>
                    )}
                    {categoryOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {category === 'KHAC' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Chi tiết diện quản lý khác <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Ví dụ: Đối tượng hình sự nổi / Quản lý người tâm thần có nguy cơ..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              )}

              {/* Criminal History synced with records */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tiền án tiền sự (nếu có)
                  </label>
                  {editingSubject && editingSubject.records.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSyncFromRecords}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-900 hover:underline dark:text-blue-400"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>
                        Chèn từ danh sách Tiền án & Vi phạm ({editingSubject.records.length} mục)
                      </span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={criminalHistoryText}
                  onChange={(e) => setCriminalHistoryText(e.target.value)}
                  placeholder="Ghi tóm tắt tiền án, tiền sự, quyết định xử phạt hành chính..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Operational textareas */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Đặc điểm, mối quan hệ cần chú ý
                  </label>
                  <textarea
                    rows={3}
                    value={characteristicsAndRelations}
                    onChange={(e) => setCharacteristicsAndRelations(e.target.value)}
                    placeholder="Đặc điểm nhận dạng, thói quen, nhóm bạn, mối quan hệ phức tạp..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Biểu hiện hoạt động và phân loại đối tượng
                  </label>
                  <textarea
                    rows={3}
                    value={activityAndClassification}
                    onChange={(e) => setActivityAndClassification(e.target.value)}
                    placeholder="Quy luật đi lại, hoạt động nghi vấn, kết quả phân loại..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Các thay đổi khác
                </label>
                <textarea
                  rows={2}
                  value={otherChanges}
                  onChange={(e) => setOtherChanges(e.target.value)}
                  placeholder="Biến động nơi ở, việc làm, phương tiện, số điện thoại..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Family & Relatives */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tên cha
                  </label>
                  <input
                    type="text"
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="Họ và tên cha"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tên mẹ
                  </label>
                  <input
                    type="text"
                    value={motherName}
                    onChange={(e) => setMotherName(e.target.value)}
                    placeholder="Họ và tên mẹ"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Thân nhân khác
                  </label>
                  <textarea
                    rows={2}
                    value={otherRelatives}
                    onChange={(e) => setOtherRelatives(e.target.value)}
                    placeholder="Vợ/chồng, anh chị em, con cái, người bảo lãnh..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ghi chú
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Lưu ý bổ sung khi kiểm tra, tiếp xúc..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Assignment & Operational Status */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Phân công quản lý & Trạng thái hiện diện
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Tổ dân phố <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={sectorId}
                      onChange={(e) => handleSectorChange(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                      CSKV phụ trách <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={officerId}
                      onChange={(e) => setOfficerId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {officers.map((off) => (
                        <option key={off.id} value={off.id}>
                          {off.rank} {off.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Hiện diện tại địa phương
                    </label>
                    <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                      {(['CO_MAT', 'VANG_MAT'] as PresenceStatus[]).map((statusKey) => (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => setPresenceStatus(statusKey)}
                          className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            presenceStatus === statusKey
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
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Tình trạng cư trú
                    </label>
                    <select
                      value={residenceStatus}
                      onChange={(e) => setResidenceStatus(e.target.value as ResidenceStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {Object.entries(RESIDENCE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Mức độ nguy cơ
                    </label>
                    <select
                      value={riskLevel}
                      onChange={(e) => setRiskLevel(e.target.value as RiskLevel)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {Object.entries(RISK_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Ngày kiểm tra gần nhất
                    </label>
                    <input
                      type="date"
                      value={lastCheckDate}
                      onChange={(e) => setLastCheckDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Hẹn kiểm tra tiếp theo
                    </label>
                    <input
                      type="date"
                      value={nextCheckDate}
                      onChange={(e) => setNextCheckDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('C')}
                  className="text-xs font-medium text-blue-900 hover:underline dark:text-blue-400"
                >
                  Tiếp tục sang Nhóm C: Ảnh nhà, Phương tiện & Định vị →
                </button>
              </div>
            </div>

            {/* NHÓM C: Ảnh nhà (tối đa 10 ảnh), Phương tiện (tối đa 10 ảnh) & Định vị vị trí sinh sống */}
            <div className={activeTab === 'C' ? 'space-y-5' : 'hidden'}>
              {/* House Photo & Vehicle Grid */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Ảnh nhà ở */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                        Ảnh nhà ở / Nơi sinh sống
                      </h3>
                    </div>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-400">
                      {housePhotos.length}/{MAX_GALLERY_PHOTOS} ảnh
                    </span>
                  </div>

                  {housePhotos.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {housePhotos.map((src, idx) => (
                        <div
                          key={`house-form-${idx}`}
                          className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                        >
                          <img
                            src={src}
                            alt={`Ảnh nhà ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1 left-1 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setHousePhotos((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Xóa ảnh nhà ${idx + 1}`}
                            className="absolute right-1 top-1 rounded bg-red-600/90 p-1 text-white shadow hover:bg-red-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-4 text-center text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
                      <Home className="h-7 w-7" />
                      <span className="text-xs">
                        Chưa có ảnh nhà ở (có thể chọn nhiều ảnh, tối đa {MAX_GALLERY_PHOTOS} ảnh)
                      </span>
                    </div>
                  )}

                  <input
                    ref={housePhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleGalleryUpload(e, 'house')}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        uploadingPhoto === 'house' || housePhotos.length >= MAX_GALLERY_PHOTOS
                      }
                      onClick={() => housePhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingPhoto === 'house'
                          ? 'Đang xử lý...'
                          : housePhotos.length >= MAX_GALLERY_PHOTOS
                            ? `Đã đủ ${MAX_GALLERY_PHOTOS} ảnh`
                            : housePhotos.length > 0
                              ? 'Thêm ảnh nhà'
                              : 'Tải ảnh nhà lên'}
                      </span>
                    </button>
                    {housePhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setHousePhotos([])}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa tất cả</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Phương tiện di chuyển */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                        Phương tiện di chuyển & Ảnh xe
                      </h3>
                    </div>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-400">
                      {vehiclePhotos.length}/{MAX_GALLERY_PHOTOS} ảnh
                    </span>
                  </div>

                  {vehiclePhotos.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {vehiclePhotos.map((src, idx) => (
                        <div
                          key={`vehicle-form-${idx}`}
                          className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                        >
                          <img
                            src={src}
                            alt={`Ảnh phương tiện ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1 left-1 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVehiclePhotos((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Xóa ảnh phương tiện ${idx + 1}`}
                            className="absolute right-1 top-1 rounded bg-red-600/90 p-1 text-white shadow hover:bg-red-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-4 text-center text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
                      <Car className="h-7 w-7" />
                      <span className="text-xs">
                        Chưa có ảnh phương tiện (có thể chọn nhiều ảnh, tối đa {MAX_GALLERY_PHOTOS} ảnh)
                      </span>
                    </div>
                  )}

                  <input
                    ref={vehiclePhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleGalleryUpload(e, 'vehicle')}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        uploadingPhoto === 'vehicle' || vehiclePhotos.length >= MAX_GALLERY_PHOTOS
                      }
                      onClick={() => vehiclePhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingPhoto === 'vehicle'
                          ? 'Đang xử lý...'
                          : vehiclePhotos.length >= MAX_GALLERY_PHOTOS
                            ? `Đã đủ ${MAX_GALLERY_PHOTOS} ảnh`
                            : vehiclePhotos.length > 0
                              ? 'Thêm ảnh xe'
                              : 'Tải ảnh phương tiện'}
                      </span>
                    </button>
                    {vehiclePhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setVehiclePhotos([])}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa tất cả</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Loại phương tiện, màu sắc & Biển kiểm soát
                    </label>
                    <textarea
                      rows={2}
                      value={vehicleInfo}
                      onChange={(e) => setVehicleInfo(e.target.value)}
                      placeholder="Ví dụ: Xe máy Honda Wave RSX màu đen-đỏ, BKS: 29B1-456.78..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Định vị vị trí sinh sống */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-900 dark:text-blue-400" />
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-200">
                        Vị trí định vị nơi đối tượng đang sinh sống (GPS)
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Lấy tọa độ GPS trực tiếp từ thiết bị khi đi thực địa hoặc nhập/dán cặp tọa độ Vĩ độ, Kinh độ
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleCaptureCurrentGps}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>{locatingGps ? 'Đang định vị...' : 'Lấy tọa độ GPS hiện tại'}</span>
                  </button>
                </div>

                {gpsStatusMsg && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {gpsStatusMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Vĩ độ (Latitude)
                    </label>
                    <input
                      type="text"
                      value={latInput}
                      onChange={(e) => handleLatChange(e.target.value)}
                      placeholder="Ví dụ: 21.028511 (hoặc dán cặp lat, lng)"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Kinh độ (Longitude)
                    </label>
                    <input
                      type="text"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      placeholder="Ví dụ: 105.804817"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mô tả vị trí, ngõ hẻm & mốc nhận diện thực địa
                  </label>
                  <textarea
                    rows={2}
                    value={locationNote}
                    onChange={(e) => setLocationNote(e.target.value)}
                    placeholder="Ví dụ: Đi hết ngõ 12 rẽ trái 30m, nhà trọ tầng 2 có cổng sắt màu xanh..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {hasValidCoords && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="space-y-0.5">
                      <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        Tọa độ: {parsedLat!.toFixed(6)}, {parsedLng!.toFixed(6)}
                      </p>
                      {locationUpdatedAt && (
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          Cập nhật: {locationUpdatedAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyCoords}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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
                        href={`https://www.openstreetmap.org/?mlat=${parsedLat}&mlon=${parsedLng}#map=17/${parsedLat}/${parsedLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          openExternalUrl(
                            `https://www.openstreetmap.org/?mlat=${parsedLat}&mlon=${parsedLng}#map=17/${parsedLat}/${parsedLng}`
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-900/30 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Mở bản đồ</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          setLatInput('');
                          setLngInput('');
                          setLocationUpdatedAt(undefined);
                          setGpsStatusMsg('');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa tọa độ</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950 rounded-b-xl">
            <button
              type="button"
              onClick={() => onPrintProfile(buildDraftPayload())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>In lý lịch</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCancelClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-900 px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {editingSubject ? 'Lưu thay đổi' : 'Lưu hồ sơ'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
