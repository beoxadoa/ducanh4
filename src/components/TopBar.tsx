import React from 'react';
import { Menu, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NavSection, getTextAppearanceClass, getWardFontSizeClass } from '../types';

interface TopBarProps {
  onOpenMobileNav: () => void;
  onAddSubject: () => void;
  onAddLog: () => void;
  onAddWanted: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Tổng quan địa bàn',
  subjects: 'Hồ sơ đối tượng',
  wanted: 'Danh sách đối tượng truy nã',
  sectors: 'Phân công Cán bộ & Khu phố',
  logs: 'Nhật ký diễn biến & Cư trú',
  'legal-library': 'Thư viện pháp luật',
  reports: 'Thống kê & Báo cáo in',
  settings: 'An toàn cục bộ & Sao lưu',
};

export const TopBar: React.FC<TopBarProps> = ({
  onOpenMobileNav,
  onAddSubject,
  onAddLog,
  onAddWanted,
}) => {
  const { activeSection, settings, hasPermission } = useApp();

  const isLogView = activeSection === 'logs';
  const isWantedView = activeSection === 'wanted';
  const isLegalView = activeSection === 'legal-library';
  const canPerformPrimary = isLegalView
    ? hasPermission('manageLegalLibrary')
    : isWantedView
      ? hasPermission('manageWanted')
      : isLogView
        ? hasPermission('manageLogs')
        : hasPermission('editSubjects');
  const primaryLabel = isLegalView
    ? 'Nhập văn bản'
    : isWantedView
      ? 'Thêm truy nã'
      : isLogView
        ? 'Ghi nhật ký'
        : 'Thêm hồ sơ';
  const handlePrimary = isLegalView
    ? () => {
        window.dispatchEvent(new CustomEvent('legal-library:trigger-import'));
      }
    : isWantedView
      ? onAddWanted
      : isLogView
        ? onAddLog
        : onAddSubject;

  return (
    <header className="ui-chrome-surface no-print flex h-16 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Mở menu điều hướng"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 ${getWardFontSizeClass(settings.wardStyle, 'topbar')} ${getTextAppearanceClass(settings.wardStyle)}`}
            style={settings.wardStyle?.color ? { color: settings.wardStyle.color } : undefined}
          >
            {settings.wardName}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {canPerformPrimary && (
          <button
            type="button"
            onClick={handlePrimary}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{primaryLabel}</span>
          </button>
        )}
      </div>
    </header>
  );
};
