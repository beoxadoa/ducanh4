import * as XLSX from 'xlsx';
import { downloadFile } from '../db/storage';

const AUDIT_STORAGE_KEY = 'ql_dt_activity_audit_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'ql_dt_active_audit_session_v1';
const WINDOW_SESSION_MARKER_KEY = 'ql_dt_window_audit_marker_v1';
const MAX_AUDIT_RECORDS = 1000;

export type AuditEventGroup = 'AUTH_SESSION' | 'TIME_IDLE' | 'DATA_ACTION';

export type AuditEventStatus = 'SUCCESS' | 'FAILED' | 'WARNING' | 'INFO';

export type AuditEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT_MANUAL'
  | 'AUTO_LOGOUT_IDLE'
  | 'WINDOW_CLOSE_LOCK'
  | 'IDLE_TIMER_CONFIG'
  | 'IDLE_WARNING_EXTENDED'
  | 'SUBJECT_CREATE'
  | 'SUBJECT_UPDATE'
  | 'SUBJECT_DELETE'
  | 'SUBJECT_VIEW'
  | 'SUBJECT_IMPORT_EXCEL'
  | 'WANTED_CREATE'
  | 'WANTED_UPDATE'
  | 'WANTED_DELETE'
  | 'SECTOR_CREATE'
  | 'SECTOR_UPDATE'
  | 'OFFICER_CREATE'
  | 'OFFICER_UPDATE'
  | 'OFFICER_DELETE'
  | 'LOG_CREATE'
  | 'LOG_UPDATE'
  | 'LOG_DELETE'
  | 'USER_CREATE'
  | 'USER_UPDATE'
  | 'USER_DELETE'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_REVIEW'
  | 'PRINT_A4'
  | 'EXPORT_DOCX'
  | 'EXPORT_EXCEL_CSV'
  | 'BACKUP_EXPORT'
  | 'BACKUP_RESTORE'
  | 'DATA_RESET'
  | 'SETTINGS_APPEARANCE'
  | 'LEGAL_DOC_IMPORT'
  | 'LEGAL_DOC_VIEW'
  | 'LEGAL_DOC_DELETE'
  | 'LEGAL_LIBRARY_BACKUP';

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  group: AuditEventGroup;
  type: AuditEventType;
  actionLabel: string;
  username: string;
  userFullName: string;
  userRole?: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  status: AuditEventStatus;
  durationMs?: number;
  idleMinutesConfigured?: number;
  lastActivityAt?: string;
  sessionId?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface ActiveAuditSession {
  sessionId: string;
  userId: string;
  username: string;
  userFullName: string;
  userRole?: string;
  startedAt: string;
  startedAtMs: number;
  idleMinutesConfigured: number;
}

export interface RecordAuditInput {
  group: AuditEventGroup;
  type: AuditEventType;
  actionLabel?: string;
  username?: string;
  userFullName?: string;
  userRole?: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  status?: AuditEventStatus;
  durationMs?: number;
  idleMinutesConfigured?: number;
  lastActivityAt?: string;
  sessionId?: string;
  metadata?: Record<string, string | number | boolean>;
  timestamp?: string;
}

export const AUDIT_GROUP_LABELS: Record<AuditEventGroup, string> = {
  AUTH_SESSION: 'Đăng nhập / Phiên',
  TIME_IDLE: 'Thời gian / Tự động thoát',
  DATA_ACTION: 'Thao tác dữ liệu & In/Xuất',
};

