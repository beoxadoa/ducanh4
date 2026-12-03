import React, { useEffect, useRef, useState } from 'react';
import {
  User,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  LifeBuoy,
  Lock,
  AlertCircle,
  HelpCircle,
  X,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { readSavedAuthPreference } from '../db/storage';
import {
  clearRememberedCredential,
  readRememberedCredential,
  saveRememberedCredential,
} from '../utils/rememberCredential';
import {
  DEFAULT_APP_LOGO,
  LOGO_BOX_CLASSES,
  getAuthorFontSizeClass,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  getWardFontSizeClass,
  normalizeLoginBackgroundOverlay,
  normalizeLogoSize,
} from '../types';

type AuthMode = 'login' | 'change' | 'forgot';

const DongSonBackgroundPattern: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden select-none"
  >
    <svg
      viewBox="0 0 1000 1000"
      className="h-[115vmin] w-[115vmin] max-w-none opacity-[0.13]"
      fill="none"
    >
      {/* Outer concentric geometric rings */}
      <circle cx="500" cy="500" r="475" stroke="#fde68a" strokeWidth="1.5" strokeDasharray="6 6" />
      <circle cx="500" cy="500" r="452" stroke="#fca5a5" strokeWidth="2.5" />
      <circle cx="500" cy="500" r="420" stroke="#fde68a" strokeWidth="1.2" />
      <circle
        cx="500"
        cy="500"
        r="392"
        stroke="#fecaca"
        strokeWidth="10"
        strokeDasharray="3 13"
      />
      <circle cx="500" cy="500" r="364" stroke="#fca5a5" strokeWidth="2" />
      <circle
        cx="500"
        cy="500"
        r="330"
        stroke="#fde68a"
        strokeWidth="16"
        strokeDasharray="2 18"
      />
      <circle cx="500" cy="500" r="296" stroke="#fca5a5" strokeWidth="2" />
      <circle
        cx="500"
        cy="500"
        r="264"
        stroke="#fecaca"
        strokeWidth="8"
        strokeDasharray="4 10"
      />
      <circle cx="500" cy="500" r="232" stroke="#fde68a" strokeWidth="1.5" />
      <circle
        cx="500"
        cy="500"
        r="196"
        stroke="#fca5a5"
        strokeWidth="12"
        strokeDasharray="2 14"
      />
      <circle cx="500" cy="500" r="160" stroke="#fde68a" strokeWidth="2" />
      <circle cx="500" cy="500" r="122" stroke="#fca5a5" strokeWidth="1.5" />

      {/* Radial bronze drum rays */}
      {Array.from({ length: 16 }).map((_, idx) => {
        const angle = (idx * 360) / 16;
        return (
          <g key={idx} transform={`rotate(${angle} 500 500)`}>
            <polygon
              points="500,378 511,452 500,468 489,452"
              fill="#fde68a"
              fillOpacity="0.65"
            />
            <line
              x1="500"
              y1="232"
              x2="500"
              y2="364"
              stroke="#fecaca"
              strokeWidth="1.2"
              strokeDasharray="4 6"
            />
            <circle cx="500" cy="248" r="4" fill="#fde68a" fillOpacity="0.7" />
          </g>
        );
      })}

      {/* Outer cardinal motif markers */}
      {Array.from({ length: 24 }).map((_, idx) => {
        const angle = (idx * 360) / 24;
        return (
          <g key={`outer-${idx}`} transform={`rotate(${angle} 500 500)`}>
            <path
              d="M492 78 L500 58 L508 78 Z"
              stroke="#fde68a"
              strokeWidth="1.4"
              fill="none"
            />
            <circle cx="500" cy="112" r="3" fill="#fecaca" />
          </g>
        );
      })}

      {/* Center bronze drum star */}
      <circle cx="500" cy="500" r="46" stroke="#fde68a" strokeWidth="2.5" />
      <circle cx="500" cy="500" r="24" fill="#fde68a" fillOpacity="0.45" />
    </svg>
  </div>
);

