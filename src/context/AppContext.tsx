import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  SEED_LOGS,
  SEED_OFFICERS,
  SEED_SECTORS,
  SEED_SUBJECTS,
  SEED_WANTED_PERSONS,
} from '../data/seedData';
import {
  exportLogsToExcel as exportLogsExcelFile,
  exportSectorsOfficersToExcel as exportSectorsOfficersExcelFile,
  exportSubjectsToExcel as exportSubjectsExcelFile,
  exportWantedToExcel as exportWantedExcelFile,
} from '../db/excel';
import {
  buildBackupJson,
  buildLogsCsv,
  buildSubjectsCsv,
  buildWantedCsv,
  clearActiveWindowSession,
  clearInstallActivation,
  clearSavedSessionKeepUsername,
  computeSessionVerifier,
  downloadFile,
  generateRecoveryCode,
  generateSalt,
  hashPassword,
  hashPin,
  hashRecoveryCode,
  loadInitialDatabase,
  normalizeSectors,
  normalizeSettings,
  normalizeSubjects,
  normalizeUsers,
  normalizeWantedPersons,
  persistLog,
  persistManySubjects,
  persistOfficer,
  persistPasswordRequest,
  persistSector,
  persistSettings,
  persistSubject,
  persistUser,
  persistWantedPerson,
  readActiveWindowSession,
  readInstallActivation,
  readSavedAuthPreference,
  readUiAppearancePrefs,
  removeLog,
  removeOfficer,
  removeSubject,
  removeUser,
  removeWantedPerson,
  replaceAllDatabase,
  writeActiveWindowSession,
  writeInstallActivation,
  writeSavedAuthPreference,
  writeUiAppearancePrefs,
} from '../db/storage';
import {
  isWebView2Environment,
  notifyWebView2SessionState,
  subscribeWebView2HostMessages,
} from '../utils/desktopBridge';
import { loadPersistentReportSettings } from '../utils/reportSettings';
import {
  ActivityLog,
  AppSettings,
  BackupPayload,
  FULL_ADMIN_PERMISSIONS,
  ManagementCategory,
  NavSection,
  Officer,
  PasswordChangeRequest,
  Sector,
  Subject,
  UserAccount,
  UserPermissions,
  UserRole,
  WantedPerson,
  buildCustomBlueScaleVars,
  normalizeAutoLogoutMinutes,
  normalizeTransparencyPercent,
} from '../types';
import {
  AUTO_LOGOUT_SYNC_KEY,
  LAST_ACTIVITY_TIMESTAMP_KEY,
  LastWorkingRouteState,
  broadcastAutoLogoutEvent,
  hasAnyDrafts,
  markWorkingRouteRestored,
  readLastActivityTimestamp,
  readLastWorkingRoute,
  saveLastWorkingRoute,
  triggerBeforeAutoLogoutFlush,
  writeLastActivityTimestamp,
} from '../utils/draftManager';
import {
  endAuditSession,
  getActiveAuditSession,
  hasActiveWindowMarker,
  recordAuditEvent,
  startAuditSession,
  updateActiveSessionIdleConfig,
} from '../utils/activityAuditService';
import {
  clearRememberedCredential,
  clearRememberedCredentialIfMatches,
} from '../utils/rememberCredential';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  subjects: Subject[];
  wantedPersons: WantedPerson[];
  officers: Officer[];
  sectors: Sector[];
  logs: ActivityLog[];
  users: UserAccount[];
  passwordRequests: PasswordChangeRequest[];
  currentUser: UserAccount | null;
  settings: AppSettings;
  isLoading: boolean;
  isAuthRequired: boolean;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  selectedSectorFilter: string;
  setSelectedSectorFilter: (sectorId: string) => void;
  selectedSubjectId: string | null;
  setSelectedSubjectId: (id: string | null) => void;
  toast: ToastNotice | null;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  hasPermission: (perm: keyof UserPermissions) => boolean;
  newlyIssuedRecoveryCode: string | null;
  dismissIssuedRecoveryCode: () => void;
  hasAdminApiToken: boolean;
  hasDeveloperSetupAccess: boolean;
  isWebView2Desktop: boolean;
  deviceActivatedAt: string | null;
  deactivateDevice: (developerPassword?: string) => Promise<{ ok: boolean; error?: string }>;
  verifyDeveloperInstallPassword: (
    developerPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  setupFirstAdminWithDeveloperToken: (
    username: string,
    fullName: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; error?: string; recoveryCode?: string }>;
  loginAccount: (
    username: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  logoutAccount: () => void;
  idleWarningSeconds: number | null;
  extendActiveSession: () => void;
  triggerAutoLogoutNow: () => void;
  pendingRestoreRoute: LastWorkingRouteState | null;
  consumePendingRestoreRoute: () => void;
  changePasswordAtLogin: (
    username: string,
    currentPassword: string,
    newPassword: string,
    note: string
  ) => Promise<{ ok: boolean; immediate?: boolean; error?: string }>;
  requestForgotPasswordAtLogin: (
    username: string,
    verificationContact: string,
    newPassword: string,
    note: string
  ) => Promise<{ ok: boolean; fullName?: string; error?: string }>;
  resetAdminWithRecoveryKey: (
    username: string,
    recoveryCode: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  regenerateAdminRecoveryCode: (
    currentPassword: string
  ) => Promise<{ ok: boolean; recoveryCode?: string; error?: string }>;
  createUserAccount: (input: {
    username: string;
    fullName: string;
    gender: 'Nam' | 'Nữ';
    phone: string;
    email: string;
    address: string;
    rank?: string;
    role: UserRole;
    officerId?: string;
    password: string;
    permissions: UserPermissions;
  }) => Promise<{ ok: boolean; error?: string; user?: UserAccount }>;
  updateUserAccount: (
    userId: string,
    updates: {
      fullName?: string;
      gender?: 'Nam' | 'Nữ';
      phone?: string;
      email?: string;
      address?: string;
      rank?: string;
      role?: UserRole;
      officerId?: string;
      active?: boolean;
      permissions?: UserPermissions;
      newPassword?: string;
    }
  ) => Promise<{ ok: boolean; error?: string; user?: UserAccount }>;
  deleteUserAccount: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  submitPasswordChangeRequest: (
    currentPassword: string,
    newPassword: string,
    note: string
  ) => Promise<{ ok: boolean; immediate?: boolean; error?: string }>;
  reviewPasswordRequest: (
    requestId: string,
    approve: boolean,
    reviewNote?: string
  ) => Promise<void>;
  toggleTheme: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  enablePin: (newPin: string) => Promise<void>;
  disablePin: () => Promise<void>;
  saveSubjectItem: (subject: Subject) => Promise<void>;
  importSubjectsBatch: (
    incoming: Subject[],
    overwriteDuplicates: boolean
  ) => Promise<{ added: number; updated: number; skipped: number }>;
  deleteSubjectItem: (id: string) => Promise<void>;
  saveWantedPersonItem: (person: WantedPerson) => Promise<void>;
  deleteWantedPersonItem: (id: string) => Promise<void>;
  saveOfficerItem: (officer: Officer) => Promise<void>;
  deleteOfficerItem: (id: string) => Promise<void>;
  saveSectorItem: (sector: Sector) => Promise<void>;
  saveLogItem: (log: ActivityLog) => Promise<void>;
  deleteLogItem: (id: string) => Promise<void>;
  exportJsonBackup: () => void;
  importJsonBackup: (rawText: string) => Promise<{ ok: boolean; error?: string }>;
  exportSubjectsToCsv: (filteredList?: Subject[], filenamePrefix?: string) => void;
  exportLogsToCsv: () => void;
  exportSubjectsToExcel: (
    filteredList?: Subject[],
    filenamePrefix?: string,
    categoryLabel?: ManagementCategory | 'ALL'
  ) => void;
  exportLogsToExcel: () => void;
  exportWantedToCsv: (filteredList?: WantedPerson[], filenamePrefix?: string) => void;
  exportWantedToExcel: (filteredList?: WantedPerson[], filenamePrefix?: string) => void;
  exportSectorsOfficersToExcel: (primaryTab?: 'sectors' | 'officers') => void;
  resetToSampleData: () => Promise<void>;
  clearAllOperationalData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function firstAllowedSection(user: UserAccount | null, authEnabled: boolean): NavSection {
  if (!authEnabled || !user || user.role === 'ADMIN') return 'dashboard';
  const p = user.permissions;
  if (p.viewDashboard) return 'dashboard';
  if (p.viewSubjects) return 'subjects';
  if (p.viewWanted) return 'wanted';
  if (p.manageSectors) return 'sectors';
  if (p.manageLogs) return 'logs';
  if (p.viewLegalLibrary) return 'legal-library';
  if (p.exportReports) return 'reports';
  return 'settings';
}

function canAccessSection(
  user: UserAccount | null,
  authEnabled: boolean,
  section: NavSection
): boolean {
  if (!authEnabled || !user || user.role === 'ADMIN') return true;
  const p = user.permissions;
  switch (section) {
    case 'dashboard':
      return Boolean(p.viewDashboard);
    case 'subjects':
      return Boolean(p.viewSubjects);
    case 'wanted':
      return Boolean(p.viewWanted);
    case 'sectors':
      return Boolean(p.manageSectors);
    case 'logs':
      return Boolean(p.manageLogs);
    case 'legal-library':
      return Boolean(p.viewLegalLibrary);
    case 'reports':
      return Boolean(p.exportReports);
    case 'settings':
      return Boolean(p.manageSettings);
    default:
      return false;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [wantedPersons, setWantedPersons] = useState<WantedPerson[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [passwordRequests, setPasswordRequests] = useState<PasswordChangeRequest[]>([]);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => {
    const cached = readUiAppearancePrefs();
    return cached
      ? {
          ...DEFAULT_SETTINGS,
          theme: cached.theme ?? DEFAULT_SETTINGS.theme,
          uiColorTheme: cached.uiColorTheme ?? DEFAULT_SETTINGS.uiColorTheme,
          uiCustomColor: cached.uiCustomColor ?? DEFAULT_SETTINGS.uiCustomColor,
          transparencyPercent:
            cached.transparencyPercent ?? DEFAULT_SETTINGS.transparencyPercent ?? 0,
        }
      : DEFAULT_SETTINGS;
  });
  const [isLoading, setIsLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [newlyIssuedRecoveryCode, setNewlyIssuedRecoveryCode] = useState<string | null>(null);
  const [adminApiToken, setAdminApiToken] = useState<string | null>(null);
  const [developerSetupToken, setDeveloperSetupToken] = useState<string | null>(null);
  const [deviceActivatedAt, setDeviceActivatedAt] = useState<string | null>(
    () => readInstallActivation()?.activatedAt || null
  );
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);
  const [pendingRestoreRoute, setPendingRestoreRoute] = useState<LastWorkingRouteState | null>(
    null
  );
  const currentUserRef = useRef<UserAccount | null>(null);
  const idleWarningRef = useRef<number | null>(null);
  const subjectsRef = useRef<Subject[]>([]);
  const appearanceAuditTimerRef = useRef<number | null>(null);
  const pendingAppearanceFieldsRef = useRef<Set<string>>(new Set());
  const isWebView2Desktop = isWebView2Environment();

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    idleWarningRef.current = idleWarningSeconds;
  }, [idleWarningSeconds]);

  useEffect(() => {
    subjectsRef.current = subjects;
  }, [subjects]);

  const selectSubjectWithAudit = useCallback(
    (id: string | null) => {
      setSelectedSubjectId((prev) => {
        if (id && id !== prev) {
          const subj = subjectsRef.current.find((s) => s.id === id);
          if (subj) {
            recordAuditEvent({
              group: 'DATA_ACTION',
              type: 'SUBJECT_VIEW',
              module: 'Hồ sơ đối tượng',
              targetId: subj.id,
              targetLabel: `${subj.fileCode || subj.id} · ${subj.fullName}`,
              summary: `Mở xem chi tiết hồ sơ đối tượng ${subj.fullName}${subj.cccd ? ` (CCCD: ${subj.cccd})` : ''}.`,
              status: 'INFO',
            });
          }
        }
        return id;
      });
    },
    []
  );

  const consumePendingRestoreRoute = useCallback(() => {
    setPendingRestoreRoute(null);
  }, []);

  const dismissIssuedRecoveryCode = useCallback(() => {
    setNewlyIssuedRecoveryCode(null);
  }, []);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToast({ id, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    void loadPersistentReportSettings();
    loadInitialDatabase()
      .then(async (data) => {
        if (!mounted) return;
        let effectiveUsers = data.users;
        const localActivation = readInstallActivation();

        try {
          const query = localActivation?.installId
            ? `?installId=${encodeURIComponent(localActivation.installId)}`
            : '';
          const actResp = await fetch(`/api/auth/activation-status${query}`);
          if (actResp.ok) {
            const actData = (await actResp.json()) as {
              activated?: boolean;
              installId?: string | null;
              activatedAt?: string | null;
              matchesClient?: boolean;
            };
            if (
              localActivation?.installId &&
              (!actData.activated || actData.matchesClient === false)
            ) {
              // Software installation record on this device was removed/replaced (reinstall after uninstall)
              clearInstallActivation();
              clearActiveWindowSession();
              writeSavedAuthPreference(null);
              effectiveUsers = [];
              await replaceAllDatabase({
                ...data,
                users: [],
              });
              if (mounted) {
                setDeviceActivatedAt(null);
              }
            } else if (actData.activated && actData.activatedAt && mounted) {
              setDeviceActivatedAt(actData.activatedAt);
            }
          }
        } catch {
          // Offline fallback keeps local activation state
        }

        if (!mounted) return;

        if (effectiveUsers.length === 0) {
          clearInstallActivation();
          clearActiveWindowSession();
          writeSavedAuthPreference(null);
          setDeviceActivatedAt(null);
        }

        setSubjects(data.subjects);
        setWantedPersons(data.wantedPersons);
        setOfficers(data.officers);
        setSectors(data.sectors);
        setLogs(data.logs);
        setUsers(effectiveUsers);
        setPasswordRequests(data.passwordRequests);
        setSettings(data.settings);

        if (data.settings.authEnabled && effectiveUsers.length > 0) {
          const lockOnClose =
            isWebView2Environment() || data.settings.lockSessionOnClose !== false;
          const windowSession = readActiveWindowSession();
          const savedPref = readSavedAuthPreference();
          const orphanedAudit = getActiveAuditSession();

          const candidate = windowSession
            ? {
                userId: windowSession.userId,
                sessionVerifier: windowSession.sessionVerifier,
              }
            : !lockOnClose && savedPref?.rememberSession && savedPref.userId && savedPref.sessionVerifier
              ? {
                  userId: savedPref.userId,
                  sessionVerifier: savedPref.sessionVerifier,
                }
              : null;

          if (orphanedAudit && (!candidate || !hasActiveWindowMarker(orphanedAudit.sessionId))) {
            const lastAct = readLastActivityTimestamp();
            endAuditSession('WINDOW_CLOSE_LOCK', {
              lastActivityMs: lastAct || undefined,
              endedAtMs: lastAct && lastAct >= orphanedAudit.startedAtMs ? lastAct : Date.now(),
            });
          }

          if (candidate) {
            const matched = effectiveUsers.find(
              (u) =>
                u.id === candidate.userId &&
                u.active &&
                !u.needsPasswordSetup &&
                Boolean(u.passwordHash)
            );
            if (matched) {
              const expected = await computeSessionVerifier(matched.id, matched.passwordHash);
              if (mounted && expected === candidate.sessionVerifier) {
                writeActiveWindowSession({
                  userId: matched.id,
                  sessionVerifier: expected,
                  unlockedAt: new Date().toISOString(),
                });
                notifyWebView2SessionState(false);
                writeLastActivityTimestamp(Date.now());
                setCurrentUser(matched);
                if (!getActiveAuditSession()) {
                  startAuditSession({
                    userId: matched.id,
                    username: matched.username,
                    userFullName: matched.fullName,
                    userRole: matched.role,
                    idleMinutesConfigured: normalizeAutoLogoutMinutes(
                      data.settings.autoLogoutMinutes
                    ),
                    summary: 'Khôi phục phiên đăng nhập tự động từ tùy chọn ghi nhớ phiên.',
                  });
                }
                const savedRoute = readLastWorkingRoute(matched.id);
                if (savedRoute?.wasAutoLoggedOut) {
                  setActiveSection(
                    canAccessSection(matched, data.settings.authEnabled, savedRoute.activeSection)
                      ? savedRoute.activeSection
                      : firstAllowedSection(matched, data.settings.authEnabled)
                  );
                  if (savedRoute.selectedSectorFilter) {
                    setSelectedSectorFilter(savedRoute.selectedSectorFilter);
                  }
                  setSelectedSubjectId(savedRoute.selectedSubjectId ?? null);
                  setPendingRestoreRoute(savedRoute);
                  markWorkingRouteRestored(matched.id);
                } else {
                  setActiveSection(firstAllowedSection(matched, data.settings.authEnabled));
                }
              } else {
                clearActiveWindowSession();
                clearSavedSessionKeepUsername();
              }
            } else {
              clearActiveWindowSession();
              clearSavedSessionKeepUsername();
            }
          } else if (lockOnClose) {
            clearSavedSessionKeepUsername();
          }
        } else {
          const orphanedAudit = getActiveAuditSession();
          if (orphanedAudit && !hasActiveWindowMarker(orphanedAudit.sessionId)) {
            const lastAct = readLastActivityTimestamp();
            endAuditSession('WINDOW_CLOSE_LOCK', {
              lastActivityMs: lastAct || undefined,
              endedAtMs: lastAct && lastAct >= orphanedAudit.startedAtMs ? lastAct : Date.now(),
            });
          }
        }

        if (mounted) {
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setSubjects(SEED_SUBJECTS);
        setWantedPersons(SEED_WANTED_PERSONS);
        setOfficers(SEED_OFFICERS);
        setSectors(SEED_SECTORS);
        setLogs(SEED_LOGS);
        setUsers([]);
        setPasswordRequests([]);
        setSettings(DEFAULT_SETTINGS);
        setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const colorTheme = settings.uiColorTheme || 'navy';
    const scaleKeys = [
      '--color-blue-50',
      '--color-blue-100',
      '--color-blue-200',
      '--color-blue-300',
      '--color-blue-400',
      '--color-blue-500',
      '--color-blue-600',
      '--color-blue-700',
      '--color-blue-800',
      '--color-blue-900',
      '--color-blue-950',
    ];

    if (colorTheme === 'custom') {
      root.dataset.colorTheme = 'custom';
      const customVars = buildCustomBlueScaleVars(settings.uiCustomColor || '#1e3a8a');
      for (const [k, v] of Object.entries(customVars)) {
        root.style.setProperty(k, v);
      }
    } else {
      if (colorTheme === 'navy') {
        delete root.dataset.colorTheme;
      } else {
        root.dataset.colorTheme = colorTheme;
      }
      for (const key of scaleKeys) {
        root.style.removeProperty(key);
      }
    }

    // Apply UI transparency (0% - 100%) without lowering text/icon opacity
    const pct = normalizeTransparencyPercent(settings.transparencyPercent);
    const alpha = String(Number((1 - pct / 100).toFixed(3)));
    const blurPx = pct > 0 ? `${Math.round(6 + (pct / 100) * 14)}px` : '0px';
    const surfaceRgb = settings.theme === 'dark' ? '15, 23, 42' : '255, 255, 255';

    root.style.setProperty('--surface-rgb', surfaceRgb);
    root.style.setProperty('--chrome-alpha', alpha);
    root.style.setProperty('--card-alpha', alpha);
    root.style.setProperty('--glass-blur', blurPx);

    if (pct > 0) {
      root.dataset.glassEnabled = 'true';
    } else {
      delete root.dataset.glassEnabled;
    }
  }, [
    settings.theme,
    settings.uiColorTheme,
    settings.uiCustomColor,
    settings.transparencyPercent,
  ]);

  const isAuthRequired = Boolean(settings.authEnabled && !currentUser);

  const hasPermission = useCallback(
    (perm: keyof UserPermissions): boolean => {
      if (!settings.authEnabled) return true;
      if (!currentUser) return false;
      if (currentUser.role === 'ADMIN') return true;
      return Boolean(currentUser.permissions[perm]);
    },
    [settings.authEnabled, currentUser]
  );

  const loginAccount = useCallback(
    async (username: string, password: string, rememberMe = false) => {
      const cleanUser = username.trim().toLowerCase();
      if (!cleanUser || !password) {
        const msg = 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.';
        recordAuditEvent({
          group: 'AUTH_SESSION',
          type: 'LOGIN_FAILED',
          username: cleanUser || '(trống)',
          userFullName: cleanUser || 'Chưa xác định',
          module: 'Xác thực & Phiên',
          targetLabel: cleanUser || '(trống)',
          summary: `Đăng nhập thất bại: ${msg}`,
          status: 'FAILED',
        });
        return { ok: false, error: msg };
      }

      const target = users.find((u) => u.username.toLowerCase() === cleanUser);
      if (target) {
        if (!target.passwordHash) {
          const msg = 'Tài khoản chưa được thiết lập mật khẩu hợp lệ. Vui lòng liên hệ Quản trị viên.';
          recordAuditEvent({
            group: 'AUTH_SESSION',
            type: 'LOGIN_FAILED',
            username: target.username,
            userFullName: target.fullName,
            userRole: target.role,
            module: 'Xác thực & Phiên',
            targetId: target.id,
            targetLabel: target.username,
            summary: `Đăng nhập thất bại: ${msg}`,
            status: 'FAILED',
          });
          return {
            ok: false,
            error: msg,
          };
        }
        if (!target.active) {
          const msg = 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Admin.';
          recordAuditEvent({
            group: 'AUTH_SESSION',
            type: 'LOGIN_FAILED',
            username: target.username,
            userFullName: target.fullName,
            userRole: target.role,
            module: 'Xác thực & Phiên',
            targetId: target.id,
            targetLabel: target.username,
            summary: `Đăng nhập thất bại: ${msg}`,
            status: 'FAILED',
          });
          return { ok: false, error: msg };
        }
        const computed = await hashPassword(password, target.salt);
        if (computed !== target.passwordHash) {
          const msg = 'Tên đăng nhập hoặc mật khẩu không đúng.';
          recordAuditEvent({
            group: 'AUTH_SESSION',
            type: 'LOGIN_FAILED',
            username: target.username,
            userFullName: target.fullName,
            userRole: target.role,
            module: 'Xác thực & Phiên',
            targetId: target.id,
            targetLabel: target.username,
            summary: `Đăng nhập thất bại: Sai mật khẩu cho tài khoản "${target.username}".`,
            status: 'FAILED',
          });
          return { ok: false, error: msg };
        }

        const sessionVerifier = await computeSessionVerifier(target.id, target.passwordHash);
        const now = new Date().toISOString();
        writeActiveWindowSession({
          userId: target.id,
          sessionVerifier,
          unlockedAt: now,
        });
        notifyWebView2SessionState(false);

        const lockOnClose = isWebView2Desktop || settings.lockSessionOnClose !== false;
        if (rememberMe && !lockOnClose) {
          writeSavedAuthPreference({
            rememberSession: true,
            savedUsername: target.username,
            userId: target.id,
            sessionVerifier,
            savedAt: now,
          });
        } else {
          writeSavedAuthPreference({
            rememberSession: false,
            savedUsername: target.username,
          });
        }

        writeLastActivityTimestamp(Date.now());
        setCurrentUser(target);
        startAuditSession({
          userId: target.id,
          username: target.username,
          userFullName: target.fullName,
          userRole: target.role,
          idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
        });
        const savedRoute = readLastWorkingRoute(target.id);
        if (savedRoute?.wasAutoLoggedOut) {
          setActiveSection(
            canAccessSection(target, settings.authEnabled, savedRoute.activeSection)
              ? savedRoute.activeSection
              : firstAllowedSection(target, settings.authEnabled)
          );
          if (savedRoute.selectedSectorFilter) {
            setSelectedSectorFilter(savedRoute.selectedSectorFilter);
          }
          setSelectedSubjectId(savedRoute.selectedSubjectId ?? null);
          setPendingRestoreRoute(savedRoute);
          markWorkingRouteRestored(target.id);
        } else {
          setActiveSection(firstAllowedSection(target, settings.authEnabled));
        }
        showToast(`Xin chào ${target.fullName}`);
        return { ok: true };
      }

      // Optional server-side environment admin verification (no open first-run setup)
      try {
        const resp = await fetch('/api/auth/admin-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, password }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          configured?: boolean;
          token?: string;
          error?: string;
          admin?: { username: string; fullName: string; role: 'ADMIN' };
        };

        if (resp.ok && data.ok && data.admin) {
          if (data.token) {
            setAdminApiToken(data.token);
          }
          const salt = generateSalt();
          const passwordHash = await hashPassword(password, salt);
          const now = new Date().toISOString();
          const verifiedAdmin: UserAccount = {
            id: `usr-admin-${cleanUser}`,
            username: data.admin.username,
            fullName: data.admin.fullName || 'Quản trị hệ thống',
            gender: 'Nam',
            phone: '',
            email: '',
            address: settings.unitName,
            rank: 'Chỉ huy',
            role: 'ADMIN',
            passwordHash,
            salt,
            active: true,
            needsPasswordSetup: false,
            permissions: { ...FULL_ADMIN_PERMISSIONS },
            createdAt: now,
            updatedAt: now,
          };
          const nextUsers = [...users, verifiedAdmin];
          setUsers(nextUsers);
          await persistUser(verifiedAdmin, {
            subjects,
            wantedPersons,
            officers,
            sectors,
            logs,
            users: nextUsers,
            passwordRequests,
            settings,
          });

          const sessionVerifier = await computeSessionVerifier(
            verifiedAdmin.id,
            verifiedAdmin.passwordHash
          );
          writeActiveWindowSession({
            userId: verifiedAdmin.id,
            sessionVerifier,
            unlockedAt: now,
          });
          notifyWebView2SessionState(false);

          const lockOnClose = isWebView2Desktop || settings.lockSessionOnClose !== false;
          if (rememberMe && !lockOnClose) {
            writeSavedAuthPreference({
              rememberSession: true,
              savedUsername: verifiedAdmin.username,
              userId: verifiedAdmin.id,
              sessionVerifier,
              savedAt: now,
            });
          } else {
            writeSavedAuthPreference({
              rememberSession: false,
              savedUsername: verifiedAdmin.username,
            });
          }

          writeLastActivityTimestamp(Date.now());
          setCurrentUser(verifiedAdmin);
          startAuditSession({
            userId: verifiedAdmin.id,
            username: verifiedAdmin.username,
            userFullName: verifiedAdmin.fullName,
            userRole: verifiedAdmin.role,
            idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
            summary: 'Đăng nhập thành công bằng tài khoản Quản trị hệ thống.',
          });
          const savedRoute = readLastWorkingRoute(verifiedAdmin.id);
          if (savedRoute?.wasAutoLoggedOut) {
            setActiveSection(savedRoute.activeSection);
            if (savedRoute.selectedSectorFilter) {
              setSelectedSectorFilter(savedRoute.selectedSectorFilter);
            }
            setSelectedSubjectId(savedRoute.selectedSubjectId ?? null);
            setPendingRestoreRoute(savedRoute);
            markWorkingRouteRestored(verifiedAdmin.id);
          } else {
            setActiveSection('dashboard');
          }
          showToast(`Xin chào ${verifiedAdmin.fullName}`);
          return { ok: true };
        }

        if (users.length === 0 && data.configured === false) {
          const msg =
            'Thiết bị mới chưa có tài khoản quản trị. Vui lòng nhập mật khẩu nhà phát triển để tạo tài khoản Admin đầu tiên.';
          recordAuditEvent({
            group: 'AUTH_SESSION',
            type: 'LOGIN_FAILED',
            username: cleanUser,
            userFullName: cleanUser,
            module: 'Xác thực & Phiên',
            targetLabel: cleanUser,
            summary: `Đăng nhập thất bại: Thiết bị mới chưa kích hoạt tài khoản quản trị.`,
            status: 'FAILED',
          });
          return {
            ok: false,
            error: msg,
          };
        }

        const errMsg = data.error || 'Tên đăng nhập hoặc mật khẩu không đúng.';
        recordAuditEvent({
          group: 'AUTH_SESSION',
          type: 'LOGIN_FAILED',
          username: cleanUser,
          userFullName: cleanUser,
          module: 'Xác thực & Phiên',
          targetLabel: cleanUser,
          summary: `Đăng nhập thất bại cho tài khoản "${cleanUser}": ${errMsg}`,
          status: 'FAILED',
        });
        return { ok: false, error: errMsg };
      } catch {
        const msg =
          users.length === 0
            ? 'Thiết bị mới chưa có tài khoản quản trị. Vui lòng nhập mật khẩu nhà phát triển để tạo tài khoản Admin đầu tiên.'
            : 'Tên đăng nhập hoặc mật khẩu không đúng.';
        recordAuditEvent({
          group: 'AUTH_SESSION',
          type: 'LOGIN_FAILED',
          username: cleanUser,
          userFullName: cleanUser,
          module: 'Xác thực & Phiên',
          targetLabel: cleanUser,
          summary: `Đăng nhập thất bại cho tài khoản "${cleanUser}": ${msg}`,
          status: 'FAILED',
        });
        return {
          ok: false,
          error: msg,
        };
      }
    },
    [
      users,
      subjects,
      wantedPersons,
      officers,
      sectors,
      logs,
      passwordRequests,
      settings,
      showToast,
    ]
  );

  const verifyDeveloperInstallPassword = useCallback(
    async (developerPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!developerPassword.trim()) {
        return { ok: false, error: 'Vui lòng nhập mật khẩu của nhà phát triển.' };
      }
      try {
        const resp = await fetch('/api/auth/verify-developer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ developerPassword }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          setupToken?: string;
          error?: string;
        };
        if (!resp.ok || !data.ok || !data.setupToken) {
          return {
            ok: false,
            error: data.error || 'Mật khẩu nhà phát triển không chính xác.',
          };
        }
        setDeveloperSetupToken(data.setupToken);
        showToast('Đã xác thực quyền nhà phát triển cho thiết bị mới');
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Không thể kết nối máy chủ để kiểm tra mật khẩu nhà phát triển.',
        };
      }
    },
    [showToast]
  );

  const setupFirstAdminWithDeveloperToken = useCallback(
    async (
      username: string,
      fullName: string,
      password: string,
      rememberMe = false
    ): Promise<{ ok: boolean; error?: string; recoveryCode?: string }> => {
      if (users.length > 0) {
        return {
          ok: false,
          error: 'Thiết bị này đã có tài khoản. Vui lòng đăng nhập bằng tài khoản hiện có.',
        };
      }
      if (!developerSetupToken) {
        return {
          ok: false,
          error: 'Vui lòng xác thực mật khẩu nhà phát triển trước khi tạo tài khoản Admin đầu tiên.',
        };
      }

      const cleanUser = username.trim().toLowerCase();
      const cleanFullName = fullName.trim();
      if (!/^[a-z0-9._-]{3,24}$/.test(cleanUser)) {
        return {
          ok: false,
          error: 'Tên đăng nhập 3–24 ký tự, chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới.',
        };
      }
      if (!cleanFullName) {
        return { ok: false, error: 'Vui lòng nhập họ và tên Quản trị viên.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Mật khẩu Admin phải có ít nhất 6 ký tự.' };
      }

      try {
        const resp = await fetch('/api/auth/setup-first-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            setupToken: developerSetupToken,
            username: cleanUser,
            fullName: cleanFullName,
            password,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          token?: string;
          installId?: string;
          activatedAt?: string;
          error?: string;
          admin?: { username: string; fullName: string; role: 'ADMIN' };
        };
        if (!resp.ok || !data.ok || !data.admin) {
          if (resp.status === 401) {
            setDeveloperSetupToken(null);
          }
          return {
            ok: false,
            error: data.error || 'Không thể khởi tạo tài khoản Admin đầu tiên.',
          };
        }

        if (data.token) {
          setAdminApiToken(data.token);
        }
        setDeveloperSetupToken(null);

        const salt = generateSalt();
        const passwordHash = await hashPassword(password, salt);
        const recoveryCode = generateRecoveryCode();
        const recoverySalt = generateSalt();
        const recoveryCodeHash = await hashRecoveryCode(recoveryCode, recoverySalt);
        const now = new Date().toISOString();

        const adminAccount: UserAccount = {
          id: `usr-admin-${cleanUser}-${Date.now()}`,
          username: data.admin.username,
          fullName: data.admin.fullName || cleanFullName,
          gender: 'Nam',
          phone: '',
          email: '',
          address: settings.unitName,
          rank: 'Chỉ huy',
          role: 'ADMIN',
          passwordHash,
          salt,
          recoveryCodeHash,
          recoveryCodeSalt: recoverySalt,
          active: true,
          needsPasswordSetup: false,
          permissions: { ...FULL_ADMIN_PERMISSIONS },
          createdAt: now,
          updatedAt: now,
        };

        const nextUsers = [adminAccount];
        setUsers(nextUsers);
        await persistUser(adminAccount, {
          subjects,
          wantedPersons,
          officers,
          sectors,
          logs,
          users: nextUsers,
          passwordRequests,
          settings,
        });

        const sessionVerifier = await computeSessionVerifier(
          adminAccount.id,
          adminAccount.passwordHash
        );
        writeActiveWindowSession({
          userId: adminAccount.id,
          sessionVerifier,
          unlockedAt: now,
        });
        notifyWebView2SessionState(false);

        if (data.installId) {
          const activatedAt = data.activatedAt || now;
          writeInstallActivation({
            installId: data.installId,
            activatedAt,
          });
          setDeviceActivatedAt(activatedAt);
        }

        const lockOnClose = isWebView2Desktop || settings.lockSessionOnClose !== false;
        if (rememberMe && !lockOnClose) {
          writeSavedAuthPreference({
            rememberSession: true,
            savedUsername: adminAccount.username,
            userId: adminAccount.id,
            sessionVerifier,
            savedAt: now,
          });
        } else {
          writeSavedAuthPreference({
            rememberSession: false,
            savedUsername: adminAccount.username,
          });
        }

        writeLastActivityTimestamp(Date.now());
        setCurrentUser(adminAccount);
        startAuditSession({
          userId: adminAccount.id,
          username: adminAccount.username,
          userFullName: adminAccount.fullName,
          userRole: adminAccount.role,
          idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
          summary: 'Khởi tạo thiết bị & đăng nhập tài khoản Quản trị đầu tiên.',
        });
        setNewlyIssuedRecoveryCode(recoveryCode);
        setActiveSection('dashboard');
        showToast(`Đã tạo tài khoản Quản trị ${adminAccount.fullName}`);
        return { ok: true, recoveryCode };
      } catch {
        return {
          ok: false,
          error: 'Không thể kết nối máy chủ để tạo tài khoản Admin đầu tiên.',
        };
      }
    },
    [
      users.length,
      developerSetupToken,
      subjects,
      wantedPersons,
      officers,
      sectors,
      logs,
      passwordRequests,
      settings,
      showToast,
    ]
  );



  const performAutoLogout = useCallback(
    (opts?: { skipBroadcast?: boolean }) => {
      const uid = currentUserRef.current?.id;
      triggerBeforeAutoLogoutFlush();
      const hadDrafts = uid ? hasAnyDrafts(uid) : false;
      if (uid) {
        const existingRoute = readLastWorkingRoute(uid);
        if (existingRoute) {
          saveLastWorkingRoute(uid, { ...existingRoute, wasAutoLoggedOut: true });
        }
      }
      if (!opts?.skipBroadcast || getActiveAuditSession()) {
        endAuditSession('AUTO_LOGOUT_IDLE', {
          idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
          lastActivityMs: readLastActivityTimestamp() || undefined,
          metadata: {
            autoSavedDraft: true,
            hadUnsavedDrafts: hadDrafts,
          },
        });
      }
      clearActiveWindowSession();
      clearSavedSessionKeepUsername();
      notifyWebView2SessionState(true);
      setAdminApiToken(null);
      setDeveloperSetupToken(null);
      setIdleWarningSeconds(null);
      setCurrentUser(null);
      setSelectedSubjectId(null);
      if (!opts?.skipBroadcast) {
        broadcastAutoLogoutEvent(uid);
      }
      showToast(
        'Đã tự động thoát tài khoản do không sử dụng. Tài liệu đang sửa đã được lưu nháp.',
        'info'
      );
    },
    [settings.autoLogoutMinutes, showToast]
  );

  const extendActiveSession = useCallback(() => {
    const wasWarning = idleWarningRef.current !== null;
    writeLastActivityTimestamp(Date.now());
    setIdleWarningSeconds(null);
    if (wasWarning) {
      recordAuditEvent({
        group: 'TIME_IDLE',
        type: 'IDLE_WARNING_EXTENDED',
        module: 'Hẹn giờ & An toàn phiên',
        summary: 'Người dùng xác nhận tiếp tục phiên làm việc trước khi hết thời gian chờ nhàn rỗi.',
        idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
        lastActivityAt: new Date().toISOString(),
        status: 'INFO',
      });
    }
  }, [settings.autoLogoutMinutes]);

  const triggerAutoLogoutNow = useCallback(() => {
    performAutoLogout();
  }, [performAutoLogout]);

  const logoutAccount = useCallback(() => {
    endAuditSession('LOGOUT_MANUAL', {
      idleMinutesConfigured: normalizeAutoLogoutMinutes(settings.autoLogoutMinutes),
      lastActivityMs: readLastActivityTimestamp() || undefined,
    });
    clearActiveWindowSession();
    clearSavedSessionKeepUsername();
    notifyWebView2SessionState(true);
    setAdminApiToken(null);
    setDeveloperSetupToken(null);
    setIdleWarningSeconds(null);
    setCurrentUser(null);
    setSelectedSubjectId(null);
    showToast('Đã khóa phiên làm việc', 'info');
  }, [settings.autoLogoutMinutes, showToast]);

  // Global Inactivity Timer + Multi-tab Activity Sync
  useEffect(() => {
    const autoLogoutMinutes = normalizeAutoLogoutMinutes(settings.autoLogoutMinutes);
    const shouldTrack = settings.authEnabled && Boolean(currentUser) && !isLoading && autoLogoutMinutes > 0;
    if (!shouldTrack) {
      setIdleWarningSeconds(null);
      return;
    }

    const timeoutMs = autoLogoutMinutes * 60 * 1000;
    const warningWindowMs = 30 * 1000;

    // Ensure fresh activity baseline when tracking starts or timeout changes
    const existingTs = readLastActivityTimestamp();
    if (!existingTs || Date.now() - existingTs >= timeoutMs) {
      writeLastActivityTimestamp(Date.now());
    }

    let lastWriteTs = 0;
    const handleUserActivity = () => {
      // While the 30-second countdown modal is open, require explicit button click
      if (idleWarningRef.current !== null) return;
      const now = Date.now();
      if (now - lastWriteTs >= 1000) {
        lastWriteTs = now;
        writeLastActivityTimestamp(now);
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    for (const evt of activityEvents) {
      window.addEventListener(evt, handleUserActivity, { capture: true, passive: true });
    }

    const checkInactivity = () => {
      const now = Date.now();
      const lastTs = readLastActivityTimestamp() || now;
      const elapsed = now - lastTs;
      const remaining = timeoutMs - elapsed;

      if (remaining <= 0) {
        performAutoLogout();
        return;
      }

      if (remaining <= warningWindowMs) {
        const secs = Math.max(1, Math.ceil(remaining / 1000));
        setIdleWarningSeconds(secs);
      } else if (idleWarningRef.current !== null) {
        setIdleWarningSeconds(null);
      }
    };

    const intervalId = window.setInterval(checkInactivity, 1000);

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_TIMESTAMP_KEY) {
        const now = Date.now();
        const lastTs = readLastActivityTimestamp();
        if (lastTs && timeoutMs - (now - lastTs) > warningWindowMs && idleWarningRef.current !== null) {
          setIdleWarningSeconds(null);
        }
      } else if (e.key === AUTO_LOGOUT_SYNC_KEY && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue) as { userId?: string };
          if (!payload.userId || payload.userId === currentUserRef.current?.id) {
            performAutoLogout({ skipBroadcast: true });
          }
        } catch {
          performAutoLogout({ skipBroadcast: true });
        }
      }
    };
    window.addEventListener('storage', handleStorageSync);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorageSync);
      for (const evt of activityEvents) {
        window.removeEventListener(evt, handleUserActivity, { capture: true });
      }
    };
  }, [settings.authEnabled, settings.autoLogoutMinutes, currentUser, isLoading, performAutoLogout]);

  const deactivateDevice = useCallback(
    async (developerPassword?: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (adminApiToken) {
          headers.Authorization = `Bearer ${adminApiToken}`;
        }
        const resp = await fetch('/api/auth/deactivate-device', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            developerPassword: developerPassword?.trim() || undefined,
          }),
        });
        if (!resp.ok) {
          const errData = (await resp.json().catch(() => ({}))) as { error?: string };
          return {
            ok: false,
            error:
              errData.error ||
              'Cần đăng nhập Admin máy chủ hoặc nhập mật khẩu nhà phát triển để hủy kích hoạt.',
          };
        }

        clearInstallActivation();
        clearActiveWindowSession();
        writeSavedAuthPreference(null);
        void clearRememberedCredential();
        notifyWebView2SessionState(true);

        const nextState = {
          subjects,
          wantedPersons,
          officers,
          sectors,
          logs,
          users: [],
          passwordRequests,
          settings,
        };
        await replaceAllDatabase(nextState);
        setUsers([]);
        setCurrentUser(null);
        setAdminApiToken(null);
        setDeveloperSetupToken(null);
        setDeviceActivatedAt(null);
        setSelectedSubjectId(null);
        showToast(
          'Đã hủy kích hoạt thiết bị. Lần mở tiếp theo yêu cầu kích hoạt lại.',
          'info'
        );
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Không thể kết nối máy chủ để hủy kích hoạt thiết bị.',
        };
      }
    },
    [
      adminApiToken,
      subjects,
      wantedPersons,
      officers,
      sectors,
      logs,
      passwordRequests,
      settings,
      showToast,
    ]
  );

  useEffect(() => {
    const unsubscribe = subscribeWebView2HostMessages(() => {
      if (getActiveAuditSession()) {
        endAuditSession('WINDOW_CLOSE_LOCK', {
          lastActivityMs: readLastActivityTimestamp() || undefined,
        });
      }
      clearActiveWindowSession();
      clearSavedSessionKeepUsername();
      setAdminApiToken(null);
      setDeveloperSetupToken(null);
      setCurrentUser(null);
      setSelectedSubjectId(null);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isWebView2Desktop && settings.lockSessionOnClose === false) return;
    const handlePageHide = () => {
      clearSavedSessionKeepUsername();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isWebView2Desktop, settings.lockSessionOnClose]);

  const changePasswordAtLogin = useCallback(
    async (
      username: string,
      currentPassword: string,
      newPassword: string,
      note: string
    ): Promise<{ ok: boolean; immediate?: boolean; error?: string }> => {
      const cleanUser = username.trim().toLowerCase();
      if (!cleanUser) {
        return { ok: false, error: 'Vui lòng nhập tên đăng nhập.' };
      }
      const target = users.find((u) => u.username.toLowerCase() === cleanUser);
      if (!target) {
        return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu hiện tại không đúng.' };
      }
      if (target.needsPasswordSetup || !target.passwordHash) {
        return { ok: false, error: 'Tài khoản chưa được kích hoạt mật khẩu.' };
      }
      if (!target.active) {
        return { ok: false, error: 'Tài khoản đang bị tạm khóa. Vui lòng liên hệ Admin.' };
      }
      const checkOld = await hashPassword(currentPassword, target.salt);
      if (checkOld !== target.passwordHash) {
        return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu hiện tại không đúng.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
      }
      if (newPassword === currentPassword) {
        return { ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
      }

      const newSalt = generateSalt();
      const newPasswordHash = await hashPassword(newPassword, newSalt);

      if (target.role === 'ADMIN') {
        const updatedAdmin: UserAccount = {
          ...target,
          passwordHash: newPasswordHash,
          salt: newSalt,
          updatedAt: new Date().toISOString(),
        };
        const nextUsers = users.map((u) => (u.id === target.id ? updatedAdmin : u));
        setUsers(nextUsers);
        const savedPref = readSavedAuthPreference();
        if (savedPref?.userId === target.id) {
          clearSavedSessionKeepUsername();
        }
        void clearRememberedCredentialIfMatches(updatedAdmin.username);
        await persistUser(updatedAdmin, {
          subjects,
          wantedPersons,
          officers,
          sectors,
          logs,
          users: nextUsers,
          passwordRequests,
          settings,
        });
        recordAuditEvent({
          group: 'DATA_ACTION',
          type: 'PASSWORD_CHANGE',
          username: updatedAdmin.username,
          userFullName: updatedAdmin.fullName,
          userRole: updatedAdmin.role,
          module: 'Xác thực & Tài khoản',
          targetId: updatedAdmin.id,
          targetLabel: updatedAdmin.username,
          summary: `Đổi mật khẩu tài khoản Quản trị (${updatedAdmin.username}) trực tiếp tại màn hình đăng nhập.`,
          status: 'SUCCESS',
        });
        showToast('Đã đổi mật khẩu Quản trị viên thành công');
        return { ok: true, immediate: true };
      }

      const reqItem: PasswordChangeRequest = {
        id: `pwreq-${Date.now()}`,
        userId: target.id,
        username: target.username,
        fullName: target.fullName,
        requestType: 'CHANGE_PASSWORD',
        newPasswordHash,
        newSalt,
        note: note.trim() || 'Đổi mật khẩu tại màn hình đăng nhập',
        status: 'PENDING',
        requestedAt: new Date().toISOString(),
      };
      const nextRequests = [reqItem, ...passwordRequests];
      setPasswordRequests(nextRequests);
      await persistPasswordRequest(reqItem, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests: nextRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'PASSWORD_CHANGE',
        username: target.username,
        userFullName: target.fullName,
        userRole: target.role,
        module: 'Xác thực & Tài khoản',
        targetId: target.id,
        targetLabel: target.username,
        summary: `Gửi yêu cầu đổi mật khẩu từ màn hình đăng nhập cho ${target.fullName} (${target.username}).`,
        status: 'INFO',
      });
      showToast('Đã gửi yêu cầu đổi mật khẩu chờ Admin phê duyệt');
      return { ok: true, immediate: false };
    },
    [users, passwordRequests, subjects, wantedPersons, officers, sectors, logs, settings, showToast]
  );

  const requestForgotPasswordAtLogin = useCallback(
    async (
      username: string,
      verificationContact: string,
      newPassword: string,
      note: string
    ): Promise<{ ok: boolean; fullName?: string; error?: string }> => {
      const cleanUser = username.trim().toLowerCase();
      if (!cleanUser) {
        return { ok: false, error: 'Vui lòng nhập tên đăng nhập cần khôi phục.' };
      }
      const target = users.find((u) => u.username.toLowerCase() === cleanUser);
      if (!target) {
        return { ok: false, error: 'Không tìm thấy tài khoản với tên đăng nhập đã nhập.' };
      }
      if (!target.active) {
        return { ok: false, error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Admin.' };
      }
      if (target.role === 'ADMIN') {
        return {
          ok: false,
          error: 'Tài khoản Quản trị viên vui lòng chọn khôi phục bằng Mã khôi phục quản trị.',
        };
      }

      const cleanContact = verificationContact.trim();
      const targetPhoneDigits = (target.phone || '').replace(/\D/g, '');
      const targetEmailLower = (target.email || '').trim().toLowerCase();
      if (targetPhoneDigits || targetEmailLower) {
        const contactDigits = cleanContact.replace(/\D/g, '');
        const contactLower = cleanContact.toLowerCase();
        const phoneMatched = Boolean(
          targetPhoneDigits && contactDigits && contactDigits === targetPhoneDigits
        );
        const emailMatched = Boolean(
          targetEmailLower && contactLower && contactLower === targetEmailLower
        );
        if (!phoneMatched && !emailMatched) {
          return {
            ok: false,
            error: 'Số điện thoại hoặc Email đối chiếu không khớp với thông tin tài khoản đã đăng ký.',
          };
        }
      }

      if (newPassword.length < 6) {
        return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
      }

      const newSalt = generateSalt();
      const newPasswordHash = await hashPassword(newPassword, newSalt);
      const reqItem: PasswordChangeRequest = {
        id: `pwreq-${Date.now()}`,
        userId: target.id,
        username: target.username,
        fullName: target.fullName,
        requestType: 'FORGOT_PASSWORD',
        verificationContact: cleanContact || undefined,
        newPasswordHash,
        newSalt,
        note: note.trim() || 'Quên mật khẩu — yêu cầu Admin cấp lại mật khẩu mới',
        status: 'PENDING',
        requestedAt: new Date().toISOString(),
      };
      const nextRequests = [reqItem, ...passwordRequests];
      setPasswordRequests(nextRequests);
      await persistPasswordRequest(reqItem, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests: nextRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'PASSWORD_CHANGE',
        username: target.username,
        userFullName: target.fullName,
        userRole: target.role,
        module: 'Xác thực & Tài khoản',
        targetId: target.id,
        targetLabel: target.username,
        summary: `Gửi yêu cầu Quên mật khẩu chờ Admin cấp lại mật khẩu cho ${target.fullName} (${target.username}).`,
        status: 'INFO',
      });
      showToast('Đã gửi yêu cầu cấp lại mật khẩu cho Admin phê duyệt');
      return { ok: true, fullName: target.fullName };
    },
    [users, passwordRequests, subjects, wantedPersons, officers, sectors, logs, settings, showToast]
  );

  const resetAdminWithRecoveryKey = useCallback(
    async (
      username: string,
      recoveryCode: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanUser = username.trim().toLowerCase();
      if (!cleanUser) {
        return { ok: false, error: 'Vui lòng nhập tên đăng nhập Quản trị viên.' };
      }
      const target = users.find(
        (u) => u.username.toLowerCase() === cleanUser && u.role === 'ADMIN'
      );
      if (!target) {
        return { ok: false, error: 'Không tìm thấy tài khoản Quản trị viên phù hợp.' };
      }
      if (!target.active) {
        return { ok: false, error: 'Tài khoản Quản trị viên đang bị khóa.' };
      }
      if (!target.recoveryCodeHash || !target.recoveryCodeSalt) {
        return {
          ok: false,
          error: 'Tài khoản Quản trị viên này chưa thiết lập Mã khôi phục.',
        };
      }
      if (!recoveryCode.trim()) {
        return { ok: false, error: 'Vui lòng nhập Mã khôi phục quản trị.' };
      }
      const computedRecovery = await hashRecoveryCode(recoveryCode, target.recoveryCodeSalt);
      if (computedRecovery !== target.recoveryCodeHash) {
        return { ok: false, error: 'Mã khôi phục quản trị không chính xác.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
      }

      const newSalt = generateSalt();
      const newPasswordHash = await hashPassword(newPassword, newSalt);
      const updatedAdmin: UserAccount = {
        ...target,
        passwordHash: newPasswordHash,
        salt: newSalt,
        needsPasswordSetup: false,
        updatedAt: new Date().toISOString(),
      };
      const nextUsers = users.map((u) => (u.id === target.id ? updatedAdmin : u));
      setUsers(nextUsers);

      const savedPref = readSavedAuthPreference();
      if (savedPref?.userId === target.id) {
        clearSavedSessionKeepUsername();
      }
      void clearRememberedCredentialIfMatches(updatedAdmin.username);

      await persistUser(updatedAdmin, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'PASSWORD_CHANGE',
        username: updatedAdmin.username,
        userFullName: updatedAdmin.fullName,
        userRole: updatedAdmin.role,
        module: 'Xác thực & Tài khoản',
        targetId: updatedAdmin.id,
        targetLabel: updatedAdmin.username,
        summary: `Đặt lại mật khẩu Quản trị viên (${updatedAdmin.username}) bằng Mã khôi phục.`,
        status: 'SUCCESS',
      });
      showToast('Đã đặt lại mật khẩu Quản trị viên bằng Mã khôi phục');
      return { ok: true };
    },
    [users, subjects, wantedPersons, officers, sectors, logs, passwordRequests, settings, showToast]
  );

  const regenerateAdminRecoveryCode = useCallback(
    async (
      currentPassword: string
    ): Promise<{ ok: boolean; recoveryCode?: string; error?: string }> => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        return { ok: false, error: 'Chỉ Quản trị viên (Admin) mới có quyền tạo lại mã khôi phục.' };
      }
      const checkOld = await hashPassword(currentPassword, currentUser.salt);
      if (checkOld !== currentUser.passwordHash) {
        return { ok: false, error: 'Mật khẩu Admin hiện tại không chính xác.' };
      }

      const recoveryCode = generateRecoveryCode();
      const recoverySalt = generateSalt();
      const recoveryCodeHash = await hashRecoveryCode(recoveryCode, recoverySalt);
      const updatedAdmin: UserAccount = {
        ...currentUser,
        recoveryCodeHash,
        recoveryCodeSalt: recoverySalt,
        updatedAt: new Date().toISOString(),
      };
      const nextUsers = users.map((u) => (u.id === currentUser.id ? updatedAdmin : u));
      setUsers(nextUsers);
      setCurrentUser(updatedAdmin);
      setNewlyIssuedRecoveryCode(recoveryCode);

      await persistUser(updatedAdmin, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests,
        settings,
      });
      showToast('Đã tạo Mã khôi phục quản trị mới');
      return { ok: true, recoveryCode };
    },
    [currentUser, users, subjects, wantedPersons, officers, sectors, logs, passwordRequests, settings, showToast]
  );

  const createUserAccount = useCallback(
    async (input: {
      username: string;
      fullName: string;
      gender: 'Nam' | 'Nữ';
      phone: string;
      email: string;
      address: string;
      rank?: string;
      role: UserRole;
      officerId?: string;
      password: string;
      permissions: UserPermissions;
    }) => {
      if (settings.authEnabled && currentUser?.role !== 'ADMIN') {
        return { ok: false, error: 'Chỉ Quản trị viên (Admin) mới có quyền cấp tài khoản.' };
      }
      const cleanUser = input.username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,24}$/.test(cleanUser)) {
        return {
          ok: false,
          error: 'Tên đăng nhập 3–24 ký tự, chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới.',
        };
      }
      if (!input.fullName.trim()) {
        return { ok: false, error: 'Vui lòng nhập họ và tên cán bộ.' };
      }
      if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
        return { ok: false, error: 'Tên đăng nhập đã tồn tại.' };
      }
      if (input.password.length < 6) {
        return { ok: false, error: 'Mật khẩu tối thiểu 6 ký tự.' };
      }

      const cleanPhone = input.phone.replace(/\D/g, '');
      const cleanEmail = input.email.trim();
      const cleanAddress = input.address.trim();
      const cleanRank = input.rank?.trim() || (input.role === 'ADMIN' ? 'Chỉ huy' : 'Cán bộ');

      let linkedOfficerId = input.officerId || undefined;
      let nextOfficers = officers;
      let officerToPersist: Officer | null = null;

      if (linkedOfficerId) {
        const existingOfficer = officers.find((o) => o.id === linkedOfficerId);
        if (existingOfficer) {
          officerToPersist = {
            ...existingOfficer,
            fullName: input.fullName.trim(),
            phone: cleanPhone || existingOfficer.phone,
            rank: input.rank?.trim() || existingOfficer.rank,
            position: cleanAddress || existingOfficer.position,
          };
          nextOfficers = officers.map((o) =>
            o.id === existingOfficer.id ? officerToPersist! : o
          );
        }
      } else {
        linkedOfficerId = `off-${Date.now()}`;
        officerToPersist = {
          id: linkedOfficerId,
          badgeCode: `CB-${cleanUser.slice(0, 8).toUpperCase()}`,
          fullName: input.fullName.trim(),
          rank: cleanRank,
          phone: cleanPhone,
          position: cleanAddress || 'Cảnh sát khu vực',
          active: true,
        };
        nextOfficers = [...officers, officerToPersist];
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(input.password, salt);
      const now = new Date().toISOString();
      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        username: cleanUser,
        fullName: input.fullName.trim(),
        gender: input.gender === 'Nữ' ? 'Nữ' : 'Nam',
        phone: cleanPhone,
        email: cleanEmail,
        address: cleanAddress,
        rank: cleanRank,
        role: input.role,
        officerId: linkedOfficerId,
        passwordHash,
        salt,
        active: true,
        needsPasswordSetup: false,
        permissions:
          input.role === 'ADMIN' ? { ...FULL_ADMIN_PERMISSIONS } : { ...input.permissions },
        createdAt: now,
        updatedAt: now,
      };
      const nextUsers = [...users, newUser];
      setUsers(nextUsers);
      if (officerToPersist) {
        setOfficers(nextOfficers);
      }

      const snapshot = {
        subjects,
        wantedPersons,
        officers: nextOfficers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests,
        settings,
      };
      if (officerToPersist) {
        await persistOfficer(officerToPersist, snapshot);
      }
      await persistUser(newUser, snapshot);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'USER_CREATE',
        module: 'Quản trị người dùng',
        targetId: newUser.id,
        targetLabel: `${newUser.username} · ${newUser.fullName}`,
        summary: `Tạo mới tài khoản cán bộ ${newUser.fullName} (${newUser.username}, vai trò ${newUser.role}).`,
      });
      showToast(`Đã lưu tài khoản cán bộ ${newUser.fullName}`);
      return { ok: true, user: newUser };
    },
    [currentUser, users, subjects, wantedPersons, officers, sectors, logs, passwordRequests, settings, showToast]
  );

  const updateUserAccount = useCallback(
    async (
      userId: string,
      updates: {
        fullName?: string;
        gender?: 'Nam' | 'Nữ';
        phone?: string;
        email?: string;
        address?: string;
        rank?: string;
        role?: UserRole;
        officerId?: string;
        active?: boolean;
        permissions?: UserPermissions;
        newPassword?: string;
      }
    ) => {
      if (settings.authEnabled && currentUser?.role !== 'ADMIN') {
        return { ok: false, error: 'Chỉ Quản trị viên (Admin) mới có quyền sửa tài khoản.' };
      }
      const existing = users.find((u) => u.id === userId);
      if (!existing) return { ok: false, error: 'Không tìm thấy tài khoản.' };

      const activeAdmins = users.filter((u) => u.role === 'ADMIN' && u.active);
      const wouldRemoveLastAdmin =
        existing.role === 'ADMIN' &&
        existing.active &&
        activeAdmins.length <= 1 &&
        (updates.active === false || updates.role === 'MEMBER');
      if (wouldRemoveLastAdmin) {
        return { ok: false, error: 'Phải giữ lại ít nhất 01 tài khoản Admin đang hoạt động.' };
      }
      if (existing.username.toLowerCase() === 'admin' && updates.active === false) {
        return { ok: false, error: 'Không thể khóa tài khoản quản trị mặc định (admin).' };
      }

      let passwordHash = existing.passwordHash;
      let salt = existing.salt;
      let needsPasswordSetup = existing.needsPasswordSetup;
      if (updates.newPassword) {
        if (updates.newPassword.length < 6) {
          return { ok: false, error: 'Mật khẩu mới tối thiểu 6 ký tự.' };
        }
        salt = generateSalt();
        passwordHash = await hashPassword(updates.newPassword, salt);
        needsPasswordSetup = false;
      }

      const nextRole = updates.role ?? existing.role;
      const nextFullName = updates.fullName?.trim() || existing.fullName;
      const nextPhone =
        updates.phone !== undefined ? updates.phone.replace(/\D/g, '') : existing.phone;
      const nextEmail = updates.email !== undefined ? updates.email.trim() : existing.email;
      const nextAddress =
        updates.address !== undefined ? updates.address.trim() : existing.address;
      const nextRank = updates.rank !== undefined ? updates.rank.trim() : existing.rank;
      const nextActive = updates.active ?? existing.active;

      let nextOfficerId =
        updates.officerId !== undefined ? updates.officerId || undefined : existing.officerId;
      let nextOfficers = officers;
      let officerToPersist: Officer | null = null;

      if (nextOfficerId) {
        const matchedOfficer = officers.find((o) => o.id === nextOfficerId);
        if (matchedOfficer) {
          officerToPersist = {
            ...matchedOfficer,
            fullName: nextFullName,
            phone: nextPhone || matchedOfficer.phone,
            rank: nextRank !== undefined ? nextRank || matchedOfficer.rank : matchedOfficer.rank,
            position: nextAddress || matchedOfficer.position,
            active: nextActive,
          };
          nextOfficers = officers.map((o) =>
            o.id === matchedOfficer.id ? officerToPersist! : o
          );
        }
      } else if (existing.username.toLowerCase() !== 'admin') {
        nextOfficerId = `off-${Date.now()}`;
        officerToPersist = {
          id: nextOfficerId,
          badgeCode: `CB-${existing.username.slice(0, 8).toUpperCase()}`,
          fullName: nextFullName,
          rank: nextRank || (nextRole === 'ADMIN' ? 'Chỉ huy' : 'Cán bộ'),
          phone: nextPhone,
          position: nextAddress || 'Cảnh sát khu vực',
          active: nextActive,
        };
        nextOfficers = [...officers, officerToPersist];
      }

      const updatedUser: UserAccount = {
        ...existing,
        fullName: nextFullName,
        gender: updates.gender ?? existing.gender ?? 'Nam',
        phone: nextPhone,
        email: nextEmail,
        address: nextAddress,
        rank: nextRank,
        role: nextRole,
        officerId: nextOfficerId,
        active: nextActive,
        needsPasswordSetup,
        permissions:
          nextRole === 'ADMIN'
            ? { ...FULL_ADMIN_PERMISSIONS }
            : updates.permissions ?? existing.permissions,
        passwordHash,
        salt,
        updatedAt: new Date().toISOString(),
      };

      const nextUsers = users.map((u) => (u.id === userId ? updatedUser : u));
      setUsers(nextUsers);
      if (officerToPersist) {
        setOfficers(nextOfficers);
      }
      if (currentUser?.id === userId) {
        setCurrentUser(updatedUser);
      }

      const snapshot = {
        subjects,
        wantedPersons,
        officers: nextOfficers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests,
        settings,
      };
      if (officerToPersist) {
        await persistOfficer(officerToPersist, snapshot);
      }
      await persistUser(updatedUser, snapshot);
      if (updates.newPassword || updatedUser.active === false) {
        void clearRememberedCredentialIfMatches(updatedUser.username);
      }
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'USER_UPDATE',
        module: 'Quản trị người dùng',
        targetId: updatedUser.id,
        targetLabel: `${updatedUser.username} · ${updatedUser.fullName}`,
        summary: `Cập nhật tài khoản ${updatedUser.fullName} (${updatedUser.username})${updates.newPassword ? ' (kèm đặt lại mật khẩu)' : ''}${updates.active === false ? ' (tạm khóa)' : ''}.`,
      });
      showToast(`Đã cập nhật thông tin cán bộ ${updatedUser.fullName}`);
      return { ok: true, user: updatedUser };
    },
    [users, currentUser, subjects, wantedPersons, officers, sectors, logs, passwordRequests, settings, showToast]
  );

  const deleteUserAccount = useCallback(
    async (userId: string) => {
      if (settings.authEnabled && currentUser?.role !== 'ADMIN') {
        return { ok: false, error: 'Chỉ Quản trị viên (Admin) mới có quyền xóa tài khoản.' };
      }
      const target = users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Không tìm thấy tài khoản.' };
      if (target.username.toLowerCase() === 'admin') {
        return { ok: false, error: 'Không thể xóa tài khoản quản trị mặc định (admin).' };
      }
      if (target.id === currentUser?.id) {
        return { ok: false, error: 'Không thể tự xóa tài khoản đang đăng nhập.' };
      }
      const activeAdmins = users.filter((u) => u.role === 'ADMIN' && u.active);
      if (target.role === 'ADMIN' && target.active && activeAdmins.length <= 1) {
        return { ok: false, error: 'Không thể xóa tài khoản Admin cuối cùng.' };
      }

      const nextUsers = users.filter((u) => u.id !== userId);
      const removedOfficerId = target.officerId;
      const nextOfficers = removedOfficerId
        ? officers.filter((o) => o.id !== removedOfficerId)
        : officers;

      setUsers(nextUsers);
      if (removedOfficerId) {
        setOfficers(nextOfficers);
      }

      const snapshot = {
        subjects,
        wantedPersons,
        officers: nextOfficers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests,
        settings,
      };
      if (removedOfficerId) {
        await removeOfficer(removedOfficerId, snapshot);
      }
      await removeUser(userId, snapshot);
      void clearRememberedCredentialIfMatches(target.username);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'USER_DELETE',
        module: 'Quản trị người dùng',
        targetId: target.id,
        targetLabel: `${target.username} · ${target.fullName}`,
        summary: `Xóa tài khoản cán bộ ${target.fullName} (${target.username}).`,
        status: 'WARNING',
      });
      showToast(`Đã xóa tài khoản ${target.fullName} (${target.username})`, 'info');
      return { ok: true };
    },
    [users, currentUser, subjects, wantedPersons, officers, sectors, logs, passwordRequests, settings, showToast]
  );

  const submitPasswordChangeRequest = useCallback(
    async (currentPassword: string, newPassword: string, note: string) => {
      if (!currentUser) {
        return { ok: false, error: 'Vui lòng đăng nhập để thực hiện thao tác này.' };
      }
      const checkOld = await hashPassword(currentPassword, currentUser.salt);
      if (checkOld !== currentUser.passwordHash) {
        return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
      }

      const newSalt = generateSalt();
      const newPasswordHash = await hashPassword(newPassword, newSalt);

      if (currentUser.role === 'ADMIN') {
        const updatedAdmin: UserAccount = {
          ...currentUser,
          passwordHash: newPasswordHash,
          salt: newSalt,
          updatedAt: new Date().toISOString(),
        };
        const nextUsers = users.map((u) => (u.id === currentUser.id ? updatedAdmin : u));
        setUsers(nextUsers);
        setCurrentUser(updatedAdmin);
        await persistUser(updatedAdmin, {
          subjects,
          wantedPersons,
          officers,
          sectors,
          logs,
          users: nextUsers,
          passwordRequests,
          settings,
        });
        void clearRememberedCredentialIfMatches(updatedAdmin.username);
        recordAuditEvent({
          group: 'DATA_ACTION',
          type: 'PASSWORD_CHANGE',
          module: 'Xác thực & Tài khoản',
          targetId: updatedAdmin.id,
          targetLabel: updatedAdmin.username,
          summary: `Quản trị viên ${updatedAdmin.fullName} đã đổi mật khẩu cá nhân.`,
        });
        showToast('Đã đổi mật khẩu Quản trị viên thành công');
        return { ok: true, immediate: true };
      }

      const reqItem: PasswordChangeRequest = {
        id: `pwreq-${Date.now()}`,
        userId: currentUser.id,
        username: currentUser.username,
        fullName: currentUser.fullName,
        requestType: 'CHANGE_PASSWORD',
        newPasswordHash,
        newSalt,
        note: note.trim(),
        status: 'PENDING',
        requestedAt: new Date().toISOString(),
      };
      const nextRequests = [reqItem, ...passwordRequests];
      setPasswordRequests(nextRequests);
      await persistPasswordRequest(reqItem, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests: nextRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'PASSWORD_CHANGE',
        module: 'Xác thực & Tài khoản',
        targetId: reqItem.id,
        targetLabel: currentUser.username,
        summary: `Cán bộ ${currentUser.fullName} gửi yêu cầu đổi mật khẩu chờ Admin duyệt.`,
        status: 'INFO',
      });
      showToast('Đã gửi yêu cầu đổi mật khẩu chờ Admin phê duyệt');
      return { ok: true, immediate: false };
    },
    [currentUser, users, passwordRequests, subjects, wantedPersons, officers, sectors, logs, settings, showToast]
  );

  const reviewPasswordRequest = useCallback(
    async (requestId: string, approve: boolean, reviewNote = '') => {
      if (settings.authEnabled && currentUser?.role !== 'ADMIN') {
        showToast('Chỉ Quản trị viên (Admin) mới có quyền phê duyệt đổi mật khẩu', 'error');
        return;
      }
      const reqItem = passwordRequests.find((r) => r.id === requestId);
      if (!reqItem || reqItem.status !== 'PENDING') return;

      const updatedReq: PasswordChangeRequest = {
        ...reqItem,
        status: approve ? 'APPROVED' : 'REJECTED',
        reviewedAt: new Date().toISOString(),
        reviewedBy: currentUser?.username || 'admin',
        reviewNote: reviewNote.trim() || undefined,
      };
      const nextRequests = passwordRequests.map((r) =>
        r.id === requestId ? updatedReq : r
      );
      setPasswordRequests(nextRequests);

      let nextUsers = users;
      if (approve) {
        const targetUser = users.find((u) => u.id === reqItem.userId);
        if (targetUser) {
          const updatedUser: UserAccount = {
            ...targetUser,
            passwordHash: reqItem.newPasswordHash,
            salt: reqItem.newSalt,
            updatedAt: new Date().toISOString(),
          };
          nextUsers = users.map((u) => (u.id === targetUser.id ? updatedUser : u));
          setUsers(nextUsers);
          await persistUser(updatedUser, {
            subjects,
            wantedPersons,
            officers,
            sectors,
            logs,
            users: nextUsers,
            passwordRequests: nextRequests,
            settings,
          });
          void clearRememberedCredentialIfMatches(updatedUser.username);
        }
      }

      await persistPasswordRequest(updatedReq, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users: nextUsers,
        passwordRequests: nextRequests,
        settings,
      });

      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'PASSWORD_REVIEW',
        module: 'Quản trị người dùng',
        targetId: reqItem.id,
        targetLabel: `${reqItem.username} · ${reqItem.fullName}`,
        summary: `${approve ? 'Phê duyệt' : 'Từ chối'} yêu cầu ${reqItem.requestType === 'FORGOT_PASSWORD' ? 'cấp lại mật khẩu (Quên MK)' : 'đổi mật khẩu'} của ${reqItem.fullName} (${reqItem.username}).`,
        status: approve ? 'SUCCESS' : 'INFO',
      });

      showToast(
        approve
          ? reqItem.requestType === 'FORGOT_PASSWORD'
            ? `Đã phê duyệt cấp lại mật khẩu cho ${reqItem.fullName}`
            : `Đã phê duyệt đổi mật khẩu cho ${reqItem.fullName}`
          : reqItem.requestType === 'FORGOT_PASSWORD'
            ? `Đã từ chối yêu cầu cấp lại mật khẩu của ${reqItem.fullName}`
            : `Đã từ chối yêu cầu đổi mật khẩu của ${reqItem.fullName}`,
        approve ? 'success' : 'info'
      );
    },
    [passwordRequests, currentUser, users, subjects, wantedPersons, officers, sectors, logs, settings, showToast]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next: AppSettings = {
        ...settings,
        ...partial,
        transparencyPercent:
          partial.transparencyPercent !== undefined
            ? normalizeTransparencyPercent(partial.transparencyPercent)
            : normalizeTransparencyPercent(settings.transparencyPercent),
      };
      setSettings(next);
      writeUiAppearancePrefs({
        theme: next.theme,
        uiColorTheme: next.uiColorTheme || 'navy',
        uiCustomColor: next.uiCustomColor || '#1e3a8a',
        transparencyPercent: next.transparencyPercent ?? 0,
      });
      await persistSettings(next, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings: next,
      });

      if (partial.autoLogoutMinutes !== undefined) {
        const prevMin = normalizeAutoLogoutMinutes(settings.autoLogoutMinutes);
        const nextMin = normalizeAutoLogoutMinutes(next.autoLogoutMinutes);
        if (prevMin !== nextMin) {
          updateActiveSessionIdleConfig(nextMin);
          recordAuditEvent({
            group: 'TIME_IDLE',
            type: 'IDLE_TIMER_CONFIG',
            module: 'Hẹn giờ & An toàn phiên',
            targetLabel: nextMin === 0 ? 'Tắt' : `${nextMin} phút`,
            idleMinutesConfigured: nextMin,
            summary:
              nextMin === 0
                ? 'Đã tắt hẹn giờ tự động đăng xuất khi không thao tác.'
                : `Cập nhật hẹn giờ tự động đăng xuất khi không sử dụng: ${nextMin} phút (trước đó: ${prevMin === 0 ? 'Tắt' : `${prevMin} phút`}).`,
            status: 'INFO',
          });
        }
      }

      const changedLabels: string[] = [];
      if (partial.theme !== undefined && partial.theme !== settings.theme) {
        changedLabels.push(`Chế độ ${next.theme === 'dark' ? 'Tối' : 'Sáng'}`);
      }
      if (
        (partial.uiColorTheme !== undefined && partial.uiColorTheme !== settings.uiColorTheme) ||
        (partial.uiCustomColor !== undefined && partial.uiCustomColor !== settings.uiCustomColor)
      ) {
        changedLabels.push(`Màu giao diện (${next.uiColorTheme || 'navy'})`);
      }
      if (
        partial.transparencyPercent !== undefined &&
        normalizeTransparencyPercent(partial.transparencyPercent) !==
          normalizeTransparencyPercent(settings.transparencyPercent)
      ) {
        changedLabels.push(`Độ trong suốt (${next.transparencyPercent ?? 0}%)`);
      }
      if (partial.loginBackgroundDataUrl !== undefined) {
        changedLabels.push(
          partial.loginBackgroundDataUrl ? 'Hình nền đăng nhập tùy chỉnh' : 'Khôi phục nền đăng nhập mặc định'
        );
      }
      if (
        partial.loginBackgroundOverlay !== undefined &&
        partial.loginBackgroundOverlay !== settings.loginBackgroundOverlay
      ) {
        changedLabels.push(`Độ phủ tối nền đăng nhập (${next.loginBackgroundOverlay ?? 45}%)`);
      }
      if (partial.logoDataUrl !== undefined) {
        changedLabels.push(partial.logoDataUrl ? 'Logo đơn vị mới' : 'Logo mặc định');
      }
      if (partial.logoSize !== undefined && partial.logoSize !== settings.logoSize) {
        changedLabels.push(`Kích thước logo (${next.logoSize}px)`);
      }
      if (
        partial.unitName !== undefined ||
        partial.wardName !== undefined ||
        partial.unitStyle !== undefined ||
        partial.wardStyle !== undefined
      ) {
        changedLabels.push('Thông tin đơn vị & địa bàn');
      }
      if (
        partial.authorName !== undefined ||
        partial.authorUnitOrRole !== undefined ||
        partial.authorContact !== undefined ||
        partial.authorNote !== undefined ||
        partial.authorStyle !== undefined ||
        partial.showAuthorFooter !== undefined
      ) {
        changedLabels.push('Thông tin tác giả');
      }
      if (partial.authEnabled !== undefined && partial.authEnabled !== settings.authEnabled) {
        changedLabels.push(`Khóa tài khoản đăng nhập (${next.authEnabled ? 'Bật' : 'Tắt'})`);
      }
      if (
        partial.lockSessionOnClose !== undefined &&
        partial.lockSessionOnClose !== settings.lockSessionOnClose
      ) {
        changedLabels.push(
          `Khóa phiên khi đóng cửa sổ (${next.lockSessionOnClose !== false ? 'Bật' : 'Tắt'})`
        );
      }
      if (
        partial.subjectGroupOptions !== undefined ||
        partial.subjectTypeOptions !== undefined ||
        partial.managementCategories !== undefined
      ) {
        changedLabels.push('Danh mục nhóm/loại/diện quản lý đối tượng');
      }
      if (partial.pinEnabled !== undefined && partial.pinEnabled !== settings.pinEnabled) {
        changedLabels.push(`Khóa mã PIN cục bộ (${next.pinEnabled ? 'Bật' : 'Tắt'})`);
      }

      if (changedLabels.length > 0) {
        for (const label of changedLabels) {
          pendingAppearanceFieldsRef.current.add(label);
        }
        if (appearanceAuditTimerRef.current !== null) {
          window.clearTimeout(appearanceAuditTimerRef.current);
        }
        appearanceAuditTimerRef.current = window.setTimeout(() => {
          appearanceAuditTimerRef.current = null;
          const items = Array.from(pendingAppearanceFieldsRef.current);
          pendingAppearanceFieldsRef.current.clear();
          if (items.length === 0) return;
          recordAuditEvent({
            group: 'DATA_ACTION',
            type: 'SETTINGS_APPEARANCE',
            module: 'Quản trị & Cấu hình',
            targetLabel: items.slice(0, 2).join(', '),
            summary: `Cập nhật cấu hình hệ thống / giao diện: ${items.join(', ')}.`,
            status: 'INFO',
          });
        }, 900);
      }
    },
    [settings, subjects, wantedPersons, officers, sectors, logs, users, passwordRequests]
  );

  const toggleTheme = useCallback(async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    await updateSettings({ theme: nextTheme });
  }, [settings.theme, updateSettings]);

  const enablePin = useCallback(
    async (newPin: string) => {
      const hashed = await hashPin(newPin);
      await updateSettings({ pinEnabled: true, pinHash: hashed });
      showToast('Đã bật khóa mã PIN cục bộ');
    },
    [updateSettings, showToast]
  );

  const disablePin = useCallback(async () => {
    await updateSettings({ pinEnabled: false, pinHash: '' });
    showToast('Đã tắt khóa mã PIN cục bộ', 'info');
  }, [updateSettings, showToast]);

  const saveSubjectItem = useCallback(
    async (subject: Subject) => {
      const exists = subjects.some((s) => s.id === subject.id);
      const nextSubjects = exists
        ? subjects.map((s) => (s.id === subject.id ? subject : s))
        : [subject, ...subjects];
      setSubjects(nextSubjects);
      await persistSubject(subject, {
        subjects: nextSubjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: exists ? 'SUBJECT_UPDATE' : 'SUBJECT_CREATE',
        module: 'Hồ sơ đối tượng',
        targetId: subject.id,
        targetLabel: `${subject.fileCode || subject.id} · ${subject.fullName}`,
        summary: `${exists ? 'Cập nhật' : 'Thêm mới'} hồ sơ đối tượng ${subject.fullName}${subject.cccd ? ` (CCCD: ${subject.cccd})` : ''}.`,
      });
      showToast(exists ? 'Đã cập nhật hồ sơ đối tượng' : 'Đã thêm hồ sơ đối tượng mới');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const importSubjectsBatch = useCallback(
    async (incoming: Subject[], overwriteDuplicates: boolean) => {
      const byCccd = new Map<string, Subject>();
      subjects.forEach((s) => {
        const c = s.cccd.trim();
        if (c) byCccd.set(c, s);
      });

      let added = 0;
      let updated = 0;
      let skipped = 0;

      const workingList = [...subjects];

      for (const item of incoming) {
        const key = item.cccd.trim();
        const existing = key ? byCccd.get(key) : undefined;
        if (existing) {
          if (overwriteDuplicates) {
            const merged: Subject = {
              ...existing,
              ...item,
              id: existing.id,
              records: existing.records,
              photoDataUrl: existing.photoDataUrl,
              createdAt: existing.createdAt,
              updatedAt: new Date().toISOString(),
            };
            const idx = workingList.findIndex((s) => s.id === existing.id);
            if (idx >= 0) workingList[idx] = merged;
            if (key) byCccd.set(key, merged);
            updated++;
          } else {
            skipped++;
          }
        } else {
          workingList.unshift(item);
          if (key) byCccd.set(key, item);
          added++;
        }
      }

      setSubjects(workingList);
      await persistManySubjects(workingList, {
        subjects: workingList,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });

      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'SUBJECT_IMPORT_EXCEL',
        module: 'Hồ sơ đối tượng',
        targetLabel: `${incoming.length} dòng Excel`,
        summary: `Nhập danh sách đối tượng từ Excel: ${added} thêm mới, ${updated} cập nhật, ${skipped} bỏ qua.`,
      });
      showToast(`Đã nhập Excel: ${added} mới, ${updated} cập nhật, ${skipped} bỏ qua`);
      return { added, updated, skipped };
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const deleteSubjectItem = useCallback(
    async (id: string) => {
      const target = subjects.find((s) => s.id === id);
      const nextSubjects = subjects.filter((s) => s.id !== id);
      setSubjects(nextSubjects);
      if (selectedSubjectId === id) setSelectedSubjectId(null);
      await removeSubject(id, {
        subjects: nextSubjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'SUBJECT_DELETE',
        module: 'Hồ sơ đối tượng',
        targetId: id,
        targetLabel: target ? `${target.fileCode || target.id} · ${target.fullName}` : id,
        summary: `Xóa hồ sơ đối tượng ${target ? `${target.fullName} (${target.fileCode || id})` : id}.`,
        status: 'WARNING',
      });
      showToast('Đã xóa hồ sơ đối tượng', 'info');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, selectedSubjectId, showToast]
  );

  const saveWantedPersonItem = useCallback(
    async (person: WantedPerson) => {
      const exists = wantedPersons.some((w) => w.id === person.id);
      const nextWanted = exists
        ? wantedPersons.map((w) => (w.id === person.id ? person : w))
        : [person, ...wantedPersons];
      setWantedPersons(nextWanted);
      await persistWantedPerson(person, {
        subjects,
        wantedPersons: nextWanted,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: exists ? 'WANTED_UPDATE' : 'WANTED_CREATE',
        module: 'Đối tượng truy nã',
        targetId: person.id,
        targetLabel: `${person.cccd || person.id} · ${person.fullName}`,
        summary: `${exists ? 'Cập nhật' : 'Thêm mới'} hồ sơ đối tượng truy nã ${person.fullName}${person.charge ? ` (${person.charge})` : ''}.`,
      });
      showToast(
        exists
          ? 'Đã cập nhật hồ sơ đối tượng truy nã'
          : 'Đã thêm hồ sơ đối tượng truy nã mới'
      );
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const deleteWantedPersonItem = useCallback(
    async (id: string) => {
      const target = wantedPersons.find((w) => w.id === id);
      const nextWanted = wantedPersons.filter((w) => w.id !== id);
      setWantedPersons(nextWanted);
      await removeWantedPerson(id, {
        subjects,
        wantedPersons: nextWanted,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'WANTED_DELETE',
        module: 'Đối tượng truy nã',
        targetId: id,
        targetLabel: target ? `${target.cccd || id} · ${target.fullName}` : id,
        summary: `Xóa hồ sơ đối tượng truy nã ${target ? target.fullName : id}.`,
        status: 'WARNING',
      });
      showToast('Đã xóa hồ sơ đối tượng truy nã', 'info');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const saveOfficerItem = useCallback(
    async (officer: Officer) => {
      const exists = officers.some((o) => o.id === officer.id);
      const nextOfficers = exists
        ? officers.map((o) => (o.id === officer.id ? officer : o))
        : [...officers, officer];
      setOfficers(nextOfficers);
      await persistOfficer(officer, {
        subjects,
        wantedPersons,
        officers: nextOfficers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: exists ? 'OFFICER_UPDATE' : 'OFFICER_CREATE',
        module: 'Khu phố & CSKV',
        targetId: officer.id,
        targetLabel: `${officer.badgeCode} · ${officer.fullName}`,
        summary: `${exists ? 'Cập nhật' : 'Thêm mới'} cán bộ CSKV ${officer.rank ? `${officer.rank} ` : ''}${officer.fullName}.`,
      });
      showToast(exists ? 'Đã cập nhật thông tin cán bộ' : 'Đã thêm cán bộ mới');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const deleteOfficerItem = useCallback(
    async (id: string) => {
      const target = officers.find((o) => o.id === id);
      const nextOfficers = officers.filter((o) => o.id !== id);
      setOfficers(nextOfficers);
      await removeOfficer(id, {
        subjects,
        wantedPersons,
        officers: nextOfficers,
        sectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'OFFICER_DELETE',
        module: 'Khu phố & CSKV',
        targetId: id,
        targetLabel: target ? `${target.badgeCode} · ${target.fullName}` : id,
        summary: `Xóa cán bộ CSKV ${target ? target.fullName : id} khỏi danh sách.`,
        status: 'WARNING',
      });
      showToast('Đã xóa cán bộ khỏi danh sách', 'info');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const saveSectorItem = useCallback(
    async (sector: Sector) => {
      const exists = sectors.some((s) => s.id === sector.id);
      const nextSectors = exists
        ? sectors.map((s) => (s.id === sector.id ? sector : s))
        : [...sectors, sector];
      setSectors(nextSectors);
      await persistSector(sector, {
        subjects,
        wantedPersons,
        officers,
        sectors: nextSectors,
        logs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: exists ? 'SECTOR_UPDATE' : 'SECTOR_CREATE',
        module: 'Khu phố & CSKV',
        targetId: sector.id,
        targetLabel: `${sector.code} · ${sector.name}`,
        summary: `${exists ? 'Cập nhật' : 'Thêm mới'} địa bàn ${sector.name} (Mã: ${sector.code}).`,
      });
      showToast(exists ? 'Đã cập nhật thông tin Tổ dân phố' : 'Đã thêm Tổ dân phố mới');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const saveLogItem = useCallback(
    async (log: ActivityLog) => {
      const exists = logs.some((l) => l.id === log.id);
      const nextLogs = exists
        ? logs.map((l) => (l.id === log.id ? log : l))
        : [log, ...logs];
      setLogs(nextLogs);
      await persistLog(log, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs: nextLogs,
        users,
        passwordRequests,
        settings,
      });
      const subj = subjects.find((s) => s.id === log.subjectId);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: exists ? 'LOG_UPDATE' : 'LOG_CREATE',
        module: 'Nhật ký diễn biến',
        targetId: log.id,
        targetLabel: subj ? `${subj.fullName} · ${log.title}` : log.title,
        summary: `${exists ? 'Cập nhật' : 'Thêm mới'} nhật ký diễn biến: "${log.title}"${subj ? ` (đối tượng: ${subj.fullName})` : ''}.`,
      });
      showToast(exists ? 'Đã cập nhật nhật ký diễn biến' : 'Đã ghi nhật ký diễn biến mới');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const deleteLogItem = useCallback(
    async (id: string) => {
      const target = logs.find((l) => l.id === id);
      const nextLogs = logs.filter((l) => l.id !== id);
      setLogs(nextLogs);
      await removeLog(id, {
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs: nextLogs,
        users,
        passwordRequests,
        settings,
      });
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'LOG_DELETE',
        module: 'Nhật ký diễn biến',
        targetId: id,
        targetLabel: target?.title || id,
        summary: `Xóa bản ghi nhật ký diễn biến${target ? ` "${target.title}"` : ''}.`,
        status: 'WARNING',
      });
      showToast('Đã xóa bản ghi nhật ký', 'info');
    },
    [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]
  );

  const exportJsonBackup = useCallback(() => {
    const content = buildBackupJson({
      subjects,
      wantedPersons,
      officers,
      sectors,
      logs,
      users,
      passwordRequests,
      settings,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `sao-luu-dia-ban-${dateStamp}.json`;
    downloadFile(
      fileName,
      content,
      'application/json;charset=utf-8'
    );
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'BACKUP_EXPORT',
      module: 'Sao lưu & Dữ liệu',
      targetLabel: fileName,
      summary: `Xuất sao lưu toàn bộ dữ liệu (${subjects.length} đối tượng, ${wantedPersons.length} truy nã, ${logs.length} nhật ký) ra tệp ${fileName}.`,
    });
    showToast('Đã xuất tệp sao lưu JSON thành công');
  }, [subjects, wantedPersons, officers, sectors, logs, users, passwordRequests, settings, showToast]);

  const importJsonBackup = useCallback(
    async (rawText: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const parsed = JSON.parse(rawText) as BackupPayload;
        if (
          !parsed ||
          !Array.isArray(parsed.subjects) ||
          !Array.isArray(parsed.officers) ||
          !Array.isArray(parsed.sectors) ||
          !Array.isArray(parsed.logs)
        ) {
          recordAuditEvent({
            group: 'DATA_ACTION',
            type: 'BACKUP_RESTORE',
            module: 'Sao lưu & Dữ liệu',
            summary: 'Khôi phục dữ liệu JSON thất bại: Cấu trúc tệp sao lưu không hợp lệ.',
            status: 'FAILED',
          });
          return { ok: false, error: 'Cấu trúc tệp sao lưu không hợp lệ.' };
        }
        const mergedSettings: AppSettings = normalizeSettings({
          ...settings,
          unitName: parsed.settings?.unitName || settings.unitName,
          wardName: parsed.settings?.wardName || settings.wardName,
          unitStyle: parsed.settings?.unitStyle ?? settings.unitStyle,
          wardStyle: parsed.settings?.wardStyle ?? settings.wardStyle,
          logoDataUrl: parsed.settings?.logoDataUrl ?? settings.logoDataUrl,
          logoSize: parsed.settings?.logoSize ?? settings.logoSize,
          loginBackgroundDataUrl:
            parsed.settings?.loginBackgroundDataUrl ?? settings.loginBackgroundDataUrl,
          loginBackgroundOverlay:
            parsed.settings?.loginBackgroundOverlay ?? settings.loginBackgroundOverlay,
          authorName: parsed.settings?.authorName ?? settings.authorName,
          authorUnitOrRole: parsed.settings?.authorUnitOrRole ?? settings.authorUnitOrRole,
          authorContact: parsed.settings?.authorContact ?? settings.authorContact,
          authorNote: parsed.settings?.authorNote ?? settings.authorNote,
          authorStyle: parsed.settings?.authorStyle ?? settings.authorStyle,
          showAuthorFooter: parsed.settings?.showAuthorFooter ?? settings.showAuthorFooter,
          theme: parsed.settings?.theme || settings.theme,
          uiColorTheme: parsed.settings?.uiColorTheme ?? settings.uiColorTheme,
          uiCustomColor: parsed.settings?.uiCustomColor ?? settings.uiCustomColor,
          transparencyPercent:
            parsed.settings?.transparencyPercent ?? settings.transparencyPercent,
          authEnabled: parsed.settings?.authEnabled ?? settings.authEnabled,
          wantedSeeded: true,
          subjectGroupOptions:
            parsed.settings?.subjectGroupOptions ?? settings.subjectGroupOptions,
          subjectTypeOptions:
            parsed.settings?.subjectTypeOptions ?? settings.subjectTypeOptions,
          managementCategories:
            parsed.settings?.managementCategories ?? settings.managementCategories,
          sampleDataSeeded: false,
        });
        const rawWanted = Array.isArray(parsed.wanted_persons)
          ? parsed.wanted_persons
          : Array.isArray(parsed.wantedPersons)
            ? parsed.wantedPersons
            : wantedPersons;
        const nextState = {
          subjects: normalizeSubjects(parsed.subjects),
          wantedPersons: normalizeWantedPersons(rawWanted),
          officers: parsed.officers,
          sectors: normalizeSectors(parsed.sectors),
          logs: parsed.logs,
          users: Array.isArray(parsed.users)
            ? normalizeUsers(parsed.users, mergedSettings.unitName)
            : users,
          passwordRequests: Array.isArray(parsed.passwordRequests)
            ? parsed.passwordRequests
            : passwordRequests,
          settings: mergedSettings,
        };
        await replaceAllDatabase(nextState);
        setSubjects(nextState.subjects);
        setWantedPersons(nextState.wantedPersons);
        setOfficers(nextState.officers);
        setSectors(nextState.sectors);
        setLogs(nextState.logs);
        setUsers(nextState.users);
        setPasswordRequests(nextState.passwordRequests);
        setSettings(nextState.settings);
        recordAuditEvent({
          group: 'DATA_ACTION',
          type: 'BACKUP_RESTORE',
          module: 'Sao lưu & Dữ liệu',
          summary: `Khôi phục dữ liệu từ tệp sao lưu JSON (${nextState.subjects.length} đối tượng, ${nextState.wantedPersons.length} truy nã, ${nextState.logs.length} nhật ký).`,
          status: 'SUCCESS',
        });
        showToast('Đã khôi phục dữ liệu từ tệp sao lưu');
        return { ok: true };
      } catch {
        recordAuditEvent({
          group: 'DATA_ACTION',
          type: 'BACKUP_RESTORE',
          module: 'Sao lưu & Dữ liệu',
          summary: 'Khôi phục dữ liệu JSON thất bại: Không đọc được định dạng tệp.',
          status: 'FAILED',
        });
        return { ok: false, error: 'Không thể đọc định dạng JSON của tệp đã chọn.' };
      }
    },
    [settings, wantedPersons, users, passwordRequests, showToast]
  );

  const exportSubjectsToCsv = useCallback(
    (filteredList?: Subject[], filenamePrefix = 'danh-sach-doi-tuong') => {
      const target = filteredList ?? subjects;
      const csv = buildSubjectsCsv(
        target,
        sectors,
        officers,
        settings.managementCategories
      );
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `${filenamePrefix}-${dateStamp}.csv`;
      downloadFile(
        fileName,
        csv,
        'text/csv;charset=utf-8'
      );
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'EXPORT_EXCEL_CSV',
        module: 'Hồ sơ đối tượng',
        targetLabel: fileName,
        summary: `Xuất ${target.length} hồ sơ đối tượng ra tệp CSV (${fileName}).`,
      });
      showToast('Đã xuất danh sách đối tượng ra CSV');
    },
    [subjects, sectors, officers, settings.managementCategories, showToast]
  );

  const exportLogsToCsv = useCallback(() => {
    const csv = buildLogsCsv(logs, subjects, sectors, officers);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `nhat-ky-dien-bien-${dateStamp}.csv`;
    downloadFile(
      fileName,
      csv,
      'text/csv;charset=utf-8'
    );
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'EXPORT_EXCEL_CSV',
      module: 'Nhật ký diễn biến',
      targetLabel: fileName,
      summary: `Xuất ${logs.length} bản ghi nhật ký diễn biến ra tệp CSV (${fileName}).`,
    });
    showToast('Đã xuất nhật ký diễn biến ra CSV');
  }, [logs, subjects, sectors, officers, showToast]);

  const exportSubjectsToExcel = useCallback(
    (
      filteredList?: Subject[],
      filenamePrefix = 'danh-sach-doi-tuong',
      _categoryLabel?: ManagementCategory | 'ALL'
    ) => {
      const target = filteredList ?? subjects;
      exportSubjectsExcelFile(
        target,
        sectors,
        officers,
        filenamePrefix,
        settings.managementCategories
      );
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'EXPORT_EXCEL_CSV',
        module: 'Hồ sơ đối tượng',
        targetLabel: `${filenamePrefix}.xlsx`,
        summary: `Xuất ${target.length} hồ sơ đối tượng ra tệp Excel (.xlsx).`,
      });
      showToast(`Đã xuất ${target.length} hồ sơ ra tệp Excel (.xlsx)`);
    },
    [subjects, sectors, officers, settings.managementCategories, showToast]
  );

  const exportLogsToExcel = useCallback(() => {
    exportLogsExcelFile(logs, subjects, sectors, officers);
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'EXPORT_EXCEL_CSV',
      module: 'Nhật ký diễn biến',
      targetLabel: 'nhat-ky-dien-bien.xlsx',
      summary: `Xuất ${logs.length} bản ghi nhật ký diễn biến ra Excel (.xlsx).`,
    });
    showToast('Đã xuất nhật ký diễn biến ra Excel (.xlsx)');
  }, [logs, subjects, sectors, officers, showToast]);

  const exportWantedToCsv = useCallback(
    (filteredList?: WantedPerson[], filenamePrefix = 'danh-sach-doi-tuong-truy-na') => {
      const target = filteredList ?? wantedPersons;
      const csv = buildWantedCsv(target);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `${filenamePrefix}-${dateStamp}.csv`;
      downloadFile(
        fileName,
        csv,
        'text/csv;charset=utf-8'
      );
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'EXPORT_EXCEL_CSV',
        module: 'Đối tượng truy nã',
        targetLabel: fileName,
        summary: `Xuất ${target.length} đối tượng truy nã ra tệp CSV (${fileName}).`,
      });
      showToast(`Đã xuất ${target.length} đối tượng truy nã ra CSV`);
    },
    [wantedPersons, showToast]
  );

  const exportWantedToExcel = useCallback(
    (filteredList?: WantedPerson[], filenamePrefix = 'danh-sach-doi-tuong-truy-na') => {
      const target = filteredList ?? wantedPersons;
      exportWantedExcelFile(target, filenamePrefix);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'EXPORT_EXCEL_CSV',
        module: 'Đối tượng truy nã',
        targetLabel: `${filenamePrefix}.xlsx`,
        summary: `Xuất ${target.length} đối tượng truy nã ra tệp Excel (.xlsx).`,
      });
      showToast(`Đã xuất ${target.length} đối tượng truy nã ra Excel (.xlsx)`);
    },
    [wantedPersons, showToast]
  );

  const exportSectorsOfficersToExcel = useCallback(
    (primaryTab: 'sectors' | 'officers' = 'sectors') => {
      exportSectorsOfficersExcelFile(sectors, officers, subjects, primaryTab);
      recordAuditEvent({
        group: 'DATA_ACTION',
        type: 'EXPORT_EXCEL_CSV',
        module: 'Khu phố & CSKV',
        targetLabel: 'khu-pho-cskv.xlsx',
        summary: `Xuất danh sách Tổ dân phố (${sectors.length}) & CSKV (${officers.length}) ra Excel (.xlsx).`,
      });
      showToast(
        `Đã xuất danh sách Cán bộ (${officers.length}) & Khu phố (${sectors.length}) ra Excel (.xlsx)`
      );
    },
    [sectors, officers, subjects, showToast]
  );

  const resetToSampleData = useCallback(async () => {
    const nextSettings: AppSettings = {
      ...settings,
      unitName: DEFAULT_SETTINGS.unitName,
      wardName: DEFAULT_SETTINGS.wardName,
      sampleDataSeeded: true,
      wantedSeeded: true,
    };
    const nextState = {
      subjects: SEED_SUBJECTS,
      wantedPersons: SEED_WANTED_PERSONS,
      officers: SEED_OFFICERS,
      sectors: SEED_SECTORS,
      logs: SEED_LOGS,
      users,
      passwordRequests,
      settings: nextSettings,
    };
    await replaceAllDatabase(nextState);
    setSubjects(nextState.subjects);
    setWantedPersons(nextState.wantedPersons);
    setOfficers(nextState.officers);
    setSectors(nextState.sectors);
    setLogs(nextState.logs);
    setSettings(nextState.settings);
    setSelectedSubjectId(null);
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'DATA_RESET',
      module: 'Sao lưu & Dữ liệu',
      targetLabel: 'Khôi phục dữ liệu mẫu',
      summary: 'Khôi phục bộ dữ liệu mẫu ban đầu của hệ thống.',
      status: 'WARNING',
    });
    showToast('Đã khôi phục bộ dữ liệu mẫu ban đầu');
  }, [settings, users, passwordRequests, showToast]);

  const clearAllOperationalData = useCallback(async () => {
    const nextSettings: AppSettings = {
      ...settings,
      sampleDataSeeded: false,
      wantedSeeded: true,
    };
    const nextState = {
      subjects: [],
      wantedPersons: [],
      officers: [],
      sectors: [],
      logs: [],
      users,
      passwordRequests,
      settings: nextSettings,
    };
    await replaceAllDatabase(nextState);
    setSubjects([]);
    setWantedPersons([]);
    setOfficers([]);
    setSectors([]);
    setLogs([]);
    setSettings(nextSettings);
    setSelectedSubjectId(null);
    recordAuditEvent({
      group: 'DATA_ACTION',
      type: 'DATA_RESET',
      module: 'Sao lưu & Dữ liệu',
      targetLabel: 'Làm sạch toàn bộ dữ liệu',
      summary: 'Đã làm sạch toàn bộ dữ liệu nghiệp vụ (hồ sơ, truy nã, tổ dân phố, CSKV, nhật ký).',
      status: 'WARNING',
    });
    showToast('Đã làm sạch toàn bộ dữ liệu nghiệp vụ', 'info');
  }, [settings, users, passwordRequests, showToast]);

  return (
    <AppContext.Provider
      value={{
        subjects,
        wantedPersons,
        officers,
        sectors,
        logs,
        users,
        passwordRequests,
        currentUser,
        settings,
        isLoading,
        isAuthRequired,
        activeSection,
        setActiveSection,
        selectedSectorFilter,
        setSelectedSectorFilter,
        selectedSubjectId,
        setSelectedSubjectId: selectSubjectWithAudit,
        toast,
        showToast,
        hasPermission,
        newlyIssuedRecoveryCode,
        dismissIssuedRecoveryCode,
        hasAdminApiToken: Boolean(adminApiToken),
        hasDeveloperSetupAccess: Boolean(developerSetupToken),
        isWebView2Desktop,
        deviceActivatedAt,
        deactivateDevice,
        verifyDeveloperInstallPassword,
        setupFirstAdminWithDeveloperToken,
        loginAccount,
        logoutAccount,
        changePasswordAtLogin,
        requestForgotPasswordAtLogin,
        resetAdminWithRecoveryKey,
        regenerateAdminRecoveryCode,
        createUserAccount,
        updateUserAccount,
        deleteUserAccount,
        submitPasswordChangeRequest,
        reviewPasswordRequest,
        toggleTheme,
        updateSettings,
        enablePin,
        disablePin,
        saveSubjectItem,
        importSubjectsBatch,
        deleteSubjectItem,
        saveWantedPersonItem,
        deleteWantedPersonItem,
        saveOfficerItem,
        deleteOfficerItem,
        saveSectorItem,
        saveLogItem,
        deleteLogItem,
        exportJsonBackup,
        importJsonBackup,
        exportSubjectsToCsv,
        exportLogsToCsv,
        exportSubjectsToExcel,
        exportLogsToExcel,
        exportWantedToCsv,
        exportWantedToExcel,
        exportSectorsOfficersToExcel,
        idleWarningSeconds,
        extendActiveSession,
        triggerAutoLogoutNow,
        pendingRestoreRoute,
        consumePendingRestoreRoute,
        resetToSampleData,
        clearAllOperationalData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp phải được sử dụng bên trong AppProvider');
  return ctx;
}