export const AUDIT_TYPE_LABELS: Record<AuditEventType, string> = {
  LOGIN_SUCCESS: 'Đăng nhập thành công',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT_MANUAL: 'Đăng xuất chủ động',
  AUTO_LOGOUT_IDLE: 'Tự động thoát (Nhàn rỗi)',
  WINDOW_CLOSE_LOCK: 'Khóa phiên khi đóng cửa sổ',
  IDLE_TIMER_CONFIG: 'Cấu hình hẹn giờ nhàn rỗi',
  IDLE_WARNING_EXTENDED: 'Gia hạn phiên làm việc',
  SUBJECT_CREATE: 'Thêm mới hồ sơ',
  SUBJECT_UPDATE: 'Cập nhật hồ sơ',
  SUBJECT_DELETE: 'Xóa hồ sơ',
  SUBJECT_VIEW: 'Xem/Mở hồ sơ',
  SUBJECT_IMPORT_EXCEL: 'Nhập hồ sơ từ Excel',
  WANTED_CREATE: 'Thêm đối tượng truy nã',
  WANTED_UPDATE: 'Cập nhật đối tượng truy nã',
  WANTED_DELETE: 'Xóa đối tượng truy nã',
  SECTOR_CREATE: 'Thêm Tổ dân phố',
  SECTOR_UPDATE: 'Cập nhật Tổ dân phố',
  OFFICER_CREATE: 'Thêm cán bộ CSKV',
  OFFICER_UPDATE: 'Cập nhật cán bộ CSKV',
  OFFICER_DELETE: 'Xóa cán bộ CSKV',
  LOG_CREATE: 'Thêm nhật ký diễn biến',
  LOG_UPDATE: 'Cập nhật nhật ký diễn biến',
  LOG_DELETE: 'Xóa nhật ký diễn biến',
  USER_CREATE: 'Tạo tài khoản cán bộ',
  USER_UPDATE: 'Cập nhật tài khoản cán bộ',
  USER_DELETE: 'Xóa tài khoản cán bộ',
  PASSWORD_CHANGE: 'Đổi / Khôi phục mật khẩu',
  PASSWORD_REVIEW: 'Phê duyệt yêu cầu mật khẩu',
  PRINT_A4: 'In ngay A4',
  EXPORT_DOCX: 'Xuất Word (.docx)',
  EXPORT_EXCEL_CSV: 'Xuất Excel / CSV',
  BACKUP_EXPORT: 'Sao lưu dữ liệu (.JSON)',
  BACKUP_RESTORE: 'Khôi phục dữ liệu (.JSON)',
  DATA_RESET: 'Đặt lại / Làm sạch dữ liệu',
  SETTINGS_APPEARANCE: 'Cập nhật giao diện & cấu hình',
  LEGAL_DOC_IMPORT: 'Nhập văn bản pháp luật',
  LEGAL_DOC_VIEW: 'Mở / Tra cứu văn bản pháp luật',
  LEGAL_DOC_DELETE: 'Xóa văn bản pháp luật',
  LEGAL_LIBRARY_BACKUP: 'Sao lưu / Khôi phục thư viện pháp luật',
};

export const AUDIT_STATUS_LABELS: Record<AuditEventStatus, string> = {
  SUCCESS: 'Thành công',
  FAILED: 'Thất bại',
  WARNING: 'Cảnh báo',
  INFO: 'Thông tin',
};

type AuditSubscriber = () => void;
const auditSubscribers = new Set<AuditSubscriber>();

function notifyAuditSubscribers(): void {
  for (const cb of Array.from(auditSubscribers)) {
    try {
      cb();
    } catch {
      // Ignore subscriber error
    }
  }
}

export function subscribeAuditLogs(cb: AuditSubscriber): () => void {
  auditSubscribers.add(cb);
  return () => {
    auditSubscribers.delete(cb);
  };
}

function safeReadAuditList(): AuditLogRecord[] {
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AuditLogRecord =>
        Boolean(item && typeof item === 'object' && typeof (item as AuditLogRecord).id === 'string')
    );
  } catch {
    return [];
  }
}

function safeWriteAuditList(records: AuditLogRecord[]): void {
  const capped = records.slice(0, MAX_AUDIT_RECORDS);
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    try {
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(capped.slice(0, 400)));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function getAuditLogs(): AuditLogRecord[] {
  return safeReadAuditList();
}

export function getActiveAuditSession(): ActiveAuditSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveAuditSession>;
    if (!parsed || typeof parsed.sessionId !== 'string' || typeof parsed.startedAtMs !== 'number') {
      return null;
    }
    return parsed as ActiveAuditSession;
  } catch {
    return null;
  }
}

function writeActiveAuditSession(session: ActiveAuditSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(WINDOW_SESSION_MARKER_KEY);
    } else {
      localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
      sessionStorage.setItem(WINDOW_SESSION_MARKER_KEY, session.sessionId);
    }
  } catch {
    // Ignore storage error
  }
}

export function hasActiveWindowMarker(sessionId: string): boolean {
  try {
    return sessionStorage.getItem(WINDOW_SESSION_MARKER_KEY) === sessionId;
  } catch {
    return false;
  }
}

export function updateActiveSessionIdleConfig(idleMinutesConfigured: number): void {
  const current = getActiveAuditSession();
  if (!current) return;
  writeActiveAuditSession({
    ...current,
    idleMinutesConfigured,
  });
}

