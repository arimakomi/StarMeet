import { useEffect, useRef, useState } from 'react';
import { Play, Power, RefreshCw, Terminal as TerminalIcon } from 'lucide-react';
import type { CliSimState } from '../lib/cliSimulator';

interface CliSimulatorViewProps {
  cliState: CliSimState;
  onRunCommand: (cmd: string) => void;
}

const QUICK_COMMANDS: Array<{ label: string; cmd: string }> = [
  { label: 'شبیه‌سازی نصب install.sh', cmd: 'sudo bash install.sh' },
  { label: 'وضعیت سرویس', cmd: 'starmeet status' },
  { label: 'خاموش کردن (stop)', cmd: 'starmeet stop' },
  { label: 'روشن کردن (start)', cmd: 'starmeet start' },
  { label: 'ری‌استارت', cmd: 'starmeet restart' },
  { label: 'تغییر پورت (8090/8450)', cmd: 'starmeet port 8090 8450' },
  { label: 'افزودن میزبان ali', cmd: 'starmeet user add ali' },
  { label: 'لیست میزبان‌ها', cmd: 'starmeet user list' },
  { label: 'گرفتن بکاپ', cmd: 'starmeet backup' },
  { label: 'عیب‌یابی (doctor)', cmd: 'starmeet doctor' },
];

const CLI_REFERENCE = [
  { cmd: 'starmeet start', desc: 'روشن کردن تمام کانتینرهای Jitsi Meet (web, prosody, jicofo, jvb)' },
  { cmd: 'starmeet stop', desc: 'خاموش کردن امن و پاک سرویس بدون حذف داده‌ها' },
  { cmd: 'starmeet restart', desc: 'راه‌اندازی مجدد سرویس پس از تغییرات تنظیمات' },
  { cmd: 'starmeet status', desc: 'نمایش وضعیت کانتینرها، آدرس عمومی و پورت‌های باز' },
  { cmd: 'starmeet port <http> <https> [udp]', desc: 'تغییر پورت اجرای سرویس و به‌روزرسانی خودکار UFW و .env' },
  { cmd: 'starmeet rebrand', desc: 'تغییر مجدد اسم میت، لوگو (با ریسایز خودکار) و رنگ اصلی بدون نصب دوباره' },
  { cmd: 'starmeet user add <name>', desc: 'ساخت اکانت میزبان (Moderator) در Prosody برای ساخت اتاق' },
  { cmd: 'starmeet user del <name>', desc: 'حذف اکانت میزبان از سرور' },
  { cmd: 'starmeet logs [service]', desc: 'مشاهده لاگ زنده کانتینرها (web, prosody, jicofo, jvb)' },
  { cmd: 'starmeet backup / restore', desc: 'تهیه نسخه پشتیبان فشرده از برندینگ و کاربران و بازیابی سریع' },
  { cmd: 'starmeet ssl', desc: 'صدور یا تمدید گواهی SSL (Let’s Encrypt یا Self-Signed)' },
  { cmd: 'starmeet doctor', desc: 'بررسی خودکار Docker، ImageMagick، فضای دیسک و سلامت پورت‌ها' },
];

export function CliSimulatorView({ cliState, onRunCommand }: CliSimulatorViewProps) {
  const [commandInput, setCommandInput] = useState('');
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

  return (
    <div className="space-y-6">
      {/* Live Service Control Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1 min-w-[280px]">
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
              onClick={() => onRunCommand(isRunning ? 'starmeet stop' : 'starmeet start')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isRunning
                  ? 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              {isRunning ? 'خاموش کردن سرویس' : 'روشن کردن سرویس'}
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
      </section>

      {/* Interactive Terminal Panel */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TerminalIcon className="w-4 h-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                شبیه‌ساز تعاملی دستور starmeet و نصب‌کننده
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
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Terminal Output */}
        <div
          ref={scrollRef}
          className="bg-slate-950 text-slate-100 p-4 h-[340px] overflow-y-auto font-mono text-xs leading-6 code-scroll"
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
            placeholder="starmeet status"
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
          <h3 className="text-sm font-semibold text-slate-900">مرجع کامل دستورات ابزار starmeet</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            پس از نصب، فایل bin/starmeet در مسیر /usr/local/bin/starmeet لینک می‌شود و از هر پوشه‌ای قابل اجراست.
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
              {CLI_REFERENCE.map((row) => {
                const runnableCmd = row.cmd.includes('<')
                  ? row.cmd.startsWith('starmeet port')
                    ? 'starmeet port 8090 8450'
                    : row.cmd.startsWith('starmeet user add')
                      ? 'starmeet user add sara'
                      : row.cmd.startsWith('starmeet user del')
                        ? 'starmeet user del sara'
                        : row.cmd.startsWith('starmeet logs')
                          ? 'starmeet logs web'
                          : 'starmeet backup'
                  : row.cmd.split(' ')[0] + ' ' + (row.cmd.split(' ')[1] || '');
                return (
                  <tr key={row.cmd} className="hover:bg-slate-50/80">
                    <td className="py-3 px-5 font-mono text-slate-900 whitespace-nowrap" dir="ltr">
                      {row.cmd}
                    </td>
                    <td className="py-3 px-5 text-slate-600">{row.desc}</td>
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() => onRunCommand(runnableCmd)}
                        className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                      >
                        اجرا در ترمینال
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
