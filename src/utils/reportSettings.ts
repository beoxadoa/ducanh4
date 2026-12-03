import { readReportSettingsRecord, writeReportSettingsRecord } from '../db/storage';

export type ReportOrientation = 'portrait' | 'landscape';

export interface ReportContentSettings {
  coQuanChuQuan: string;
  donViThucHien: string;
  soBaoCao: string;
  diaDanh: string;
  quocHieu: string;
  tieuNgu: string;
  chucDanhNguoiKy: string;
  hoTenNguoiKy: string;
  defaultOrientation: ReportOrientation;
  autoDate: boolean;
  customDateText: string;
  updatedAt?: string;
}

export interface ReportSettingsLoadResult {
  settings: ReportContentSettings;
  hasCustomSettings: boolean;
  source: 'disk' | 'indexeddb' | 'localstorage' | 'default';
}

export const REPORT_SETTINGS_STORAGE_KEY = 'qldt_report_settings_v1';

export const DEFAULT_REPORT_SETTINGS: ReportContentSettings = {
  coQuanChuQuan: 'QUẢN LÝ ĐỐI TƯỢNG',
  donViThucHien: 'TỔ CẢNH SÁT KHU VỰC',
  soBaoCao: '.../BC-CSKV',
  diaDanh: 'Địa bàn cơ sở',
  quocHieu: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
  tieuNgu: 'Độc lập - Tự do - Hạnh phúc',
  chucDanhNguoiKy: 'TRƯỞNG CÔNG AN PHƯỜNG',
  hoTenNguoiKy: '',
  defaultOrientation: 'portrait',
  autoDate: true,
  customDateText: '',
};

interface CachedReportSettingsEnvelope {
  hasCustomSettings: boolean;
  settings: ReportContentSettings;
}

function cleanTextField(value: unknown, fallback: string, maxLen = 200): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, maxLen);
}

