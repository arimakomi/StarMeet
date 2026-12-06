import { useMemo, useState } from 'react';
import { BookOpen, Check, Code2, Copy, Download } from 'lucide-react';
import { deriveBrandPalette } from '../lib/colorUtils';
import { parseInlineTokens, parseMarkdownBlocks, type InlineToken } from '../lib/markdownParser';
import type { StarMeetConfig } from '../lib/types';

interface ReadmePreviewPanelProps {
  markdown: string;
  config: StarMeetConfig;
  logoPreviewUrl: string | null;
  onOpenRawCode: () => void;
  onDownloadReadme: () => void;
}

function renderInlineTokens(
  tokens: InlineToken[],
  onAnchorClick: (anchorId: string) => void,
) {
  return tokens.map((token, idx) => {
    switch (token.type) {
      case 'bold': {
        const parts = token.value.split(/(`[^`]+`)/g);
        return (
          <strong key={idx} className="font-semibold text-slate-900">
            {parts.map((part, pIdx) =>
              part.startsWith('`') && part.endsWith('`') ? (
                <code
                  key={pIdx}
                  dir="ltr"
                  className="inline-block px-1.5 py-0.5 mx-0.5 text-[12px] font-mono font-medium bg-slate-100 text-slate-800 rounded border border-slate-200/80"
                >
                  {part.slice(1, -1)}
                </code>
              ) : (
                <span key={pIdx}>{part}</span>
              ),
            )}
          </strong>
        );
      }
      case 'code':
        return (
          <code
            key={idx}
            dir="ltr"
            className="inline-block px-1.5 py-0.5 mx-0.5 text-[12px] font-mono bg-slate-100 text-slate-800 rounded border border-slate-200/80"
          >
            {token.value}
          </code>
        );
      case 'link': {
        if (token.href.startsWith('#')) {
          const targetId = token.href.slice(1);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onAnchorClick(targetId)}
              className="text-blue-600 hover:text-blue-800 hover:underline font-medium cursor-pointer"
            >
              {token.label}
            </button>
          );
        }
        if (/^https?:\/\//i.test(token.href)) {
          return (
            <a
              key={idx}
              href={token.href}
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
            >
              {token.label}
            </a>
          );
        }
        return (
          <span key={idx} className="font-mono text-slate-700">
            {token.label}
          </span>
        );
      }
      default:
        return <span key={idx}>{token.value}</span>;
    }
  });
}

export function ReadmePreviewPanel({
  markdown,
  config,
  logoPreviewUrl,
  onOpenRawCode,
  onDownloadReadme,
}: ReadmePreviewPanelProps) {
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedBlockIdx, setCopiedBlockIdx] = useState<number | null>(null);

  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);
  const lineCount = useMemo(() => markdown.split('\n').length, [markdown]);
  const palette = useMemo(() => deriveBrandPalette(config.primaryColor), [config.primaryColor]);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1600);
    } catch {
      setCopiedAll(false);
    }
  };

  const handleCopyCodeBlock = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedBlockIdx(idx);
      setTimeout(() => setCopiedBlockIdx((prev) => (prev === idx ? null : prev)), 1500);
    } catch {
      setCopiedBlockIdx(null);
    }
  };

  const handleScrollToAnchor = (anchorId: string) => {
    const el = document.getElementById(`readme-preview-${anchorId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      aria-label="پیش‌نمایش زنده فایل README.md"
      data-testid="readme-live-preview"
    >
      {/* GitHub-like Document Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
          <span className="text-sm font-mono font-semibold text-slate-900" dir="ltr">
            README.md
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {lineCount} خط · پیش‌نمایش زنده صفحه گیت‌هاب
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenRawCode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            مشاهده سورس خام
          </button>
          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedAll ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                کپی شد
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                کپی Markdown
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onDownloadReadme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            دانلود README.md
          </button>
        </div>
      </div>

      {/* Rendered Markdown Article Body */}
      <article className="px-6 sm:px-10 py-8 max-w-4xl mx-auto space-y-6 text-slate-800 leading-7">
        {blocks.map((block, index) => {
          switch (block.type) {
            case 'hero':
              return (
                <header key={index} className="text-center space-y-4 pb-2">
                  <div className="flex justify-center">
                    {logoPreviewUrl ? (
                      <img
                        src={logoPreviewUrl}
                        alt={`لوگوی ${block.title}`}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-2xl object-contain shadow-xs border border-slate-200/80"
                      />
                    ) : (
                      <div
                        className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-bold"
                        style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                      >
                        {block.title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-3xl font-bold tracking-tight text-slate-900 text-balance">
                      {block.title}
                    </h2>
                    {block.subtitle && (
                      <p className="text-sm font-medium text-slate-600 max-w-2xl mx-auto">
                        {block.subtitle}
                      </p>
                    )}
                  </div>

                  {block.badges.length > 0 && (
                    <div
                      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500 pt-1"
                      dir="ltr"
                    >
                      {block.badges.map((badge, bIdx) => (
                        <span key={badge.label} className="inline-flex items-center gap-3">
                          {bIdx > 0 && (
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span>{badge.label}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {block.tocLinks.length > 0 && (
                    <nav
                      aria-label="فهرست بخش‌های README"
                      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-2 text-xs font-medium text-blue-600"
                    >
                      {block.tocLinks.map((link) => (
                        <button
                          key={link.href}
                          type="button"
                          onClick={() => handleScrollToAnchor(link.href.slice(1))}
                          className="hover:text-blue-800 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {link.label}
                        </button>
                      ))}
                    </nav>
                  )}
                </header>
              );

            case 'hr':
              return <hr key={index} className="border-slate-200" />;

            case 'heading': {
              const id = block.anchorId ? `readme-preview-${block.anchorId}` : undefined;
              if (block.level === 1) {
                return (
                  <h2
                    key={index}
                    id={id}
                    className="text-2xl font-bold text-slate-900 pt-2 pb-2 border-b border-slate-200 scroll-mt-20"
                  >
                    {renderInlineTokens(parseInlineTokens(block.text), handleScrollToAnchor)}
                  </h2>
                );
              }
              if (block.level === 2) {
                return (
                  <h3
                    key={index}
                    id={id}
                    className="text-lg font-bold text-slate-900 pt-2 pb-1.5 border-b border-slate-100 scroll-mt-20"
                  >
                    {renderInlineTokens(parseInlineTokens(block.text), handleScrollToAnchor)}
                  </h3>
                );
              }
              return (
                <h4
                  key={index}
                  id={id}
                  className="text-sm font-semibold text-slate-900 pt-2 scroll-mt-20"
                >
                  {renderInlineTokens(parseInlineTokens(block.text), handleScrollToAnchor)}
                </h4>
              );
            }

            case 'paragraph':
              return (
                <p key={index} className="text-sm text-slate-700 leading-7">
                  {renderInlineTokens(parseInlineTokens(block.text), handleScrollToAnchor)}
                </p>
              );

            case 'blockquote':
              return (
                <blockquote
                  key={index}
                  className="px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed"
                >
                  {renderInlineTokens(parseInlineTokens(block.text), handleScrollToAnchor)}
                </blockquote>
              );

            case 'list':
              return (
                <ul key={index} className="space-y-2.5 pr-5 list-disc marker:text-slate-400">
                  {block.items.map((item, itemIdx) => (
                    <li key={itemIdx} className="text-sm text-slate-700 leading-7">
                      {renderInlineTokens(parseInlineTokens(item), handleScrollToAnchor)}
                    </li>
                  ))}
                </ul>
              );

            case 'code':
              return (
                <div
                  key={index}
                  className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden"
                  dir="ltr"
                >
                  <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                    <span>{block.language}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCodeBlock(block.code, index)}
                      className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockIdx === index ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed code-scroll">
                    <code>{block.code}</code>
                  </pre>
                </div>
              );

            case 'table':
              return (
                <div
                  key={index}
                  className="overflow-x-auto rounded-lg border border-slate-200"
                >
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        {block.headers.map((header, hIdx) => {
                          const align = block.alignments[hIdx];
                          const alignCls = align === 'center' ? 'text-center' : 'text-right';
                          return (
                            <th key={hIdx} className={`py-2.5 px-4 font-semibold ${alignCls}`}>
                              {renderInlineTokens(parseInlineTokens(header), handleScrollToAnchor)}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/60">
                          {row.map((cell, cIdx) => {
                            const align = block.alignments[cIdx];
                            const alignCls = align === 'center' ? 'text-center' : 'text-right';
                            return (
                              <td
                                key={cIdx}
                                className={`py-2.5 px-4 text-slate-700 leading-relaxed ${alignCls}`}
                              >
                                {renderInlineTokens(parseInlineTokens(cell), handleScrollToAnchor)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );

            default:
              return null;
          }
        })}
      </article>
    </section>
  );
}
