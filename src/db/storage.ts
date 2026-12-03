import {
  DEFAULT_SETTINGS,
  SEED_LOGS,
  SEED_OFFICERS,
  SEED_SECTORS,
  SEED_SUBJECTS,
  SEED_WANTED_PERSONS,
} from '../data/seedData';
import {
  ActivityLog,
  AppSettings,
  BackupPayload,
  CriminalRecordItem,
  DEFAULT_MANAGEMENT_CATEGORIES,
  DEFAULT_MEMBER_PERMISSIONS,
  DEFAULT_SUBJECT_GROUP_OPTIONS,
  DEFAULT_SUBJECT_TYPE_OPTIONS,
  DEFAULT_TEXT_APPEARANCE,
  FONT_FAMILY_CLASSES,
  FULL_ADMIN_PERMISSIONS,
  FontFamilyChoice,
  LOG_TYPE_LABELS,
  MAX_GALLERY_PHOTOS,
  ManagementCategoryOption,
  MaritalStatus,
  Officer,
  PRESENCE_LABELS,
  PasswordChangeRequest,
  RESIDENCE_LABELS,
  RISK_LABELS,
  Sector,
  Subject,
  TEXT_CASE_CLASSES,
  TextAppearanceStyle,
  TextCaseMode,
  UI_COLOR_THEMES,
  UiColorTheme,
  UserAccount,
  WantedPerson,
  normalizeAutoLogoutMinutes,
  normalizeLoginBackgroundOverlay,
  normalizeLogoSize,
  normalizeManagementCategoryOptions,
  normalizeTransparencyPercent,
  resolveManagementCategoryLabel,
} from '../types';

const DB_NAME = 'ward_police_offline_db';
const DB_VERSION = 4;
const FALLBACK_KEY = 'ward_police_offline_fallback_v2';
const UI_APPEARANCE_PREFS_KEY = 'ui_appearance_prefs_v1';

export interface UiAppearancePrefs {
  theme: 'light' | 'dark';
  uiColorTheme: UiColorTheme;
  uiCustomColor: string;
  transparencyPercent: number;
}

export function readUiAppearancePrefs(): Partial<UiAppearancePrefs> | null {
  try {
    const raw = localStorage.getItem(UI_APPEARANCE_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UiAppearancePrefs>;
    if (!parsed || typeof parsed !== 'object') return null;
    const out: Partial<UiAppearancePrefs> = {};
    if (parsed.theme === 'light' || parsed.theme === 'dark') {
      out.theme = parsed.theme;
    }
    if (
      parsed.uiColorTheme &&
      (parsed.uiColorTheme === 'custom' ||
        UI_COLOR_THEMES.some((preset) => preset.id === parsed.uiColorTheme))
    ) {
      out.uiColorTheme = parsed.uiColorTheme;
    }
    if (typeof parsed.uiCustomColor === 'string' && parsed.uiCustomColor.trim()) {
      out.uiCustomColor = parsed.uiCustomColor.trim();
    }
    if (typeof parsed.transparencyPercent === 'number' && !Number.isNaN(parsed.transparencyPercent)) {
      out.transparencyPercent = normalizeTransparencyPercent(parsed.transparencyPercent);
    }
    return out;
  } catch {
    return null;
  }
}

export function writeUiAppearancePrefs(prefs: UiAppearancePrefs): void {
  try {
    localStorage.setItem(
      UI_APPEARANCE_PREFS_KEY,
      JSON.stringify({
        theme: prefs.theme,
        uiColorTheme: prefs.uiColorTheme,
        uiCustomColor: prefs.uiCustomColor,
        transparencyPercent: normalizeTransparencyPercent(prefs.transparencyPercent),
      })
    );
  } catch {
    // Ignore storage error
  }
}

const STORES = [
  'subjects',
  'wanted_persons',
  'officers',
  'sectors',
  'logs',
  'settings',
  'users',
  'passwordRequests',
] as const;
type StoreName = (typeof STORES)[number];

let dbInstance: IDBDatabase | null = null;
let useFallbackOnly = false;

function openIDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      useFallbackOnly = true;
      reject(new Error('IndexedDB không khả dụng'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => {
      dbInstance = req.result;
      resolve(dbInstance);
    };
    req.onerror = () => {
      useFallbackOnly = true;
      reject(req.error || new Error('Không thể mở IndexedDB'));
    };
  });
}

export interface StoredState {
  subjects: Subject[];
  wantedPersons: WantedPerson[];
  officers: Officer[];
  sectors: Sector[];
  logs: ActivityLog[];
  users: UserAccount[];
  passwordRequests: PasswordChangeRequest[];
  settings: AppSettings;
}

function readFallback(): StoredState | null {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredState;
  } catch {
    return null;
  }
}

