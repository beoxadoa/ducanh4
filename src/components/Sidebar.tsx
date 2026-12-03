import React from 'react';
import {
  LayoutDashboard,
  Users,
  MapPin,
  ClipboardList,
  Scale,
  FileBarChart2,
  Settings,
  ShieldAlert,
  Sun,
  Moon,
  LogOut,
  KeyRound,
  X,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_APP_LOGO,
  NavSection,
  SIDEBAR_LOGO_CLASSES,
  UserPermissions,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  normalizeLogoSize,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenChangePassword: () => void;
  onOpenSoftwareInfo: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: keyof UserPermissions;
}[] = [
  { id: 'dashboard', label: 'Tổng quan địa bàn', icon: LayoutDashboard, permission: 'viewDashboard' },
  { id: 'subjects', label: 'Hồ sơ đối tượng', icon: Users, permission: 'viewSubjects' },
  { id: 'wanted', label: 'Đối tượng truy nã', icon: ShieldAlert, permission: 'viewWanted' },
  { id: 'sectors', label: 'Cán bộ & Khu phố', icon: MapPin, permission: 'manageSectors' },
  { id: 'logs', label: 'Nhật ký diễn biến', icon: ClipboardList, permission: 'manageLogs' },
  { id: 'legal-library', label: 'Thư viện pháp luật', icon: Scale, permission: 'viewLegalLibrary' },
  { id: 'reports', label: 'Thống kê & In ấn', icon: FileBarChart2, permission: 'exportReports' },
  { id: 'settings', label: 'Quản trị & Sao lưu', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  onOpenChangePassword,
  onOpenSoftwareInfo,
}) => {
  const {
    activeSection,
    setActiveSection,
    settings,
    toggleTheme,
    currentUser,
    logoutAccount,
    hasPermission,
    subjects,
    wantedPersons,
    passwordRequests,
  } = useApp();

  const pendingPasswordCount =
    currentUser?.role === 'ADMIN'
      ? passwordRequests.filter((r) => r.status === 'PENDING').length
      : 0;

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.id === 'settings') {
      return currentUser?.role === 'ADMIN' || hasPermission('manageSettings');
    }
    return item.permission ? hasPermission(item.permission) : true;
  });

  const handleSelect = (id: NavSection) => {
    setActiveSection(id);
    onCloseMobile();
  };

  const sidebarBody = (
    <div className="ui-chrome-surface flex h-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={settings.logoDataUrl || DEFAULT_APP_LOGO}
            alt={settings.unitName}
            referrerPolicy="no-referrer"
            className={`${SIDEBAR_LOGO_CLASSES[normalizeLogoSize(settings.logoSize)]} shrink-0 object-contain`}
          />
          <div className="min-w-0">
            <p
              className={`truncate font-semibold text-slate-900 dark:text-slate-100 ${getUnitFontSizeClass(settings.unitStyle, 'sidebar')} ${getTextAppearanceClass(settings.unitStyle)}`}
              style={settings.unitStyle?.color ? { color: settings.unitStyle.color } : undefined}
            >
              {settings.unitName}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Quản lý địa bàn offline
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng thanh điều hướng"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Điều hướng chính">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-900 text-white dark:bg-blue-600 dark:text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'subjects' && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {subjects.length}
                </span>
              )}
              {item.id === 'wanted' && wantedPersons.length > 0 && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isActive ? 'text-amber-200' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {wantedPersons.length}
                </span>
              )}
              {item.id === 'settings' && pendingPasswordCount > 0 && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isActive ? 'text-amber-200' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  +{pendingPasswordCount}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenSoftwareInfo();
          }}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap"
        >
          <span className="flex items-center gap-3 min-w-0">
            <Info className="h-4 w-4 shrink-0" />
            <span className="truncate">Tác giả</span>
          </span>
        </button>
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-1.5 dark:border-slate-800">
        {currentUser && (
          <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {currentUser.rank ? `${currentUser.rank} ${currentUser.fullName}` : currentUser.fullName}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono">{currentUser.username}</span> ·{' '}
              {currentUser.role === 'ADMIN' ? 'Quản trị hệ thống' : 'Cán bộ địa bàn'}
            </p>
          </div>
        )}

        <div className="px-1">
          <PWAInstallButton compact />
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {settings.theme === 'dark' ? (
            <>
              <Sun className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Chế độ sáng</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 shrink-0 text-slate-600" />
              <span>Chế độ tối</span>
            </>
          )}
        </button>

        {currentUser && (
          <>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenChangePassword();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>Đổi mật khẩu</span>
            </button>

            <button
              type="button"
              onClick={logoutAccount}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Khóa / Đăng xuất</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden w-64 shrink-0 lg:block">{sidebarBody}</aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw]">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
};
