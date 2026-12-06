import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FolderGit2,
  Image as ImageIcon,
  Menu,
  Sliders,
  Terminal,
  X,
} from 'lucide-react';
import {
  createInitialCliState,
  executeCliCommand,
  syncCliStateWithConfig,
  type CliSimState,
} from './lib/cliSimulator';
import { deriveBrandPalette } from './lib/colorUtils';
import { generateResizedLogoAssets, type RenderedLogoAsset } from './lib/logoResizer';
import {
  generateRepositoryFiles,
  hasValidationErrors,
  validateConfig,
} from './lib/repoGenerator';
import {
  DEFAULT_CONFIG,
  type StarMeetConfig,
  type StarMeetFeatures,
} from './lib/types';
import { buildZipArchive, dataUrlToUint8Array, type ZipEntryInput } from './lib/zipBuilder';
import { ConfiguratorView } from './components/ConfiguratorView';
import { RepoExplorerView } from './components/RepoExplorerView';
import { CliSimulatorView } from './components/CliSimulatorView';
import { LogoResizerView } from './components/LogoResizerView';

type ActiveSection = 'configurator' | 'repo' | 'cli' | 'logo';

const STORAGE_KEY = 'starmeet_config_v1';

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  breadcrumb: string;
  icon: typeof Sliders;
}> = [
  {
    id: 'configurator',
    label: 'سفارشی‌سازی و نصب',
    breadcrumb: 'سفارشی‌سازی و نصب',
    icon: Sliders,
  },
  {
    id: 'repo',
    label: 'فایل‌های ریپازیتوری',
    breadcrumb: 'فایل‌های ریپازیتوری',
    icon: FolderGit2,
  },
  {
    id: 'cli',
    label: 'شبیه‌ساز CLI و نصب',
    breadcrumb: 'شبیه‌ساز CLI و نصب',
    icon: Terminal,
  },
  {
    id: 'logo',
    label: 'تبدیل خودکار لوگو',
    breadcrumb: 'تبدیل خودکار لوگو',
    icon: ImageIcon,
  },
];

