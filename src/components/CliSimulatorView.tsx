import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ListTree,
  Play,
  Power,
  RefreshCw,
  Terminal as TerminalIcon,
} from 'lucide-react';
import { getSimAdminUrl, getSimPortalUrl, getSimPublicUrl, type CliSimState } from '../lib/cliSimulator';

interface CliSimulatorViewProps {
  cliState: CliSimState;
  onRunCommand: (cmd: string) => void;
}

const QUICK_COMMANDS: Array<{ label: string; cmd: string; highlight?: boolean }> = [
  { label: 'منوی کامل (starmeet)', cmd: 'starmeet', highlight: true },
  { label: 'لینک پنل و پورتال (links)', cmd: 'starmeet links', highlight: true },
  { label: 'وضعیت دیتابیس SQLite', cmd: 'starmeet db status', highlight: true },
  { label: 'آپدیت (GitHub + DB + Docker)', cmd: 'starmeet update', highlight: true },
  { label: 'آپدیتر نسخه‌های قدیمی (update.sh)', cmd: 'sudo bash update.sh' },
  { label: 'تغییر اسم برند', cmd: 'starmeet edit name AriaMeet' },
  { label: 'تغییر رنگ برند', cmd: 'starmeet edit color #059669' },
  { label: 'تغییر تم (تیره/روشن)', cmd: 'starmeet edit theme' },
  { label: 'تغییر پورت (8090/8450)', cmd: 'starmeet port 8090 8450' },
  { label: 'وضعیت سرویس', cmd: 'starmeet status' },
  { label: 'افزودن میزبان ali', cmd: 'starmeet user add ali' },
  { label: 'شبیه‌سازی نصب install.sh', cmd: 'sudo bash install.sh' },
  { label: 'گرفتن بکاپ', cmd: 'starmeet backup' },
  { label: 'عیب‌یابی (doctor)', cmd: 'starmeet doctor' },
];

