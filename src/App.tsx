/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { SubjectsView } from './components/SubjectsView';
import { SectorsOfficersView } from './components/SectorsOfficersView';
import { LogsView } from './components/LogsView';
import { LegalLibraryView } from './components/LegalLibraryView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { SubjectDetailDrawer } from './components/SubjectDetailDrawer';
import { SubjectFormModal } from './components/SubjectFormModal';
import { LogFormModal } from './components/LogFormModal';
import { ExcelImportModal } from './components/ExcelImportModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ProfilePrintModal } from './components/ProfilePrintModal';
import { WantedPersonsView } from './components/WantedPersonsView';
import { WantedPersonFormModal } from './components/WantedPersonFormModal';
import { RecoveryCodeModal } from './components/RecoveryCodeModal';
import { SoftwareInfoModal } from './components/SoftwareInfoModal';
import { IdleTimeoutWarningModal } from './components/IdleTimeoutWarningModal';
import { Subject, WantedPerson, getAuthorFontSizeClass, getTextAppearanceClass } from './types';
import {
  WorkingModalRoute,
  hasAnyDrafts,
  readLastWorkingRoute,
  registerBeforeAutoLogoutFlush,
  saveLastWorkingRoute,
} from './utils/draftManager';

const AppWorkspace: React.FC = () => {
  const {
    subjects,
    wantedPersons,
    currentUser,
    settings,
    isLoading,
    isAuthRequired,
    activeSection,
    selectedSectorFilter,
    selectedSubjectId,
    setSelectedSubjectId,
    hasPermission,
    pendingRestoreRoute,
    consumePendingRestoreRoute,
    showToast,
    toast,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [subjectFormOpen, setSubjectFormOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [logFormOpen, setLogFormOpen] = useState(false);
  const [logDefaultSubjectId, setLogDefaultSubjectId] = useState<string | undefined>(
    undefined
  );
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [printingSubject, setPrintingSubject] = useState<Subject | null>(null);
  const [wantedFormOpen, setWantedFormOpen] = useState(false);
  const [editingWanted, setEditingWanted] = useState<WantedPerson | null>(null);
  const [wantedReadOnly, setWantedReadOnly] = useState(false);
  const [softwareInfoOpen, setSoftwareInfoOpen] = useState(false);

  // Restore open modals/documents & notify user after auto-logout re-login
  useEffect(() => {
    if (!pendingRestoreRoute || isAuthRequired || isLoading) return;
    const modal = pendingRestoreRoute.openModal;
    let restoredSomething = Boolean(pendingRestoreRoute.hadDrafts);

    if (modal) {
      if (modal.type === 'subject' && hasPermission('editSubjects')) {
        const matched = modal.entityId
          ? subjects.find((s) => s.id === modal.entityId) || null
          : null;
        setEditingSubject(matched);
        setSubjectFormOpen(true);
        restoredSomething = true;
      } else if (modal.type === 'wanted') {
        const matched = modal.entityId
          ? wantedPersons.find((w) => w.id === modal.entityId) || null
          : null;
        if (modal.readOnly || hasPermission('manageWanted')) {
          setEditingWanted(matched);
          setWantedReadOnly(Boolean(modal.readOnly));
          setWantedFormOpen(true);
          restoredSomething = true;
        }
      } else if (modal.type === 'log' && hasPermission('manageLogs')) {
        setLogDefaultSubjectId(modal.entityId || undefined);
        setLogFormOpen(true);
        restoredSomething = true;
      } else if (modal.type === 'officer' || modal.type === 'sector') {
        restoredSomething = true;
      }
    }

    if (pendingRestoreRoute.selectedSubjectId) {
      restoredSomething = true;
    }

    if (restoredSomething) {
      showToast('Đã khôi phục nội dung đang chỉnh sửa trước khi tự động đăng xuất');
    }
    consumePendingRestoreRoute();
  }, [
    pendingRestoreRoute,
    isAuthRequired,
    isLoading,
    subjects,
    wantedPersons,
    hasPermission,
    consumePendingRestoreRoute,
    showToast,
  ]);

  // Capture working route & open modal state right before auto-logout
  useEffect(() => {
    if (isAuthRequired || isLoading) return;
    const userId = currentUser?.id;

    const persistCurrentRoute = () => {
      const existing = readLastWorkingRoute(userId);
      let openModal: WorkingModalRoute | null = null;
      if (subjectFormOpen) {
        openModal = {
          type: 'subject',
          entityId: editingSubject?.id ?? null,
        };
      } else if (wantedFormOpen) {
        openModal = {
          type: 'wanted',
          entityId: editingWanted?.id ?? null,
          readOnly: wantedReadOnly,
        };
      } else if (logFormOpen) {
        openModal = {
          type: 'log',
          entityId: logDefaultSubjectId ?? null,
        };
      } else if (
        activeSection === 'sectors' &&
        (existing?.openModal?.type === 'officer' || existing?.openModal?.type === 'sector')
      ) {
        openModal = existing.openModal;
      }

      saveLastWorkingRoute(userId, {
        activeSection,
        selectedSubjectId,
        selectedSectorFilter,
        openModal,
        sectorsSubTab: existing?.sectorsSubTab,
        settingsTab: existing?.settingsTab,
        hadDrafts: Boolean(openModal) || hasAnyDrafts(userId),
        wasAutoLoggedOut: false,
      });
    };

    const unregister = registerBeforeAutoLogoutFlush(persistCurrentRoute);
    return unregister;
  }, [
    isAuthRequired,
    isLoading,
    currentUser?.id,
    activeSection,
    selectedSubjectId,
    selectedSectorFilter,
    subjectFormOpen,
    editingSubject,
    wantedFormOpen,
    editingWanted,
    wantedReadOnly,
    logFormOpen,
    logDefaultSubjectId,
  ]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-900 dark:border-slate-700 dark:border-t-blue-400" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Đang tải cơ sở dữ liệu địa bàn...
          </p>
        </div>
      </div>
    );
  }

  if (isAuthRequired) {
    return <AuthScreen />;
  }

  const selectedSubject =
    subjects.find((s) => s.id === selectedSubjectId) || null;

  const openNewSubjectModal = () => {
    if (!hasPermission('editSubjects')) return;
    setEditingSubject(null);
    setSubjectFormOpen(true);
  };

  const openEditSubjectModal = (subject: Subject) => {
    if (!hasPermission('editSubjects')) return;
    setEditingSubject(subject);
    setSubjectFormOpen(true);
  };

  const openNewLogModal = (subjectId?: string) => {
    if (!hasPermission('manageLogs')) return;
    setLogDefaultSubjectId(subjectId);
    setLogFormOpen(true);
  };

  const openNewWantedModal = () => {
    if (!hasPermission('manageWanted')) return;
    setEditingWanted(null);
    setWantedReadOnly(false);
    setWantedFormOpen(true);
  };

  const openEditWantedModal = (person: WantedPerson, readOnly = false) => {
    if (!readOnly && !hasPermission('manageWanted')) return;
    setEditingWanted(person);
    setWantedReadOnly(readOnly);
    setWantedFormOpen(true);
  };

  return (
    <>
      <div className="app-main-shell flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onOpenChangePassword={() => setChangePasswordOpen(true)}
          onOpenSoftwareInfo={() => setSoftwareInfoOpen(true)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onAddSubject={openNewSubjectModal}
            onAddLog={() => openNewLogModal(undefined)}
            onAddWanted={openNewWantedModal}
          />

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">
            <div className="mx-auto max-w-[1440px]">
              {activeSection === 'dashboard' && hasPermission('viewDashboard') && (
                <DashboardView
                  onOpenSubject={(id) => setSelectedSubjectId(id)}
                  onAddSubject={openNewSubjectModal}
                />
              )}
              {activeSection === 'subjects' && hasPermission('viewSubjects') && (
                <SubjectsView
                  onOpenSubject={(id) => setSelectedSubjectId(id)}
                  onAddSubject={openNewSubjectModal}
                  onImportExcel={() => {
                    if (hasPermission('editSubjects')) setExcelImportOpen(true);
                  }}
                />
              )}
              {activeSection === 'wanted' && hasPermission('viewWanted') && (
                <WantedPersonsView
                  onOpenAdd={openNewWantedModal}
                  onOpenEdit={openEditWantedModal}
                />
              )}
              {activeSection === 'sectors' && hasPermission('manageSectors') && (
                <SectorsOfficersView />
              )}
              {activeSection === 'logs' && hasPermission('manageLogs') && (
                <LogsView
                  onAddLog={() => openNewLogModal(undefined)}
                  onOpenSubject={(id) => setSelectedSubjectId(id)}
                />
              )}
              {activeSection === 'legal-library' && hasPermission('viewLegalLibrary') && (
                <LegalLibraryView />
              )}
              {activeSection === 'reports' && hasPermission('exportReports') && (
                <ReportsView />
              )}
              {activeSection === 'settings' && hasPermission('manageSettings') && (
                <SettingsView
                  onImportExcel={() => {
                    if (hasPermission('editSubjects')) setExcelImportOpen(true);
                  }}
                />
              )}
            </div>
          </main>

          {settings.showAuthorFooter !== false &&
            (settings.authorName?.trim() ||
              settings.authorUnitOrRole?.trim() ||
              settings.authorContact?.trim() ||
              settings.authorNote?.trim()) && (
              <footer className="no-print border-t border-slate-200 bg-white/80 px-4 py-3 text-center text-slate-500 sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <div
                  className={`mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-1 sm:flex-row ${getAuthorFontSizeClass(settings.authorStyle, 'footer')} ${getTextAppearanceClass(settings.authorStyle)}`}
                  style={
                    settings.authorStyle?.color
                      ? { color: settings.authorStyle.color }
                      : undefined
                  }
                >
                  <p
                    className={`font-medium ${settings.authorStyle?.color ? '' : 'text-slate-700 dark:text-slate-300'}`}
                  >
                    {settings.authorName ? `Tác giả: ${settings.authorName}` : 'Thông tin tác giả'}
                    {settings.authorUnitOrRole ? ` — ${settings.authorUnitOrRole}` : ''}
                  </p>
                  <p
                    className={`text-[0.92em] ${settings.authorStyle?.color ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'}`}
                  >
                    {[settings.authorContact, settings.authorNote].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </footer>
            )}
        </div>

        <SubjectDetailDrawer
          subject={selectedSubject}
          onClose={() => setSelectedSubjectId(null)}
          onEdit={openEditSubjectModal}
          onQuickLog={(subjectId) => openNewLogModal(subjectId)}
          onPrintProfile={(sub) => setPrintingSubject(sub)}
        />

        <SubjectFormModal
          open={subjectFormOpen}
          editingSubject={editingSubject}
          onClose={() => setSubjectFormOpen(false)}
          onPrintProfile={(sub) => setPrintingSubject(sub)}
        />

        <LogFormModal
          open={logFormOpen}
          defaultSubjectId={logDefaultSubjectId}
          onClose={() => setLogFormOpen(false)}
        />

        <ExcelImportModal
          open={excelImportOpen}
          onClose={() => setExcelImportOpen(false)}
        />

        <ChangePasswordModal
          open={changePasswordOpen}
          onClose={() => setChangePasswordOpen(false)}
        />

        <WantedPersonFormModal
          open={wantedFormOpen}
          editingPerson={editingWanted}
          readOnly={wantedReadOnly}
          onClose={() => setWantedFormOpen(false)}
        />

        <RecoveryCodeModal />

        <SoftwareInfoModal
          open={softwareInfoOpen}
          onClose={() => setSoftwareInfoOpen(false)}
        />

        <IdleTimeoutWarningModal />

        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>{toast.message}</span>
          </div>
        )}
      </div>

      <ProfilePrintModal
        subject={printingSubject}
        onClose={() => setPrintingSubject(null)}
      />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppWorkspace />
    </AppProvider>
  );
}
