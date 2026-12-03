export type ManagementCategory = string;

export interface ManagementCategoryOption {
  key: string;
  label: string;
}

export type PresenceStatus = 'CO_MAT' | 'VANG_MAT';

export type ResidenceStatus =
  | 'THUONG_TRU'
  | 'TAM_TRU'
  | 'TAM_VANG'
  | 'VANG_MAT_KHONG_RO';

export type RiskLevel = 'THAP' | 'TRUNG_BINH' | 'CAO';

export type SectorSecurityStatus = 'ON_DINH' | 'LUU_Y' | 'TRONG_DIEM';

export type LogType = 'KIEM_DANH' | 'CU_TRU' | 'DIEN_BIEN' | 'TIEP_XUC';

export type NavSection =
  | 'dashboard'
  | 'subjects'
  | 'wanted'
  | 'sectors'
  | 'logs'
  | 'legal-library'
  | 'reports'
  | 'settings';

export type UserRole = 'ADMIN' | 'MEMBER';

export interface UserPermissions {
  viewDashboard: boolean;
  viewSubjects: boolean;
  editSubjects: boolean;
  deleteSubjects: boolean;
  viewWanted: boolean;
  manageWanted: boolean;
  manageSectors: boolean;
  manageLogs: boolean;
  viewLegalLibrary: boolean;
  manageLegalLibrary: boolean;
  exportReports: boolean;
  manageSettings: boolean;
}

export interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  gender: 'Nam' | 'Nữ';
  phone: string;
  email: string;
  address: string;
  rank?: string;
  role: UserRole;
  officerId?: string;
  passwordHash: string;
  salt: string;
  active: boolean;
  needsPasswordSetup?: boolean;
  recoveryCodeHash?: string;
  recoveryCodeSalt?: string;
  permissions: UserPermissions;
  createdAt: string;
  updatedAt: string;
}

export type PasswordRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type PasswordRequestType = 'CHANGE_PASSWORD' | 'FORGOT_PASSWORD';

export interface PasswordChangeRequest {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  requestType?: PasswordRequestType;
  verificationContact?: string;
  newPasswordHash: string;
  newSalt: string;
  note: string;
  status: PasswordRequestStatus;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface CriminalRecordItem {
  id: string;
  year: string;
  type: 'TIEN_AN' | 'TIEN_SU';
  offense: string;
  sentenceOrPenalty: string;
  authority: string;
  status: string;
}

export type MaritalStatus = '' | 'Chưa kết hôn' | 'Đã kết hôn' | 'Ly hôn' | 'Góa';

export interface Subject {
  id: string;
  // Nhóm A: Thông tin nhân khẩu & ảnh chân dung
  photoDataUrl?: string;
  fullName: string;
  otherName: string;
  birthDate: string; // dd/mm/yyyy
  birthYear: number;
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

  // Nhóm B: Nội dung đối tượng quản lý
  subjectGroup: string; // ĐỐI TƯỢNG
  catalogCode: string; // DANH MỤC
  systemCode: string; // HỆ
  subjectClassification: string; // LOẠI
  fileCode: string; // HỒ SƠ SỐ
  criminalHistoryText: string; // Tiền án tiền sự (nếu có) - textarea đồng bộ với records
  characteristicsAndRelations: string; // Đặc điểm, mối quan hệ cần chú ý
  activityAndClassification: string; // Biểu hiện hoạt động và phân loại đối tượng
  otherChanges: string; // Các thay đổi khác
  fatherName: string;
  motherName: string;
  spouseName: string;
  otherRelatives: string; // Thân nhân khác
  notes: string;

  // Nhà ở, phương tiện & định vị nơi sinh sống
  housePhotoDataUrl?: string;
  housePhotos?: string[];
  vehicleInfo?: string;
  vehiclePhotoDataUrl?: string;
  vehiclePhotos?: string[];
  latitude?: number;
  longitude?: number;
  locationNote?: string;
  locationUpdatedAt?: string;

