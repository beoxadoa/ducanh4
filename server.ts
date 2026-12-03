import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = (process.env.HOST || '0.0.0.0').trim() || '0.0.0.0';
const IS_DEV = process.env.NODE_ENV === 'development';

const DATA_DIR = path.resolve(__dirname, '.data');
const DEVICE_ACTIVATION_FILE = path.join(DATA_DIR, 'device-activation.json');
const REPORT_SETTINGS_FILE = path.join(DATA_DIR, 'report_settings.json');
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SETUP_TOKEN_TTL_MS = 15 * 60 * 1000;
const DEFAULT_DEV_PASSWORD_SALT = '95214987523cfeb3046492b517619306';
const DEFAULT_DEV_PASSWORD_HASH =
  '19e424110aba7730386e2e83c6c066f9649540b6b3de9f3320a3a649f38651fe';

interface DeviceActivationRecord {
  installId: string;
  activatedAt: string;
  adminUsername: string;
}

interface TokenPayload {
  sub: string;
  role: 'ADMIN' | 'DEV_SETUP';
  iat: number;
  exp: number;
}

function digestSha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = digestSha256(a);
  const bufB = digestSha256(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashWithSalt(rawValue: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${rawValue}`, 'utf8').digest('hex');
}

function readDeviceActivation(): DeviceActivationRecord | null {
  try {
    if (!fs.existsSync(DEVICE_ACTIVATION_FILE)) return null;
    const raw = fs.readFileSync(DEVICE_ACTIVATION_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DeviceActivationRecord>;
    if (
      !parsed ||
      typeof parsed.installId !== 'string' ||
      !parsed.installId.trim() ||
      typeof parsed.activatedAt !== 'string'
    ) {
      return null;
    }
    return {
      installId: parsed.installId.trim(),
      activatedAt: parsed.activatedAt,
      adminUsername: typeof parsed.adminUsername === 'string' ? parsed.adminUsername : 'admin',
    };
  } catch {
    return null;
  }
}

function writeDeviceActivation(record: DeviceActivationRecord): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DEVICE_ACTIVATION_FILE, JSON.stringify(record, null, 2), 'utf8');
}

function deleteDeviceActivation(): void {
  try {
    if (fs.existsSync(DEVICE_ACTIVATION_FILE)) {
      fs.unlinkSync(DEVICE_ACTIVATION_FILE);
    }
  } catch {
    // Ignore file deletion error
  }
}

interface ServerReportSettings {
  coQuanChuQuan: string;
  donViThucHien: string;
  soBaoCao: string;
  diaDanh: string;
  quocHieu: string;
  tieuNgu: string;
  chucDanhNguoiKy: string;
  hoTenNguoiKy: string;
  defaultOrientation: 'portrait' | 'landscape';
  autoDate: boolean;
  customDateText: string;
  updatedAt?: string;
}

interface DiskReportSettingsRecord {
  hasCustomSettings: boolean;
  settings: ServerReportSettings;
}

const DEFAULT_SERVER_REPORT_SETTINGS: ServerReportSettings = {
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

function sanitizeReportText(value: unknown, fallback: string, maxLen = 200): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, maxLen);
}

function sanitizeServerReportSettings(raw: unknown): ServerReportSettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  return {
    coQuanChuQuan: sanitizeReportText(obj.coQuanChuQuan, DEFAULT_SERVER_REPORT_SETTINGS.coQuanChuQuan),
    donViThucHien: sanitizeReportText(obj.donViThucHien, DEFAULT_SERVER_REPORT_SETTINGS.donViThucHien),
    soBaoCao: sanitizeReportText(obj.soBaoCao, DEFAULT_SERVER_REPORT_SETTINGS.soBaoCao, 100),
    diaDanh: sanitizeReportText(obj.diaDanh, DEFAULT_SERVER_REPORT_SETTINGS.diaDanh, 120),
    quocHieu: sanitizeReportText(obj.quocHieu, DEFAULT_SERVER_REPORT_SETTINGS.quocHieu),
    tieuNgu: sanitizeReportText(obj.tieuNgu, DEFAULT_SERVER_REPORT_SETTINGS.tieuNgu),
    chucDanhNguoiKy: sanitizeReportText(
      obj.chucDanhNguoiKy,
      DEFAULT_SERVER_REPORT_SETTINGS.chucDanhNguoiKy
    ),
    hoTenNguoiKy: sanitizeReportText(
      obj.hoTenNguoiKy,
      DEFAULT_SERVER_REPORT_SETTINGS.hoTenNguoiKy,
      120
    ),
    defaultOrientation: obj.defaultOrientation === 'landscape' ? 'landscape' : 'portrait',
    autoDate:
      typeof obj.autoDate === 'boolean' ? obj.autoDate : DEFAULT_SERVER_REPORT_SETTINGS.autoDate,
    customDateText: sanitizeReportText(
      obj.customDateText,
      DEFAULT_SERVER_REPORT_SETTINGS.customDateText,
      120
    ),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.length <= 64 ? obj.updatedAt : undefined,
  };
}

function readDiskReportSettings(): DiskReportSettingsRecord {
  try {
    if (!fs.existsSync(REPORT_SETTINGS_FILE)) {
      return {
        hasCustomSettings: false,
        settings: { ...DEFAULT_SERVER_REPORT_SETTINGS },
      };
    }
    const raw = fs.readFileSync(REPORT_SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && 'settings' in parsed) {
      const sanitized = sanitizeServerReportSettings(parsed.settings);
      if (sanitized) {
        return {
          hasCustomSettings: Boolean(parsed.hasCustomSettings),
          settings: sanitized,
        };
      }
    }
    const direct = sanitizeServerReportSettings(parsed);
    if (direct) {
      return { hasCustomSettings: true, settings: direct };
    }
  } catch {
    // Fallback to clean defaults on corrupt file
  }
  return {
    hasCustomSettings: false,
    settings: { ...DEFAULT_SERVER_REPORT_SETTINGS },
  };
}

function writeDiskReportSettings(record: DiskReportSettingsRecord): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${REPORT_SETTINGS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), 'utf8');
  fs.renameSync(tmpFile, REPORT_SETTINGS_FILE);
}

function verifyDeveloperPassword(rawPassword: string): boolean {
  const trimmed = rawPassword.trim();
  if (!trimmed) return false;

  const envDevPass = (process.env.DEVELOPER_PASSWORD || '').trim();
  if (envDevPass) {
    return safeEqualText(rawPassword, envDevPass);
  }

  const computed = hashWithSalt(rawPassword, DEFAULT_DEV_PASSWORD_SALT);
  const bufA = Buffer.from(computed, 'hex');
  const bufB = Buffer.from(DEFAULT_DEV_PASSWORD_HASH, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signTokenWithRole(sub: string, role: 'ADMIN' | 'DEV_SETUP', ttlMs: number): string {
  const now = Date.now();
  const payload: TokenPayload = {
    sub,
    role,
    iat: now,
    exp: now + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded, 'utf8')
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function signAdminToken(username: string): string {
  return signTokenWithRole(username, 'ADMIN', TOKEN_TTL_MS);
}

function signDeveloperSetupToken(): string {
  return signTokenWithRole('developer-setup', 'DEV_SETUP', SETUP_TOKEN_TTL_MS);
}

function verifyTokenWithRole(
  token: string,
  expectedRole: 'ADMIN' | 'DEV_SETUP'
): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded, 'utf8')
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<TokenPayload>;
    if (
      parsed.role !== expectedRole ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed as TokenPayload;
  } catch {
    return null;
  }
}

function verifyAdminToken(authHeader?: string): TokenPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return verifyTokenWithRole(authHeader.slice(7).trim(), 'ADMIN');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/auth/verify-developer', (req, res) => {
    const body = req.body as { developerPassword?: unknown } | undefined;
    const rawPassword =
      typeof body?.developerPassword === 'string' ? body.developerPassword : '';

    if (!rawPassword.trim()) {
      res.status(400).json({
        ok: false,
        error: 'Vui lòng nhập mật khẩu của nhà phát triển.',
      });
      return;
    }

    if (!verifyDeveloperPassword(rawPassword)) {
      res.status(401).json({
        ok: false,
        error: 'Mật khẩu nhà phát triển không chính xác.',
      });
      return;
    }

    res.json({
      ok: true,
      setupToken: signDeveloperSetupToken(),
    });
  });

  app.post('/api/auth/setup-first-admin', (req, res) => {
    const body = req.body as {
      setupToken?: unknown;
      username?: unknown;
      fullName?: unknown;
      password?: unknown;
    };

    const setupToken = typeof body?.setupToken === 'string' ? body.setupToken.trim() : '';
    if (!setupToken || !verifyTokenWithRole(setupToken, 'DEV_SETUP')) {
      res.status(401).json({
        ok: false,
        error:
          'Phiên xác thực nhà phát triển đã hết hạn hoặc không hợp lệ. Vui lòng nhập lại mật khẩu nhà phát triển.',
      });
      return;
    }

    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
      res.status(400).json({
        ok: false,
        error: 'Tên đăng nhập 3–24 ký tự, chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới.',
      });
      return;
    }

    if (!fullName) {
      res.status(400).json({
        ok: false,
        error: 'Vui lòng nhập họ và tên Quản trị viên.',
      });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Mật khẩu Admin phải có ít nhất 6 ký tự.',
      });
      return;
    }

    const activationRecord: DeviceActivationRecord = {
      installId: crypto.randomUUID(),
      activatedAt: new Date().toISOString(),
      adminUsername: username,
    };
    writeDeviceActivation(activationRecord);

    res.json({
      ok: true,
      token: signAdminToken(username),
      installId: activationRecord.installId,
      activatedAt: activationRecord.activatedAt,
      admin: {
        username,
        fullName,
        role: 'ADMIN',
      },
    });
  });

  app.get('/api/auth/activation-status', (req, res) => {
    const clientInstallId =
      typeof req.query.installId === 'string' ? req.query.installId.trim() : '';
    const record = readDeviceActivation();
    if (!record) {
      res.json({
        activated: false,
        installId: null,
        activatedAt: null,
        matchesClient: false,
      });
      return;
    }
    res.json({
      activated: true,
      installId: record.installId,
      activatedAt: record.activatedAt,
      matchesClient: !clientInstallId || safeEqualText(clientInstallId, record.installId),
    });
  });

  app.post('/api/auth/deactivate-device', (req, res) => {
    const bearer = verifyAdminToken(req.headers.authorization);
    const body = req.body as { developerPassword?: unknown } | undefined;
    const devPassword =
      typeof body?.developerPassword === 'string' ? body.developerPassword : '';

    if (!bearer && (!devPassword || !verifyDeveloperPassword(devPassword))) {
      res.status(401).json({
        ok: false,
        error:
          'Cần quyền Quản trị viên hoặc mật khẩu nhà phát triển để hủy kích hoạt thiết bị.',
      });
      return;
    }

    deleteDeviceActivation();
    res.json({ ok: true });
  });

  app.get('/api/auth/env-status', (_req, res) => {
    const passcode = (process.env.ADMIN_PASSCODE || '').trim();
    const adminUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
    res.json({
      envAdminConfigured: passcode.length > 0,
      adminUsername,
    });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const expectedPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const expectedUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();

    if (!expectedPasscode) {
      res.status(404).json({
        ok: false,
        configured: false,
        error: 'Chưa cấu hình mật khẩu quản trị trên máy chủ.',
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown } | undefined;
    const rawUsername = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
    const rawPassword = typeof body?.password === 'string' ? body.password : '';

    if (!rawUsername || !rawPassword) {
      res.status(400).json({
        ok: false,
        configured: true,
        error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.',
      });
      return;
    }

    const userMatches = safeEqualText(rawUsername, expectedUsername);
    const passMatches = safeEqualText(rawPassword, expectedPasscode);

    if (!userMatches || !passMatches) {
      res.status(401).json({
        ok: false,
        configured: true,
        error: 'Tên đăng nhập hoặc mật khẩu không đúng.',
      });
      return;
    }

    const token = signAdminToken(expectedUsername);
    res.json({
      ok: true,
      token,
      admin: {
        username: expectedUsername,
        fullName: 'Quản trị hệ thống',
        role: 'ADMIN',
      },
    });
  });

  app.get('/api/report-settings', (_req, res) => {
    const record = readDiskReportSettings();
    res.json({
      ok: true,
      hasCustomSettings: record.hasCustomSettings,
      settings: record.settings,
    });
  });

  app.put('/api/report-settings', (req, res) => {
    const body = req.body as { settings?: unknown } | undefined;
    const candidate =
      body && typeof body === 'object' && !Array.isArray(body) && 'settings' in body
        ? body.settings
        : body;
    const sanitized = sanitizeServerReportSettings(candidate);
    if (!sanitized) {
      res.status(400).json({
        ok: false,
        error: 'Dữ liệu cấu hình báo cáo không hợp lệ.',
      });
      return;
    }

    const nextSettings: ServerReportSettings = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
    };

    try {
      writeDiskReportSettings({
        hasCustomSettings: true,
        settings: nextSettings,
      });
      res.json({
        ok: true,
        hasCustomSettings: true,
        settings: nextSettings,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Không thể ghi cấu hình báo cáo xuống ổ cứng.',
      });
    }
  });

  app.post('/api/report-settings/reset', (_req, res) => {
    const resetSettings: ServerReportSettings = {
      ...DEFAULT_SERVER_REPORT_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
    try {
      writeDiskReportSettings({
        hasCustomSettings: false,
        settings: resetSettings,
      });
      res.json({
        ok: true,
        hasCustomSettings: false,
        settings: resetSettings,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Không thể khôi phục tệp cấu hình báo cáo trên ổ cứng.',
      });
    }
  });

  if (IS_DEV) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : undefined,
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    data: {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Ứng dụng chưa được build (dist/index.html không tồn tại).');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
