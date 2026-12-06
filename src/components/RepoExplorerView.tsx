import { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, FileCode, GitBranch, Search } from 'lucide-react';
import type { RepoFile, StarMeetConfig } from '../lib/types';
import { ReadmePreviewPanel } from './ReadmePreviewPanel';

interface RepoExplorerViewProps {
  files: RepoFile[];
  config: StarMeetConfig;
  selectedPath: string;
  logoPreviewUrl: string | null;
  onSelectPath: (path: string) => void;
  onDownloadZip: () => void;
}

type RepoSubTab = 'files' | 'readme';

export function RepoExplorerView({
  files,
  config,
  selectedPath,
  logoPreviewUrl,
  onSelectPath,
  onDownloadZip,
}: RepoExplorerViewProps) {
  const [activeTab, setActiveTab] = useState<RepoSubTab>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedGit, setCopiedGit] = useState(false);
  const [showGitGuide, setShowGitGuide] = useState(false);

  const readmeFile = useMemo(
    () => files.find((f) => f.path === 'README.md') ?? files[0],
    [files],
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) => f.path.toLowerCase().includes(q) || f.description.toLowerCase().includes(q),
    );
  }, [files, searchQuery]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath],
  );

  const codeLines = useMemo(() => activeFile.content.split('\n'), [activeFile]);
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  const gitPushScript = `unzip ${config.repoName}-repo.zip && cd ${config.repoName}
git init
git branch -M main
git add .
git commit -m "feat: StarMeet custom Jitsi Meet installer & CLI"
git remote add origin https://github.com/${repoFull}.git
git push -u origin main`;

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedFile(true);
      setTimeout(() => setCopiedFile(false), 1600);
    } catch {
      setCopiedFile(false);
    }
  };

  const handleCopyGit = async () => {
    try {
      await navigator.clipboard.writeText(gitPushScript);
      setCopiedGit(true);
      setTimeout(() => setCopiedGit(false), 1600);
    } catch {
      setCopiedGit(false);
    }
  };

  const triggerFileDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSingleFile = () => {
    triggerFileDownload(activeFile.path.split('/').pop() || 'file.txt', activeFile.content);
  };

  const handleDownloadReadme = () => {
    triggerFileDownload('README.md', readmeFile.content);
  };

  const handleOpenRawReadme = () => {
    onSelectPath('README.md');
    setActiveTab('files');
  };

  return (
    <div className="space-y-6">
      {/* Top Repository Summary & Git Publish Drawer */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 font-mono" dir="ltr">
                github.com/{repoFull}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1 tabular-nums">
              <span>{files.length} فایل آماده انتشار در روت پروژه</span>
              <span aria-hidden="true">·</span>
              <span>آماده انتشار مستقیم روی گیت‌هاب بدون نیاز به آپلود دستی</span>
              <span aria-hidden="true">·</span>
              <span>دسترسی اجرایی خودکار (+x)</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGitGuide((v) => !v)}
              aria-expanded={showGitGuide}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitBranch className="w-4 h-4" aria-hidden="true" />
              راهنمای Push روی گیت‌هاب
            </button>
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              دانلود کل ریپو (.zip)
            </button>
          </div>
        </div>

        {showGitGuide && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                تمام فایل‌های نصب‌کننده در روت همین پروژه قرار داده شده‌اند؛ می‌توانید مستقیم از همین محیط روی{' '}
                <span className="font-mono text-slate-900" dir="ltr">
                  github.com/{repoFull}
                </span>{' '}
                پابلیک (Push) کنید یا در صورت دانلود ZIP با دستورات زیر منتشر نمایید:
              </p>
              <button
                type="button"
                onClick={handleCopyGit}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedGit ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    کپی شد
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    کپی دستورات
                  </>
                )}
              </button>
            </div>
            <pre
              className="p-3.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed code-scroll"
              dir="ltr"
            >
              <code>{gitPushScript}</code>
            </pre>
          </div>
        )}
      </section>

      {/* Sub-Navigation Tabs: Code Files vs Live README.md Preview */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          role="tablist"
          aria-label="نمای ریپازیتوری"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'files'}
            onClick={() => setActiveTab('files')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'files'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            فایل‌ها و سورس کد ({files.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'readme'}
            onClick={() => setActiveTab('readme')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'readme'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            پیش‌نمایش زنده README.md
          </button>
        </div>

        <span className="text-xs text-slate-500">
          {activeTab === 'readme'
            ? 'هر تغییری در بخش سفارشی‌سازی، بلافاصله در این پیش‌نمایش اعمال می‌شود.'
            : 'انتخاب هر فایل برای بررسی کد، کپی یا ذخیره تکی.'}
        </span>
      </div>

      {activeTab === 'readme' ? (
        <ReadmePreviewPanel
          markdown={readmeFile.content}
          config={config}
          logoPreviewUrl={logoPreviewUrl}
          onOpenRawCode={handleOpenRawReadme}
          onDownloadReadme={handleDownloadReadme}
        />
      ) : (
        /* Explorer Split Pane */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* File List Sidebar */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-3.5 border-b border-slate-200">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="جستجو در فایل‌های ریپازیتوری"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی فایل (مثلاً install.sh یا starmeet)..."
                className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 outline-none focus-visible:border-blue-600"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto code-scroll">
            {filteredFiles.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-slate-600">فایلی با این عبارت پیدا نشد.</p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-blue-600 hover:underline cursor-pointer"
                >
                  نمایش همه فایل‌ها
                </button>
              </div>
            ) : (
              filteredFiles.map((file) => {
                const isSelected = file.path === activeFile.path;
                const lineCount = file.content.split('\n').length;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => onSelectPath(file.path)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`w-full text-right px-4 py-3 transition-colors cursor-pointer block ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-mono font-medium truncate ${
                          isSelected ? 'text-blue-700' : 'text-slate-900'
                        }`}
                        dir="ltr"
                      >
                        {file.path}
                      </span>
                      <span
                        className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0"
                        dir="ltr"
                      >
                        {file.executable ? '0755 · ' : ''}
                        {lineCount}L
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                      {file.description}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Code Viewer */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-mono font-semibold text-slate-900 truncate" dir="ltr">
                  {activeFile.path}
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{activeFile.description}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedFile ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    کپی شد
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    کپی کد
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingleFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                ذخیره فایل
              </button>
            </div>
          </div>

          <div
            className="bg-slate-950 text-slate-100 overflow-x-auto max-h-[600px] overflow-y-auto code-scroll p-4"
            dir="ltr"
          >
            <table className="w-full border-collapse font-mono text-xs leading-relaxed">
              <tbody>
                {codeLines.map((line, index) => (
                  <tr key={index} className="hover:bg-white/5">
                    <td className="select-none text-right pr-4 pl-1 text-slate-500 tabular-nums align-top w-10">
                      {index + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}
    </div>
  );
}
