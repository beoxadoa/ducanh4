import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Lock,
  RotateCcw,
  Trash2,
  Sun,
  Moon,
  Check,
  X,
  FileSpreadsheet,
  Plus,
  KeyRound,
  UserCheck,
  Palette,
  Monitor,
  ShieldCheck,
  Sparkles,
  Timer,
  ChevronsUp,
  ChevronsDown,
  Image as ImageIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AUTO_LOGOUT_MINUTE_OPTIONS,
  DEFAULT_APP_LOGO,
  DEFAULT_MANAGEMENT_CATEGORIES,
  DEFAULT_SUBJECT_GROUP_OPTIONS,
  DEFAULT_SUBJECT_TYPE_OPTIONS,
  DEFAULT_TEXT_APPEARANCE,
  FONT_FAMILY_OPTIONS,
  LOGO_BOX_CLASSES,
  LOGO_SIZE_STEPS,
  LogoSizeStep,
  TEXT_CASE_OPTIONS,
  TEXT_COLOR_PRESETS,
  TEXT_SIZE_OPTIONS,
  TextAppearanceStyle,
  TextSizePreset,
  UI_COLOR_THEMES,
  UiColorTheme,
  createManagementCategoryKey,
  getAuthorFontSizeClass,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  getWardFontSizeClass,
  normalizeAutoLogoutMinutes,
  normalizeLoginBackgroundOverlay,
  normalizeLogoSize,
  normalizeTextSizePreset,
  normalizeTransparencyPercent,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { UserManagementPanel } from './UserManagementPanel';
import { AuditActivityPanel } from './AuditActivityPanel';
import { CollapsibleSection } from './CollapsibleSection';
import { downloadExcelImportTemplate } from '../db/excel';
import {
  clearDraft,
  readDraft,
  readLastWorkingRoute,
  registerBeforeAutoLogoutFlush,
  saveDraft,
  saveLastWorkingRoute,
} from '../utils/draftManager';

const SETTINGS_ACCORDION_STORAGE_KEY = 'settings_accordion_state_v1';

const UNIT_SECTION_IDS = [
  'unit-logo',
  'unit-appearance',
  'unit-login-bg',
  'unit-categories',
  'unit-author',
] as const;

const ACCOUNTS_SECTION_IDS = [
  'accounts-auth-lock',
  'accounts-auto-logout',
  'accounts-password-requests',
  'accounts-recovery-key',
  'accounts-desktop-security',
  'accounts-user-form',
  'accounts-user-list',
] as const;

const AUDIT_SECTION_IDS = ['audit-overview', 'audit-logs-table'] as const;

const BACKUP_SECTION_IDS = ['backup-data'] as const;

