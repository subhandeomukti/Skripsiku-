import { useEffect, useState } from 'react';
import {
  BookOpen,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  Home,
  Layers,
  LogIn,
  LogOut,
  Mail,
  Search,
  Smartphone,
} from 'lucide-react';
import { ApkDownloadView } from './components/ApkDownloadView';
import { ChapterWorkspaceView } from './components/ChapterWorkspaceView';
import { DashboardView } from './components/DashboardView';
import { DiagramLayersView } from './components/DiagramLayersView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JournalAndLibraryView } from './components/JournalAndLibraryView';
import { LandingAuthView } from './components/LandingAuthView';
import { AutoInstallBanner, OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { TemplatesView } from './components/TemplatesView';
import { ThesisOnboardingModal } from './components/ThesisOnboardingModal';
import { getTemplateById } from './data/campusTemplates';
import { logoutUser, signInWithGoogle } from './firebase';
import { useThesisWorkspace } from './hooks/useThesisWorkspace';
import type { DocType } from './types/thesis';
import { exportThesisToDocx } from './utils/docxExporter';

type AppTab = 'dashboard' | 'editor' | 'templates' | 'journals' | 'diagrams' | 'apk';

const DESKTOP_NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'dashboard', label: 'Beranda' },
  { id: 'editor', label: 'Editor Bab' },
  { id: 'templates', label: 'Template' },
  { id: 'journals', label: 'Jurnal & Pustaka' },
  { id: 'diagrams', label: 'Diagram' },
  { id: 'apk', label: 'Android & iOS' },
];

const MOBILE_DOCK_ITEMS: Array<{ id: AppTab; mobileLabel: string; Icon: typeof Home }> = [
  { id: 'dashboard', mobileLabel: 'Beranda', Icon: Home },
  { id: 'editor', mobileLabel: 'Naskah', Icon: BookOpen },
  { id: 'journals', mobileLabel: 'Jurnal', Icon: Search },
  { id: 'diagrams', mobileLabel: 'Diagram', Icon: Layers },
  { id: 'apk', mobileLabel: 'Aplikasi', Icon: Smartphone },
];