function writeFallback(state: StoredState): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putItemToStore<T>(storeName: StoreName, item: T): Promise<void> {
  if (useFallbackOnly) return;
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItemFromStore(storeName: StoreName, id: string): Promise<void> {
  if (useFallbackOnly) return;
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function replaceStoreData<T>(storeName: StoreName, items: T[]): Promise<void> {
  if (useFallbackOnly) return;
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatRecordsSummary(records: CriminalRecordItem[]): string {
  if (!records || records.length === 0) return '';
  return records
    .map(
      (r) =>
        `- ${r.year} (${r.type === 'TIEN_AN' ? 'Tiền án' : 'Tiền sự'}): ${r.offense} — ${r.sentenceOrPenalty}${
          r.authority ? ` (${r.authority})` : ''
        }${r.status ? ` [${r.status}]` : ''}`
    )
    .join('\n');
}

export function extractBirthYear(birthDate: string, fallbackYear?: number): number {
  const match = String(birthDate || '').match(/(\d{4})/);
  if (match) {
    const parsed = Number(match[1]);
    if (parsed >= 1900 && parsed <= 2026) return parsed;
  }
  return fallbackYear || 1990;
}

export function normalizeSubjects(subjects: Partial<Subject>[]): Subject[] {
  return subjects.map((raw, idx) => {
    const records = Array.isArray(raw.records) ? raw.records : [];
    const gender: Subject['gender'] =
      raw.gender === 'Nữ' || raw.gender === 'Khác' ? raw.gender : 'Nam';
    const validMarital: MaritalStatus =
      raw.maritalStatus === 'Chưa kết hôn' ||
      raw.maritalStatus === 'Đã kết hôn' ||
      raw.maritalStatus === 'Ly hôn' ||
      raw.maritalStatus === 'Góa'
        ? raw.maritalStatus
        : '';

    const birthDate =
      typeof raw.birthDate === 'string'
        ? raw.birthDate
        : raw.birthYear
          ? String(raw.birthYear)
          : '';
    const birthYear = extractBirthYear(birthDate, raw.birthYear);
    const currentAddress = raw.currentAddress ?? '';
    const permanentAddress = raw.permanentAddress ?? currentAddress;

    return {
      id: raw.id || `sub-migrated-${Date.now()}-${idx}`,
      photoDataUrl: raw.photoDataUrl,
      fullName: raw.fullName ?? '',
      otherName: raw.otherName ?? '',
      birthDate,
      birthYear,
      gender,
      ethnicity: raw.ethnicity ?? '',
      nationality: raw.nationality ?? '',
      religion: raw.religion ?? '',
      hometown: raw.hometown ?? '',
      permanentAddress,
      currentAddress,
      cccd: raw.cccd ?? '',
      passportNumber: raw.passportNumber ?? '',
      maritalStatus: validMarital,
      educationLevel: raw.educationLevel ?? '',
      occupation: raw.occupation ?? '',
      phone: raw.phone ?? '',

      subjectGroup: raw.subjectGroup ?? '',
      catalogCode: raw.catalogCode ?? '',
      systemCode: raw.systemCode ?? '',
      subjectClassification: raw.subjectClassification ?? '',
      fileCode: raw.fileCode ?? '',
      criminalHistoryText:
        raw.criminalHistoryText !== undefined
          ? raw.criminalHistoryText
          : formatRecordsSummary(records),
      characteristicsAndRelations: raw.characteristicsAndRelations ?? '',
      activityAndClassification: raw.activityAndClassification ?? '',
      otherChanges: raw.otherChanges ?? '',
      fatherName: raw.fatherName ?? '',
      motherName: raw.motherName ?? '',
      spouseName: raw.spouseName ?? '',
      otherRelatives:
        raw.otherRelatives !== undefined
          ? raw.otherRelatives
          : raw.spouseName && raw.spouseName !== 'Chưa kết hôn'
            ? `Vợ/chồng: ${raw.spouseName}`
            : '',
      notes: raw.notes ?? '',

      housePhotoDataUrl: (() => {
        const list = Array.isArray(raw.housePhotos)
          ? raw.housePhotos.filter((x): x is string => typeof x === 'string' && x.length > 0)
          : [];
        return list[0] ?? raw.housePhotoDataUrl;
      })(),
      housePhotos: (() => {
        const list = Array.isArray(raw.housePhotos)
          ? raw.housePhotos
              .filter((x): x is string => typeof x === 'string' && x.length > 0)
              .slice(0, MAX_GALLERY_PHOTOS)
          : [];
        if (list.length > 0) return list;
        return typeof raw.housePhotoDataUrl === 'string' && raw.housePhotoDataUrl.length > 0
          ? [raw.housePhotoDataUrl]
          : [];
      })(),
      vehicleInfo: raw.vehicleInfo ?? '',
      vehiclePhotoDataUrl: (() => {
        const list = Array.isArray(raw.vehiclePhotos)
          ? raw.vehiclePhotos.filter((x): x is string => typeof x === 'string' && x.length > 0)
          : [];
        return list[0] ?? raw.vehiclePhotoDataUrl;
      })(),
      vehiclePhotos: (() => {
        const list = Array.isArray(raw.vehiclePhotos)
          ? raw.vehiclePhotos
              .filter((x): x is string => typeof x === 'string' && x.length > 0)
              .slice(0, MAX_GALLERY_PHOTOS)
          : [];
        if (list.length > 0) return list;
        return typeof raw.vehiclePhotoDataUrl === 'string' && raw.vehiclePhotoDataUrl.length > 0
          ? [raw.vehiclePhotoDataUrl]
          : [];
      })(),
      latitude:
        typeof raw.latitude === 'number' && Number.isFinite(raw.latitude)
          ? raw.latitude
          : undefined,
      longitude:
        typeof raw.longitude === 'number' && Number.isFinite(raw.longitude)
          ? raw.longitude
          : undefined,
      locationNote: raw.locationNote ?? '',
      locationUpdatedAt: raw.locationUpdatedAt,

      sectorId: raw.sectorId ?? '',
      officerId: raw.officerId ?? '',
      category: raw.category ?? 'THEO_DOI_DAC_BIET',
      customCategory: raw.customCategory,
      presenceStatus:
        raw.presenceStatus ??
        (raw.residenceStatus === 'VANG_MAT_KHONG_RO' || raw.residenceStatus === 'TAM_VANG'
          ? 'VANG_MAT'
          : 'CO_MAT'),
      residenceStatus: raw.residenceStatus ?? 'THUONG_TRU',
      riskLevel: raw.riskLevel ?? 'TRUNG_BINH',
      lastCheckDate: raw.lastCheckDate ?? '',
      nextCheckDate: raw.nextCheckDate ?? '',
      records,
      createdAt: raw.createdAt ?? new Date().toISOString(),
      updatedAt: raw.updatedAt ?? new Date().toISOString(),
    };
  });
}

export function normalizeTextAppearance(
  raw?: Partial<TextAppearanceStyle>,
  fallback: TextAppearanceStyle = DEFAULT_TEXT_APPEARANCE
): TextAppearanceStyle {
  const textCase: TextCaseMode =
    raw?.textCase && raw.textCase in TEXT_CASE_CLASSES
      ? raw.textCase
      : fallback.textCase;
  const fontFamily: FontFamilyChoice =
    raw?.fontFamily && raw.fontFamily in FONT_FAMILY_CLASSES
      ? raw.fontFamily
      : fallback.fontFamily;
  const fontSize =
    raw?.fontSize === 'sm' || raw?.fontSize === 'md' || raw?.fontSize === 'lg' || raw?.fontSize === 'xl'
      ? raw.fontSize
      : fallback.fontSize || 'md';
  const color = typeof raw?.color === 'string' ? raw.color.trim() : fallback.color;
  return { textCase, fontFamily, fontSize, color };
}

export function normalizeSettings(partial?: Partial<AppSettings>): AppSettings {
  const legacyWardPattern = /bình\s*an|an\s*bình/i;
  const legacyGenericUnitPattern = /^công\s*an\s*phường$/i;
  const rawUnitName =
    partial?.unitName &&
    (legacyWardPattern.test(partial.unitName) ||
      legacyGenericUnitPattern.test(partial.unitName.trim()))
      ? DEFAULT_SETTINGS.unitName
      : partial?.unitName;
  const rawWardName =
    partial?.wardName && legacyWardPattern.test(partial.wardName)
      ? DEFAULT_SETTINGS.wardName
      : partial?.wardName;
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    unitName: rawUnitName ?? DEFAULT_SETTINGS.unitName,
    wardName: rawWardName ?? DEFAULT_SETTINGS.wardName,
    unitStyle: normalizeTextAppearance(partial?.unitStyle, DEFAULT_SETTINGS.unitStyle),
    wardStyle: normalizeTextAppearance(partial?.wardStyle, DEFAULT_SETTINGS.wardStyle),
    logoSize: normalizeLogoSize(partial?.logoSize),
    loginBackgroundDataUrl:
      typeof partial?.loginBackgroundDataUrl === 'string' && partial.loginBackgroundDataUrl.trim()
        ? partial.loginBackgroundDataUrl
        : undefined,
    loginBackgroundOverlay: normalizeLoginBackgroundOverlay(partial?.loginBackgroundOverlay),
    authorName: partial?.authorName ?? DEFAULT_SETTINGS.authorName,
    authorUnitOrRole: partial?.authorUnitOrRole ?? DEFAULT_SETTINGS.authorUnitOrRole,
    authorContact: partial?.authorContact ?? DEFAULT_SETTINGS.authorContact,
    authorNote: partial?.authorNote ?? DEFAULT_SETTINGS.authorNote,
    authorStyle: normalizeTextAppearance(partial?.authorStyle, DEFAULT_SETTINGS.authorStyle),
    showAuthorFooter:
      typeof partial?.showAuthorFooter === 'boolean'
        ? partial.showAuthorFooter
        : DEFAULT_SETTINGS.showAuthorFooter,
    lockSessionOnClose:
      typeof partial?.lockSessionOnClose === 'boolean'
        ? partial.lockSessionOnClose
        : DEFAULT_SETTINGS.lockSessionOnClose,
    autoLogoutMinutes: normalizeAutoLogoutMinutes(partial?.autoLogoutMinutes),
    uiColorTheme:
      partial?.uiColorTheme &&
      (partial.uiColorTheme === 'custom' ||
        UI_COLOR_THEMES.some((preset) => preset.id === partial.uiColorTheme))
        ? partial.uiColorTheme
        : DEFAULT_SETTINGS.uiColorTheme,
    uiCustomColor:
      typeof partial?.uiCustomColor === 'string' && partial.uiCustomColor.trim()
        ? partial.uiCustomColor.trim()
        : DEFAULT_SETTINGS.uiCustomColor,
    transparencyPercent:
      typeof partial?.transparencyPercent === 'number' && !Number.isNaN(partial.transparencyPercent)
        ? normalizeTransparencyPercent(partial.transparencyPercent)
        : (readUiAppearancePrefs()?.transparencyPercent ?? DEFAULT_SETTINGS.transparencyPercent ?? 0),
    subjectGroupOptions:
      Array.isArray(partial?.subjectGroupOptions) && partial.subjectGroupOptions.length > 0
        ? partial.subjectGroupOptions
        : [...DEFAULT_SUBJECT_GROUP_OPTIONS],
    subjectTypeOptions:
      Array.isArray(partial?.subjectTypeOptions) && partial.subjectTypeOptions.length > 0
        ? partial.subjectTypeOptions
        : [...DEFAULT_SUBJECT_TYPE_OPTIONS],
    managementCategories:
      partial?.managementCategories !== undefined
        ? normalizeManagementCategoryOptions(partial.managementCategories)
        : DEFAULT_MANAGEMENT_CATEGORIES.map((item) => ({ ...item })),
  };
}

export function normalizeUsers(
  rawUsers: Partial<UserAccount>[],
  defaultAddress = ''
): UserAccount[] {
  if (!Array.isArray(rawUsers) || rawUsers.length === 0) {
    return [];
  }
  return rawUsers
    .filter((u) => Boolean(u && u.passwordHash && !u.needsPasswordSetup))
    .map((u, idx) => {
      const role = u.role === 'ADMIN' ? 'ADMIN' : 'MEMBER';
      const now = new Date().toISOString();
      return {
        id: u.id || `usr-migrated-${Date.now()}-${idx}`,
        username: (u.username || `user${idx + 1}`).trim().toLowerCase(),
        fullName: u.fullName || 'Cán bộ',
        gender: u.gender === 'Nữ' ? 'Nữ' : 'Nam',
        phone: u.phone ?? '',
        email: u.email ?? '',
        address: u.address ?? defaultAddress,
        rank: u.rank ?? '',
        role,
        officerId: u.officerId,
        passwordHash: u.passwordHash ?? '',
        salt: u.salt ?? '',
        active: u.active ?? true,
        needsPasswordSetup: false,
        recoveryCodeHash: u.recoveryCodeHash,
        recoveryCodeSalt: u.recoveryCodeSalt,
        permissions:
          role === 'ADMIN'
            ? { ...FULL_ADMIN_PERMISSIONS }
            : { ...DEFAULT_MEMBER_PERMISSIONS, ...(u.permissions || {}) },
        createdAt: u.createdAt || now,
        updatedAt: u.updatedAt || now,
      };
    });
}

export function normalizeWantedPersons(rawList: Partial<WantedPerson>[]): WantedPerson[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((raw, idx) => {
    const gender: WantedPerson['gender'] =
      raw.gender === 'Nữ' || raw.gender === 'Khác' ? raw.gender : 'Nam';
    const birthDate =
      typeof raw.birthDate === 'string'
        ? raw.birthDate
        : raw.birthYear
          ? String(raw.birthYear)
          : '';
    const birthYear = extractBirthYear(birthDate, raw.birthYear);
    const now = new Date().toISOString();
    return {
      id: raw.id || `wp-migrated-${Date.now()}-${idx}`,
      photoDataUrl: raw.photoDataUrl,
      fullName: raw.fullName ?? '',
      otherName: raw.otherName ?? '',
      birthDate,
      birthYear,
      gender,
      cccd: raw.cccd ?? '',
      permanentAddress: raw.permanentAddress ?? '',
      fatherName: raw.fatherName ?? '',
      motherName: raw.motherName ?? '',
      otherRelatives: raw.otherRelatives ?? '',
      charge: raw.charge ?? '',
      wantedLocation: raw.wantedLocation ?? '',
      lastResidenceBeforeFleeing: raw.lastResidenceBeforeFleeing ?? '',
      notes: raw.notes ?? '',
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now,
    };
  });
}

export function normalizeSectors(rawList: Partial<Sector>[]): Sector[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((raw, idx) => ({
    id: raw.id || `sec-migrated-${Date.now()}-${idx}`,
    code: raw.code ?? `TDP-${String(idx + 1).padStart(2, '0')}`,
    name: raw.name ?? `Tổ dân phố ${idx + 1}`,
    householdsCount: typeof raw.householdsCount === 'number' ? raw.householdsCount : 0,
    areaNote: raw.areaNote ?? '',
    representativeBoard: raw.representativeBoard ?? '',
    representativePhone: raw.representativePhone ?? '',
    officerId: raw.officerId ?? '',
    pctpOfficerName: raw.pctpOfficerName ?? '',
    pctpOfficerPhone: raw.pctpOfficerPhone ?? '',
    securityStatus:
      raw.securityStatus === 'TRONG_DIEM' || raw.securityStatus === 'LUU_Y'
        ? raw.securityStatus
        : 'ON_DINH',
  }));
}

export async function loadInitialDatabase(): Promise<StoredState> {
  try {
    await openIDB();
    const [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settingsRows] =
      await Promise.all([
        getAllFromStore<Subject>('subjects'),
        getAllFromStore<WantedPerson>('wanted_persons'),
        getAllFromStore<Officer>('officers'),
        getAllFromStore<Sector>('sectors'),
        getAllFromStore<ActivityLog>('logs'),
        getAllFromStore<UserAccount>('users'),
        getAllFromStore<PasswordChangeRequest>('passwordRequests'),
        getAllFromStore<AppSettings & { id: string }>('settings'),
      ]);

    const existingSettings = settingsRows.find((s) => s.id === 'app_settings');
    if (!existingSettings) {
      const savedAppearance = readUiAppearancePrefs();
      const initialSettings = savedAppearance
        ? normalizeSettings({ ...DEFAULT_SETTINGS, ...savedAppearance })
        : DEFAULT_SETTINGS;
      const initialState: StoredState = {
        subjects: SEED_SUBJECTS,
        wantedPersons: SEED_WANTED_PERSONS,
        officers: SEED_OFFICERS,
        sectors: SEED_SECTORS,
        logs: SEED_LOGS,
        users: [],
        passwordRequests: [],
        settings: initialSettings,
      };
      await replaceAllDatabase(initialState);
      return initialState;
    }

    const { id: _ignored, ...cleanSettings } = existingSettings;
    const normalizedSettings = normalizeSettings(cleanSettings);
    const normalizedUsers = normalizeUsers(users, normalizedSettings.unitName);

    let finalWanted = normalizeWantedPersons(wantedPersons);
    let shouldPersistWantedSeed = false;
    if (
      cleanSettings.wantedSeeded !== true &&
      finalWanted.length === 0 &&
      normalizedSettings.sampleDataSeeded
    ) {
      finalWanted = SEED_WANTED_PERSONS;
      normalizedSettings.wantedSeeded = true;
      shouldPersistWantedSeed = true;
    }

    const state: StoredState = {
      subjects: normalizeSubjects(subjects),
      wantedPersons: finalWanted,
      officers,
      sectors: normalizeSectors(sectors),
      logs,
      users: normalizedUsers,
      passwordRequests,
      settings: normalizedSettings,
    };
    const hadUnactivatedPlaceholder = users.some(
      (u) => Boolean(u.needsPasswordSetup) || !u.passwordHash
    );
    if (hadUnactivatedPlaceholder) {
      await replaceStoreData('users', normalizedUsers);
    }
    if (shouldPersistWantedSeed) {
      await replaceStoreData('wanted_persons', finalWanted);
      await persistSettings(normalizedSettings, state);
    }
    return state;
  } catch {
    useFallbackOnly = true;
    const fb = readFallback();
    if (fb) {
      const normalizedSettings = normalizeSettings(fb.settings);
      const normalizedUsers = normalizeUsers(fb.users || [], normalizedSettings.unitName);
      let finalWanted = normalizeWantedPersons(fb.wantedPersons || []);
      let changed = !fb.users || fb.users.length === 0;
      if (
        fb.settings?.wantedSeeded !== true &&
        finalWanted.length === 0 &&
        normalizedSettings.sampleDataSeeded
      ) {
        finalWanted = SEED_WANTED_PERSONS;
        normalizedSettings.wantedSeeded = true;
        changed = true;
      }
      const nextFb: StoredState = {
        ...fb,
        subjects: normalizeSubjects(fb.subjects || []),
        wantedPersons: finalWanted,
        sectors: normalizeSectors(fb.sectors || []),
        users: normalizedUsers,
        passwordRequests: fb.passwordRequests || [],
        settings: normalizedSettings,
      };
      if (changed) {
        writeFallback(nextFb);
      }
      return nextFb;
    }
    const savedAppearance = readUiAppearancePrefs();
    const initialSettings = savedAppearance
      ? normalizeSettings({ ...DEFAULT_SETTINGS, ...savedAppearance })
      : DEFAULT_SETTINGS;
    const initialState: StoredState = {
      subjects: SEED_SUBJECTS,
      wantedPersons: SEED_WANTED_PERSONS,
      officers: SEED_OFFICERS,
      sectors: SEED_SECTORS,
      logs: SEED_LOGS,
      users: [],
      passwordRequests: [],
      settings: initialSettings,
    };
    writeFallback(initialState);
    return initialState;
  }
}

export async function replaceAllDatabase(state: StoredState): Promise<void> {
  writeFallback(state);
  if (useFallbackOnly) return;
  let existingReportSettings: StoredReportSettingsRecord | null = null;
  try {
    existingReportSettings = await readReportSettingsRecord();
  } catch {
    existingReportSettings = null;
  }
  const settingsItems: Array<Record<string, unknown>> = [
    { id: 'app_settings', ...state.settings },
  ];
  if (existingReportSettings) {
    settingsItems.push(existingReportSettings as unknown as Record<string, unknown>);
  }
  await Promise.all([
    replaceStoreData('subjects', state.subjects),
    replaceStoreData('wanted_persons', state.wantedPersons),
    replaceStoreData('officers', state.officers),
    replaceStoreData('sectors', state.sectors),
    replaceStoreData('logs', state.logs),
    replaceStoreData('users', state.users),
    replaceStoreData('passwordRequests', state.passwordRequests),
    replaceStoreData('settings', settingsItems),
  ]);
}

export async function persistSubject(subject: Subject, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('subjects', subject);
}

export async function persistManySubjects(
  allSubjects: Subject[],
  snapshot: StoredState
): Promise<void> {
  writeFallback(snapshot);
  await replaceStoreData('subjects', allSubjects);
}

export async function removeSubject(id: string, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await deleteItemFromStore('subjects', id);
}

export async function persistWantedPerson(
  person: WantedPerson,
  snapshot: StoredState
): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('wanted_persons', person);
}

export async function removeWantedPerson(id: string, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await deleteItemFromStore('wanted_persons', id);
}

export async function persistOfficer(officer: Officer, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('officers', officer);
}

export async function removeOfficer(id: string, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await deleteItemFromStore('officers', id);
}

export async function persistSector(sector: Sector, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('sectors', sector);
}

export async function persistLog(log: ActivityLog, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('logs', log);
}

export async function removeLog(id: string, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await deleteItemFromStore('logs', id);
}

export async function persistUser(user: UserAccount, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('users', user);
}

export async function removeUser(id: string, snapshot: StoredState): Promise<void> {
  writeFallback(snapshot);
  await deleteItemFromStore('users', id);
}

export async function persistPasswordRequest(
  reqItem: PasswordChangeRequest,
  snapshot: StoredState
): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('passwordRequests', reqItem);
}

