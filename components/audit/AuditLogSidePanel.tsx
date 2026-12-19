'use client';

/**
 * Right-side detail panel for an Audit Trail entry (replaces the centred popup).
 * Same idea as the Control Plane audit panel, in the Data Plane's own style:
 *
 *  - Slides in from the right; the list stays visible behind it.
 *  - Wide by default, can shrink to a narrow column (remembered in this browser).
 *  - Hero header: action, relative + exact time, chips, actor, key-facts strip.
 *  - Sections collapse individually; all start open, with Collapse all / Expand all.
 *  - Shortcuts while open: Esc closes, E expands / shrinks, C collapses / expands all,
 *    J / K (or Down / Up) move to the next / previous log in the list.
 *  - Copy buttons on IDs, IP and other technical values.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, ChevronsDownUp, ChevronsUpDown, Maximize2, Minimize2, type LucideIcon } from 'lucide-react';
import { CopyIcon } from '@/components/ui/copy-icon';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/components/ui/utils';

/* ---------- width preference ---------- */

type PanelWidth = 'wide' | 'compact';
const WIDTH_KEY = 'dp-audit-panel-width';

function usePanelWidth(): [PanelWidth, (w: PanelWidth) => void] {
  // The panel only mounts after a row is clicked (client side), so the saved
  // choice can be read on first render.
  const [width, setWidth] = useState<PanelWidth>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(WIDTH_KEY) === 'wide' ? 'wide' : 'compact';
    } catch { return 'compact'; /* storage blocked */ }
  });
  const update = useCallback((w: PanelWidth) => {
    setWidth(w);
    try { window.localStorage.setItem(WIDTH_KEY, w); } catch { /* not remembered */ }
  }, []);
  return [width, update];
}

/* ---------- relative time ---------- */