function SkripsiKuShell() {
  const {
    user,
    authReady,
    theses,
    customTemplates,
    activeThesis,
    setActiveThesisId,
    chapters,
    references,
    diagrams,
    loadingWorkspace,
    saveState,
    workspaceError,
    saveCustomTemplate,
    deleteCustomTemplate,
    createThesis,
    applyAutoMakalahDraft,
    updateThesisMetadata,
    updateThesisTemplate,
    saveChapterContent,
    updateChapterStatus,
    addReference,
    updateReferenceAudit,
    deleteReference,
    saveDiagram,
    deleteDiagram,
  } = useThesisWorkspace();

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [editorStudioTab, setEditorStudioTab] = useState<'paraphrase' | 'assist' | 'guideline'>('paraphrase');
  const [journalSubView, setJournalSubView] = useState<'search' | 'library'>('search');
  const [journalInitialQuery, setJournalInitialQuery] = useState<string>('');
  const [defaultDocType, setDefaultDocType] = useState<DocType>('skripsi');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);

  // Automatically transition from initial Welcome screen into Dashboard once signed in
  useEffect(() => {
    if (user) {
      setShowWelcome(false);
    }
  }, [user]);

  // Fix Android & iOS soft-keyboard overlap on floating bottom navigation dock
  useEffect(() => {
    const vv = window.visualViewport;
    const handleViewportOrFocus = () => {
      const activeTag = document.activeElement?.tagName;
      const isInputFocused =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      const viewportShrunk = vv ? vv.height < window.innerHeight * 0.78 : false;
      setIsMobileKeyboardOpen(isInputFocused || viewportShrunk);
    };

    const handleBlur = () => {
      setTimeout(() => {
        const activeTag = document.activeElement?.tagName;
        const isInputFocused =
          activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
        const viewportShrunk = vv ? vv.height < window.innerHeight * 0.78 : false;
        setIsMobileKeyboardOpen(isInputFocused || viewportShrunk);
      }, 120);
    };

    vv?.addEventListener('resize', handleViewportOrFocus);
    window.addEventListener('focusin', handleViewportOrFocus);
    window.addEventListener('focusout', handleBlur);
    return () => {
      vv?.removeEventListener('resize', handleViewportOrFocus);
      window.removeEventListener('focusin', handleViewportOrFocus);
      window.removeEventListener('focusout', handleBlur);
    };
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up browser tidak diblokir.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleExportDocx = async () => {
    if (!activeThesis) return;
    setExportingDocx(true);
    setExportError(null);
    try {
      const template = getTemplateById(activeThesis.templateId, customTemplates);
      await exportThesisToDocx({
        thesis: activeThesis,
        chapters,
        references,
        template,
      });
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengekspor naskah ke Microsoft Word (.docx).'
      );
    } finally {
      setExportingDocx(false);
    }
  };

  const handlePrimaryHeaderAction = () => {
    if (!user) {
      void handleSignIn();
      return;
    }
    if (!activeThesis) {
      setModalMode('create');
      return;
    }
    void handleExportDocx();
  };

  const renderMainContent = () => {
    if (!authReady) {
      return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
          <div className="glass-panel rounded-2xl p-8 space-y-4">
            <div className="h-5 w-48 bg-white/15 rounded" />
            <div className="h-4 w-80 bg-white/10 rounded" />
          </div>
        </div>
      );
    }

    if (showWelcome && activeTab === 'dashboard') {
      return (
        <LandingAuthView
          isAuthenticated={Boolean(user)}
          onSignIn={() => void handleSignIn()}
          signingIn={signingIn}
          authError={authError}
          onSkipToDashboard={() => {
            setShowWelcome(false);
            setActiveTab('dashboard');
          }}
          onNavigateTab={(tab) => {
            setShowWelcome(false);
            setActiveTab(tab);
          }}
        />
      );
    }

    if (activeTab === 'dashboard') {
      return (
        <DashboardView
          userName={user?.displayName || user?.email}
          isAuthenticated={Boolean(user)}
          activeThesis={activeThesis}
          chapters={chapters}
          references={references}
          customTemplates={customTemplates}
          exportingDocx={exportingDocx}
          onSignIn={() => void handleSignIn()}
          onOpenWelcome={() => setShowWelcome(true)}
          onOpenCreateModal={(docType = 'skripsi') => {
            setDefaultDocType(docType);
            setModalMode('create');
          }}
          onOpenEditor={(studioTab = 'assist') => {
            setEditorStudioTab(studioTab);
            setActiveTab('editor');
          }}
          onOpenTemplates={() => setActiveTab('templates')}
          onOpenJournals={(subView = 'search', query = '') => {
            setJournalSubView(subView);
            if (query) setJournalInitialQuery(query);
            setActiveTab('journals');
          }}
          onOpenDiagrams={() => setActiveTab('diagrams')}
          onOpenApk={() => setActiveTab('apk')}
          onExportDocx={() => void handleExportDocx()}
        />
      );
    }

    if (activeTab === 'templates') {
      return (
        <TemplatesView
          activeThesis={activeThesis}
          customTemplates={customTemplates}
          onApplyTemplate={
            activeThesis
              ? (templateId, citationStyle, referenceMode, marginOverrides) =>
                  updateThesisTemplate(
                    activeThesis.id,
                    templateId,
                    citationStyle,
                    referenceMode,
                    marginOverrides
                  )
              : undefined
          }
          onSaveCustomTemplate={saveCustomTemplate}
          onDeleteCustomTemplate={deleteCustomTemplate}
          isAuthenticated={Boolean(user)}
          onRequireSignIn={() => void handleSignIn()}
        />
      );
    }

    if (activeTab === 'journals') {
      return (
        <JournalAndLibraryView
          activeThesis={activeThesis}
          references={references}
          isAuthenticated={Boolean(user)}
          onRequireSignIn={() => void handleSignIn()}
          onAddReference={addReference}
          onUpdateReferenceAudit={updateReferenceAudit}
          onDeleteReference={deleteReference}
          initialSubView={journalSubView}
          initialQuery={journalInitialQuery}
        />
      );
    }

    if (activeTab === 'diagrams') {
      return (
        <DiagramLayersView
          activeThesis={activeThesis}
          diagrams={diagrams}
          isAuthenticated={Boolean(user)}
          onRequireSignIn={() => void handleSignIn()}
          onSaveDiagram={saveDiagram}
          onDeleteDiagram={deleteDiagram}
        />
      );
    }

    if (activeTab === 'apk') {
      return <ApkDownloadView activeThesis={activeThesis} chapters={chapters} />;
    }

    // Editor Bab tab
    if (!user) {
      return (
        <LandingAuthView
          isAuthenticated={false}
          onSignIn={() => void handleSignIn()}
          signingIn={signingIn}
          authError={authError}
          onSkipToDashboard={() => {
            setShowWelcome(false);
            setActiveTab('dashboard');
          }}
          onNavigateTab={(tab) => {
            setShowWelcome(false);
            setActiveTab(tab);
          }}
        />
      );
    }

    if (loadingWorkspace) {
      return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="glass-panel rounded-2xl p-8 space-y-4">
            <div className="h-5 w-56 bg-white/15 rounded" />
            <div className="h-4 w-96 bg-white/10 rounded" />
          </div>
        </div>
      );
    }

    if (!activeThesis) {
      return (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 animate-glass-enter">
          <div className="glass-panel rounded-3xl p-8 sm:p-10 text-center space-y-5">
            <p className="text-xs tracking-[0.2em] uppercase text-[#CFE0BE]">Welcome di SkripsiKu</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F2F6EE]">
              Selamat Datang, {user.displayName || 'Peneliti'}
            </h1>
            <p className="text-sm text-[#AFC2B2] max-w-lg mx-auto leading-relaxed">
              Buat naskah Skripsi atau Makalah pertama Anda untuk membuka editor terstruktur, template kampus, audit daftar pustaka, dan ekspor otomatis ke Word (.docx).
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDefaultDocType('skripsi');
                  setModalMode('create');
                }}
                className="btn-sage inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm cursor-pointer min-h-[46px]"
              >
                <FilePlus2 className="w-4 h-4" />
                Buat Naskah Pertama
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('templates')}
                className="btn-glass px-5 py-3 rounded-full text-sm font-medium cursor-pointer min-h-[46px]"
              >
                Tinjau Pedoman Kampus
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <ChapterWorkspaceView
          theses={theses}
          activeThesis={activeThesis}
          chapters={chapters}
          references={references}
          customTemplates={customTemplates}
          saveState={saveState}
          onSelectThesis={setActiveThesisId}
          onOpenNewThesisModal={() => {
            setDefaultDocType('skripsi');
            setModalMode('create');
          }}
          onOpenEditThesisModal={() => setModalMode('edit')}
          onSaveChapter={saveChapterContent}
          onChangeChapterStatus={updateChapterStatus}
          onUpdateAbstractKeywords={(thesisId, abstractKeywords) =>
            updateThesisMetadata(thesisId, { abstractKeywords })
          }
          onUpdateReferenceMode={(thesisId, referenceMode) =>
            updateThesisMetadata(thesisId, { referenceMode })
          }
          onAutoGenerateMakalah={applyAutoMakalahDraft}
          initialStudioTab={editorStudioTab}
        />
      </div>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#0F1E15] text-[#F2F6EE] relative">
      {/* Ambient Botanical Forest Background Layers (Compositor-only) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10" aria-hidden="true">
        <div
          className="w-[520px] h-[520px] rounded-full bg-[#3A6345]/35 blur-[110px] absolute -top-40 -left-24 animate-ambient-drift"
        />
        <div
          className="w-[460px] h-[460px] rounded-full bg-[#9BB686]/15 blur-[110px] absolute top-1/3 -right-28 animate-ambient-drift"
          style={{ animationDelay: '-5s' }}
        />
        <div
          className="w-[420px] h-[420px] rounded-full bg-[#24432F]/45 blur-[100px] absolute bottom-0 left-1/4 animate-ambient-drift"
          style={{ animationDelay: '-9s' }}
        />
      </div>

      {/* Strict 3-Zone Frosted Glass Top Bar */}
      <header className="bg-[#122319]/80 backdrop-blur-xl border-b border-white/10 sticky top-0 z-30 pt-safe">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => {
              setShowWelcome(false);
              setActiveTab('dashboard');
            }}
            className="font-serif text-2xl font-semibold tracking-tight text-[#F2F6EE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            SkripsiKu
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-[#AFC2B2]">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id && !(showWelcome && item.id === 'dashboard');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowWelcome(false);
                    setActiveTab(item.id);
                  }}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                    isActive
                      ? 'text-[#CFE0BE] border-[#CFE0BE] font-semibold'
                      : 'text-[#AFC2B2] border-transparent hover:text-[#F2F6EE]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              disabled={signingIn || exportingDocx}
              className="btn-sage inline-flex items-center gap-2 px-4 py-2 text-xs rounded-full disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            >
              {!user ? (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{signingIn ? 'Memproses...' : 'Masuk Google'}</span>
                </>
              ) : !activeThesis ? (
                <>
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Naskah Baru</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{exportingDocx ? 'Mengekspor...' : 'Ekspor .docx'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {(workspaceError || exportError) && (
        <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="p-3 rounded-xl bg-red-950/60 border border-red-400/30 text-xs text-red-200 flex items-center justify-between gap-2">
            <span>{exportError || workspaceError}</span>
            {exportError && (
              <button
                type="button"
                onClick={() => setExportError(null)}
                className="text-red-100 underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 w-full overflow-x-clip animate-glass-enter" key={activeTab}>
        {renderMainContent()}
      </main>

      {/* Clean Footer with Developer Attribution & Mobile App Action */}
      <footer className="bg-[#0D1A12]/80 backdrop-blur-md border-t border-white/10 mt-12 pb-28 md:pb-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#AFC2B2]">
          <div className="space-y-1">
            <div className="font-semibold text-[#F2F6EE]">
              SkripsiKu — Developer: Subhan Deo Mukti
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[#89A08E]">
              <a
                href="mailto:subhandeomukti@gmail.com"
                className="inline-flex items-center gap-1 hover:text-[#CFE0BE] transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>subhandeomukti@gmail.com</span>
              </a>
              {user && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Akun: {user.email}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <PWAInstallButton variant="glass" />

            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                setShowWelcome(true);
              }}
              className="hover:text-[#F2F6EE] cursor-pointer min-h-[40px]"
            >
              Menu Welcome
            </button>

            <button
              type="button"
              onClick={() => {
                setShowWelcome(false);
                setActiveTab('apk');
              }}
              className="inline-flex items-center gap-1.5 font-medium text-[#CFE0BE] hover:underline cursor-pointer min-h-[40px]"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Aplikasi Android & iOS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowWelcome(false);
                setActiveTab('templates');
              }}
              className="hover:text-[#F2F6EE] cursor-pointer min-h-[40px]"
            >
              Pedoman Kampus
            </button>

            {user && (
              <button
                type="button"
                onClick={() => void logoutUser()}
                className="inline-flex items-center gap-1 text-[#AFC2B2] hover:text-red-300 cursor-pointer min-h-[40px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Floating Frosted Glass Android & iOS Bottom Dock (hides automatically during virtual keyboard input) */}
      <nav
        aria-label="Navigasi Mobile Android dan iOS"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pointer-events-none transition-all duration-200 ${
          isMobileKeyboardOpen ? 'translate-y-24 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="glass-panel rounded-[26px] grid grid-cols-5 items-center h-16 px-1.5 pointer-events-auto">
          {MOBILE_DOCK_ITEMS.map((item) => {
            const Icon = item.Icon;
            const isActive = activeTab === item.id && !(showWelcome && item.id === 'dashboard');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setShowWelcome(false);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center min-h-[48px] mx-0.5 rounded-2xl transition-all duration-150 active:scale-95 cursor-pointer ${
                  isActive
                    ? 'bg-[#CFE0BE] text-[#0E1E14] font-semibold shadow-sm'
                    : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] tracking-tight mt-0.5 whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {modalMode && (
        <ThesisOnboardingModal
          mode={modalMode}
          initialThesis={modalMode === 'edit' ? activeThesis : null}
          defaultDocType={defaultDocType}
          customTemplates={customTemplates}
          defaultAuthorName={user?.displayName || ''}
          onSaveCustomTemplate={saveCustomTemplate}
          onClose={() => setModalMode(null)}
          onSubmit={async (formData) => {
            if (modalMode === 'create') {
              await createThesis(formData);
              setActiveTab('editor');
            } else if (activeThesis) {
              await updateThesisMetadata(activeThesis.id, {
                docType: formData.docType,
                referenceMode: formData.referenceMode,
                title: formData.title,
                subtitle: formData.subtitle,
                authorName: formData.authorName,
                nim: formData.nim,
                university: formData.university,
                faculty: formData.faculty,
                department: formData.department,
                advisor1: formData.advisor1,
                advisor2: formData.advisor2,
                year: formData.year,
                coverLogoDataUrl: formData.coverLogoDataUrl,
                coverLogoSizePx: formData.coverLogoSizePx,
                coverLogoPosition: formData.coverLogoPosition,
                paperSize: formData.paperSize,
                marginTop: formData.marginTop,
                marginLeft: formData.marginLeft,
                marginBottom: formData.marginBottom,
                marginRight: formData.marginRight,
              });
              if (
                formData.templateId !== activeThesis.templateId ||
                formData.citationStyle !== activeThesis.citationStyle ||
                formData.referenceMode !== activeThesis.referenceMode
              ) {
                await updateThesisTemplate(
                  activeThesis.id,
                  formData.templateId,
                  formData.citationStyle,
                  formData.referenceMode
                );
              }
            }
          }}
        />
      )}
      <AutoInstallBanner />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SkripsiKuShell />
    </ErrorBoundary>
  );
}