function readAccordionState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SETTINGS_ACCORDION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'boolean') {
        out[key] = val;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeAccordionState(state: Record<string, boolean>): void {
  try {
    localStorage.setItem(SETTINGS_ACCORDION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore localStorage quota/private mode error
  }
}

async function compressLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        let width = img.width;
        let height = img.height;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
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
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Không thể tải tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

async function compressLoginBackgroundToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1600;
        const maxHeight = 1000;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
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

interface TextAppearanceControlProps {
  label: string;
  previewText: string;
  value: TextAppearanceStyle;
  onChange: (next: TextAppearanceStyle) => void;
  targetKind: 'unit' | 'ward' | 'author';
  defaultColorFallback?: string;
}

const TextAppearanceControl: React.FC<TextAppearanceControlProps> = ({
  label,
  previewText,
  value,
  onChange,
  targetKind,
  defaultColorFallback = '#1e3a8a',
}) => {
  const appearanceClass = getTextAppearanceClass(value);
  const previewSizeClass =
    targetKind === 'unit'
      ? getUnitFontSizeClass(value, 'preview')
      : targetKind === 'ward'
        ? getWardFontSizeClass(value, 'preview')
        : getAuthorFontSizeClass(value, 'preview');

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/75 p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
          <Palette className="h-3.5 w-3.5 text-blue-900 dark:text-blue-400" />
          <span>Kiểu hiển thị: {label}</span>
        </span>
        <span
          className={`max-w-full truncate font-semibold text-slate-900 dark:text-slate-100 ${previewSizeClass} ${appearanceClass}`}
          style={value.color ? { color: value.color } : undefined}
        >
          {previewText || label}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Chữ hoa / Chữ thường
          </span>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {TEXT_CASE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ ...value, textCase: opt.value })}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  value.textCase === opt.value
                    ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Phông chữ (Font)
            </label>
            <select
              value={value.fontFamily}
              onChange={(e) =>
                onChange({
                  ...value,
                  fontFamily: e.target.value as TextAppearanceStyle['fontFamily'],
                })
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {FONT_FAMILY_OPTIONS.map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Cỡ chữ
            </label>
            <select
              value={normalizeTextSizePreset(value.fontSize)}
              onChange={(e) =>
                onChange({
                  ...value,
                  fontSize: e.target.value as TextSizePreset,
                })
              }
              aria-label={`Cỡ chữ ${label}`}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {TEXT_SIZE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Màu sắc chữ
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {value.color ? value.color.toUpperCase() : 'Mặc định giao diện'}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {TEXT_COLOR_PRESETS.map((preset) => {
            const isSelected = value.color.toLowerCase() === preset.color.toLowerCase();
            if (!preset.color) {
              return (
                <button
                  key="preset-default"
                  type="button"
                  onClick={() => onChange({ ...value, color: '' })}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  Mặc định
                </button>
              );
            }
            return (
              <button
                key={preset.color}
                type="button"
                title={preset.label}
                aria-label={`Chọn màu ${preset.label}`}
                onClick={() => onChange({ ...value, color: preset.color })}
                style={{ backgroundColor: preset.color }}
                className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                  isSelected
                    ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-900 dark:border-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              />
            );
          })}

          <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
            <input
              type="color"
              value={value.color || defaultColorFallback}
              onChange={(e) => onChange({ ...value, color: e.target.value })}
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              aria-label={`Chọn màu tùy ý cho ${label}`}
            />
            <span>Chọn màu tùy ý</span>
          </label>
        </div>
      </div>
    </div>
  );
};

interface SettingsViewProps {
  onImportExcel?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onImportExcel }) => {
  const {
    settings,
    subjects,
    wantedPersons,
    officers,
    sectors,
    logs,
    passwordRequests,
    currentUser,
    updateSettings,
    toggleTheme,
    reviewPasswordRequest,
    regenerateAdminRecoveryCode,
    hasAdminApiToken,
    isWebView2Desktop,
    deviceActivatedAt,
    deactivateDevice,
    logoutAccount,
    exportJsonBackup,
    importJsonBackup,
    exportSubjectsToExcel,
    resetToSampleData,
    clearAllOperationalData,
    hasPermission,
    pendingRestoreRoute,
    showToast,
  } = useApp();

  const isAdmin = currentUser?.role === 'ADMIN' || !settings.authEnabled;
  const draftUserId = currentUser?.id;

  const [tab, setTab] = useState<'unit' | 'accounts' | 'audit' | 'backup'>(
    () => pendingRestoreRoute?.settingsTab ?? 'unit'
  );

  // Unit & Logo State
  const [unitName, setUnitName] = useState(settings.unitName);
  const [wardName, setWardName] = useState(settings.wardName);
  const [unitStyle, setUnitStyle] = useState<TextAppearanceStyle>(
    settings.unitStyle ?? DEFAULT_TEXT_APPEARANCE
  );
  const [wardStyle, setWardStyle] = useState<TextAppearanceStyle>(
    settings.wardStyle ?? DEFAULT_TEXT_APPEARANCE
  );
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const loginBgInputRef = useRef<HTMLInputElement | null>(null);

  // Accordion collapse state persisted in localStorage (all open by default)
  const [sectionOpenMap, setSectionOpenMap] = useState<Record<string, boolean>>(() =>
    readAccordionState()
  );

  const isSectionOpen = (id: string): boolean => sectionOpenMap[id] !== false;

  const toggleSection = (id: string) => {
    setSectionOpenMap((prev) => {
      const next = { ...prev, [id]: prev[id] === false };
      writeAccordionState(next);
      return next;
    });
  };

  const activeSectionIds: readonly string[] =
    tab === 'unit'
      ? UNIT_SECTION_IDS
      : tab === 'accounts'
        ? ACCOUNTS_SECTION_IDS.filter(
            (id) =>
              currentUser?.role === 'ADMIN' ||
              (id !== 'accounts-recovery-key' && id !== 'accounts-desktop-security')
          )
        : tab === 'audit'
          ? AUDIT_SECTION_IDS
          : BACKUP_SECTION_IDS;

  const areAllActiveOpen = activeSectionIds.every((id) => sectionOpenMap[id] !== false);
  const areAllActiveCollapsed = activeSectionIds.every((id) => sectionOpenMap[id] === false);

  const setActiveTabSectionsOpen = (open: boolean) => {
    setSectionOpenMap((prev) => {
      const next = { ...prev };
      for (const id of activeSectionIds) {
        next[id] = open;
      }
      writeAccordionState(next);
      return next;
    });
  };

  // Author Info State
  const [authorName, setAuthorName] = useState(settings.authorName ?? '');
  const [authorUnitOrRole, setAuthorUnitOrRole] = useState(settings.authorUnitOrRole ?? '');
  const [authorContact, setAuthorContact] = useState(settings.authorContact ?? '');
  const [authorNote, setAuthorNote] = useState(settings.authorNote ?? '');
  const [authorStyle, setAuthorStyle] = useState<TextAppearanceStyle>(
    settings.authorStyle ?? { ...DEFAULT_TEXT_APPEARANCE, fontFamily: 'sans' }
  );
  const [showAuthorFooter, setShowAuthorFooter] = useState(settings.showAuthorFooter !== false);

  // Device Deactivation & WebView2 Security State
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivateDevPass, setDeactivateDevPass] = useState('');
  const [deactivateError, setDeactivateError] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  const settingsDraftRestoredRef = useRef(false);

  useEffect(() => {
    const draft = readDraft<{
      unitName: string;
      wardName: string;
      unitStyle: TextAppearanceStyle;
      wardStyle: TextAppearanceStyle;
      authorName: string;
      authorUnitOrRole: string;
      authorContact: string;
      authorNote: string;
      authorStyle: TextAppearanceStyle;
      showAuthorFooter: boolean;
    }>(draftUserId, 'settings_forms');

    if (draft?.data && !settingsDraftRestoredRef.current) {
      settingsDraftRestoredRef.current = true;
      setUnitName(draft.data.unitName ?? settings.unitName);
      setWardName(draft.data.wardName ?? settings.wardName);
      setUnitStyle(draft.data.unitStyle ?? settings.unitStyle ?? DEFAULT_TEXT_APPEARANCE);
      setWardStyle(draft.data.wardStyle ?? settings.wardStyle ?? DEFAULT_TEXT_APPEARANCE);
      setAuthorName(draft.data.authorName ?? settings.authorName ?? '');
      setAuthorUnitOrRole(draft.data.authorUnitOrRole ?? settings.authorUnitOrRole ?? '');
      setAuthorContact(draft.data.authorContact ?? settings.authorContact ?? '');
      setAuthorNote(draft.data.authorNote ?? settings.authorNote ?? '');
      setAuthorStyle(
        draft.data.authorStyle ??
          settings.authorStyle ?? { ...DEFAULT_TEXT_APPEARANCE, fontFamily: 'sans' }
      );
      setShowAuthorFooter(
        draft.data.showAuthorFooter ?? settings.showAuthorFooter !== false
      );
      return;
    }

    setUnitName(settings.unitName);
    setWardName(settings.wardName);
    setUnitStyle(settings.unitStyle ?? DEFAULT_TEXT_APPEARANCE);
    setWardStyle(settings.wardStyle ?? DEFAULT_TEXT_APPEARANCE);
    setAuthorName(settings.authorName ?? '');
    setAuthorUnitOrRole(settings.authorUnitOrRole ?? '');
    setAuthorContact(settings.authorContact ?? '');
    setAuthorNote(settings.authorNote ?? '');
    setAuthorStyle(settings.authorStyle ?? { ...DEFAULT_TEXT_APPEARANCE, fontFamily: 'sans' });
    setShowAuthorFooter(settings.showAuthorFooter !== false);
  }, [
    draftUserId,
    settings.unitName,
    settings.wardName,
    settings.unitStyle,
    settings.wardStyle,
    settings.authorName,
    settings.authorUnitOrRole,
    settings.authorContact,
    settings.authorNote,
    settings.authorStyle,
    settings.showAuthorFooter,
  ]);

  // Flush unsaved settings edits & active sub-tab before auto-logout
  useEffect(() => {
    const flushSettingsDraft = () => {
      const hasDirtyUnit =
        unitName !== settings.unitName ||
        wardName !== settings.wardName ||
        JSON.stringify(unitStyle) !== JSON.stringify(settings.unitStyle ?? DEFAULT_TEXT_APPEARANCE) ||
        JSON.stringify(wardStyle) !== JSON.stringify(settings.wardStyle ?? DEFAULT_TEXT_APPEARANCE);
      const hasDirtyAuthor =
        authorName !== (settings.authorName ?? '') ||
        authorUnitOrRole !== (settings.authorUnitOrRole ?? '') ||
        authorContact !== (settings.authorContact ?? '') ||
        authorNote !== (settings.authorNote ?? '') ||
        showAuthorFooter !== (settings.showAuthorFooter !== false) ||
        JSON.stringify(authorStyle) !==
          JSON.stringify(
            settings.authorStyle ?? { ...DEFAULT_TEXT_APPEARANCE, fontFamily: 'sans' }
          );

      if (hasDirtyUnit || hasDirtyAuthor) {
        saveDraft(
          draftUserId,
          'settings_forms',
          {
            unitName,
            wardName,
            unitStyle,
            wardStyle,
            authorName,
            authorUnitOrRole,
            authorContact,
            authorNote,
            authorStyle,
            showAuthorFooter,
          },
          'Cấu hình đơn vị & tác giả'
        );
      }

      const existingRoute = readLastWorkingRoute(draftUserId);
      if (existingRoute) {
        saveLastWorkingRoute(draftUserId, {
          ...existingRoute,
          settingsTab: tab,
          hadDrafts: existingRoute.hadDrafts || hasDirtyUnit || hasDirtyAuthor,
        });
      }
    };

    const unregister = registerBeforeAutoLogoutFlush(flushSettingsDraft);
    const timer = window.setTimeout(flushSettingsDraft, 700);
    return () => {
      window.clearTimeout(timer);
      unregister();
    };
  }, [
    draftUserId,
    tab,
    unitName,
    wardName,
    unitStyle,
    wardStyle,
    authorName,
    authorUnitOrRole,
    authorContact,
    authorNote,
    authorStyle,
    showAuthorFooter,
    settings,
  ]);

  // Custom ĐỐI TƯỢNG, LOẠI & Diện quản lý tổng hợp Lists
  const [newGroupInput, setNewGroupInput] = useState('');
  const [newTypeInput, setNewTypeInput] = useState('');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const managementCategories = settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES;

  // Backup State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Admin Recovery Key State
  const [recoveryAdminPassword, setRecoveryAdminPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [generatingRecovery, setGeneratingRecovery] = useState(false);

  const pendingRequests = passwordRequests.filter((r) => r.status === 'PENDING');
  const recentReviewedRequests = passwordRequests
    .filter((r) => r.status !== 'PENDING')
    .slice(0, 6);

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      unitName: unitName.trim() || 'Quản lý đối tượng',
      wardName: wardName.trim() || 'Địa bàn cơ sở',
      unitStyle,
      wardStyle,
    });
    clearDraft(draftUserId, 'settings_forms');
    showToast('Đã lưu thông tin & kiểu hiển thị đơn vị');
  };

  const handleSaveAuthorInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      authorName: authorName.trim(),
      authorUnitOrRole: authorUnitOrRole.trim(),
      authorContact: authorContact.trim(),
      authorNote: authorNote.trim(),
      authorStyle,
      showAuthorFooter,
    });
    clearDraft(draftUserId, 'settings_forms');
    showToast('Đã cập nhật thông tin & kiểu hiển thị tác giả');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn tệp hình ảnh (PNG, JPG, SVG, WEBP)', 'error');
      return;
    }
    try {
      const dataUrl = await compressLogoToDataUrl(file);
      await updateSettings({ logoDataUrl: dataUrl });
      showToast('Đã cập nhật logo phần mềm');
    } catch {
      showToast('Không thể tải logo lên. Vui lòng thử lại.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetLogo = async () => {
    await updateSettings({ logoDataUrl: undefined });
    showToast('Đã khôi phục logo mặc định', 'info');
  };

  const handleLoginBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP)', 'error');
      return;
    }
    try {
      const dataUrl = await compressLoginBackgroundToDataUrl(file);
      await updateSettings({ loginBackgroundDataUrl: dataUrl });
      showToast('Đã cập nhật hình nền màn hình đăng nhập');
    } catch {
      showToast('Không thể tải ảnh hình nền lên. Vui lòng thử lại.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetLoginBg = async () => {
    await updateSettings({
      loginBackgroundDataUrl: undefined,
      loginBackgroundOverlay: 45,
    });
    showToast('Đã khôi phục hình nền đăng nhập mặc định', 'info');
  };

  const handleAddGroupOption = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = newGroupInput.trim();
    if (!val) return;
    if (settings.subjectGroupOptions.includes(val)) {
      showToast('Giá trị ĐỐI TƯỢNG này đã tồn tại', 'error');
      return;
    }
    await updateSettings({
      subjectGroupOptions: [...settings.subjectGroupOptions, val],
    });
    setNewGroupInput('');
    showToast(`Đã thêm "${val}" vào danh sách ĐỐI TƯỢNG`);
  };

  const handleRemoveGroupOption = async (val: string) => {
    await updateSettings({
      subjectGroupOptions: settings.subjectGroupOptions.filter((item) => item !== val),
    });
    showToast(`Đã xóa "${val}" khỏi danh sách ĐỐI TƯỢNG`, 'info');
  };

  const handleAddTypeOption = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = newTypeInput.trim();
    if (!val) return;
    if (settings.subjectTypeOptions.includes(val)) {
      showToast('Giá trị LOẠI này đã tồn tại', 'error');
      return;
    }
    await updateSettings({
      subjectTypeOptions: [...settings.subjectTypeOptions, val],
    });
    setNewTypeInput('');
    showToast(`Đã thêm "${val}" vào danh sách LOẠI`);
  };

  const handleRemoveTypeOption = async (val: string) => {
    await updateSettings({
      subjectTypeOptions: settings.subjectTypeOptions.filter((item) => item !== val),
    });
    showToast(`Đã xóa "${val}" khỏi danh sách LOẠI`, 'info');
  };

  const handleAddCategoryOption = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCategoryInput.trim();
    if (!val) return;
    if (
      managementCategories.some(
        (item) => item.label.trim().toLowerCase() === val.toLowerCase()
      )
    ) {
      showToast('Diện quản lý này đã tồn tại', 'error');
      return;
    }
    const newOption = {
      key: createManagementCategoryKey(val, managementCategories),
      label: val,
    };
    await updateSettings({
      managementCategories: [...managementCategories, newOption],
    });
    setNewCategoryInput('');
    showToast(`Đã thêm "${val}" vào danh sách Diện quản lý tổng hợp`);
  };

  const handleRemoveCategoryOption = async (key: string, label: string) => {
    await updateSettings({
      managementCategories: managementCategories.filter((item) => item.key !== key),
    });
    showToast(`Đã xóa "${label}" khỏi danh sách Diện quản lý tổng hợp`, 'info');
  };

  const handleResetCustomDropdowns = async () => {
    await updateSettings({
      subjectGroupOptions: [...DEFAULT_SUBJECT_GROUP_OPTIONS],
      subjectTypeOptions: [...DEFAULT_SUBJECT_TYPE_OPTIONS],
      managementCategories: DEFAULT_MANAGEMENT_CATEGORIES.map((item) => ({ ...item })),
    });
    showToast('Đã khôi phục danh sách ĐỐI TƯỢNG, LOẠI & Diện quản lý mặc định');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importJsonBackup(text);
    if (!res.ok) {
      showToast(res.error || 'Khôi phục thất bại', 'error');
    }
    e.target.value = '';
  };

  const handleRegenerateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    setGeneratingRecovery(true);
    const res = await regenerateAdminRecoveryCode(recoveryAdminPassword);
    setGeneratingRecovery(false);
    if (!res.ok) {
      setRecoveryError(res.error || 'Không thể tạo mã khôi phục mới.');
      return;
    }
    setRecoveryAdminPassword('');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('unit')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'unit'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Đơn vị, Logo & Tác giả
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'accounts'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Quản trị người dùng & Duyệt MK
              {pendingRequests.length > 0 && (
                <span className="ml-1.5 font-mono font-semibold text-red-600 dark:text-red-400">
                  ({pendingRequests.length})
                </span>
              )}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'audit'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Quản lý đăng nhập, thời gian & thao tác
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'backup'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Sao lưu & Dữ liệu
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={areAllActiveCollapsed}
            onClick={() => setActiveTabSectionsOpen(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ChevronsUp className="h-3.5 w-3.5" />
            <span>Thu gọn tất cả</span>
          </button>
          <button
            type="button"
            disabled={areAllActiveOpen}
            onClick={() => setActiveTabSectionsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ChevronsDown className="h-3.5 w-3.5" />
            <span>Mở rộng tất cả</span>
          </button>
        </div>
      </div>

      {tab === 'unit' && (
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          {/* Custom Software Logo */}
          <CollapsibleSection
            id="unit-logo"
            title="Logo phần mềm & Biểu trưng đơn vị"
            subtitle="Hiển thị trên màn hình đăng nhập, thanh điều hướng và đầu trang các phiếu in A4"
            isOpen={isSectionOpen('unit-logo')}
            onToggle={() => toggleSection('unit-logo')}
          >
            {(() => {
              const currentLogoSize = normalizeLogoSize(settings.logoSize);
              const stepIndex = Math.max(0, LOGO_SIZE_STEPS.indexOf(currentLogoSize));
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-5">
                    <div className="flex min-h-24 min-w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-200 bg-transparent p-2.5 dark:border-slate-700">
                      <img
                        src={settings.logoDataUrl || DEFAULT_APP_LOGO}
                        alt="Logo phần mềm"
                        referrerPolicy="no-referrer"
                        className={`${LOGO_BOX_CLASSES[currentLogoSize]} object-contain transition-all`}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Tải logo mới lên</span>
                        </button>
                        {settings.logoDataUrl && (
                          <button
                            type="button"
                            onClick={handleResetLogo}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Dùng logo mặc định
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Khuyên dùng ảnh PNG nền trong suốt hoặc vuông tỉ lệ 1:1.
                      </p>
                    </div>
                  </div>

                  {/* Logo Size Adjuster */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="logo-size-range"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Kích thước logo & biểu trưng
                      </label>
                      <span className="font-mono text-xs font-semibold tabular-nums text-blue-900 dark:text-blue-400">
                        {currentLogoSize}px × {currentLogoSize}px
                      </span>
                    </div>

                    <input
                      id="logo-size-range"
                      type="range"
                      min={0}
                      max={LOGO_SIZE_STEPS.length - 1}
                      step={1}
                      value={stepIndex}
                      onChange={(e) => {
                        const nextStep: LogoSizeStep =
                          LOGO_SIZE_STEPS[Number(e.target.value)] ?? 64;
                        updateSettings({ logoSize: nextStep });
                      }}
                      className="mt-2.5 h-1.5 w-full cursor-pointer accent-blue-900 dark:accent-blue-500"
                    />

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { size: 48, label: 'Nhỏ (48px)' },
                          { size: 64, label: 'Vừa (64px)' },
                          { size: 80, label: 'Lớn (80px)' },
                          { size: 96, label: 'Rất lớn (96px)' },
                          { size: 128, label: 'Tối đa (128px)' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.size}
                          type="button"
                          onClick={() => updateSettings({ logoSize: preset.size })}
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                            currentLogoSize === preset.size
                              ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleSaveUnit} className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tên đơn vị
                  </label>
                  <input
                    type="text"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <TextAppearanceControl
                  label="Tên đơn vị"
                  previewText={unitName || 'Quản lý đối tượng'}
                  value={unitStyle}
                  onChange={setUnitStyle}
                  targetKind="unit"
                  defaultColorFallback="#0f172a"
                />
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tên địa bàn (Phường / Xã)
                  </label>
                  <input
                    type="text"
                    value={wardName}
                    onChange={(e) => setWardName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <TextAppearanceControl
                  label="Tên địa bàn"
                  previewText={wardName || 'Địa bàn cơ sở'}
                  value={wardStyle}
                  onChange={setWardStyle}
                  targetKind="ward"
                  defaultColorFallback="#1e3a8a"
                />
              </div>

              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Lưu thông tin đơn vị
              </button>
            </form>
          </CollapsibleSection>

          {/* Theme & Offline PWA */}
          <CollapsibleSection
            id="unit-appearance"
            title="Giao diện & Cài đặt ngoại tuyến"
            subtitle="Tùy chỉnh bảng màu hiện đại, chế độ Sáng/Tối và cài đặt phần mềm chạy độc lập"
            isOpen={isSectionOpen('unit-appearance')}
            onToggle={() => toggleSection('unit-appearance')}
            bodyClassName="flex flex-col justify-between"
          >
            <div className="space-y-5">

              {/* Light / Dark Mode Switch */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Chế độ hiển thị
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {settings.theme === 'dark' ? 'Đang dùng giao diện tối' : 'Đang dùng giao diện sáng'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {settings.theme === 'dark' ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-400" />
                      <span>Chuyển sang Sáng</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4" />
                      <span>Chuyển sang Tối</span>
                    </>
                  )}
                </button>
              </div>

              {/* Modern UI Color Theme Switcher */}
              <div className="space-y-3 border-b border-slate-100 pb-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                    <div>
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Màu sắc giao diện phần mềm
                      </span>
                      <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                        ({UI_COLOR_THEMES.length} bảng màu + tự chọn)
                      </span>
                    </div>
                  </div>
                  {(settings.uiColorTheme || 'navy') !== 'navy' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateSettings({ uiColorTheme: 'navy', uiCustomColor: '#1e3a8a' });
                        showToast('Đã khôi phục màu giao diện mặc định');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Mặc định</span>
                    </button>
                  )}
                </div>

                {/* Live Theme Accent Preview Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-2 text-xs dark:border-blue-800/70 dark:bg-blue-950/35">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-2.5 w-2.5 rounded-full bg-blue-600" />
                    <span className="font-medium text-blue-900 dark:text-blue-200">
                      Xem nhanh tông màu đang áp dụng
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-900 dark:bg-blue-900/60 dark:text-blue-200">
                      Thẻ nổi bật
                    </span>
                    <span className="rounded-md bg-blue-900 px-2.5 py-0.5 text-[11px] font-medium text-white dark:bg-blue-600">
                      Nút chính
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-2">
                  {UI_COLOR_THEMES.map((preset) => {
                    const active = (settings.uiColorTheme || 'navy') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={async () => {
                          await updateSettings({ uiColorTheme: preset.id as UiColorTheme });
                          showToast(`Đã đổi sang giao diện màu "${preset.name}"`);
                        }}
                        className={`group flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-blue-900 bg-blue-50/80 ring-1 ring-blue-900/20 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                        }`}
                      >
                        <div className="mt-0.5 flex shrink-0 items-center -space-x-1.5">
                          <span
                            className="h-5 w-5 rounded-full border border-white shadow-sm dark:border-slate-900"
                            style={{ backgroundColor: preset.primaryHex }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border border-white shadow-sm dark:border-slate-900"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border border-slate-200 shadow-sm dark:border-slate-700"
                            style={{ backgroundColor: preset.softHex }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {preset.name}
                            </p>
                            {active && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-blue-900 dark:text-blue-400" />
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {preset.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* UI Transparency Control (0% - 100%) */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label
                        htmlFor="ui-transparency-slider"
                        className="text-xs font-semibold text-slate-900 dark:text-slate-100"
                      >
                        Độ trong suốt giao diện
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Áp dụng đồng bộ cho thanh trên, thanh điều hướng trái và thẻ nội dung (chữ & biểu tượng vẫn rõ nét)
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900 tabular-nums dark:bg-blue-900/60 dark:text-blue-200">
                      {normalizeTransparencyPercent(settings.transparencyPercent)}%
                    </span>
                  </div>

                  <input
                    id="ui-transparency-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={normalizeTransparencyPercent(settings.transparencyPercent)}
                    onChange={(e) => {
                      void updateSettings({
                        transparencyPercent: Number(e.target.value),
                      });
                    }}
                    aria-label="Độ trong suốt giao diện"
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-900 dark:bg-slate-700 dark:accent-blue-500"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[0, 25, 50, 75, 100].map((level) => {
                      const current = normalizeTransparencyPercent(settings.transparencyPercent);
                      const isSelected = current === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={async () => {
                            await updateSettings({ transparencyPercent: level });
                            showToast(`Đã đặt độ trong suốt giao diện ${level}%`);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                            isSelected
                              ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {level}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Color Picker + Quick Swatches */}
                <div
                  className={`space-y-2.5 rounded-xl border p-3 transition-colors ${
                    settings.uiColorTheme === 'custom'
                      ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/35'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Palette className="h-4 w-4 text-blue-900 dark:text-blue-400" />
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Tùy chỉnh màu chủ đạo riêng
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Chọn nhanh ô màu gợi ý hoặc tự chọn mã màu bất kỳ
                        </p>
                      </div>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <input
                        type="color"
                        value={settings.uiCustomColor || '#1e3a8a'}
                        onChange={(e) => {
                          updateSettings({
                            uiColorTheme: 'custom',
                            uiCustomColor: e.target.value,
                          });
                        }}
                        aria-label="Chọn màu giao diện tùy chỉnh"
                        className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] uppercase tabular-nums">
                        {(settings.uiCustomColor || '#1e3a8a').toUpperCase()}
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Màu nhanh:
                    </span>
                    {[
                      '#1d4ed8',
                      '#0284c7',
                      '#0f766e',
                      '#15803d',
                      '#6d28d9',
                      '#be185d',
                      '#b91c1c',
                      '#c2410c',
                      '#a16207',
                      '#334155',
                    ].map((hex) => {
                      const isActiveSwatch =
                        settings.uiColorTheme === 'custom' &&
                        (settings.uiCustomColor || '').toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={async () => {
                            await updateSettings({ uiColorTheme: 'custom', uiCustomColor: hex });
                            showToast(`Đã áp dụng màu tùy chỉnh ${hex.toUpperCase()}`);
                          }}
                          title={`Áp dụng màu ${hex.toUpperCase()}`}
                          aria-label={`Chọn màu tùy chỉnh ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                            isActiveSwatch
                              ? 'ring-2 ring-blue-900 ring-offset-2 border-white dark:ring-blue-400'
                              : 'border-white shadow-sm dark:border-slate-800'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4">
              <p className="mb-2.5 text-xs text-slate-500 dark:text-slate-400">
                Dữ liệu lưu hoàn toàn trên IndexedDB của trình duyệt này.
              </p>
              <PWAInstallButton />
            </div>
          </CollapsibleSection>

          {/* Login Screen Background Wallpaper */}
          <CollapsibleSection
            id="unit-login-bg"
            title="Hình nền màn hình đăng nhập"
            subtitle="Tải lên ảnh tùy chọn làm hình nền toàn màn hình khi đăng nhập phần mềm"
            icon={
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                <ImageIcon className="h-4 w-4" />
              </div>
            }
            badge={
              <span
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  settings.loginBackgroundDataUrl
                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {settings.loginBackgroundDataUrl ? 'Ảnh tùy chỉnh' : 'Nền mặc định'}
              </span>
            }
            isOpen={isSectionOpen('unit-login-bg')}
            onToggle={() => toggleSection('unit-login-bg')}
            className="md:col-span-2"
          >
            {(() => {
              const overlayPercent = normalizeLoginBackgroundOverlay(
                settings.loginBackgroundOverlay
              );
              return (
                <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-5">
                  <div className="md:col-span-2">
                    <div
                      className="relative flex h-40 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200 shadow-inner dark:border-slate-700"
                      style={
                        settings.loginBackgroundDataUrl
                          ? {
                              backgroundImage: `url(${settings.loginBackgroundDataUrl})`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                            }
                          : {
                              background:
                                'radial-gradient(circle at 50% 42%, #c9202b 0%, #9f141e 42%, #720b12 78%, #4f060b 100%)',
                            }
                      }
                    >
                      {settings.loginBackgroundDataUrl && (
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundColor: `rgba(15, 23, 42, ${overlayPercent / 100})`,
                          }}
                        />
                      )}
                      <div className="relative z-10 flex flex-col items-center gap-1.5 px-3 text-center">
                        <div className="h-6 w-6 rounded-full border border-amber-300/80 bg-white/15" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white drop-shadow">
                          {unitName || 'Đơn vị'}
                        </span>
                        <div className="h-12 w-24 rounded-md bg-white/95 p-1.5 shadow-md">
                          <div className="h-1.5 w-full rounded bg-slate-200" />
                          <div className="mt-1 h-1.5 w-full rounded bg-slate-200" />
                          <div className="mt-1.5 h-2.5 w-full rounded bg-[#c81e2b]" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 md:col-span-3">
                    <input
                      ref={loginBgInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLoginBgUpload}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loginBgInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {settings.loginBackgroundDataUrl
                            ? 'Đổi ảnh hình nền khác'
                            : 'Tải ảnh hình nền lên'}
                        </span>
                      </button>
                      {settings.loginBackgroundDataUrl && (
                        <button
                          type="button"
                          onClick={handleResetLoginBg}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Khôi phục nền mặc định</span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hỗ trợ ảnh PNG, JPG, WEBP. Ảnh được tối ưu dung lượng tự động và lưu cục bộ ngoại tuyến cùng hồ sơ cấu hình.
                    </p>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-bg-overlay-range"
                          className="text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Độ tối lớp phủ giúp nổi bật chữ &amp; logo
                        </label>
                        <span className="font-mono text-xs font-semibold tabular-nums text-blue-900 dark:text-blue-400">
                          {overlayPercent}%
                        </span>
                      </div>
                      <input
                        id="login-bg-overlay-range"
                        type="range"
                        min={0}
                        max={85}
                        step={5}
                        value={overlayPercent}
                        onChange={(e) => {
                          void updateSettings({
                            loginBackgroundOverlay: Number(e.target.value),
                          });
                        }}
                        className="mt-2 h-1.5 w-full cursor-pointer accent-blue-900 dark:accent-blue-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </CollapsibleSection>

          {/* Customizable ĐỐI TƯỢNG & LOẠI Dropdown Lists */}
          <CollapsibleSection
            id="unit-categories"
            title="Tùy chỉnh danh mục ĐỐI TƯỢNG, LOẠI & Diện quản lý tổng hợp"
            subtitle="Các giá trị cấu hình tại đây sẽ hiển thị trong biểu mẫu thêm/sửa hồ sơ, bộ lọc và thống kê báo cáo"
            isOpen={isSectionOpen('unit-categories')}
            onToggle={() => toggleSection('unit-categories')}
            className="md:col-span-2"
            headerActions={
              <button
                type="button"
                onClick={handleResetCustomDropdowns}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Khôi phục danh mục mặc định</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* ĐỐI TƯỢNG */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  Danh sách ĐỐI TƯỢNG ({settings.subjectGroupOptions.length})
                </p>
                <form onSubmit={handleAddGroupOption} className="flex gap-2">
                  <input
                    type="text"
                    value={newGroupInput}
                    onChange={(e) => setNewGroupInput(e.target.value)}
                    placeholder="Thêm nhóm ĐỐI TƯỢNG mới..."
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm</span>
                  </button>
                </form>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {settings.subjectGroupOptions.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="truncate">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveGroupOption(item)}
                        aria-label={`Xóa ${item}`}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {settings.subjectGroupOptions.length === 0 && (
                    <p className="px-3 py-4 text-center text-xs text-slate-500">
                      Chưa có mục nào.
                    </p>
                  )}
                </div>
              </div>

              {/* LOẠI */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  Danh sách LOẠI ({settings.subjectTypeOptions.length})
                </p>
                <form onSubmit={handleAddTypeOption} className="flex gap-2">
                  <input
                    type="text"
                    value={newTypeInput}
                    onChange={(e) => setNewTypeInput(e.target.value)}
                    placeholder="Thêm phân LOẠI mới..."
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm</span>
                  </button>
                </form>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {settings.subjectTypeOptions.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="truncate">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTypeOption(item)}
                        aria-label={`Xóa ${item}`}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {settings.subjectTypeOptions.length === 0 && (
                    <p className="px-3 py-4 text-center text-xs text-slate-500">
                      Chưa có mục nào.
                    </p>
                  )}
                </div>
              </div>

              {/* DIỆN QUẢN LÝ TỔNG HỢP (THỐNG KÊ) */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  Diện quản lý tổng hợp (Thống kê) ({managementCategories.length})
                </p>
                <form onSubmit={handleAddCategoryOption} className="flex gap-2">
                  <input
                    type="text"
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    placeholder="Thêm diện quản lý mới..."
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm</span>
                  </button>
                </form>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {managementCategories.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="truncate">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCategoryOption(item.key, item.label)}
                        aria-label={`Xóa ${item.label}`}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {managementCategories.length === 0 && (
                    <p className="px-3 py-4 text-center text-xs text-slate-500">
                      Chưa có mục nào.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </CollapsibleSection>

          {/* Author Information Editor */}
          <CollapsibleSection
            id="unit-author"
            title="Thông tin tác giả & Chân trang phần mềm"
            subtitle="Nội dung này hiển thị ở cuối màn hình đăng nhập và chân trang không gian làm việc"
            icon={
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                <UserCheck className="h-4 w-4" />
              </div>
            }
            isOpen={isSectionOpen('unit-author')}
            onToggle={() => toggleSection('unit-author')}
            className="md:col-span-2"
            headerActions={
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showAuthorFooter}
                  onChange={(e) => setShowAuthorFooter(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-800 dark:border-slate-600 dark:bg-slate-950"
                />
                <span>Hiển thị ở cuối màn hình</span>
              </label>
            }
          >
            <form onSubmit={handleSaveAuthorInfo} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tên tác giả / Đơn vị xây dựng
                  </label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Ví dụ: Đại úy Nguyễn Văn A — Tổ CSKV"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Chức danh / Tên phần mềm hoặc Bộ phận
                  </label>
                  <input
                    type="text"
                    value={authorUnitOrRole}
                    onChange={(e) => setAuthorUnitOrRole(e.target.value)}
                    placeholder="Ví dụ: Phần mềm Quản lý đối tượng"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Điện thoại / Email liên hệ
                  </label>
                  <input
                    type="text"
                    value={authorContact}
                    onChange={(e) => setAuthorContact(e.target.value)}
                    placeholder="Ví dụ: SĐT: 09xx.xxx.xxx · Email: hotro@donvi.vn"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ghi chú / Thông tin phiên bản & bản quyền
                  </label>
                  <input
                    type="text"
                    value={authorNote}
                    onChange={(e) => setAuthorNote(e.target.value)}
                    placeholder="Ví dụ: Phiên bản nội bộ lưu trữ cục bộ an toàn"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <TextAppearanceControl
                label="Thông tin tác giả"
                previewText={
                  [authorName, authorUnitOrRole].filter(Boolean).join(' · ') ||
                  'Thông tin tác giả phần mềm'
                }
                value={authorStyle}
                onChange={setAuthorStyle}
                targetKind="author"
                defaultColorFallback="#b45309"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Có thể để trống các trường không cần hiển thị hoặc tắt tùy chọn hiển thị ở góc trên phải.
                </p>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Lưu thông tin tác giả
                </button>
              </div>
            </form>
          </CollapsibleSection>
        </div>
      )}

      {tab === 'accounts' && isAdmin && (
        <div className="space-y-6">
          {/* Auth Lock Switch */}
          <CollapsibleSection
            id="accounts-auth-lock"
            title="Khóa phần mềm bằng tài khoản đăng nhập do Admin cấp"
            subtitle="Khi bật, người dùng bắt buộc phải đăng nhập đúng tài khoản được cấp và chỉ thao tác được các chức năng được phân quyền."
            icon={
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                <Lock className="h-4 w-4" />
              </div>
            }
            badge={
              <span
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  settings.authEnabled
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {settings.authEnabled ? 'Đang bật' : 'Đang tắt'}
              </span>
            }
            isOpen={isSectionOpen('accounts-auth-lock')}
            onToggle={() => toggleSection('accounts-auth-lock')}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
                {settings.authEnabled
                  ? 'Hệ thống đang yêu cầu xác thực tài khoản trước khi truy cập dữ liệu hồ sơ, đồng thời áp dụng phân quyền chi tiết theo từng cán bộ.'
                  : 'Hệ thống đang tắt màn hình đăng nhập. Mọi người sử dụng thiết bị này đều vào thẳng không gian làm việc.'}
              </p>
              <button
                type="button"
                onClick={() => updateSettings({ authEnabled: !settings.authEnabled })}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.authEnabled
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {settings.authEnabled ? 'Đang bật khóa tài khoản' : 'Đang tắt khóa tài khoản'}
                </span>
              </button>
            </div>
          </CollapsibleSection>

          {/* Auto-Logout Inactivity Timer Setting */}
          {(() => {
            const currentMinutes = normalizeAutoLogoutMinutes(settings.autoLogoutMinutes);
            return (
              <CollapsibleSection
                id="accounts-auto-logout"
                title="Tự động đăng xuất khi không sử dụng"
                subtitle="Hẹn giờ tự động khóa phiên khi không có thao tác. Toàn bộ hồ sơ, văn bản đang nhập dở được tự động lưu nháp an toàn trước khi thoát."
                icon={
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                    <Timer className="h-4 w-4" />
                  </div>
                }
                badge={
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      currentMinutes > 0
                        ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {currentMinutes === 0 ? 'Đang tắt' : `Đang bật: ${currentMinutes} phút`}
                  </span>
                }
                isOpen={isSectionOpen('accounts-auto-logout')}
                onToggle={() => toggleSection('accounts-auto-logout')}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {AUTO_LOGOUT_MINUTE_OPTIONS.map((minutes) => {
                    const active = currentMinutes === minutes;
                    return (
                      <button
                        key={minutes}
                        type="button"
                        onClick={async () => {
                          await updateSettings({ autoLogoutMinutes: minutes });
                          showToast(
                            minutes === 0
                              ? 'Đã tắt hẹn giờ tự động đăng xuất'
                              : `Đã đặt tự động đăng xuất sau ${minutes} phút không sử dụng`
                          );
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                          active
                            ? 'border-blue-900 bg-blue-900 text-white shadow-xs dark:border-blue-500 dark:bg-blue-600'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {minutes === 0 ? 'Tắt' : `${minutes} phút`}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  {currentMinutes === 0 ? (
                    'Trạng thái: Đang tắt tự động đăng xuất theo thời gian chờ.'
                  ) : !settings.authEnabled ? (
                    <>
                      Đã chọn mốc <strong className="text-slate-800 dark:text-slate-200">{currentMinutes} phút</strong> — lưu ý tính năng chỉ kích hoạt khi đang bật khóa tài khoản đăng nhập ở mục trên.
                    </>
                  ) : (
                    <>
                      Trạng thái: Đang kích hoạt tự động thoát tài khoản sau{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{currentMinutes} phút</strong>{' '}
                      không thao tác (hiển thị cảnh báo 30 giây cuối và tự động lưu nháp tài liệu đang sửa).
                    </>
                  )}
                </p>
              </CollapsibleSection>
            );
          })()}

          {/* Password Change & Forgot Password Approval Queue */}
          <CollapsibleSection
            id="accounts-password-requests"
            title="Duyệt yêu cầu đổi & cấp lại mật khẩu thành viên"
            subtitle="Bao gồm yêu cầu đổi mật khẩu và yêu cầu quên mật khẩu gửi từ màn hình đăng nhập"
            isOpen={isSectionOpen('accounts-password-requests')}
            onToggle={() => toggleSection('accounts-password-requests')}
            badge={
              <span className="font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {pendingRequests.length} chờ duyệt
              </span>
            }
          >
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {req.fullName}{' '}
                      <span className="font-mono text-xs text-slate-500">({req.username})</span>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          req.requestType === 'FORGOT_PASSWORD'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-blue-900 dark:text-blue-400'
                        }`}
                      >
                        {req.requestType === 'FORGOT_PASSWORD'
                          ? 'Quên mật khẩu'
                          : 'Đổi mật khẩu'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Gửi lúc{' '}
                      <span className="font-mono tabular-nums">
                        {req.requestedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      {req.verificationContact
                        ? ` · Đối chiếu: ${req.verificationContact}`
                        : ''}
                      {req.note ? ` · Ghi chú: "${req.note}"` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => reviewPasswordRequest(req.id, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Phê duyệt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        reviewPasswordRequest(req.id, false, 'Admin từ chối yêu cầu')
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Từ chối</span>
                    </button>
                  </div>
                </div>
              ))}
              {pendingRequests.length === 0 && (
                <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  Hiện không có yêu cầu đổi hoặc cấp lại mật khẩu nào đang chờ duyệt.
                </p>
              )}
            </div>

            {recentReviewedRequests.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Đã xử lý gần đây
                </p>
                <div className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  {recentReviewedRequests.map((req) => (
                    <div key={req.id} className="flex items-center justify-between">
                      <span>
                        {req.fullName} (<span className="font-mono">{req.username}</span>) ·{' '}
                        {req.requestType === 'FORGOT_PASSWORD'
                          ? 'Quên mật khẩu'
                          : 'Đổi mật khẩu'}
                      </span>
                      <span
                        className={
                          req.status === 'APPROVED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {req.status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {req.reviewedAt?.slice(0, 10)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CollapsibleSection>

          {/* Admin Recovery Key Management */}
          {currentUser?.role === 'ADMIN' && (
            <CollapsibleSection
              id="accounts-recovery-key"
              title="Mã khôi phục tài khoản Quản trị (Admin)"
              subtitle="Dùng để đặt lại mật khẩu Admin tại màn hình đăng nhập khi làm việc ngoại tuyến. Mã cũ sẽ bị vô hiệu hóa khi bạn tạo mã mới."
              icon={
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                  <KeyRound className="h-4 w-4" />
                </div>
              }
              badge={
                <span
                  className={`text-xs font-semibold ${
                    currentUser.recoveryCodeHash
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {currentUser.recoveryCodeHash ? 'Đã thiết lập' : 'Chưa thiết lập'}
                </span>
              }
              isOpen={isSectionOpen('accounts-recovery-key')}
              onToggle={() => toggleSection('accounts-recovery-key')}
            >
              <form onSubmit={handleRegenerateRecovery} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nhập mật khẩu Admin hiện tại để tạo mã khôi phục mới
                  </label>
                  <input
                    type="password"
                    required
                    value={recoveryAdminPassword}
                    onChange={(e) => setRecoveryAdminPassword(e.target.value)}
                    placeholder="Mật khẩu Admin hiện tại"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={generatingRecovery}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{generatingRecovery ? 'Đang tạo...' : 'Tạo mã khôi phục mới'}</span>
                </button>
              </form>
              {recoveryError && (
                <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                  {recoveryError}
                </p>
              )}
            </CollapsibleSection>
          )}


          {/* Desktop WebView2 Security, Session Isolation & Device Activation */}
          {currentUser?.role === 'ADMIN' && (
            <CollapsibleSection
              id="accounts-desktop-security"
              title="Bảo mật cửa sổ Desktop (WebView2), Tách phiên & Kích hoạt thiết bị"
              subtitle="Quản lý khóa phiên khi đóng cửa sổ, cô lập trình duyệt ngoài và trạng thái kích hoạt phần mềm trên thiết bị này."
              icon={
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900/10 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                  <Monitor className="h-4 w-4" />
                </div>
              }
              badge={
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isWebView2Desktop ? 'Môi trường WebView2 Desktop' : 'Môi trường Trình duyệt'}</span>
                </span>
              }
              isOpen={isSectionOpen('accounts-desktop-security')}
              onToggle={() => toggleSection('accounts-desktop-security')}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Khóa phiên tự động khi đóng rồi mở lại cửa sổ
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Phiên đăng nhập chỉ tồn tại trong cửa sổ hiện tại. Khi đóng cửa sổ và mở lại, phần mềm yêu cầu đăng nhập lại.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextVal = settings.lockSessionOnClose === false;
                        await updateSettings({ lockSessionOnClose: nextVal });
                        showToast(
                          nextVal
                            ? 'Đã bật khóa phiên khi đóng cửa sổ'
                            : 'Đã tắt khóa phiên khi đóng cửa sổ trên trình duyệt',
                          'info'
                        );
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        settings.lockSessionOnClose !== false
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {settings.lockSessionOnClose !== false ? 'Đang bật' : 'Đang tắt'}
                    </button>
                    <button
                      type="button"
                      onClick={logoutAccount}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Khóa phiên ngay</span>
                    </button>
                  </div>
                </div>

                {/* Device Activation Status & Uninstall Re-activation */}
                <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Trạng thái kích hoạt thiết bị
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {deviceActivatedAt ? (
                          <>
                            Đã kích hoạt lúc{' '}
                            <span className="font-mono tabular-nums">
                              {deviceActivatedAt.slice(0, 16).replace('T', ' ')}
                            </span>
                            . Khi phần mềm bị gỡ bỏ khỏi thiết bị, lần cài lại sẽ bắt buộc kích hoạt lại.
                          </>
                        ) : (
                          'Khi gỡ cài đặt phần mềm hoặc xóa dữ liệu kích hoạt, thiết bị sẽ yêu cầu nhập mật khẩu nhà phát triển để kích hoạt lại.'
                        )}
                      </p>
                    </div>

                    {!confirmDeactivate && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeactivateError('');
                          setDeactivateDevPass('');
                          setConfirmDeactivate(true);
                        }}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
                      >
                        Hủy kích hoạt thiết bị
                      </button>
                    )}
                  </div>

                  {confirmDeactivate && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setDeactivateError('');
                        setDeactivating(true);
                        const res = await deactivateDevice(
                          hasAdminApiToken ? undefined : deactivateDevPass
                        );
                        setDeactivating(false);
                        if (!res.ok) {
                          setDeactivateError(res.error || 'Không thể hủy kích hoạt thiết bị.');
                        }
                      }}
                      className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800"
                    >
                      {!hasAdminApiToken && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            Nhập mật khẩu nhà phát triển để xác nhận hủy kích hoạt thiết bị *
                          </label>
                          <input
                            type="password"
                            required
                            value={deactivateDevPass}
                            onChange={(e) => setDeactivateDevPass(e.target.value)}
                            placeholder="Mật khẩu nhà phát triển"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </div>
                      )}
                      {deactivateError && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-400">
                          {deactivateError}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={deactivating}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {deactivating
                            ? 'Đang hủy kích hoạt...'
                            : 'Xác nhận hủy kích hoạt & yêu cầu kích hoạt lại'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeactivate(false);
                            setDeactivateError('');
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                        >
                          Hủy
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* WebView2 Security & Session Management Checklist */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Hướng dẫn bảo mật WebView2
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      <li>• Giới hạn điều hướng chỉ tại địa chỉ nội bộ <span className="font-mono">http://127.0.0.1</span>.</li>
                      <li>• Mọi liên kết ngoài (bản đồ, website, Zalo) tự động chuyển sang trình duyệt mặc định Windows, tách khỏi phiên hồ sơ.</li>
                      <li>• Tắt DevTools, menu chuột phải trình duyệt, tự động điền và lưu mật khẩu trong WebView2.</li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Quản lý dữ liệu phiên & Bộ cài offline
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      <li>• Tách riêng thư mục dữ liệu WebView2 tại <span className="font-mono">%LocalAppData%\QuanLyDoiTuong\WebView2Data</span>.</li>
                      <li>• Đóng cửa sổ sẽ xóa cookie/session tạm thời để khóa phiên khi mở lại.</li>
                      <li>• Khi gỡ phần mềm qua bộ cài Windows, dữ liệu kích hoạt và phiên bị xóa để bắt buộc kích hoạt lại khi cài mới.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </CollapsibleSection>
          )}

          {/* 3-Area User Management Module */}
          <UserManagementPanel
            isSectionOpen={isSectionOpen}
            onToggleSection={toggleSection}
          />
        </div>
      )}

      {tab === 'audit' && isAdmin && (
        <AuditActivityPanel
          isSectionOpen={isSectionOpen}
          onToggleSection={toggleSection}
        />
      )}

      {tab === 'backup' && (
        <CollapsibleSection
          id="backup-data"
          title="Sao lưu, Khôi phục & Quản trị dữ liệu cục bộ"
          subtitle={
            <>
              Hiện đang lưu trữ:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                {subjects.length}
              </span>{' '}
              hồ sơ đối tượng ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                {wantedPersons.length}
              </span>{' '}
              đối tượng truy nã ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                {sectors.length}
              </span>{' '}
              tổ dân phố ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                {officers.length}
              </span>{' '}
              CSKV ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                {logs.length}
              </span>{' '}
              nhật ký
            </>
          }
          isOpen={isSectionOpen('backup-data')}
          onToggle={() => toggleSection('backup-data')}
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={exportJsonBackup}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Download className="h-4 w-4" />
              <span>Xuất bản sao lưu toàn bộ (.JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => exportSubjectsToExcel()}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Xuất danh sách Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                downloadExcelImportTemplate(
                  sectors,
                  officers,
                  settings.subjectGroupOptions,
                  settings.subjectTypeOptions,
                  settings.managementCategories
                );
                showToast('Đã tải tệp Excel mẫu (mau-nhap-doi-tuong.xlsx)');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              <span>Tải file Excel mẫu (.xlsx)</span>
            </button>

            {onImportExcel && hasPermission('editSubjects') && (
              <button
                type="button"
                onClick={onImportExcel}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-900/30 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
              >
                <Upload className="h-4 w-4" />
                <span>Nhập hồ sơ từ Excel</span>
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-4 w-4" />
              <span>Khôi phục từ tệp (.JSON)</span>
            </button>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-5 flex flex-wrap items-center gap-4 dark:border-slate-800">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Khôi phục dữ liệu mẫu</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  Ghi đè bằng dữ liệu mẫu?
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await resetToSampleData();
                    setConfirmReset(false);
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-blue-600"
                >
                  Xác nhận
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
              </div>
            )}

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Làm sạch toàn bộ dữ liệu</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-600 dark:text-red-400">
                  Xóa hết hồ sơ & nhật ký?
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllOperationalData();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Xóa toàn bộ
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
};