export function normalizeReportSettings(
  raw?: Partial<ReportContentSettings> | null
): ReportContentSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_REPORT_SETTINGS };
  }
  return {
    coQuanChuQuan: cleanTextField(raw.coQuanChuQuan, DEFAULT_REPORT_SETTINGS.coQuanChuQuan),
    donViThucHien: cleanTextField(raw.donViThucHien, DEFAULT_REPORT_SETTINGS.donViThucHien),
    soBaoCao: cleanTextField(raw.soBaoCao, DEFAULT_REPORT_SETTINGS.soBaoCao, 100),
    diaDanh: cleanTextField(raw.diaDanh, DEFAULT_REPORT_SETTINGS.diaDanh, 120),
    quocHieu: cleanTextField(raw.quocHieu, DEFAULT_REPORT_SETTINGS.quocHieu),
    tieuNgu: cleanTextField(raw.tieuNgu, DEFAULT_REPORT_SETTINGS.tieuNgu),
    chucDanhNguoiKy: cleanTextField(raw.chucDanhNguoiKy, DEFAULT_REPORT_SETTINGS.chucDanhNguoiKy),
    hoTenNguoiKy: cleanTextField(raw.hoTenNguoiKy, DEFAULT_REPORT_SETTINGS.hoTenNguoiKy, 120),
    defaultOrientation: raw.defaultOrientation === 'landscape' ? 'landscape' : 'portrait',
    autoDate: typeof raw.autoDate === 'boolean' ? raw.autoDate : DEFAULT_REPORT_SETTINGS.autoDate,
    customDateText: cleanTextField(raw.customDateText, DEFAULT_REPORT_SETTINGS.customDateText, 120),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function formatCurrentReportDateText(date: Date = new Date()): string {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return `ngày ${day} tháng ${month} năm ${year}`;
}

export function areReportSettingsEqual(
  a: ReportContentSettings,
  b: ReportContentSettings
): boolean {
  const sameCore =
    a.coQuanChuQuan === b.coQuanChuQuan &&
    a.donViThucHien === b.donViThucHien &&
    a.soBaoCao === b.soBaoCao &&
    a.diaDanh === b.diaDanh &&
    a.quocHieu === b.quocHieu &&
    a.tieuNgu === b.tieuNgu &&
    a.chucDanhNguoiKy === b.chucDanhNguoiKy &&
    a.hoTenNguoiKy === b.hoTenNguoiKy &&
    a.defaultOrientation === b.defaultOrientation &&
    a.autoDate === b.autoDate;

  if (!sameCore) return false;
  if (a.autoDate && b.autoDate) return true;
  return a.customDateText === b.customDateText;
}

export function readCachedReportSettings(): {
  settings: ReportContentSettings;
  hasCustomSettings: boolean;
} {
  try {
    const raw = localStorage.getItem(REPORT_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { settings: { ...DEFAULT_REPORT_SETTINGS }, hasCustomSettings: false };
    }
    const parsed = JSON.parse(raw) as
      | Partial<CachedReportSettingsEnvelope>
      | Partial<ReportContentSettings>;
    if (parsed && typeof parsed === 'object' && 'settings' in parsed && parsed.settings) {
      const env = parsed as Partial<CachedReportSettingsEnvelope>;
      return {
        settings: normalizeReportSettings(env.settings),
        hasCustomSettings: Boolean(env.hasCustomSettings),
      };
    }
    return {
      settings: normalizeReportSettings(parsed as Partial<ReportContentSettings>),
      hasCustomSettings: true,
    };
  } catch {
    return { settings: { ...DEFAULT_REPORT_SETTINGS }, hasCustomSettings: false };
  }
}

export function writeCachedReportSettings(
  settings: ReportContentSettings,
  hasCustomSettings: boolean
): void {
  try {
    const normalized = normalizeReportSettings(settings);
    const payload: CachedReportSettingsEnvelope = {
      hasCustomSettings,
      settings: normalized,
    };
    localStorage.setItem(REPORT_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota error
  }
}

export async function loadPersistentReportSettings(): Promise<ReportSettingsLoadResult> {
  // Tier 1: Hard-disk JSON via local Express server
  try {
    const resp = await fetch('/api/report-settings', { cache: 'no-store' });
    if (resp.ok) {
      const data = (await resp.json()) as {
        ok?: boolean;
        hasCustomSettings?: boolean;
        settings?: Partial<ReportContentSettings>;
      };
      if (data && data.ok && data.settings) {
        const normalized = normalizeReportSettings(data.settings);
        const hasCustom = Boolean(data.hasCustomSettings);
        writeCachedReportSettings(normalized, hasCustom);
        await writeReportSettingsRecord(normalized, hasCustom).catch(() => undefined);
        return {
          settings: normalized,
          hasCustomSettings: hasCustom,
          source: 'disk',
        };
      }
    }
  } catch {
    // Fallback cleanly when running without local API server
  }

  // Tier 2: IndexedDB backup
  try {
    const idbRecord = await readReportSettingsRecord<Partial<ReportContentSettings>>();
    if (idbRecord && idbRecord.settings) {
      const normalized = normalizeReportSettings(idbRecord.settings);
      const hasCustom = Boolean(idbRecord.hasCustomSettings);
      writeCachedReportSettings(normalized, hasCustom);
      return {
        settings: normalized,
        hasCustomSettings: hasCustom,
        source: 'indexeddb',
      };
    }
  } catch {
    // Fallback to localStorage cache
  }

  // Tier 3: localStorage cache or factory defaults
  const cached = readCachedReportSettings();
  return {
    settings: cached.settings,
    hasCustomSettings: cached.hasCustomSettings,
    source: cached.hasCustomSettings ? 'localstorage' : 'default',
  };
}

export async function savePersistentReportSettings(
  input: ReportContentSettings
): Promise<{ settings: ReportContentSettings; persistedToDisk: boolean }> {
  const normalized: ReportContentSettings = {
    ...normalizeReportSettings(input),
    updatedAt: new Date().toISOString(),
  };

  // Sync local tiers immediately
  writeCachedReportSettings(normalized, true);
  await writeReportSettingsRecord(normalized, true).catch(() => undefined);

  // Persist to hard disk (.data/report_settings.json)
  let persistedToDisk = false;
  try {
    const resp = await fetch('/api/report-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: normalized }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        ok?: boolean;
        settings?: Partial<ReportContentSettings>;
      };
      if (data && data.ok) {
        persistedToDisk = true;
        if (data.settings) {
          const synced = normalizeReportSettings(data.settings);
          writeCachedReportSettings(synced, true);
          await writeReportSettingsRecord(synced, true).catch(() => undefined);
          return { settings: synced, persistedToDisk: true };
        }
      }
    }
  } catch {
    // Local cache & IDB still hold the saved defaults
  }

  return { settings: normalized, persistedToDisk };
}

export async function resetPersistentReportSettings(): Promise<{
  settings: ReportContentSettings;
  persistedToDisk: boolean;
}> {
  const defaults: ReportContentSettings = {
    ...DEFAULT_REPORT_SETTINGS,
    updatedAt: new Date().toISOString(),
  };

  writeCachedReportSettings(defaults, false);
  await writeReportSettingsRecord(defaults, false).catch(() => undefined);

  let persistedToDisk = false;
  try {
    const resp = await fetch('/api/report-settings/reset', {
      method: 'POST',
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        ok?: boolean;
        settings?: Partial<ReportContentSettings>;
      };
      if (data && data.ok) {
        persistedToDisk = true;
        if (data.settings) {
          const synced = normalizeReportSettings(data.settings);
          writeCachedReportSettings(synced, false);
          await writeReportSettingsRecord(synced, false).catch(() => undefined);
          return { settings: synced, persistedToDisk: true };
        }
      }
    }
  } catch {
    // Local cache & IDB still reset cleanly
  }

  return { settings: defaults, persistedToDisk };
}