export async function persistSettings(
  settings: AppSettings,
  snapshot: StoredState
): Promise<void> {
  writeFallback(snapshot);
  await putItemToStore('settings', { id: 'app_settings', ...settings });
}

export interface StoredReportSettingsRecord<T = unknown> {
  id: 'report_settings';
  hasCustomSettings: boolean;
  settings: T;
  updatedAt: string;
}

export async function readReportSettingsRecord<T = unknown>(): Promise<
  StoredReportSettingsRecord<T> | null
> {
  if (useFallbackOnly) return null;
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const req = tx.objectStore('settings').get('report_settings');
    req.onsuccess = () => {
      const result = req.result as StoredReportSettingsRecord<T> | undefined;
      resolve(result && result.id === 'report_settings' ? result : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function writeReportSettingsRecord<T = unknown>(
  settings: T,
  hasCustomSettings: boolean
): Promise<void> {
  if (useFallbackOnly) return;
  const record: StoredReportSettingsRecord<T> = {
    id: 'report_settings',
    hasCustomSettings,
    settings,
    updatedAt: new Date().toISOString(),
  };
  await putItemToStore('settings', record);
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const material = `ward-auth:${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(material);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < material.length; i++) {
    hash = (hash << 5) - hash + material.charCodeAt(i);
    hash |= 0;
  }
  return `fb-${Math.abs(hash).toString(16)}`;
}

export async function hashPin(pin: string): Promise<string> {
  return hashPassword(pin.trim(), 'pin-static');
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildBackupJson(state: StoredState): string {
  const payload: BackupPayload = {
    version: 4,
    exportedAt: new Date().toISOString(),
    subjects: state.subjects,
    wanted_persons: state.wantedPersons,
    officers: state.officers,
    sectors: state.sectors,
    logs: state.logs,
    users: state.users,
    passwordRequests: state.passwordRequests,
    settings: {
      unitName: state.settings.unitName,
      wardName: state.settings.wardName,
      unitStyle: state.settings.unitStyle,
      wardStyle: state.settings.wardStyle,
      logoDataUrl: state.settings.logoDataUrl,
      logoSize: state.settings.logoSize,
      loginBackgroundDataUrl: state.settings.loginBackgroundDataUrl,
      loginBackgroundOverlay: normalizeLoginBackgroundOverlay(
        state.settings.loginBackgroundOverlay
      ),
      authorName: state.settings.authorName,
      authorUnitOrRole: state.settings.authorUnitOrRole,
      authorContact: state.settings.authorContact,
      authorNote: state.settings.authorNote,
      authorStyle: state.settings.authorStyle,
      showAuthorFooter: state.settings.showAuthorFooter,
      theme: state.settings.theme,
      uiColorTheme: state.settings.uiColorTheme,
      uiCustomColor: state.settings.uiCustomColor,
      transparencyPercent: normalizeTransparencyPercent(state.settings.transparencyPercent),
      authEnabled: state.settings.authEnabled,
      lockSessionOnClose: state.settings.lockSessionOnClose ?? true,
      wantedSeeded: state.settings.wantedSeeded,
      subjectGroupOptions: state.settings.subjectGroupOptions,
      subjectTypeOptions: state.settings.subjectTypeOptions,
      managementCategories: state.settings.managementCategories,
    },
  };
  return JSON.stringify(payload, null, 2);
}

function csvCell(value: string | number | undefined): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function buildSubjectsCsv(
  subjects: Subject[],
  sectors: Sector[],
  officers: Officer[],
  managementCategories?: ManagementCategoryOption[]
): string {
  const sectorMap = new Map(sectors.map((s) => [s.id, s.name]));
  const officerMap = new Map(officers.map((o) => [o.id, `${o.rank} ${o.fullName}`]));
  const headers = [
    'Hồ sơ số',
    'Họ và tên',
    'Tên gọi khác',
    'Ngày tháng năm sinh',
    'Giới tính',
    'Dân tộc',
    'Quốc tịch',
    'Tôn giáo',
    'Quê quán',
    'Nơi thường trú',
    'Nơi ở hiện tại',
    'Số CMND / CCCD',
    'Số hộ chiếu',
    'Trình trạng hôn nhân',
    'Trình độ học vấn',
    'Nghề nghiệp',
    'Số điện thoại',
    'ĐỐI TƯỢNG',
    'DANH MỤC',
    'HỆ',
    'LOẠI',
    'Tiền án tiền sự',
    'Đặc điểm, mối quan hệ cần chú ý',
    'Biểu hiện hoạt động và phân loại đối tượng',
    'Các thay đổi khác',
    'Tên cha',
    'Tên mẹ',
    'Thân nhân khác',
    'Phương tiện di chuyển',
    'Tọa độ định vị (Vĩ độ, Kinh độ)',
    'Mô tả vị trí sinh sống',
    'Ghi chú',
    'Tổ dân phố',
    'CSKV phụ trách',
    'Diện quản lý',
    'Hiện diện tại địa phương',
    'Tình trạng cư trú',
    'Mức độ nguy cơ',
    'Kiểm tra gần nhất',
    'Hẹn kiểm tra tiếp theo',
  ];
  const rows = subjects.map((s) => [
    s.fileCode,
    s.fullName,
    s.otherName || '',
    s.birthDate || String(s.birthYear || ''),
    s.gender,
    s.ethnicity || '',
    s.nationality || '',
    s.religion || '',
    s.hometown || '',
    s.permanentAddress || '',
    s.currentAddress || '',
    s.cccd ? `'${s.cccd}` : '',
    s.passportNumber || '',
    s.maritalStatus || '',
    s.educationLevel || '',
    s.occupation || '',
    s.phone || '',
    s.subjectGroup || '',
    s.catalogCode || '',
    s.systemCode || '',
    s.subjectClassification || '',
    s.criminalHistoryText || formatRecordsSummary(s.records),
    s.characteristicsAndRelations || '',
    s.activityAndClassification || '',
    s.otherChanges || '',
    s.fatherName || '',
    s.motherName || '',
    s.otherRelatives || s.spouseName || '',
    s.vehicleInfo || '',
    typeof s.latitude === 'number' && typeof s.longitude === 'number'
      ? `${s.latitude.toFixed(6)}, ${s.longitude.toFixed(6)}`
      : '',
    s.locationNote || '',
    s.notes || '',
    sectorMap.get(s.sectorId) || '',
    officerMap.get(s.officerId) || '',
    resolveManagementCategoryLabel(
      s.category,
      managementCategories,
      s.customCategory,
      true
    ),
    PRESENCE_LABELS[s.presenceStatus || 'CO_MAT'],
    RESIDENCE_LABELS[s.residenceStatus],
    RISK_LABELS[s.riskLevel],
    s.lastCheckDate || '',
    s.nextCheckDate || '',
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

export function buildLogsCsv(
  logs: ActivityLog[],
  subjects: Subject[],
  sectors: Sector[],
  officers: Officer[]
): string {
  const subjectMap = new Map(subjects.map((s) => [s.id, `${s.fullName} (${s.fileCode})`]));
  const sectorMap = new Map(sectors.map((s) => [s.id, s.name]));
  const officerMap = new Map(officers.map((o) => [o.id, `${o.rank} ${o.fullName}`]));
  const headers = [
    'Thời gian',
    'Phân loại',
    'Tiêu đề',
    'Đối tượng liên quan',
    'Tổ dân phố',
    'Cán bộ thực hiện',
    'Nội dung chi tiết',
  ];
  const rows = logs.map((l) => [
    l.dateTime.replace('T', ' '),
    LOG_TYPE_LABELS[l.type],
    l.title,
    l.subjectId ? subjectMap.get(l.subjectId) || '' : 'Chung địa bàn',
    sectorMap.get(l.sectorId) || '',
    officerMap.get(l.officerId) || '',
    l.detail,
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

export function buildWantedCsv(wantedList: WantedPerson[]): string {
  const headers = [
    'STT',
    'Họ và tên',
    'Tên gọi khác',
    'Ngày sinh',
    'Giới tính',
    'Số CMND/CCCD',
    'Nơi thường trú',
    'Họ tên cha',
    'Họ tên mẹ',
    'Thân nhân khác',
    'Tội danh truy nã',
    'Nơi truy nã',
    'Nơi ở trước khi trốn',
    'Ghi chú',
  ];
  const rows = wantedList.map((w, idx) => [
    idx + 1,
    w.fullName,
    w.otherName || '',
    w.birthDate || String(w.birthYear || ''),
    w.gender,
    w.cccd ? `'${w.cccd}` : '',
    w.permanentAddress || '',
    w.fatherName || '',
    w.motherName || '',
    w.otherRelatives || '',
    w.charge || '',
    w.wantedLocation || '',
    w.lastResidenceBeforeFleeing || '',
    w.notes || '',
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

const SAVED_AUTH_KEY = 'ward_police_saved_auth_v1';

export interface SavedAuthPreference {
  rememberSession: boolean;
  savedUsername: string;
  userId?: string;
  sessionVerifier?: string;
  savedAt?: string;
}

export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const chars: string[] = [];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 12; i++) {
      chars.push(alphabet[bytes[i] % alphabet.length]);
    }
  } else {
    for (let i = 0; i < 12; i++) {
      chars.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export async function hashRecoveryCode(code: string, salt: string): Promise<string> {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return hashPassword(`recovery:${normalized}`, salt);
}

export async function computeSessionVerifier(
  userId: string,
  passwordHash: string
): Promise<string> {
  return hashPassword(`${userId}:${passwordHash}`, 'ward-session-verifier');
}

export function readSavedAuthPreference(): SavedAuthPreference | null {
  try {
    const raw = localStorage.getItem(SAVED_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAuthPreference>;
    if (!parsed || typeof parsed.savedUsername !== 'string') return null;
    return {
      rememberSession: Boolean(parsed.rememberSession),
      savedUsername: parsed.savedUsername,
      userId: parsed.userId,
      sessionVerifier: parsed.sessionVerifier,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeSavedAuthPreference(pref: SavedAuthPreference | null): void {
  try {
    if (!pref) {
      localStorage.removeItem(SAVED_AUTH_KEY);
    } else {
      localStorage.setItem(SAVED_AUTH_KEY, JSON.stringify(pref));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedSessionKeepUsername(): void {
  const current = readSavedAuthPreference();
  if (!current || !current.savedUsername) {
    writeSavedAuthPreference(null);
    return;
  }
  writeSavedAuthPreference({
    rememberSession: false,
    savedUsername: current.savedUsername,
  });
}

const INSTALL_ACTIVATION_KEY = 'ward_police_install_activation_v1';
const WINDOW_SESSION_KEY = 'ward_police_active_window_session_v1';

export interface InstallActivationRecord {
  installId: string;
  activatedAt: string;
}

export interface ActiveWindowSession {
  userId: string;
  sessionVerifier: string;
  unlockedAt: string;
}

export function readInstallActivation(): InstallActivationRecord | null {
  try {
    const raw = localStorage.getItem(INSTALL_ACTIVATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InstallActivationRecord>;
    if (!parsed || typeof parsed.installId !== 'string' || !parsed.installId.trim()) {
      return null;
    }
    return {
      installId: parsed.installId.trim(),
      activatedAt: typeof parsed.activatedAt === 'string' ? parsed.activatedAt : '',
    };
  } catch {
    return null;
  }
}

export function writeInstallActivation(record: InstallActivationRecord | null): void {
  try {
    if (!record) {
      localStorage.removeItem(INSTALL_ACTIVATION_KEY);
    } else {
      localStorage.setItem(INSTALL_ACTIVATION_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage error
  }
}

export function clearInstallActivation(): void {
  writeInstallActivation(null);
}

export function readActiveWindowSession(): ActiveWindowSession | null {
  try {
    const raw = sessionStorage.getItem(WINDOW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveWindowSession>;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.sessionVerifier !== 'string'
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      sessionVerifier: parsed.sessionVerifier,
      unlockedAt: typeof parsed.unlockedAt === 'string' ? parsed.unlockedAt : '',
    };
  } catch {
    return null;
  }
}

export function writeActiveWindowSession(session: ActiveWindowSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(WINDOW_SESSION_KEY);
    } else {
      sessionStorage.setItem(WINDOW_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage error
  }
}

export function clearActiveWindowSession(): void {
  writeActiveWindowSession(null);
}