const CLI_REFERENCE: Array<{ cmd: string; desc: string; runCmd: string }> = [
  {
    cmd: 'starmeet',
    desc: 'باز کردن منوی کامل عددی (۰ تا ۲۰) در ترمینال همراه با لینک میت و پنل ادمین',
    runCmd: 'starmeet',
  },
  {
    cmd: 'starmeet links',
    desc: 'چاپ فوری لینک اصلی میت، لینک پنل ادمین (/admin/)، پورت‌ها و لیست میزبان‌ها',
    runCmd: 'starmeet links',
  },
  {
    cmd: 'starmeet edit name <name>',
    desc: 'ویرایش جداگانه اسم برند در صفحه اصلی، عنوان تب مرورگر و پنل ادمین',
    runCmd: 'starmeet edit name AriaMeet',
  },
  {
    cmd: 'starmeet edit subtitle <text>',
    desc: 'ویرایش جداگانه زیرعنوان خوش‌آمدگویی صفحه ورود',
    runCmd: 'starmeet edit subtitle جلسات امن و سریع سازمانی',
  },
  {
    cmd: 'starmeet edit logo <url|path>',
    desc: 'تغییر جداگانه لوگو و آیکن سایت (favicon.ico) با ریسایز خودکار ۶ اندازه',
    runCmd: 'starmeet edit logo https://cdn.example.com/logo.png',
  },
  {
    cmd: 'starmeet edit color <#hex>',
    desc: 'ویرایش جداگانه رنگ اصلی برند و دکمه‌ها در CSS و پنل ادمین',
    runCmd: 'starmeet edit color #059669',
  },
  {
    cmd: 'starmeet edit theme <dark|light> [fa|en]',
    desc: 'ویرایش جداگانه تم تیره/روشن و زبان پیش‌فرض رابط کاربری',
    runCmd: 'starmeet edit theme',
  },
  {
    cmd: 'starmeet edit domain <domain>',
    desc: 'ویرایش جداگانه دامنه یا IP سرور بدون دست زدن به بقیه تنظیمات',
    runCmd: 'starmeet edit domain meet.company.ir',
  },
  {
    cmd: 'starmeet edit security',
    desc: 'ویرایش جداگانه احراز هویت میزبان (Auth) و اتاق انتظار (Lobby)',
    runCmd: 'starmeet edit security',
  },
  {
    cmd: 'starmeet port <http> <https> [udp]',
    desc: 'تغییر جداگانه پورت‌های اجرا و به‌روزرسانی خودکار UFW و .env',
    runCmd: 'starmeet port 8090 8450',
  },
  {
    cmd: 'starmeet start | stop | restart | status',
    desc: 'روشن، خاموش، ری‌استارت و مشاهده وضعیت کانتینرهای Docker',
    runCmd: 'starmeet status',
  },
  {
    cmd: 'starmeet user add|del|list',
    desc: 'مدیریت کامل اکانت‌های ادمین / میزبان (Moderator) در Prosody',
    runCmd: 'starmeet user list',
  },
  {
    cmd: 'starmeet db status | init | backup',
    desc: 'مشاهده وضعیت، مقداردهی اولیه یا بکاپ‌گیری فوری از دیتابیس محلی SQLite (/opt/starmeet/data/starmeet.db)',
    runCmd: 'starmeet db status',
  },
  {
    cmd: 'starmeet update [--skip-docker]',
    desc: 'دریافت آخرین نسخه StarMeet از گیت‌هاب + نصب/مهاجرت دیتابیس محلی SQLite + آپدیت داکر',
    runCmd: 'starmeet update',
  },
  {
    cmd: 'sudo bash update.sh',
    desc: 'اسکریپت مستقل آپدیتر برای ارتقای نسخه‌های قدیمی‌تر به پورتال جدید و دیتابیس محلی SQLite',
    runCmd: 'sudo bash update.sh',
  },
  {
    cmd: 'starmeet backup | ssl | logs | doctor',
    desc: 'بکاپ‌گیری، تمدید SSL، مشاهده لاگ زنده و عیب‌یابی سیستم',
    runCmd: 'starmeet doctor',
  },
];