function loadSavedConfig(): StarMeetConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StarMeetConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      features: {
        ...DEFAULT_CONFIG.features,
        ...(parsed.features ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export default function App() {
  const [config, setConfig] = useState<StarMeetConfig>(loadSavedConfig);
  const [activeSection, setActiveSection] = useState<ActiveSection>('configurator');
  const [selectedRepoPath, setSelectedRepoPath] = useState<string>('install.sh');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [uploadedLogoDataUrl, setUploadedLogoDataUrl] = useState<string | null>(null);
  const [uploadedLogoName, setUploadedLogoName] = useState<string | null>(null);
  const [logoAssets, setLogoAssets] = useState<RenderedLogoAsset[]>([]);
  const [logoWarning, setLogoWarning] = useState<string | undefined>(undefined);

  const [cliState, setCliState] = useState<CliSimState>(() => createInitialCliState(config));
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const errors = useMemo(() => validateConfig(config), [config]);
  const isInvalid = hasValidationErrors(errors);
  const repoFiles = useMemo(() => generateRepositoryFiles(config), [config]);
  const palette = useMemo(() => deriveBrandPalette(config.primaryColor), [config.primaryColor]);
  const displayBrandName = config.appName.trim() || 'StarMeet';
  const faviconUrl =
    logoAssets.find((a) => a.spec.id === 'favicon')?.dataUrl ??
    logoAssets.find((a) => a.spec.id === 'pwa-192')?.dataUrl ??
    null;
  const brandLogoUrl =
    logoAssets.find((a) => a.spec.id === 'pwa-192')?.dataUrl ?? faviconUrl;

  // Sync browser tab title and site favicon with current brand name & logo
  useEffect(() => {
    document.title = `${displayBrandName} — سازنده ریپازیتوری و نصب‌کننده سفارشی Jitsi Meet`;
    if (!faviconUrl) return;
    let iconLink = document.querySelector<HTMLLinkElement>('link#app-favicon, link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.id = 'app-favicon';
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = 'image/png';
    iconLink.href = faviconUrl;
  }, [displayBrandName, faviconUrl]);

  // Persist configuration locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  // Keep CLI simulator synced with latest ports, name, color, domain
  useEffect(() => {
    setCliState((prev) => syncCliStateWithConfig(prev, config));
  }, [config]);

  // Render auto-resized logo variants via browser Canvas whenever source, color, name, or fit changes
  useEffect(() => {
    let cancelled = false;
    generateResizedLogoAssets({
      uploadedDataUrl: uploadedLogoDataUrl,
      logoUrl: config.logoUrl,
      primaryColor: config.primaryColor,
      appName: config.appName,
      fitMode: config.logoFitMode,
    }).then((result) => {
      if (cancelled) return;
      setLogoAssets(result.assets);
      setLogoWarning(result.warning);
    });
    return () => {
      cancelled = true;
    };
  }, [uploadedLogoDataUrl, config.logoUrl, config.primaryColor, config.appName, config.logoFitMode]);

  const handleConfigChange = (patch: Partial<StarMeetConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleFeatureToggle = (key: keyof StarMeetFeatures) => {
    setConfig((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  };

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedLogoDataUrl(reader.result);
        setUploadedLogoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearUploadedLogo = () => {
    setUploadedLogoDataUrl(null);
    setUploadedLogoName(null);
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    setUploadedLogoDataUrl(null);
    setUploadedLogoName(null);
    setCliState(createInitialCliState(DEFAULT_CONFIG));
  };

  const handleRunCliCommand = (cmd: string) => {
    const { nextState, patchConfig } = executeCliCommand(cliState, cmd, config);
    setCliState(nextState);
    if (patchConfig) {
      setConfig((prev) => ({ ...prev, ...patchConfig }));
    }
  };

  const handleDownloadZip = () => {
    if (isInvalid) {
      setActiveSection('configurator');
      setDownloadNotice('ابتدا خطاهای فرم پیکربندی را برطرف کنید.');
      setTimeout(() => setDownloadNotice(null), 3000);
      return;
    }

    const entries: ZipEntryInput[] = repoFiles.map((file) => ({
      path: `${config.repoName}/${file.path}`,
      content: file.content,
      executable: file.executable,
    }));

    // Bundle all 6 pre-resized PNG logo assets directly inside branding/assets/
    for (const asset of logoAssets) {
      const bytes = dataUrlToUint8Array(asset.dataUrl);
      if (bytes) {
        entries.push({
          path: `${config.repoName}/${asset.spec.repoPath}`,
          content: bytes,
        });
      }
    }

    const zipBytes = buildZipArchive(entries);
    const blob = new Blob([zipBytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config.repoName}-repo.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setDownloadNotice(`فایل ${config.repoName}-repo.zip با ${entries.length} فایل دانلود شد.`);
    setTimeout(() => setDownloadNotice(null), 3500);
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  const handleSelectNav = (id: ActiveSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-l border-slate-200 sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            {brandLogoUrl ? (
              <img
                src={brandLogoUrl}
                alt={`لوگوی ${displayBrandName}`}
                referrerPolicy="no-referrer"
                data-testid="sidebar-brand-logo"
                className="w-7 h-7 rounded-md object-contain shrink-0"
              />
            ) : (
              <span
                className="w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0"
                style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                aria-hidden="true"
              >
                {displayBrandName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span
              data-testid="sidebar-brand-name"
              className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate"
            >
              {displayBrandName}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="بخش‌های اصلی">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Repo Summary Footer */}
        <div className="p-4 border-t border-slate-200 space-y-1.5 text-xs text-slate-500">
          <div className="font-mono text-slate-800 truncate" dir="ltr">
            github.com/{config.repoOwner}/{config.repoName}
          </div>
          <div className="flex items-center gap-1.5 tabular-nums">
            <span>{repoFiles.length} فایل</span>
            <span aria-hidden="true">·</span>
            <span>پورت {config.httpsPort}</span>
            <span aria-hidden="true">·</span>
            <span>{cliState.status === 'running' ? 'روشن' : 'متوقف'}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white h-full flex flex-col border-l border-slate-200">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2 min-w-0">
                {brandLogoUrl ? (
                  <img
                    src={brandLogoUrl}
                    alt={`لوگوی ${displayBrandName}`}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                ) : (
                  <span
                    className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                    aria-hidden="true"
                  >
                    {displayBrandName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="text-base font-bold text-slate-900 truncate">
                  {displayBrandName}
                </span>
              </div>
              <button
                type="button"
                aria-label="بستن منو"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1" aria-label="منوی موبایل">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on start + 1 Primary Action on end */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="باز کردن منوی ناوبری"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -mr-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="مسیر فعلی" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-mono text-slate-500 hidden sm:inline whitespace-nowrap" dir="ltr">
                {config.repoOwner}/{config.repoName}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeNav.breadcrumb}
              </h1>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>دانلود ریپازیتوری (ZIP)</span>
            </button>
          </div>
        </header>

        {/* Action Feedback Banner (only when user downloads or validation blocks export) */}
        {downloadNotice && (
          <div
            role="status"
            className={`px-6 py-2.5 text-xs font-medium border-b flex items-center gap-2 ${
              isInvalid
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{downloadNotice}</span>
          </div>
        )}

        {/* Active Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {activeSection === 'configurator' && (
            <ConfiguratorView
              config={config}
              errors={errors}
              uploadedLogoName={uploadedLogoName}
              logoAssets={logoAssets}
              logoWarning={logoWarning}
              onChange={handleConfigChange}
              onFeatureToggle={handleFeatureToggle}
              onLogoUpload={handleLogoUpload}
              onClearUploadedLogo={handleClearUploadedLogo}
              onResetDefaults={handleResetDefaults}
            />
          )}

          {activeSection === 'repo' && (
            <RepoExplorerView
              files={repoFiles}
              config={config}
              selectedPath={selectedRepoPath}
              logoPreviewUrl={
                logoAssets.find((a) => a.spec.id === 'pwa-192')?.dataUrl ??
                logoAssets.find((a) => a.spec.id === 'favicon')?.dataUrl ??
                null
              }
              onSelectPath={setSelectedRepoPath}
              onDownloadZip={handleDownloadZip}
            />
          )}

          {activeSection === 'cli' && (
            <CliSimulatorView cliState={cliState} onRunCommand={handleRunCliCommand} />
          )}

          {activeSection === 'logo' && (
            <LogoResizerView
              config={config}
              uploadedLogoName={uploadedLogoName}
              logoAssets={logoAssets}
              logoWarning={logoWarning}
              onChange={handleConfigChange}
              onLogoUpload={handleLogoUpload}
              onClearUploadedLogo={handleClearUploadedLogo}
              onDownloadZip={handleDownloadZip}
            />
          )}
        </main>
      </div>
    </div>
  );
}