export function recordAuditEvent(input: RecordAuditInput): AuditLogRecord {
  const activeSession = getActiveAuditSession();
  const timestamp = input.timestamp || new Date().toISOString();
  const username =
    input.username?.trim() || activeSession?.username || 'system';
  const userFullName =
    input.userFullName?.trim() || activeSession?.userFullName || 'Vận hành hệ thống';
  const userRole = input.userRole || activeSession?.userRole;

  const record: AuditLogRecord = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    group: input.group,
    type: input.type,
    actionLabel: input.actionLabel || AUDIT_TYPE_LABELS[input.type],
    username,
    userFullName,
    userRole,
    module: input.module,
    targetId: input.targetId,
    targetLabel: input.targetLabel,
    summary: input.summary,
    status: input.status || 'SUCCESS',
    durationMs: input.durationMs,
    idleMinutesConfigured:
      input.idleMinutesConfigured !== undefined
        ? input.idleMinutesConfigured
        : activeSession?.idleMinutesConfigured,
    lastActivityAt: input.lastActivityAt,
    sessionId: input.sessionId || activeSession?.sessionId,
    metadata: input.metadata,
  };

  const current = safeReadAuditList();
  safeWriteAuditList([record, ...current]);
  notifyAuditSubscribers();
  return record;
}