export function CliSimulatorView({ cliState, onRunCommand }: CliSimulatorViewProps) {
  const [commandInput, setCommandInput] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<'meet' | 'admin' | 'portal' | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [cliState.history]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    onRunCommand(commandInput);
    setCommandInput('');
  };

  const isRunning = cliState.status === 'running';
  const meetUrl = getSimPublicUrl(cliState);
  const adminUrl = getSimAdminUrl(cliState);
  const portalUrl = getSimPortalUrl(cliState);

  const handleCopy = async (kind: 'meet' | 'admin' | 'portal', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(kind);
      setTimeout(() => setCopiedUrl(null), 1600);
    } catch {
      setCopiedUrl(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Service Control & Admin Links Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 flex-1 min-w-[280px]">
            <div>
              <div className="text-xs text-slate-500">وضعیت فعلی سرویس</div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  isRunning ? 'text-emerald-700' : 'text-red-700'
                }`}
                data-testid="cli-service-status"
              >
                {isRunning ? 'روشن (Running)' : 'متوقف شده (Stopped)'}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">پورت‌های فعال</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-1 text-right" dir="ltr">
                {cliState.httpPort} / {cliState.httpsPort}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">کاربران میزبان</div>
              <div className="text-sm font-semibold tabular-nums text-slate-900 mt-1">
                {cliState.users.length} کاربر
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">بکاپ‌های ذخیره</div>
              <div className="text-sm font-semibold tabular-nums text-slate-900 mt-1">
                {cliState.backups.length} فایل
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRunCommand('starmeet')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ListTree className="w-3.5 h-3.5" aria-hidden="true" />
              باز کردن منوی starmeet
            </button>
            <button
              type="button"
              onClick={() => onRunCommand(isRunning ? 'starmeet stop' : 'starmeet start')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isRunning
                  ? 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              {isRunning ? 'خاموش کردن' : 'روشن کردن'}
            </button>
            <button
              type="button"
              onClick={() => onRunCommand('starmeet restart')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              ری‌استارت
            </button>
          </div>
        </div>

        {/* Meet, Portal & Admin Panel Quick URLs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">آدرس اصلی میت (Meet URL)</div>
              <div className="text-xs font-mono text-slate-900 truncate mt-0.5" dir="ltr" data-testid="cli-meet-url">
                {meetUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('meet', meetUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl === 'meet' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  کپی شد
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  کپی
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-amber-50 border border-amber-300 rounded-lg min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] text-amber-900 font-semibold">پورتال و پنل محلی (SQLite)</div>
              <div className="text-xs font-mono text-slate-900 truncate mt-0.5" dir="ltr" data-testid="cli-portal-url">
                {portalUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('portal', portalUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl === 'portal' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  کپی شد
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  کپی
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">لینک پنل ادمین (Admin Panel)</div>
              <div className="text-xs font-mono text-blue-700 truncate mt-0.5" dir="ltr" data-testid="cli-admin-url">
                {adminUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('admin', adminUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl === 'admin' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  کپی شد
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  کپی
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Interactive Terminal Panel */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TerminalIcon className="w-4 h-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                شبیه‌ساز تعاملی منوی starmeet و ویرایش‌های جداگانه
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onRunCommand('clear')}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              پاک کردن صفحه
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_COMMANDS.map((item) => (
              <button
                key={item.cmd}
                type="button"
                onClick={() => onRunCommand(item.cmd)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  item.highlight
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Terminal Output */}
        <div
          ref={scrollRef}
          className="bg-slate-950 text-slate-100 p-4 h-[380px] overflow-y-auto font-mono text-xs leading-6 code-scroll"
          dir="ltr"
          data-testid="cli-terminal-output"
        >
          {cliState.history.map((line) => {
            const colorClass =
              line.kind === 'command'
                ? 'text-white font-semibold mt-2 first:mt-0'
                : line.kind === 'success'
                  ? 'text-emerald-400'
                  : line.kind === 'warn'
                    ? 'text-amber-300'
                    : line.kind === 'error'
                      ? 'text-red-400'
                      : line.kind === 'info'
                        ? 'text-sky-300'
                        : 'text-slate-300';
            return (
              <div key={line.id} className={`${colorClass} whitespace-pre-wrap break-all`}>
                {line.text}
              </div>
            );
          })}
        </div>

        {/* Terminal Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-4 py-3 bg-slate-900 border-t border-slate-800"
          dir="ltr"
        >
          <span className="text-xs font-mono text-emerald-400 select-none shrink-0">
            root@server:~#
          </span>
          <input
            type="text"
            aria-label="ورودی دستور خط فرمان starmeet"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="starmeet  (or 0-20, starmeet links, starmeet edit name AriaMeet)"
            className="flex-1 bg-transparent text-xs font-mono text-white placeholder:text-slate-500 outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            اجرا
          </button>
        </form>
      </section>

      {/* Complete CLI Reference Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">مرجع کامل دستورات منوی starmeet و ویرایش‌های جداگانه</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            با اجرای دستور starmeet به تنهایی، منوی کامل عددی همراه با لینک میت و پنل ادمین در ترمینال باز می‌شود.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-2.5 px-5 font-medium">دستور</th>
                <th className="py-2.5 px-5 font-medium">عملکرد</th>
                <th className="py-2.5 px-5 font-medium w-28">تست سریع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {CLI_REFERENCE.map((row) => (
                <tr key={row.cmd} className="hover:bg-slate-50/80">
                  <td className="py-3 px-5 font-mono text-slate-900 whitespace-nowrap" dir="ltr">
                    {row.cmd}
                  </td>
                  <td className="py-3 px-5 text-slate-600">{row.desc}</td>
                  <td className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => onRunCommand(row.runCmd)}
                      className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                    >
                      اجرا در ترمینال
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