export function timeAgo(iso?: string | null): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 0) return null;
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? '' : 's'} ago`;
  const y = Math.round(mo / 12);
  return `${y} year${y === 1 ? '' : 's'} ago`;
}

/* ---------- collapsible sections ---------- */

interface SectionsState {
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
}
const SectionsContext = createContext<SectionsState>({ isOpen: () => true, toggle: () => {} });
/** Panel width, so rows and grids can stack in the narrow layout. */
const WideContext = createContext(true);

export type SectionTone = 'default' | 'danger';

/** One collapsible card in the panel. Open by default. */
export function PanelSection({ id, title, icon: Icon, tone = 'default', meta, children }: {
  id: string;
  title: string;
  icon: LucideIcon;
  tone?: SectionTone;
  meta?: ReactNode;
  children: ReactNode;
}) {
  const { isOpen, toggle } = useContext(SectionsContext);
  const open = isOpen(id);
  const iconTone =
    tone === 'danger' ? 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
      : 'bg-brand-blue/10 text-brand-blue';
  return (
    <section className={cn(
      'overflow-hidden rounded-xl border bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
      tone === 'danger' ? 'border-red-200 dark:border-red-900/60' : 'border-gray-100 dark:border-slate-700/60',
    )}>
      <button
        type="button"
        onClick={() => toggle(id)}
        aria-expanded={open}
        aria-controls={`audit-section-${id}`}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue/40"
      >
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', iconTone)}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 dark:text-slate-50">{title}</span>
        {meta && <span className="shrink-0 tf-meta">{meta}</span>}
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 motion-reduce:transition-none', open ? 'rotate-180' : '')} aria-hidden />
      </button>
      {/* Height animates via grid rows (0fr <-> 1fr), no measuring needed */}
      <div
        id={`audit-section-${id}`}
        className={cn('grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-gray-100 dark:border-slate-700/60 px-4 py-4">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** Small copy-to-clipboard button; shows a tick for a moment after copying. */
export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(value).then(() => setCopied(true)).catch(() => undefined);
      }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
    >
      <CopyIcon copied={copied} className="h-3.5 w-3.5" checkClassName="text-emerald-600" />
    </button>
  );
}

/** Label / value rows used inside a section. */
export function PanelRows({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-gray-100 dark:divide-slate-700/60">{children}</div>;
}

export function PanelRow({ label, children, mono, copy }: {
  label: string;
  children: ReactNode;
  mono?: boolean;
  /** Text for a copy button next to the value. */
  copy?: string | null;
}) {
  const wide = useContext(WideContext);
  return (
    <div className={cn('flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0', wide && 'sm:flex-row sm:items-start sm:gap-4')}>
      <span className={cn('tf-caption shrink-0', wide && 'sm:w-[140px] sm:pt-0.5')}>{label}</span>
      <span className="flex min-w-0 flex-1 items-start gap-1.5">
        <span className={cn('min-w-0 flex-1 [overflow-wrap:anywhere]', mono ? 'tf-meta font-mono select-all' : 'tf-body whitespace-pre-line')}>{children}</span>
        {copy ? <CopyButton value={copy} label={`Copy ${label}`} /> : null}
      </span>
    </div>
  );
}

/** Grid of small stat tiles: 2 columns in the narrow panel / on phones, 4 when wide. */
export function PanelGrid({ children }: { children: ReactNode }) {
  const wide = useContext(WideContext);
  return <div className={cn('grid grid-cols-1 gap-3 min-[420px]:grid-cols-2', wide && 'sm:grid-cols-3')}>{children}</div>;
}

/* ---------- hero ---------- */

export type HeroTone = 'success' | 'danger' | 'neutral';

export interface HeroFact {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  /** Tooltip: the full value, or why it is empty. */
  title?: string;
  /** Grey italic value, e.g. "Not recorded". */
  muted?: boolean;
  /** Text for a copy button. */
  copy?: string | null;
}

function Hero({ title, time, timeLabel, actor, icon: Icon, tone, chips, facts, wide, action }: {
  action?: ReactNode;
  title: string;
  time?: string | null;
  timeLabel: string;
  actor?: ReactNode;
  icon: LucideIcon;
  tone: HeroTone;
  chips?: ReactNode;
  facts?: HeroFact[];
  wide: boolean;
}) {
  const ago = timeAgo(time);
  const tile =
    tone === 'success' ? 'bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
      : tone === 'danger' ? 'bg-red-50 text-red-700 ring-red-500/25 dark:bg-red-500/10 dark:text-red-300'
        : 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20';
  const band =
    tone === 'success' ? 'from-emerald-50 dark:from-emerald-500/5'
      : tone === 'danger' ? 'from-red-50 dark:from-red-500/5'
        : 'from-brand-blue/5';
  return (
    <div className={cn('relative shrink-0 border-b border-gray-100 dark:border-slate-700/60 bg-gradient-to-b to-transparent px-5 pb-5 pt-14', band)}>
      <div className="flex items-start gap-4">
        <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1', tile)}>
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <SheetTitle className="text-lg font-semibold leading-snug text-gray-900 dark:text-slate-50 [overflow-wrap:anywhere] sm:text-xl">{title}</SheetTitle>
          <SheetDescription asChild>
            <p className="mt-1 tf-meta sm:text-sm">
              {ago ? (
                <>
                  <span className="font-medium text-gray-900 dark:text-slate-100">{ago}</span>
                  <span aria-hidden> · </span>
                </>
              ) : null}
              <span className="tabular-nums">{timeLabel}</span>
            </p>
          </SheetDescription>
          {(chips || action) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {chips}
              {action}
            </div>
          )}
        </div>
      </div>

      {actor && <div className="mt-4">{actor}</div>}

      {facts && facts.length > 0 && (
        <dl className={cn('mt-4 grid grid-cols-2 gap-2', wide && 'sm:grid-cols-4')}>
          {facts.map((f) => (
            <div key={f.label} className="min-w-0 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-white/80 dark:bg-slate-900/80 px-3 py-2.5" title={f.title}>
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                <f.icon className="h-3.5 w-3.5" aria-hidden />
                {f.label}
              </dt>
              <dd className="mt-1 flex items-center gap-1">
                <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', f.muted ? 'italic text-gray-400 dark:text-slate-500' : 'text-gray-900 dark:text-slate-50')}>{f.value}</span>
                {f.copy ? <CopyButton value={f.copy} label={`Copy ${f.label}`} /> : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/* ---------- panel ---------- */

export function AuditLogSidePanel({
  open, onOpenChange, title, time, timeLabel, actor, icon, tone = 'neutral', chips, facts, sectionIds, children,
  action, onPrev, onNext, position, defaultClosed,
}: {
  /** Section ids that start collapsed each time a log opens (the user can expand them). */
  defaultClosed?: string[];
  /** Button(s) next to the chips, e.g. "Open assessment". */
  action?: ReactNode;
  /** Move to the previous / next log in the list (undefined = at the end). */
  onPrev?: () => void;
  onNext?: () => void;
  /** e.g. "3 of 50". */
  position?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  time?: string | null;
  /** Exact time, already formatted (IST). */
  timeLabel: string;
  actor?: ReactNode;
  icon: LucideIcon;
  tone?: HeroTone;
  chips?: ReactNode;
  facts?: HeroFact[];
  /** Ids of the sections rendered, for Collapse all / Expand all. */
  sectionIds: string[];
  children: ReactNode;
}) {
  const [width, setWidth] = usePanelWidth();
  const [closed, setClosed] = useState<Set<string>>(() => new Set(defaultClosed));
  const wide = width === 'wide';

  // A newly opened log starts with every section expanded except `defaultClosed`
  // (state adjusted during render when the shown log changes).
  const logKey = `${open}|${title}|${time ?? ''}`;
  const [shownKey, setShownKey] = useState(logKey);
  if (logKey !== shownKey) {
    setShownKey(logKey);
    if (open) setClosed(new Set(defaultClosed));
  }

  const sections = useMemo<SectionsState>(() => ({
    isOpen: (id) => !closed.has(id),
    toggle: (id) => setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    }),
  }), [closed]);

  const allCollapsed = sectionIds.length > 0 && sectionIds.every((id) => closed.has(id));
  const canCollapse = sectionIds.length > 1;

  // Keyboard shortcuts (E, C). Esc is handled by the sheet itself.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'e' || e.key === 'E') {
        if (!window.matchMedia('(min-width: 640px)').matches) return; // phones: always full width
        e.preventDefault();
        setWidth(wide ? 'compact' : 'wide');
      } else if ((e.key === 'c' || e.key === 'C') && canCollapse) {
        e.preventDefault();
        setClosed(allCollapsed ? new Set() : new Set(sectionIds));
      } else if ((e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') && onNext) {
        e.preventDefault();
        onNext();
      } else if ((e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') && onPrev) {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, wide, setWidth, canCollapse, allCollapsed, sectionIds, onNext, onPrev]);

  const toolButton = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-2.5 text-xs font-medium text-gray-600 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40';
  const kbd = 'ml-0.5 max-sm:hidden rounded border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-800 px-1 font-sans text-[10px] font-medium leading-4 text-gray-500 dark:text-slate-400';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        // Focus the panel itself, not the first toolbar button
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}
        className={cn(
          'w-full gap-0 overflow-y-auto p-0 focus:outline-hidden bg-white dark:bg-slate-900 transition-[max-width] duration-300 ease-out motion-reduce:transition-none',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-md',
        )}
      >
        <div className="relative flex min-h-full shrink-0 flex-col">
          {/* Toolbar top-left, clear of the sheet's close button on the right */}
          <div className="absolute left-4 top-3.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWidth(wide ? 'compact' : 'wide')}
              className={cn(toolButton, 'max-sm:hidden')}
              aria-label={wide ? 'Shrink panel' : 'Expand panel'}
              aria-pressed={wide}
              aria-keyshortcuts="E"
              title={wide ? 'Narrow panel, more of the list visible (E)' : 'Wide panel, details in columns (E)'}
            >
              {wide ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {wide ? 'Shrink' : 'Expand'}
              <kbd className={kbd}>E</kbd>
            </button>
            {canCollapse && (
              <button
                type="button"
                onClick={() => setClosed(allCollapsed ? new Set() : new Set(sectionIds))}
                className={toolButton}
                aria-label={allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
                aria-keyshortcuts="C"
              >
                {allCollapsed ? <ChevronsUpDown className="h-3.5 w-3.5" /> : <ChevronsDownUp className="h-3.5 w-3.5" />}
                {allCollapsed ? 'Expand all' : 'Collapse all'}
                <kbd className={kbd}>C</kbd>
              </button>
            )}
          </div>

          {(onPrev || onNext || position) && (
            <div className="absolute right-12 top-3.5 z-10 flex items-center gap-1">
              {position && <span className="tf-meta mr-1 tabular-nums max-sm:hidden">{position}</span>}
              <button type="button" onClick={onPrev} disabled={!onPrev} className={cn(toolButton, 'w-8 justify-center px-0 disabled:pointer-events-none disabled:opacity-40')}
                aria-label="Previous log" aria-keyshortcuts="K ArrowUp" title="Previous log (K / Up)">
                <ChevronUp className="h-4 w-4" />
              </button>
              <button type="button" onClick={onNext} disabled={!onNext} className={cn(toolButton, 'w-8 justify-center px-0 disabled:pointer-events-none disabled:opacity-40')}
                aria-label="Next log" aria-keyshortcuts="J ArrowDown" title="Next log (J / Down)">
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}

          <Hero action={action} title={title} time={time} timeLabel={timeLabel} actor={actor} icon={icon} tone={tone} chips={chips} facts={facts} wide={wide} />

          <WideContext.Provider value={wide}>
            <SectionsContext.Provider value={sections}>
              <div className="flex-1 space-y-3 bg-gray-50/60 dark:bg-slate-950/40 px-4 py-4 sm:px-5">
                {children}
              </div>
            </SectionsContext.Provider>
          </WideContext.Provider>
        </div>
      </SheetContent>
    </Sheet>
  );
}