export const AuthScreen: React.FC = () => {
  const {
    users,
    settings,
    hasDeveloperSetupAccess,
    isWebView2Desktop,
    verifyDeveloperInstallPassword,
    setupFirstAdminWithDeveloperToken,
    loginAccount,
    changePasswordAtLogin,
    requestForgotPasswordAtLogin,
    resetAdminWithRecoveryKey,
  } = useApp();

  const isWindowCloseLockActive = isWebView2Desktop || settings.lockSessionOnClose !== false;
  const savedPref = readSavedAuthPreference();

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState(() => savedPref?.savedUsername || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() =>
    isWindowCloseLockActive ? false : Boolean(savedPref?.rememberSession)
  );
  const [rememberPassword, setRememberPassword] = useState(false);
  const userEditedCredentialsRef = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);

  // New-device Developer Verification & First Admin Setup fields
  const [developerPassword, setDeveloperPassword] = useState('');
  const [showDeveloperPassword, setShowDeveloperPassword] = useState(false);
  const [firstAdminUsername, setFirstAdminUsername] = useState('admin');
  const [firstAdminFullName, setFirstAdminFullName] = useState('');
  const [firstAdminPassword, setFirstAdminPassword] = useState('');
  const [firstAdminConfirm, setFirstAdminConfirm] = useState('');
  const [firstAdminRememberMe, setFirstAdminRememberMe] = useState(true);
  const [showEnvServerLogin, setShowEnvServerLogin] = useState(false);

  // Change / Forgot fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [verificationContact, setVerificationContact] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [useAdminRecovery, setUseAdminRecovery] = useState(false);

  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLogoLoadError(false);
  }, [settings.logoDataUrl]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/env-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { envAdminConfigured?: boolean } | null) => {
        if (active && data?.envAdminConfigured) {
          setEnvAdminConfigured(true);
        }
      })
      .catch(() => {
        // Offline mode: ignore server probe error
      });

    return () => {
      active = false;
    };
  }, []);

  // Auto-detect Admin username when switching to Forgot mode
  const matchedForgotUser = users.find(
    (u) => u.username.toLowerCase() === username.trim().toLowerCase()
  );
  const isAdminForgotFlow = useAdminRecovery || matchedForgotUser?.role === 'ADMIN';

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
    setPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setChangeNote('');
    setVerificationContact('');
    setRecoveryCode('');
    if (nextMode === 'forgot') {
      const target = users.find(
        (u) => u.username.toLowerCase() === username.trim().toLowerCase()
      );
      setUseAdminRecovery(target?.role === 'ADMIN');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!username.trim()) {
      setError('Vui lòng nhập Tài khoản đăng nhập.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập Mật khẩu đăng nhập.');
      return;
    }

    setSubmitting(true);
    const effectiveRememberSession = isWindowCloseLockActive
      ? false
      : rememberMe || rememberPassword;
    const res = await loginAccount(username, password, effectiveRememberSession);
    if (!res.ok) {
      setError(res.error || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.');
      setSubmitting(false);
      return;
    }

    if (rememberPassword) {
      await saveRememberedCredential(username, password);
    } else {
      await clearRememberedCredential();
    }
    setSubmitting(false);
  };

  const handleVerifyDeveloper = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!developerPassword) {
      setError('Vui lòng nhập mật khẩu nhà phát triển.');
      return;
    }
    setSubmitting(true);

    const res = await verifyDeveloperInstallPassword(developerPassword);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Mật khẩu nhà phát triển không chính xác.');
      return;
    }

    setDeveloperPassword('');
    setShowDeveloperPassword(false);
    setSuccessMsg(
      'Xác thực nhà phát triển thành công. Vui lòng tạo tài khoản Quản trị viên (Admin) đầu tiên cho thiết bị này.'
    );
  };

  const handleCreateFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!firstAdminUsername.trim() || !firstAdminFullName.trim()) {
      setError('Vui lòng nhập đầy đủ Tên đăng nhập và Họ tên Quản trị viên.');
      return;
    }
    if (firstAdminPassword !== firstAdminConfirm) {
      setError('Mật khẩu Admin nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    const res = await setupFirstAdminWithDeveloperToken(
      firstAdminUsername,
      firstAdminFullName,
      firstAdminPassword,
      firstAdminRememberMe
    );
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Không thể khởi tạo tài khoản Admin đầu tiên.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!username.trim() || !currentPassword || !newPassword) {
      setError('Vui lòng điền đầy đủ thông tin bắt buộc.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Mật khẩu mới nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    const res = await changePasswordAtLogin(
      username,
      currentPassword,
      newPassword,
      changeNote
    );
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Không thể thực hiện đổi mật khẩu.');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setChangeNote('');
    setSuccessMsg(
      res.immediate
        ? 'Đã đổi mật khẩu Quản trị viên thành công. Bạn có thể đăng nhập bằng mật khẩu mới.'
        : 'Đã gửi yêu cầu đổi mật khẩu thành công. Mật khẩu mới sẽ có hiệu lực sau khi Admin phê duyệt.'
    );
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!username.trim() || !newPassword) {
      setError('Vui lòng nhập tên đăng nhập và mật khẩu mới.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Mật khẩu mới nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    if (isAdminForgotFlow) {
      const res = await resetAdminWithRecoveryKey(username, recoveryCode, newPassword);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || 'Không thể đặt lại mật khẩu Quản trị viên.');
        return;
      }
      setRecoveryCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccessMsg(
        'Đã đặt lại mật khẩu Quản trị viên thành công. Bạn có thể đăng nhập ngay bằng mật khẩu mới.'
      );
      return;
    }

    const res = await requestForgotPasswordAtLogin(
      username,
      verificationContact,
      newPassword,
      changeNote
    );
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Không thể gửi yêu cầu cấp lại mật khẩu.');
      return;
    }
    setVerificationContact('');
    setNewPassword('');
    setConfirmNewPassword('');
    setChangeNote('');
    setSuccessMsg(
      `Đã gửi yêu cầu cấp lại mật khẩu cho tài khoản ${res.fullName || username}. Vui lòng chờ Admin phê duyệt trong mục Quản trị người dùng.`
    );
  };

  const hasAuthorContent =
    settings.showAuthorFooter !== false &&
    Boolean(
      settings.authorName?.trim() ||
        settings.authorUnitOrRole?.trim() ||
        settings.authorContact?.trim() ||
        settings.authorNote?.trim()
    );

  const logoSize = normalizeLogoSize(settings.logoSize);
  const isNewDeviceSetup = users.length === 0 && !showEnvServerLogin;

  useEffect(() => {
    if (isNewDeviceSetup) return;
    let active = true;
    const initialUsername = (savedPref?.savedUsername || '').trim().toLowerCase();
    readRememberedCredential().then((cred) => {
      if (!active || !cred || userEditedCredentialsRef.current) return;
      if (!initialUsername || initialUsername === cred.username.toLowerCase()) {
        setUsername((prev) => (prev.trim() ? prev : cred.username));
        setPassword((prev) => (prev ? prev : cred.password));
        setRememberPassword(true);
      }
    });
    return () => {
      active = false;
    };
  }, [isNewDeviceSetup, savedPref?.savedUsername]);

  const configuredAgency = settings.unitName?.trim();
  const agencyTitle = configuredAgency || 'CƠ QUAN CHỦ QUẢN';
  const configuredWard = settings.wardName?.trim();
  const wardSubtitle =
    configuredWard && configuredWard !== 'Địa bàn cơ sở' ? configuredWard : '';

  const inputBaseClass =
    'w-full rounded-[10px] border bg-white py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#dc2626] focus:ring-2 focus:ring-[#dc2626]/15';

  const hasCustomLoginBg = Boolean(settings.loginBackgroundDataUrl);
  const loginBgOverlayOpacity =
    normalizeLoginBackgroundOverlay(settings.loginBackgroundOverlay) / 100;

  return (
    <div
      className="relative flex min-h-screen flex-col justify-between overflow-x-hidden px-4 py-6 sm:py-8"
      style={
        hasCustomLoginBg
          ? {
              backgroundImage: `url(${settings.loginBackgroundDataUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }
          : {
              background:
                'radial-gradient(circle at 50% 42%, #c9202b 0%, #9f141e 42%, #720b12 78%, #4f060b 100%)',
            }
      }
    >
      {/* Custom Background Scrim OR Subtle Đông Sơn concentric geometric bronze-drum motif */}
      {hasCustomLoginBg ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{ backgroundColor: `rgba(15, 23, 42, ${loginBgOverlayOpacity})` }}
        />
      ) : (
        <DongSonBackgroundPattern />
      )}

      {/* Centered Identity + White Login Card */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center py-4">
        {/* Top Institutional Identity Block */}
        <header className="mb-6 flex max-w-xl flex-col items-center text-center">
          <div className="flex items-center justify-center">
            {!logoLoadError ? (
              <img
                src={settings.logoDataUrl || DEFAULT_APP_LOGO}
                alt={agencyTitle}
                referrerPolicy="no-referrer"
                onError={() => setLogoLoadError(true)}
                className={`${LOGO_BOX_CLASSES[logoSize]} object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.28)]`}
              />
            ) : (
              <div
                className={`${LOGO_BOX_CLASSES[logoSize]} flex items-center justify-center rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-red-900 shadow-lg`}
              >
                <ShieldCheck className="h-8 w-8" />
              </div>
            )}
          </div>

          <h1
            className={`mt-4 font-bold uppercase tracking-[0.06em] text-white drop-shadow-sm text-balance ${getUnitFontSizeClass(settings.unitStyle, 'auth')} ${getTextAppearanceClass({ ...settings.unitStyle, textCase: 'uppercase' })}`}
          >
            {agencyTitle}
          </h1>

          {wardSubtitle && (
            <p
              className={`mt-1.5 font-medium text-white/95 drop-shadow-xs ${getWardFontSizeClass(settings.wardStyle, 'auth')} ${getTextAppearanceClass(settings.wardStyle)}`}
            >
              {wardSubtitle}
            </p>
          )}
        </header>

        {/* Central White Login Card */}
        <main className="w-full max-w-[430px] rounded-[12px] bg-white px-7 py-7 text-slate-900 shadow-[0_22px_55px_rgba(0,0,0,0.36)] sm:px-8 sm:py-8">
          {/* Card Header (shown for device setup or change/forgot password modes) */}
          {(isNewDeviceSetup || mode !== 'login') && (
            <div className="mb-5">
              {!isNewDeviceSetup && mode !== 'login' ? (
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-left text-lg font-bold tracking-tight text-slate-900">
                    {mode === 'change'
                      ? 'Đổi mật khẩu tài khoản'
                      : 'Khôi phục quyền truy cập'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#b91c1c] hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Đăng nhập</span>
                  </button>
                </div>
              ) : (
                <h2 className="text-left text-lg font-bold tracking-tight text-slate-900 sm:text-[19px]">
                  {hasDeveloperSetupAccess
                    ? 'Khởi tạo Quản trị viên đầu tiên'
                    : 'Xác thực cài đặt thiết bị mới'}
                </h2>
              )}
            </div>
          )}

          {/* NEW DEVICE GATE: DEVELOPER VERIFICATION */}
          {isNewDeviceSetup && !hasDeveloperSetupAccess && (
            <form onSubmit={handleVerifyDeveloper} noValidate className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                Thiết bị này chưa có tài khoản quản trị. Vui lòng nhập{' '}
                <strong className="text-slate-900">mật khẩu nhà phát triển</strong> để mở khóa
                khởi tạo tài khoản Admin đầu tiên.
              </p>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showDeveloperPassword ? 'text' : 'password'}
                  autoFocus
                  value={developerPassword}
                  onChange={(e) => setDeveloperPassword(e.target.value)}
                  placeholder="Mật khẩu nhà phát triển"
                  aria-label="Mật khẩu nhà phát triển"
                  className={`${inputBaseClass} pl-10 pr-10 ${
                    developerPassword ? 'border-[#dc2626]' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowDeveloperPassword((prev) => !prev)}
                  aria-label={showDeveloperPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showDeveloperPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#c81e2b] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#b91c1c] active:bg-[#991b1b] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Đang xác thực...' : 'Xác thực cài đặt'}</span>
              </button>

              {envAdminConfigured && (
                <div className="border-t border-slate-100 pt-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setSuccessMsg('');
                      setShowEnvServerLogin(true);
                      setMode('login');
                    }}
                    className="text-xs font-semibold text-[#b91c1c] hover:underline cursor-pointer"
                  >
                    Đăng nhập bằng tài khoản Quản trị máy chủ
                  </button>
                </div>
              )}
            </form>
          )}

          {/* NEW DEVICE SETUP: FIRST ADMIN ACCOUNT */}
          {isNewDeviceSetup && hasDeveloperSetupAccess && (
            <form onSubmit={handleCreateFirstAdmin} noValidate className="space-y-3.5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={firstAdminUsername}
                  onChange={(e) => setFirstAdminUsername(e.target.value)}
                  placeholder="Tên đăng nhập / Số định danh Admin"
                  aria-label="Tên đăng nhập Admin"
                  className={`${inputBaseClass} pl-10 pr-3.5 border-slate-300`}
                />
              </div>

              <div>
                <input
                  type="text"
                  autoFocus
                  value={firstAdminFullName}
                  onChange={(e) => setFirstAdminFullName(e.target.value)}
                  placeholder="Họ và tên Quản trị viên"
                  aria-label="Họ và tên Quản trị viên"
                  className={`${inputBaseClass} px-3.5 border-slate-300`}
                />
              </div>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={firstAdminPassword}
                  onChange={(e) => setFirstAdminPassword(e.target.value)}
                  placeholder="Mật khẩu Admin (tối thiểu 6 ký tự)"
                  aria-label="Mật khẩu Admin"
                  className={`${inputBaseClass} pl-10 pr-10 border-slate-300`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={firstAdminConfirm}
                  onChange={(e) => setFirstAdminConfirm(e.target.value)}
                  placeholder="Nhập lại mật khẩu Admin"
                  aria-label="Nhập lại mật khẩu Admin"
                  className={`${inputBaseClass} px-3.5 border-slate-300`}
                />
              </div>

              {!isWindowCloseLockActive && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
                  <input
                    type="checkbox"
                    checked={firstAdminRememberMe}
                    onChange={(e) => setFirstAdminRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#c81e2b] focus:ring-[#dc2626]"
                  />
                  <span>Lưu đăng nhập trên thiết bị này</span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#c81e2b] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#b91c1c] active:bg-[#991b1b] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Đang khởi tạo...' : 'Tạo tài khoản Admin & Bắt đầu'}</span>
              </button>
            </form>
          )}

          {/* STANDARD LOGIN FORM */}
          {!isNewDeviceSetup && mode === 'login' && (
            <form onSubmit={handleLogin} noValidate className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Input 1: Tài khoản đăng nhập */}
              <div className="relative">
                <User
                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
                    focusedField === 'username' || username.trim()
                      ? 'text-[#b91c1c]'
                      : 'text-slate-400'
                  }`}
                />
                <input
                  type="text"
                  autoComplete="username"
                  autoFocus={!username}
                  value={username}
                  onFocus={() => setFocusedField('username')}
                  onBlur={() => setFocusedField((f) => (f === 'username' ? null : f))}
                  onChange={(e) => {
                    userEditedCredentialsRef.current = true;
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Tài khoản đăng nhập"
                  aria-label="Tài khoản đăng nhập"
                  className={`${inputBaseClass} pl-10 pr-3.5 ${
                    focusedField === 'username' || username.trim().length > 0
                      ? 'border-[#dc2626]'
                      : 'border-slate-300'
                  }`}
                />
              </div>

              {/* Input 2: Mật khẩu */}
              <div className="relative">
                <Lock
                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
                    focusedField === 'password' || password.length > 0
                      ? 'text-[#b91c1c]'
                      : 'text-slate-400'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus={Boolean(username)}
                  value={password}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField((f) => (f === 'password' ? null : f))}
                  onChange={(e) => {
                    userEditedCredentialsRef.current = true;
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Mật khẩu"
                  aria-label="Mật khẩu"
                  className={`${inputBaseClass} pl-10 pr-11 ${
                    focusedField === 'password' || password.length > 0
                      ? 'border-[#dc2626]'
                      : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Remember Password Option */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={rememberPassword}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRememberPassword(checked);
                      if (!checked) {
                        void clearRememberedCredential();
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-[#c81e2b] accent-[#c81e2b] focus:ring-[#dc2626] cursor-pointer"
                  />
                  <span>Ghi nhớ mật khẩu</span>
                </label>
              </div>

              {/* Direct Forgot Password & Change Password Links */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('change')}
                  className="inline-flex items-center gap-1 font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Đổi mật khẩu</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="inline-flex items-center gap-1 font-semibold text-[#b91c1c] transition-colors hover:text-[#991b1b] hover:underline cursor-pointer"
                >
                  <LifeBuoy className="h-3.5 w-3.5" />
                  <span>Quên mật khẩu?</span>
                </button>
              </div>

              {/* Primary Action Button */}
              <button
                type="submit"
                disabled={submitting}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#c81e2b] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#b91c1c] active:bg-[#991b1b] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              </button>

              {/* Help Line Below Button */}
              <p className="pt-1 text-center text-xs leading-relaxed text-slate-600">
                Trường hợp không đăng nhập được, vui lòng xem{' '}
                <button
                  type="button"
                  onClick={() => setHelpModalOpen(true)}
                  className="font-bold text-[#b91c1c] hover:text-[#991b1b] hover:underline focus-visible:outline-none focus-visible:underline cursor-pointer"
                >
                  hướng dẫn
                </button>
              </p>

              {users.length === 0 && showEnvServerLogin && (
                <div className="border-t border-slate-100 pt-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setSuccessMsg('');
                      setShowEnvServerLogin(false);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                  >
                    Quay lại xác thực mật khẩu nhà phát triển
                  </button>
                </div>
              )}
            </form>
          )}

          {/* CHANGE PASSWORD AT LOGIN SCREEN */}
          {!isNewDeviceSetup && mode === 'change' && (
            <form onSubmit={handleChangePassword} noValidate className="space-y-3.5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{successMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#c81e2b] py-2.5 text-xs font-semibold text-white hover:bg-[#b91c1c] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Quay lại đăng nhập</span>
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Admin được cập nhật mật khẩu ngay lập tức. Tài khoản Cán bộ sẽ gửi yêu cầu chờ
                    Admin phê duyệt.
                  </p>

                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Tài khoản đăng nhập"
                      className={`${inputBaseClass} pl-10 pr-3.5 border-slate-300`}
                    />
                  </div>

                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Mật khẩu hiện tại"
                      className={`${inputBaseClass} pl-10 pr-10 border-slate-300`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mật khẩu mới (≥6 ký tự)"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                  </div>

                  <input
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Lý do đổi mật khẩu (tùy chọn)"
                    className={`${inputBaseClass} px-3.5 border-slate-300`}
                  />

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#c81e2b] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#b91c1c] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? 'Đang xử lý...' : 'Xác nhận đổi mật khẩu'}</span>
                  </button>
                </>
              )}
            </form>
          )}

          {/* FORGOT PASSWORD AT LOGIN SCREEN */}
          {!isNewDeviceSetup && mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} noValidate className="space-y-3.5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{successMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#c81e2b] py-2.5 text-xs font-semibold text-white hover:bg-[#b91c1c] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Đăng nhập ngay</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setUseAdminRecovery(false)}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        !isAdminForgotFlow
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Cán bộ (Admin duyệt)
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseAdminRecovery(true)}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isAdminForgotFlow
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Admin (Mã khôi phục)
                    </button>
                  </div>

                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        isAdminForgotFlow
                          ? 'Tên đăng nhập Admin (VD: admin)'
                          : 'Tài khoản đăng nhập'
                      }
                      className={`${inputBaseClass} pl-10 pr-3.5 border-slate-300`}
                    />
                  </div>

                  {isAdminForgotFlow ? (
                    <div className="relative">
                      <LifeBuoy className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                        placeholder="Mã khôi phục (XXXX-XXXX-XXXX)"
                        className={`${inputBaseClass} pl-10 pr-3.5 font-mono uppercase tracking-wider tabular-nums border-slate-300`}
                      />
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={verificationContact}
                      onChange={(e) => setVerificationContact(e.target.value)}
                      placeholder="Số điện thoại / Email đã đăng ký (nếu có)"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mật khẩu mới (≥6 ký tự)"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#c81e2b]"
                    />
                    <span>Hiển thị mật khẩu</span>
                  </label>

                  {!isAdminForgotFlow && (
                    <input
                      type="text"
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder="Ghi chú gửi Quản trị viên (tùy chọn)"
                      className={`${inputBaseClass} px-3.5 border-slate-300`}
                    />
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#c81e2b] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#b91c1c] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {submitting
                        ? 'Đang xử lý...'
                        : isAdminForgotFlow
                          ? 'Đặt lại mật khẩu Admin'
                          : 'Gửi yêu cầu cấp lại mật khẩu'}
                    </span>
                  </button>
                </>
              )}
            </form>
          )}
        </main>
      </div>

      {/* Institutional / Author Footer (if configured) */}
      {hasAuthorContent && (
        <footer className="relative z-10 mx-auto mt-4 w-full max-w-2xl">
          <div
            className={`rounded-xl border border-white/20 bg-black/35 px-5 py-2.5 text-center text-white/95 shadow-lg backdrop-blur-sm ${getAuthorFontSizeClass(settings.authorStyle, 'auth')} ${getTextAppearanceClass(settings.authorStyle)}`}
            style={settings.authorStyle?.color ? { color: settings.authorStyle.color } : undefined}
          >
            {(settings.authorName || settings.authorUnitOrRole) && (
              <p
                className={`font-medium ${settings.authorStyle?.color ? '' : 'text-amber-200'}`}
              >
                {settings.authorName ? `Tác giả: ${settings.authorName}` : 'Thông tin đơn vị'}
                {settings.authorUnitOrRole ? ` · ${settings.authorUnitOrRole}` : ''}
              </p>
            )}
            {settings.authorContact && (
              <p className="mt-0.5 text-[0.92em] text-white/90">{settings.authorContact}</p>
            )}
            {settings.authorNote && (
              <p className="mt-0.5 text-[0.92em] text-white/80">{settings.authorNote}</p>
            )}
          </div>
        </footer>
      )}

      {/* Login Guidance & Account Support Modal */}
      {helpModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-help-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#b91c1c]">
                  <HelpCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="auth-help-modal-title" className="text-base font-bold text-slate-900">
                    Hướng dẫn đăng nhập &amp; Tài khoản
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hỗ trợ xử lý sự cố truy cập hệ thống
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHelpModalOpen(false)}
                aria-label="Đóng hướng dẫn"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">1. Tài khoản đăng nhập hợp lệ</p>
                <p className="mt-1">
                  Sử dụng <strong>Tài khoản đăng nhập</strong> đã được Quản trị viên (Admin) của
                  đơn vị cấp phép.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">2. Kiểm tra bộ gõ &amp; phím Caps Lock</p>
                <p className="mt-1">
                  Đảm bảo tắt phím <strong>Caps Lock</strong> và tạm chuyển bộ gõ sang tiếng Anh
                  khi nhập mật khẩu có ký tự đặc biệt hoặc chữ hoa/thường.
                </p>
              </div>

              {!isWindowCloseLockActive && (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#c81e2b] focus:ring-[#dc2626]"
                  />
                  <span>Lưu trạng thái đăng nhập trên thiết bị này</span>
                </label>
              )}

              {!isNewDeviceSetup && (
                <div className="border-t border-slate-200 pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Thao tác tài khoản ngoại tuyến
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHelpModalOpen(false);
                        switchMode('change');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#b91c1c]" />
                      <span>Đổi mật khẩu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpModalOpen(false);
                        switchMode('forgot');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#b91c1c] transition-colors hover:bg-red-100 cursor-pointer"
                    >
                      <LifeBuoy className="h-3.5 w-3.5" />
                      <span>Quên mật khẩu</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setHelpModalOpen(false)}
                className="rounded-lg bg-[#c81e2b] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#b91c1c] cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