export function startAuditSession(params: {
  userId: string;
  username: string;
  userFullName: string;
  userRole?: string;
  idleMinutesConfigured: number;
  summary?: string;
}): ActiveAuditSession {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const session: ActiveAuditSession = {
    sessionId: `sess-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    userId: params.userId,
    username: params.username,
    userFullName: params.userFullName,
    userRole: params.userRole,
    startedAt: nowIso,
    startedAtMs: nowMs,
    idleMinutesConfigured: params.idleMinutesConfigured,
  };
  writeActiveAuditSession(session);
  recordAuditEvent({
    timestamp: nowIso,
    group: 'AUTH_SESSION',
    type: 'LOGIN_SUCCESS',
    username: params.username,
    userFullName: params.userFullName,
    userRole: params.userRole,
    module: 'Xác thực & Phiên',
    targetId: params.userId,
    targetLabel: params.username,
    summary:
      params.summary ||
      `Đăng nhập thành công (${params.idleMinutesConfigured > 0 ? `hẹn giờ nhàn rỗi ${params.idleMinutesConfigured} phút` : 'đang tắt hẹn giờ nhàn rỗi'}).`,
    status: 'SUCCESS',
    idleMinutesConfigured: params.idleMinutesConfigured,
    lastActivityAt: nowIso,
    sessionId: session.sessionId,
  });
  return session;
}

export function endAuditSession(
  reason: 'LOGOUT_MANUAL' | 'AUTO_LOGOUT_IDLE' | 'WINDOW_CLOSE_LOCK',
  opts?: {
    idleMinutesConfigured?: number;
    lastActivityMs?: number;
    endedAtMs?: number;
    summary?: string;
    metadata?: Record<string, string | number | boolean>;
  }
): void {
  const active = getActiveAuditSession();
  const endedMs = opts?.endedAtMs ?? Date.now();
  const endedIso = new Date(endedMs).toISOString();
  const durationMs = active ? Math.max(0, endedMs - active.startedAtMs) : undefined;
  const idleMinutes =
    opts?.idleMinutesConfigured !== undefined
      ? opts.idleMinutesConfigured
      : active?.idleMinutesConfigured;
  const lastActivityIso =
    opts?.lastActivityMs && opts.lastActivityMs > 0
      ? new Date(opts.lastActivityMs).toISOString()
      : undefined;

  const group: AuditEventGroup =
    reason === 'AUTO_LOGOUT_IDLE' ? 'TIME_IDLE' : 'AUTH_SESSION';

  const defaultSummary =
    reason === 'AUTO_LOGOUT_IDLE'
      ? `Tự động đăng xuất sau ${idleMinutes ?? 0} phút không thao tác (đã lưu nháp an toàn). Thời lượng phiên: ${formatDurationVi(durationMs)}.`
      : reason === 'WINDOW_CLOSE_LOCK'
        ? `Khóa phiên tự động khi đóng cửa sổ phần mềm. Thời lượng phiên: ${formatDurationVi(durationMs)}.`
        : `Đăng xuất chủ động khỏi phiên làm việc. Thời lượng phiên: ${formatDurationVi(durationMs)}.`;

  recordAuditEvent({
    timestamp: endedIso,
    group,
    type: reason,
    username: active?.username || 'operator',
    userFullName: active?.userFullName || 'Người vận hành',
    userRole: active?.userRole,
    module: reason === 'AUTO_LOGOUT_IDLE' ? 'Hẹn giờ & An toàn phiên' : 'Xác thực & Phiên',
    targetId: active?.userId,
    targetLabel: active?.username,
    summary: opts?.summary || defaultSummary,
    status: reason === 'AUTO_LOGOUT_IDLE' ? 'WARNING' : 'INFO',
    durationMs,
    idleMinutesConfigured: idleMinutes,
    lastActivityAt: lastActivityIso,
    sessionId: active?.sessionId,
    metadata: opts?.metadata,
  });

  writeActiveAuditSession(null);
}

export function clearOldAuditLogs(daysToKeep: number): number {
  const current = safeReadAuditList();
  if (daysToKeep <= 0) {
    safeWriteAuditList([]);
    notifyAuditSubscribers();
    return current.length;
  }
  const cutoffMs = Date.now() - daysToKeep * 24 * 60 * 60 * 1000;
  const kept = current.filter((item) => {
    const ts = Date.parse(item.timestamp);
    return Number.isNaN(ts) || ts >= cutoffMs;
  });
  const removedCount = current.length - kept.length;
  safeWriteAuditList(kept);
  notifyAuditSubscribers();
  return removedCount;
}

export function formatDurationVi(durationMs?: number): string {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    return '—';
  }
  const totalSec = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) {
    return `${hours} giờ ${String(minutes).padStart(2, '0')} phút ${String(seconds).padStart(2, '0')} giây`;
  }
  if (minutes > 0) {
    return `${minutes} phút ${String(seconds).padStart(2, '0')} giây`;
  }
  return `${seconds} giây`;
}

export function formatStopwatchClock(durationMs?: number): string {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    return '00:00:00';
  }
  const totalSec = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function exportAuditLogsToExcel(records: AuditLogRecord[]): void {
  const rows = records.map((r, idx) => ({
    STT: idx + 1,
    'Thời gian': r.timestamp.replace('T', ' ').slice(0, 19),
    'Tài khoản': r.username,
    'Họ và tên': r.userFullName,
    'Nhóm sự kiện': AUDIT_GROUP_LABELS[r.group],
    'Loại sự kiện': r.actionLabel,
    'Phân hệ': r.module,
    'Đối tượng / Mã': r.targetLabel || '',
    'Chi tiết thao tác': r.summary,
    'Thời lượng phiên': r.durationMs !== undefined ? formatDurationVi(r.durationMs) : '',
    'Hẹn giờ nhàn rỗi':
      r.idleMinutesConfigured === undefined
        ? ''
        : r.idleMinutesConfigured === 0
          ? 'Tắt'
          : `${r.idleMinutesConfigured} phút`,
    'Trạng thái': AUDIT_STATUS_LABELS[r.status],
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 16 },
    { wch: 24 },
    { wch: 22 },
    { wch: 24 },
    { wch: 20 },
    { wch: 24 },
    { wch: 52 },
    { wch: 20 },
    { wch: 16 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'NhatKyHeThong');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `nhat-ky-dang-nhap-thao-tac-${stamp}.xlsx`);
}

function csvCell(value: string | number | undefined): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function exportAuditLogsToCsv(records: AuditLogRecord[]): void {
  const headers = [
    'STT',
    'Thời gian',
    'Tài khoản',
    'Họ và tên',
    'Nhóm sự kiện',
    'Loại sự kiện',
    'Phân hệ',
    'Đối tượng / Mã',
    'Chi tiết thao tác',
    'Thời lượng phiên',
    'Hẹn giờ nhàn rỗi',
    'Trạng thái',
  ];
  const rows = records.map((r, idx) => [
    idx + 1,
    r.timestamp.replace('T', ' ').slice(0, 19),
    r.username,
    r.userFullName,
    AUDIT_GROUP_LABELS[r.group],
    r.actionLabel,
    r.module,
    r.targetLabel || '',
    r.summary,
    r.durationMs !== undefined ? formatDurationVi(r.durationMs) : '',
    r.idleMinutesConfigured === undefined
      ? ''
      : r.idleMinutesConfigured === 0
        ? 'Tắt'
        : `${r.idleMinutesConfigured} phút`,
    AUDIT_STATUS_LABELS[r.status],
  ]);
  const content = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(`nhat-ky-dang-nhap-thao-tac-${stamp}.csv`, content, 'text/csv;charset=utf-8');
}
