import { NavSection } from '../types';

export const LAST_ACTIVITY_TIMESTAMP_KEY = 'ql_dt_last_activity_ts_v1';
export const AUTO_LOGOUT_SYNC_KEY = 'ql_dt_auto_logout_sync_v1';
const DRAFTS_STORAGE_PREFIX = 'ql_dt_drafts_v1:';
const ROUTE_STORAGE_PREFIX = 'ql_dt_last_working_route_v1:';

export interface DraftRecord<T = unknown> {
  data: T;
  updatedAt: string;
  label?: string;
}

export interface WorkingModalRoute {
  type: 'subject' | 'wanted' | 'log' | 'officer' | 'sector';
  entityId?: string | null;
  readOnly?: boolean;
}

export interface LastWorkingRouteState {
  activeSection: NavSection;
  selectedSubjectId: string | null;
  selectedSectorFilter: string;
  openModal?: WorkingModalRoute | null;
  sectorsSubTab?: 'sectors' | 'officers';
  settingsTab?: 'unit' | 'accounts' | 'audit' | 'backup';
  savedAt: string;
  hadDrafts: boolean;
  wasAutoLoggedOut: boolean;
}

type FlushCallback = () => void;
const flushSubscribers = new Set<FlushCallback>();

export function registerBeforeAutoLogoutFlush(cb: FlushCallback): () => void {
  flushSubscribers.add(cb);
  return () => {
    flushSubscribers.delete(cb);
  };
}

export function triggerBeforeAutoLogoutFlush(): void {
  for (const cb of Array.from(flushSubscribers)) {
    try {
      cb();
    } catch (err) {
      console.error('[draftManager] beforeAutoLogout flush error:', err);
    }
  }
}

export function getDraftOwnerKey(userId?: string | null): string {
  return userId && userId.trim() ? userId.trim() : 'local-operator';
}

export function readLastActivityTimestamp(): number {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_TIMESTAMP_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeLastActivityTimestamp(ts = Date.now()): number {
  try {
    localStorage.setItem(LAST_ACTIVITY_TIMESTAMP_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
  return ts;
}

export function broadcastAutoLogoutEvent(userId?: string | null): void {
  try {
    localStorage.setItem(
      AUTO_LOGOUT_SYNC_KEY,
      JSON.stringify({
        userId: getDraftOwnerKey(userId),
        at: Date.now(),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function readUserDraftMap(ownerKey: string): Record<string, DraftRecord> {
  try {
    const raw = localStorage.getItem(`${DRAFTS_STORAGE_PREFIX}${ownerKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DraftRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeUserDraftMap(ownerKey: string, map: Record<string, DraftRecord>): boolean {
  try {
    localStorage.setItem(`${DRAFTS_STORAGE_PREFIX}${ownerKey}`, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function saveDraft<T>(
  userId: string | null | undefined,
  draftKey: string,
  data: T,
  label?: string
): void {
  const ownerKey = getDraftOwnerKey(userId);
  const map = readUserDraftMap(ownerKey);
  map[draftKey] = {
    data,
    updatedAt: new Date().toISOString(),
    label,
  };

  if (!writeUserDraftMap(ownerKey, map)) {
    // Retry stripping large base64 data URLs if localStorage quota is tight
    if (data && typeof data === 'object') {
      const slim = { ...(data as Record<string, unknown>) };
      delete slim.photoDataUrl;
      delete slim.housePhotos;
      delete slim.vehiclePhotos;
      map[draftKey] = {
        data: slim,
        updatedAt: new Date().toISOString(),
        label,
      };
      writeUserDraftMap(ownerKey, map);
    }
  }
}

export function readDraft<T>(
  userId: string | null | undefined,
  draftKey: string
): DraftRecord<T> | null {
  const ownerKey = getDraftOwnerKey(userId);
  const map = readUserDraftMap(ownerKey);
  const entry = map[draftKey];
  if (!entry || typeof entry !== 'object') return null;
  return entry as DraftRecord<T>;
}

export function clearDraft(userId: string | null | undefined, draftKey: string): void {
  const ownerKey = getDraftOwnerKey(userId);
  const map = readUserDraftMap(ownerKey);
  if (!(draftKey in map)) return;
  delete map[draftKey];
  if (Object.keys(map).length === 0) {
    try {
      localStorage.removeItem(`${DRAFTS_STORAGE_PREFIX}${ownerKey}`);
    } catch {
      // Ignore
    }
  } else {
    writeUserDraftMap(ownerKey, map);
  }
}

export function hasAnyDrafts(userId: string | null | undefined): boolean {
  const ownerKey = getDraftOwnerKey(userId);
  const map = readUserDraftMap(ownerKey);
  return Object.keys(map).length > 0;
}

export function saveLastWorkingRoute(
  userId: string | null | undefined,
  route: Omit<LastWorkingRouteState, 'savedAt'>
): void {
  const ownerKey = getDraftOwnerKey(userId);
  const payload: LastWorkingRouteState = {
    ...route,
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${ROUTE_STORAGE_PREFIX}${ownerKey}`, JSON.stringify(payload));
  } catch {
    // Ignore storage error
  }
}

export function readLastWorkingRoute(
  userId: string | null | undefined
): LastWorkingRouteState | null {
  const ownerKey = getDraftOwnerKey(userId);
  try {
    const raw = localStorage.getItem(`${ROUTE_STORAGE_PREFIX}${ownerKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastWorkingRouteState;
    if (!parsed || typeof parsed !== 'object' || !parsed.activeSection) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function markWorkingRouteRestored(userId: string | null | undefined): void {
  const existing = readLastWorkingRoute(userId);
  if (!existing) return;
  saveLastWorkingRoute(userId, {
    ...existing,
    wasAutoLoggedOut: false,
  });
}

export function clearLastWorkingRoute(userId: string | null | undefined): void {
  const ownerKey = getDraftOwnerKey(userId);
  try {
    localStorage.removeItem(`${ROUTE_STORAGE_PREFIX}${ownerKey}`);
  } catch {
    // Ignore
  }
}