  // Nghiệp vụ địa bàn & theo dõi
  sectorId: string;
  officerId: string;
  category: ManagementCategory;
  customCategory?: string;
  presenceStatus: PresenceStatus;
  residenceStatus: ResidenceStatus;
  riskLevel: RiskLevel;
  lastCheckDate: string; // YYYY-MM-DD
  nextCheckDate: string; // YYYY-MM-DD
  records: CriminalRecordItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Officer {
  id: string;
  badgeCode: string;
  fullName: string;
  rank: string;
  phone: string;
  position: string;
  workUnit?: string;
  active: boolean;
}

export interface Sector {
  id: string;
  code: string;
  name: string;
  householdsCount: number;
  areaNote: string;
  representativeBoard?: string;
  representativePhone?: string;
  officerId: string;
  pctpOfficerName?: string;
  pctpOfficerPhone?: string;
  securityStatus: SectorSecurityStatus;
}

export interface ActivityLog {
  id: string;
  dateTime: string; // ISO string or YYYY-MM-DDTHH:mm
  type: LogType;
  subjectId?: string;
  sectorId: string;
  officerId: string;
  title: string;
  detail: string;
}

export interface WantedPerson {
  id: string;
  photoDataUrl?: string;
  fullName: string;
  otherName: string;
  birthDate: string; // dd/mm/yyyy
  birthYear: number;
  gender: 'Nam' | 'Nữ' | 'Khác';
  cccd: string;
  permanentAddress: string;
  fatherName: string;
  motherName: string;
  otherRelatives: string;
  charge: string; // Tội danh truy nã
  wantedLocation: string; // Nơi truy nã
  lastResidenceBeforeFleeing: string; // Nơi ở trước khi trốn
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_APP_LOGO = '/logo.png';

export type LogoSizeStep = 40 | 48 | 56 | 64 | 80 | 96 | 112 | 128;

export const LOGO_SIZE_STEPS: LogoSizeStep[] = [40, 48, 56, 64, 80, 96, 112, 128];

export function normalizeLogoSize(value?: number): LogoSizeStep {
  if (typeof value !== 'number' || Number.isNaN(value)) return 64;
  let closest: LogoSizeStep = 64;
  let minDiff = Infinity;
  for (const step of LOGO_SIZE_STEPS) {
    const diff = Math.abs(step - value);
    if (diff < minDiff) {
      minDiff = diff;
      closest = step;
    }
  }
  return closest;
}

export const LOGO_BOX_CLASSES: Record<LogoSizeStep, string> = {
  40: 'h-10 w-10',
  48: 'h-12 w-12',
  56: 'h-14 w-14',
  64: 'h-16 w-16',
  80: 'h-20 w-20',
  96: 'h-24 w-24',
  112: 'h-28 w-28',
  128: 'h-32 w-32',
};

export const LOGO_ICON_CLASSES: Record<LogoSizeStep, string> = {
  40: 'h-5 w-5',
  48: 'h-6 w-6',
  56: 'h-7 w-7',
  64: 'h-8 w-8',
  80: 'h-10 w-10',
  96: 'h-12 w-12',
  112: 'h-14 w-14',
  128: 'h-16 w-16',
};

export const SIDEBAR_LOGO_CLASSES: Record<LogoSizeStep, string> = {
  40: 'h-7 w-7',
  48: 'h-8 w-8',
  56: 'h-9 w-9',
  64: 'h-9 w-9',
  80: 'h-10 w-10',
  96: 'h-11 w-11',
  112: 'h-12 w-12',
  128: 'h-12 w-12',
};

export const PRINT_LOGO_CLASSES: Record<LogoSizeStep, string> = {
  40: 'h-8 w-8',
  48: 'h-9 w-9',
  56: 'h-10 w-10',
  64: 'h-11 w-11',
  80: 'h-14 w-14',
  96: 'h-16 w-16',
  112: 'h-[72px] w-[72px]',
  128: 'h-20 w-20',
};

export const MAX_GALLERY_PHOTOS = 10;

export function getSubjectPhotos(
  subject: Pick<Subject, 'housePhotoDataUrl' | 'housePhotos' | 'vehiclePhotoDataUrl' | 'vehiclePhotos'>,
  kind: 'house' | 'vehicle'
): string[] {
  const list = kind === 'house' ? subject.housePhotos : subject.vehiclePhotos;
  const legacy = kind === 'house' ? subject.housePhotoDataUrl : subject.vehiclePhotoDataUrl;
  if (Array.isArray(list) && list.length > 0) {
    return list.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, MAX_GALLERY_PHOTOS);
  }
  return typeof legacy === 'string' && legacy.length > 0 ? [legacy] : [];
}

export type TextCaseMode = 'default' | 'uppercase' | 'lowercase' | 'capitalize';

export type TextSizePreset = 'sm' | 'md' | 'lg' | 'xl';

export type FontFamilyChoice =
  | 'display'
  | 'sans'
  | 'vietnam'
  | 'serif'
  | 'times'
  | 'mono';

export interface TextAppearanceStyle {
  textCase: TextCaseMode;
  fontFamily: FontFamilyChoice;
  fontSize?: TextSizePreset;
  color: string;
}

export const DEFAULT_TEXT_APPEARANCE: TextAppearanceStyle = {
  textCase: 'default',
  fontFamily: 'display',
  fontSize: 'md',
  color: '',
};

export const TEXT_CASE_CLASSES: Record<TextCaseMode, string> = {
  default: '',
  uppercase: 'uppercase',
  lowercase: 'lowercase',
  capitalize: 'capitalize',
};

export const FONT_FAMILY_CLASSES: Record<FontFamilyChoice, string> = {
  display: 'font-display',
  sans: 'font-sans',
  vietnam: 'font-vietnam',
  serif: 'font-serif',
  times: 'font-times',
  mono: 'font-mono',
};

export const TEXT_SIZE_OPTIONS: { value: TextSizePreset; label: string }[] = [
  { value: 'sm', label: 'Nhỏ' },
  { value: 'md', label: 'Vừa (Mặc định)' },
  { value: 'lg', label: 'Lớn' },
  { value: 'xl', label: 'Rất lớn' },
];

export const TEXT_CASE_OPTIONS: { value: TextCaseMode; label: string }[] = [
  { value: 'default', label: 'Mặc định' },
  { value: 'uppercase', label: 'CHỮ HOA' },
  { value: 'lowercase', label: 'chữ thường' },
  { value: 'capitalize', label: 'Viết Hoa Đầu Từ' },
];

export const FONT_FAMILY_OPTIONS: { value: FontFamilyChoice; label: string }[] = [
  { value: 'display', label: 'Plus Jakarta Sans (Hiện đại)' },
  { value: 'sans', label: 'Public Sans (Tiêu chuẩn)' },
  { value: 'vietnam', label: 'Be Vietnam Pro (Thuần Việt)' },
  { value: 'serif', label: 'Merriweather (Trang trọng)' },
  { value: 'times', label: 'Times New Roman (Hành chính)' },
  { value: 'mono', label: 'JetBrains Mono (Kỹ thuật)' },
];

export const TEXT_COLOR_PRESETS: { color: string; label: string }[] = [
  { color: '', label: 'Mặc định' },
  { color: '#0f172a', label: 'Đen than' },
  { color: '#1e3a8a', label: 'Xanh Công an' },
  { color: '#1d4ed8', label: 'Xanh dương' },
  { color: '#b91c1c', label: 'Đỏ cờ' },
  { color: '#b45309', label: 'Vàng đồng' },
  { color: '#047857', label: 'Xanh lục' },
  { color: '#fde68a', label: 'Vàng nhạt' },
  { color: '#ffffff', label: 'Trắng' },
];

export function normalizeTextSizePreset(size?: string): TextSizePreset {
  if (size === 'sm' || size === 'md' || size === 'lg' || size === 'xl') {
    return size;
  }
  return 'md';
}

const UNIT_SIZE_CLASSES: Record<'auth' | 'sidebar' | 'preview' | 'print', Record<TextSizePreset, string>> = {
  auth: { sm: 'text-base', md: 'text-lg', lg: 'text-xl', xl: 'text-2xl' },
  sidebar: { sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' },
  preview: { sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' },
  print: { sm: 'text-[11px]', md: 'text-xs', lg: 'text-sm', xl: 'text-base' },
};

const WARD_SIZE_CLASSES: Record<'auth' | 'topbar' | 'preview' | 'print', Record<TextSizePreset, string>> = {
  auth: { sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' },
  topbar: { sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' },
  preview: { sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' },
  print: { sm: 'text-[10.5px]', md: 'text-xs', lg: 'text-[13px]', xl: 'text-sm' },
};

const AUTHOR_SIZE_CLASSES: Record<'auth' | 'footer' | 'preview', Record<TextSizePreset, string>> = {
  auth: { sm: 'text-[11px]', md: 'text-xs', lg: 'text-sm', xl: 'text-base' },
  footer: { sm: 'text-[11px]', md: 'text-xs', lg: 'text-sm', xl: 'text-base' },
  preview: { sm: 'text-[11px]', md: 'text-xs', lg: 'text-sm', xl: 'text-base' },
};

export function getUnitFontSizeClass(
  style?: Partial<TextAppearanceStyle>,
  context: 'auth' | 'sidebar' | 'preview' | 'print' = 'auth'
): string {
  return UNIT_SIZE_CLASSES[context][normalizeTextSizePreset(style?.fontSize)];
}

export function getWardFontSizeClass(
  style?: Partial<TextAppearanceStyle>,
  context: 'auth' | 'topbar' | 'preview' | 'print' = 'auth'
): string {
  return WARD_SIZE_CLASSES[context][normalizeTextSizePreset(style?.fontSize)];
}

export function getAuthorFontSizeClass(
  style?: Partial<TextAppearanceStyle>,
  context: 'auth' | 'footer' | 'preview' = 'footer'
): string {
  return AUTHOR_SIZE_CLASSES[context][normalizeTextSizePreset(style?.fontSize)];
}

export function getPrintHeaderFontSizePx(
  style: Partial<TextAppearanceStyle> | undefined,
  kind: 'unit' | 'ward'
): number {
  const size = normalizeTextSizePreset(style?.fontSize);
  if (kind === 'unit') {
    return size === 'sm' ? 11 : size === 'lg' ? 14 : size === 'xl' ? 16 : 12;
  }
  return size === 'sm' ? 10 : size === 'lg' ? 13 : size === 'xl' ? 15 : 11.5;
}

export function getTextAppearanceClass(style?: Partial<TextAppearanceStyle>): string {
  const caseClass = TEXT_CASE_CLASSES[style?.textCase || 'default'] || '';
  const fontClass = FONT_FAMILY_CLASSES[style?.fontFamily || 'display'] || '';
  return `${caseClass} ${fontClass}`.trim();
}

export type UiColorTheme =
  | 'navy'
  | 'sky'
  | 'cyan'
  | 'teal'
  | 'emerald'
  | 'forest'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'crimson'
  | 'scarlet'
  | 'orange'
  | 'amber'
  | 'slate'
  | 'custom';

export interface UiColorThemePreset {
  id: Exclude<UiColorTheme, 'custom'>;
  name: string;
  description: string;
  primaryHex: string;
  accentHex: string;
  softHex: string;
}

export const UI_COLOR_THEMES: UiColorThemePreset[] = [
  {
    id: 'navy',
    name: 'Xanh Công an (Mặc định)',
    description: 'Trang nghiêm, chuẩn mực hành chính',
    primaryHex: '#1e3a8a',
    accentHex: '#2563eb',
    softHex: '#eff6ff',
  },
  {
    id: 'sky',
    name: 'Xanh Thiên Thanh',
    description: 'Thoáng nhẹ, sáng sủa, dễ nhìn',
    primaryHex: '#0369a1',
    accentHex: '#0284c7',
    softHex: '#f0f9ff',
  },
  {
    id: 'cyan',
    name: 'Xanh Băng Giá',
    description: 'Công nghệ số, sắc nét hiện đại',
    primaryHex: '#155e75',
    accentHex: '#0891b2',
    softHex: '#ecfeff',
  },
  {
    id: 'teal',
    name: 'Xanh Lam Ngọc',
    description: 'Thanh lịch, kỹ thuật số hiện đại',
    primaryHex: '#115e59',
    accentHex: '#0d9488',
    softHex: '#f0fdfa',
  },
  {
    id: 'emerald',
    name: 'Ngọc Lục Bảo',
    description: 'Dịu mắt, cân bằng khi làm việc lâu',
    primaryHex: '#065f46',
    accentHex: '#059669',
    softHex: '#ecfdf5',
  },
  {
    id: 'forest',
    name: 'Xanh Rừng Tràm',
    description: 'Tự nhiên, vững chãi, dễ tập trung',
    primaryHex: '#166534',
    accentHex: '#16a34a',
    softHex: '#f0fdf4',
  },
  {
    id: 'indigo',
    name: 'Chàm Hiện đại',
    description: 'Sắc nét, hiện đại, tương phản cao',
    primaryHex: '#3730a3',
    accentHex: '#4f46e5',
    softHex: '#eef2ff',
  },
  {
    id: 'violet',
    name: 'Tím Thạch Anh',
    description: 'Tinh tế, sang trọng, nổi bật',
    primaryHex: '#5b21b6',
    accentHex: '#7c3aed',
    softHex: '#f5f3ff',
  },
  {
    id: 'fuchsia',
    name: 'Tím Hồng Hiện Đại',
    description: 'Tươi mới, trẻ trung, giàu điểm nhấn',
    primaryHex: '#86198f',
    accentHex: '#c026d3',
    softHex: '#fdf4ff',
  },
  {
    id: 'crimson',
    name: 'Đỏ Đô Truyền Thống',
    description: 'Nổi bật, trang trọng và quyết đoán',
    primaryHex: '#881337',
    accentHex: '#be123c',
    softHex: '#fff1f2',
  },
  {
    id: 'scarlet',
    name: 'Đỏ Son Năng Động',
    description: 'Mạnh mẽ, trực diện, rõ ràng',
    primaryHex: '#991b1b',
    accentHex: '#dc2626',
    softHex: '#fef2f2',
  },
  {
    id: 'orange',
    name: 'Cam San Hô',
    description: 'Năng lượng tích cực, thân thiện',
    primaryHex: '#9a3412',
    accentHex: '#ea580c',
    softHex: '#fff7ed',
  },
  {
    id: 'amber',
    name: 'Hổ Phách Ấm Áp',
    description: 'Ấm áp, dễ đọc, nổi bật điểm nhấn',
    primaryHex: '#92400e',
    accentHex: '#d97706',
    softHex: '#fffbeb',
  },
  {
    id: 'slate',
    name: 'Xám Đá Tối Giản',
    description: 'Trung tính, chuyên nghiệp, tinh gọn',
    primaryHex: '#1e293b',
    accentHex: '#475569',
    softHex: '#f8fafc',
  },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;
  const num = parseInt(expanded, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixRgb(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  weightB: number
): string {
  const r = Math.round(a.r * (1 - weightB) + b.r * weightB);
  const g = Math.round(a.g * (1 - weightB) + b.g * weightB);
  const bl = Math.round(a.b * (1 - weightB) + b.b * weightB);
  return `#${[r, g, bl].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

export function buildCustomBlueScaleVars(hexColor: string): Record<string, string> {
  const base = hexToRgb(hexColor) || { r: 30, g: 58, b: 138 };
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 10, g: 14, b: 24 };
  return {
    '--color-blue-50': mixRgb(base, white, 0.93),
    '--color-blue-100': mixRgb(base, white, 0.85),
    '--color-blue-200': mixRgb(base, white, 0.72),
    '--color-blue-300': mixRgb(base, white, 0.56),
    '--color-blue-400': mixRgb(base, white, 0.34),
    '--color-blue-500': mixRgb(base, white, 0.14),
    '--color-blue-600': mixRgb(base, black, 0.02),
    '--color-blue-700': mixRgb(base, black, 0.16),
    '--color-blue-800': mixRgb(base, black, 0.28),
    '--color-blue-900': mixRgb(base, black, 0.38),
    '--color-blue-950': mixRgb(base, black, 0.62),
  };
}

export function normalizeTransparencyPercent(value?: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export const AUTO_LOGOUT_MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40] as const;
export type AutoLogoutMinutes = (typeof AUTO_LOGOUT_MINUTE_OPTIONS)[number];

export function normalizeAutoLogoutMinutes(value?: number): AutoLogoutMinutes {
  if (typeof value !== 'number' || Number.isNaN(value)) return 15;
  if ((AUTO_LOGOUT_MINUTE_OPTIONS as readonly number[]).includes(value)) {
    return value as AutoLogoutMinutes;
  }
  return 15;
}

export function normalizeLoginBackgroundOverlay(value?: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 45;
  return Math.max(0, Math.min(85, Math.round(value)));
}

export interface AppSettings {
  unitName: string;
  wardName: string;
  unitStyle: TextAppearanceStyle;
  wardStyle: TextAppearanceStyle;
  logoDataUrl?: string;
  logoSize: LogoSizeStep;
  loginBackgroundDataUrl?: string;
  loginBackgroundOverlay?: number;
  authorName: string;
  authorUnitOrRole: string;
  authorContact: string;
  authorNote: string;
  authorStyle: TextAppearanceStyle;
  showAuthorFooter: boolean;
  theme: 'light' | 'dark';
  uiColorTheme?: UiColorTheme;
  uiCustomColor?: string;
  transparencyPercent?: number;
  authEnabled: boolean;
  lockSessionOnClose?: boolean;
  autoLogoutMinutes?: number;
  pinEnabled: boolean;
  pinHash: string;
  sampleDataSeeded: boolean;
  wantedSeeded?: boolean;
  subjectGroupOptions: string[];
  subjectTypeOptions: string[];
  managementCategories: ManagementCategoryOption[];
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  subjects: Subject[];
  wanted_persons?: WantedPerson[];
  wantedPersons?: WantedPerson[];
  officers: Officer[];
  sectors: Sector[];
  logs: ActivityLog[];
  users?: UserAccount[];
  passwordRequests?: PasswordChangeRequest[];
  settings: Partial<AppSettings>;
}

export const MARITAL_STATUS_OPTIONS: Exclude<MaritalStatus, ''>[] = [
  'Chưa kết hôn',
  'Đã kết hôn',
  'Ly hôn',
  'Góa',
];

export const DEFAULT_SUBJECT_GROUP_OPTIONS: string[] = [
  'Hình sự',
  'Ma túy',
  'Tệ nạn xã hội',
  'Kinh tế - Tham nhũng',
  'Môi trường',
  'An ninh - Chính trị',
  'Quản lý hành chính',
  'Khác',
];

export const DEFAULT_SUBJECT_TYPE_OPTIONS: string[] = [
  'Loại I - Trọng điểm',
  'Loại II - Quản lý nghiệp vụ',
  'Loại III - Giáo dục tại cộng đồng',
  'Án treo / Cải tạo không giam giữ',
  'Quản lý sau cai nghiện',
  'Đặc xá / Tha tù trước thời hạn',
  'Khác',
];

export const DEFAULT_MEMBER_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewSubjects: true,
  editSubjects: true,
  deleteSubjects: false,
  viewWanted: true,
  manageWanted: true,
  manageSectors: false,
  manageLogs: true,
  viewLegalLibrary: true,
  manageLegalLibrary: true,
  exportReports: true,
  manageSettings: false,
};

export const FULL_ADMIN_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewSubjects: true,
  editSubjects: true,
  deleteSubjects: true,
  viewWanted: true,
  manageWanted: true,
  manageSectors: true,
  manageLogs: true,
  viewLegalLibrary: true,
  manageLegalLibrary: true,
  exportReports: true,
  manageSettings: true,
};

export const PERMISSION_LABELS: Record<keyof UserPermissions, string> = {
  viewDashboard: 'Xem Tổng quan địa bàn',
  viewSubjects: 'Xem Hồ sơ đối tượng',
  editSubjects: 'Thêm, sửa hồ sơ & nhập Excel',
  deleteSubjects: 'Xóa hồ sơ đối tượng',
  viewWanted: 'Xem Đối tượng truy nã',
  manageWanted: 'Thêm, sửa, xóa Đối tượng truy nã',
  manageSectors: 'Phân công Cán bộ & Khu phố',
  manageLogs: 'Xem & ghi Nhật ký diễn biến',
  viewLegalLibrary: 'Xem & tra cứu Thư viện pháp luật',
  manageLegalLibrary: 'Nhập, xóa & ghi chú Thư viện pháp luật',
  exportReports: 'Thống kê, in ấn & xuất Excel/CSV',
  manageSettings: 'Cấu hình logo, sao lưu & hệ thống',
};

export const DEFAULT_MANAGEMENT_CATEGORIES: ManagementCategoryOption[] = [
  { key: 'TIEN_AN', label: 'Có tiền án' },
  { key: 'TIEN_SU', label: 'Có tiền sự' },
  { key: 'CHAP_HANH_AN', label: 'Chấp hành án tại cộng đồng' },
  { key: 'SAU_CAI', label: 'Quản lý sau cai nghiện' },
  { key: 'THEO_DOI_DAC_BIET', label: 'Theo dõi đặc biệt' },
  { key: 'KHAC', label: 'Diện quản lý khác' },
];

export const CATEGORY_LABELS: Record<string, string> = {
  TIEN_AN: 'Có tiền án',
  TIEN_SU: 'Có tiền sự',
  CHAP_HANH_AN: 'Chấp hành án tại cộng đồng',
  SAU_CAI: 'Quản lý sau cai nghiện',
  THEO_DOI_DAC_BIET: 'Theo dõi đặc biệt',
  KHAC: 'Diện quản lý khác',
};

export function normalizeManagementCategoryOptions(
  raw?: unknown
): ManagementCategoryOption[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_MANAGEMENT_CATEGORIES.map((item) => ({ ...item }));
  }
  const seenKeys = new Set<string>();
  const seenLabels = new Set<string>();
  const result: ManagementCategoryOption[] = [];

  for (const entry of raw) {
    let key = '';
    let label = '';
    if (typeof entry === 'string') {
      label = entry.trim();
      key = label;
    } else if (entry && typeof entry === 'object') {
      const obj = entry as { key?: unknown; label?: unknown };
      key = typeof obj.key === 'string' ? obj.key.trim() : '';
      label = typeof obj.label === 'string' ? obj.label.trim() : '';
    }
    if (!label && !key) continue;
    if (!label) label = CATEGORY_LABELS[key] || key;
    if (!key) key = createManagementCategoryKey(label, result);
    const labelNorm = label.toLowerCase();
    if (seenKeys.has(key) || seenLabels.has(labelNorm)) continue;
    seenKeys.add(key);
    seenLabels.add(labelNorm);
    result.push({ key, label });
  }
  return result;
}

export function createManagementCategoryKey(
  label: string,
  existing: ManagementCategoryOption[]
): string {
  const base = label
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const candidateBase = base && base !== 'ALL' ? base : 'DIEN_QUAN_LY';
  const existingKeys = new Set(existing.map((c) => c.key));
  if (!existingKeys.has(candidateBase)) {
    return candidateBase;
  }
  let suffix = 2;
  while (existingKeys.has(`${candidateBase}_${suffix}`)) {
    suffix += 1;
  }
  return `${candidateBase}_${suffix}`;
}

export function resolveManagementCategoryLabel(
  categoryKey: string,
  options?: ManagementCategoryOption[],
  customCategory?: string,
  includeKhacPrefix = true
): string {
  const trimmedCustom = customCategory?.trim();
  const matched = options?.find((item) => item.key === categoryKey);
  const baseLabel = matched?.label || CATEGORY_LABELS[categoryKey] || categoryKey || 'Chưa phân loại';
  if (categoryKey === 'KHAC' && trimmedCustom) {
    return includeKhacPrefix ? `${baseLabel}: ${trimmedCustom}` : trimmedCustom;
  }
  return baseLabel;
}

export const PRESENCE_LABELS: Record<PresenceStatus, string> = {
  CO_MAT: 'Có mặt',
  VANG_MAT: 'Vắng mặt',
};

export const RESIDENCE_LABELS: Record<ResidenceStatus, string> = {
  THUONG_TRU: 'Thường trú',
  TAM_TRU: 'Tạm trú',
  TAM_VANG: 'Tạm vắng',
  VANG_MAT_KHONG_RO: 'Vắng mặt không rõ lý do',
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  THAP: 'Thấp',
  TRUNG_BINH: 'Trung bình',
  CAO: 'Cao (Trọng điểm)',
};

export const SECTOR_STATUS_LABELS: Record<SectorSecurityStatus, string> = {
  ON_DINH: 'Ổn định',
  LUU_Y: 'Cần lưu ý',
  TRONG_DIEM: 'Địa bàn trọng điểm',
};

export const LOG_TYPE_LABELS: Record<LogType, string> = {
  KIEM_DANH: 'Kiểm danh / Kiểm diện',
  CU_TRU: 'Biến động cư trú',
  DIEN_BIEN: 'Diễn biến ANTT',
  TIEP_XUC: 'Tiếp xúc / Giáo dục',
};
