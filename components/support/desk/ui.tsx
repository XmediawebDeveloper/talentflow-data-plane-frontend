'use client';

/* Support desk — the pieces both views share: badges, the filter bar, the
   conversation, the details / attachments / activity panels, the actions,
   and the resizable ticket drawer. */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowUpRight, Briefcase, Bug, CheckCircle2, ChevronDown, ChevronUp, Circle, CircleDashed, Clock3, CreditCard,
  Download, File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, Forward, HelpCircle, Inbox, Info, Keyboard, KeyRound, Lightbulb, Link2, Loader2, Lock, Maximize2, MessageCircleQuestion,
  MessageSquare, Minimize2, MoreHorizontal, Paperclip, RefreshCw, ShieldCheck, Smile, Upload, User, UserCheck, Users, WifiOff, X,
  XCircle, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import AppModal from '@/components/ui/app-modal';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ITEM_SCALE_CLASS, MENU_ITEM_LIGHT_HIGHLIGHT_CLASS, MENU_PANEL_BORDER_CLASS } from '@/lib/constants/menuAnimation';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { useMenuPresence } from '@/lib/hooks/useMenuPresence';
import { showErrorToast } from '@/lib/utils/errorToast';
import FilterSelect from '@/components/ui/filter-select';
import ToolbarFilterSelect from '@/components/ui/toolbar-filter-select';
import NameAvatar from '@/components/ui/name-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { formatIST } from '@/lib/utils/dateUtils';
import { can, categoriesOf, categoryLabel, priorityOptions, statusLabel, type Priority, type Reply, type Scope, type Status, type Ticket } from './model';
import type { Desk, Filters } from './useDesk';
import ReplyBox, { EMOJI_FONT } from './ReplyBox';
import { QUICK_EMOJIS } from '@/components/team-chat/MessageList';
import { FormattedMessage } from './format';

export const dateTimeOf = (iso: string) => formatIST(iso);
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export const STATUS_STYLE: Record<Status, { dot: string; chip: string; Icon: LucideIcon; bar: string }> = {
  'open': { dot: 'bg-brand-blue', chip: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20', Icon: Circle, bar: 'bg-brand-blue' },
  'in-progress': { dot: 'bg-brand-orange', chip: 'bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/25', Icon: CircleDashed, bar: 'bg-brand-orange' },
  'resolved': { dot: 'bg-success', chip: 'bg-success-subtle text-success ring-success/20', Icon: CheckCircle2, bar: 'bg-success' },
  'closed': { dot: 'bg-gray-400', chip: 'bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', Icon: XCircle, bar: 'bg-gray-400' },
};
export const PRIORITY_STYLE: Record<Priority, { chip: string; dot: string; label: string }> = {
  urgent: { chip: 'bg-destructive-subtle text-destructive ring-destructive/20', dot: 'bg-destructive', label: 'Urgent' },
  high: { chip: 'bg-warning-subtle text-warning-strong ring-warning/25', dot: 'bg-warning', label: 'High' },
  medium: { chip: 'bg-brand-cyan/10 text-brand-teal ring-brand-cyan/25', dot: 'bg-brand-cyan', label: 'Medium' },
  low: { chip: 'bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', dot: 'bg-gray-400', label: 'Low' },
};
const CATEGORY_ICON: Record<string, LucideIcon> = {
  'resume-upload': Upload, 'job-posting': Briefcase, 'candidate-management': User, 'assessment': CheckCircle2,
  'billing': CreditCard, 'technical': AlertCircle, 'feature-request': Lightbulb, 'other': MoreHorizontal,
  'account-access': KeyRound, 'permission-request': ShieldCheck, 'feature-question': MessageCircleQuestion,
  'bug-report': Bug, 'general-inquiry': HelpCircle,
};
const CATEGORY_GLYPH: Record<string, ReactNode> = Object.fromEntries(
  Object.entries(CATEGORY_ICON).map(([k, Icon]) => [k, <Icon key={k} className="h-3.5 w-3.5" />]),
);
const STATUS_GLYPH: Record<Status, ReactNode> = Object.fromEntries(
  Object.entries(STATUS_STYLE).map(([k, s]) => [k, <s.Icon key={k} className="h-3 w-3" />]),
) as Record<Status, ReactNode>;
const STATUS_GLYPH_LG: Record<Status, ReactNode> = Object.fromEntries(
  Object.entries(STATUS_STYLE).map(([k, s]) => [k, <s.Icon key={k} className="h-4 w-4" />]),
) as Record<Status, ReactNode>;
const STATUS_TONE: Record<Status, string> = { 'open': 'text-brand-blue', 'in-progress': 'text-brand-orange-deep', 'resolved': 'text-success', 'closed': 'text-gray-500' };

export function StatusGlyph({ status }: { status: Status }) {
  return <span aria-hidden className={`inline-flex ${STATUS_TONE[status]}`}>{STATUS_GLYPH_LG[status]}</span>;
}
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLE[status].chip}`}>
      {STATUS_GLYPH[status]}{statusLabel(status)}
    </span>
  );
}
export function PriorityBadge({ priority }: { priority: Priority }) {
  const s = PRIORITY_STYLE[priority] ?? PRIORITY_STYLE.medium;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}
    </span>
  );
}
export function CategoryTag({ scope, category, plain = false }: { scope: Scope; category: string; plain?: boolean }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-xs text-gray-600 dark:text-slate-300 ${plain ? '' : 'rounded-md bg-gray-50 px-1.5 py-0.5 ring-1 ring-inset ring-gray-200 dark:bg-slate-800 dark:ring-slate-700'}`}>
      <span className="shrink-0 text-gray-500">{CATEGORY_GLYPH[category] ?? CATEGORY_GLYPH.other}</span>
      <span className="truncate">{categoryLabel(scope, category)}</span>
    </span>
  );
}
export function WaitingTag({ t }: { t: Ticket }) {
  if (!t.waitingOn) return null;
  return t.waitingOn === 'you'
    ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-orange/10 px-2 py-0.5 text-[11px] font-semibold text-brand-orange-deep"><Clock3 className="h-3 w-3" />Awaiting your reply</span>
    : <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-orange/10 px-2 py-0.5 text-[11px] font-semibold text-brand-orange-deep"><AlertTriangle className="h-3 w-3" />Needs response</span>;
}
export function ForwardedTag({ t }: { t: Ticket }) {
  if (!t.forwarded) return null;
  return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-cyan/10 px-2 py-0.5 text-[11px] font-semibold text-brand-teal"><Forward className="h-3 w-3" />{t.scope === 'support' ? 'Forwarded' : `Forwarded · ${t.forwarded.team ?? 'Support'}`}</span>;
}
export function UnassignedTag({ t }: { t: Ticket }) {
  if (t.scope !== 'team' || t.assignee || t.status === 'closed' || t.status === 'resolved') return null;
  return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-warning-subtle px-2 py-0.5 text-[11px] font-semibold text-warning-strong"><Users className="h-3 w-3" />Unassigned</span>;
}

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading tickets">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-slate-800" />)}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-destructive-subtle text-destructive"><WifiOff className="h-5 w-5" /></span>
      <div><p className="text-sm font-semibold text-gray-900 dark:text-slate-100">Couldn’t load tickets</p><p className="tf-meta mt-0.5">{message}</p></div>
      <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>Retry</Button>
    </div>
  );
}
export function EmptyState({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue"><Inbox className="h-5 w-5" /></span>
      <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{title}</p>
      <p className="tf-meta max-w-xs">{hint}</p>
      {action}
    </div>
  );
}

/* The list toolbar keeps search, Filters, Reset and Sort in one short row; the
   filters themselves (status, priority, category, assignment) sit in the
   Filters panel (ListToolbar's `filterPanel`). */

/** How many panel filters narrow the list — the Filters button's badge. */
export function countActiveFilters(scope: Scope, f: Filters, hideStatus = false): number {
  return [
    !hideStatus && f.status !== 'all',
    f.priority !== 'all',
    can.categoryFilter(scope) && f.category !== 'all',
    scope === 'team' && f.assignment !== 'all',
  ].filter(Boolean).length;
}

/** Reset: search and every panel filter back to "all"; the sort order is kept. */
export const clearedFilters = (f: Filters): Filters => ({ ...f, q: '', status: 'all', priority: 'all', category: 'all', assignment: 'all' });

/** Sort order — stays in the toolbar row (it orders the list, it doesn't narrow it). */
export function SortSelect({ scope, f, onChange }: { scope: Scope; f: Filters; onChange: (f: Filters) => void }) {
  if (!can.sort(scope)) return null;
  return (
    <FilterSelect ariaLabel="Sort" className="h-9 text-xs" value={f.sort} onChange={v => onChange({ ...f, sort: v })}
      options={[{ value: 'default', label: 'Sort: Default' }, { value: 'newest', label: 'Newest first' }, { value: 'updated', label: 'Last updated' }, { value: 'priority', label: 'Priority (high → low)' }]} />
  );
}

/** Status / priority / category / assignment as inline toolbar pills (no Filters panel). */
export function FilterFields({ scope, f, onChange, hideStatus = false }: {
  scope: Scope; f: Filters; onChange: (f: Filters) => void; hideStatus?: boolean;
}) {
  return (
    <>
      {!hideStatus && (
        <ToolbarFilterSelect ariaLabel="Status" value={f.status} onChange={v => onChange({ ...f, status: v })}>
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in-progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </ToolbarFilterSelect>
      )}
      <ToolbarFilterSelect ariaLabel="Priority" value={f.priority} onChange={v => onChange({ ...f, priority: v })}>
        <option value="all">All priorities</option>
        {priorityOptions(scope).map(p => <option key={p} value={p}>{PRIORITY_STYLE[p].label}</option>)}
      </ToolbarFilterSelect>
      {can.categoryFilter(scope) && (
        <ToolbarFilterSelect ariaLabel="Category" value={f.category} onChange={v => onChange({ ...f, category: v })}>
          <option value="all">All categories</option>
          {categoriesOf(scope).map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </ToolbarFilterSelect>
      )}
      {scope === 'team' && (
        <ToolbarFilterSelect ariaLabel="Assignment" value={f.assignment} onChange={v => onChange({ ...f, assignment: v })}>
          <option value="all">All tickets</option>
          <option value="mine">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
        </ToolbarFilterSelect>
      )}
    </>
  );
}

/** Your messages on the right (the requester's in support / requests, the admin's in team). */
const isMine = (r: Reply, scope: Scope) => (scope === 'team' ? r.role === 'agent' : r.role !== 'agent');
/* Day headings in the conversation, in IST like every time shown here. */
const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const IST_DAY_LABEL = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const dayKey = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : IST_DAY.format(d); };
function dayLabel(iso: string): string {
  const key = dayKey(iso);
  const now = Date.now();
  if (key === IST_DAY.format(new Date(now))) return 'Today';
  if (key === IST_DAY.format(new Date(now - 86400000))) return 'Yesterday';
  return key ? IST_DAY_LABEL.format(new Date(iso)) : '';
}
function Divider({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'new' }) {
  return (
    <div className={`flex items-center gap-3 text-2xs font-semibold uppercase tracking-wide ${tone === 'new' ? 'text-brand-blue' : 'text-gray-500'}`} role="separator">
      <span className={`h-px flex-1 ${tone === 'new' ? 'bg-brand-blue/40' : 'bg-gray-200 dark:bg-slate-700'}`} />{children}<span className={`h-px flex-1 ${tone === 'new' ? 'bg-brand-blue/40' : 'bg-gray-200 dark:bg-slate-700'}`} />
    </div>
  );
}
/* When this browser last showed a ticket's conversation — for the "New" line. */
const SEEN_PREFIX = 'support-tickets:seen:';
const readSeen = (key: string | null) => { if (!key) return 0; try { return Number(localStorage.getItem(SEEN_PREFIX + key)) || 0; } catch { return 0; } };

/* Reactions on ticket messages — the chat page's quick emojis. The ticket API
   has no reactions, so they are kept in this browser only (per user + ticket). */
const REACTIONS_PREFIX = 'support-tickets:reactions:';
type Reactions = Record<string, string[]>;
const readReactions = (key: string | null): Reactions => {
  if (!key) return {};
  try { return JSON.parse(localStorage.getItem(REACTIONS_PREFIX + key) || '{}') as Reactions; } catch { return {}; }
};

function ReactionBar({ picked, mine, onReact }: { picked: string[]; mine: boolean; onReact: (emoji: string) => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        {/* No tooltip on purpose (it covered the messages); the name is for screen readers. */}
        <button type="button" aria-label="React to this message"
          className="self-center rounded-full p-1.5 text-gray-500 opacity-0 transition-opacity hover:bg-gray-100 hover:text-brand-blue focus-visible:opacity-100 group-hover/bubble:opacity-100 data-[state=open]:opacity-100 motion-reduce:transition-none pointer-coarse:opacity-100 dark:hover:bg-slate-800">
          <Smile className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align={mine ? 'end' : 'start'} className={`!z-[60] !min-w-0 rounded-full p-1 ${MENU_PANEL_BORDER_CLASS}`}>
        <div className="flex items-center gap-0.5">
          {QUICK_EMOJIS.map(e => (
            <DropdownMenuItem key={e} aria-label={`React ${e}`} onSelect={() => onReact(e)} style={{ fontFamily: EMOJI_FONT }}
              className={`flex h-9 w-9 items-center justify-center rounded-full p-0 text-xl leading-none ${picked.includes(e) ? 'bg-brand-blue/10' : ''}`}>{e}</DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Bubble({ r, scope, picked = [], onReact }: { r: Reply; scope: Scope; picked?: string[]; onReact?: (emoji: string) => void }) {
  const agent = r.role === 'agent';
  const mine = isMine(r, scope);
  const agentLabel = scope === 'support' ? 'Support' : 'Admin';
  return (
    <div className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
      <NameAvatar name={r.author} size="sm" />
      <div className={`flex min-w-0 max-w-[85%] flex-col ${mine ? 'items-end text-right' : ''}`}>
        <span className="mb-1 flex items-center gap-1.5 text-xs">
          <span className="font-semibold text-gray-900 dark:text-slate-100">{r.author}</span>
          {agent && <span className="rounded bg-brand-blue/10 px-1 text-2xs font-semibold text-brand-blue">{agentLabel}</span>}
          <span className="text-gray-500">{dateTimeOf(r.at)}</span>
        </span>
        {/* overflow-wrap:anywhere (not just break-words) so one long unbroken
            word can't set the bubble's min width and push the whole
            conversation and Send Reply off-screen. */}
        <div className={`group/bubble flex max-w-full items-start gap-1 ${mine ? 'flex-row-reverse' : ''}`}>
          <div className={`min-w-0 break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-left text-sm leading-relaxed ${!mine ? 'rounded-tl-md bg-white text-gray-800 ring-1 ring-gray-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 [&_a]:text-brand-blue' : 'rounded-tr-md bg-brand-blue text-white'}`}>
            <FormattedMessage text={r.message} />
          </div>
          {onReact && <ReactionBar picked={picked} mine={mine} onReact={onReact} />}
        </div>
        {picked.length > 0 && onReact && (
          <div className={`mt-1 flex flex-wrap gap-1 ${mine ? 'justify-end' : ''}`}>
            {picked.map(e => (
              <button key={e} type="button" onClick={() => onReact(e)} title="You reacted · click to remove" aria-label={`Remove your ${e} reaction`}
                className="inline-flex h-6 items-center gap-1 rounded-full border border-brand-blue/40 bg-brand-blue/10 px-2 text-xs text-brand-blue hover:bg-brand-blue/15">
                <span style={{ fontFamily: EMOJI_FONT }}>{e}</span><span className="tabular-nums">1</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function Conversation({ t, desk, draftKey, onDraftChange }: { t: Ticket; desk: Desk; draftKey: string | null; onDraftChange?: (hasDraft: boolean) => void }) {
  const original: Reply = { id: 'desc', author: t.requester?.name ?? 'You', role: 'requester', message: t.description || '(no description)', at: t.createdAt };
  const messages = [original, ...t.replies];
  const scroller = useRef<HTMLDivElement | null>(null);
  // Read once when the ticket opens: replies from the other side after this get a "New" line.
  const [seenAt] = useState(() => readSeen(draftKey));
  const firstNew = seenAt ? t.replies.findIndex(r => !isMine(r, t.scope) && Date.parse(r.at) > seenAt) : -1;
  const [reactions, setReactions] = useState<Reactions>(() => readReactions(draftKey));
  const toggleReaction = (id: string, emoji: string) => {
    const cur = reactions[id] ?? [];
    const next = { ...reactions, [id]: cur.includes(emoji) ? cur.filter(e => e !== emoji) : [...cur, emoji] };
    setReactions(next);
    if (draftKey) { try { localStorage.setItem(REACTIONS_PREFIX + draftKey, JSON.stringify(next)); } catch { /* private mode */ } }
  };

  // Open at the latest message, and follow new ones (yours after Send, theirs on refresh).
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [t.id, t.replies.length]);
  useEffect(() => {
    if (!draftKey) return;
    try { localStorage.setItem(SEEN_PREFIX + draftKey, String(Date.now())); } catch { /* private mode */ }
  }, [draftKey, t.replies.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {t.forwarded && (
          <div className="rounded-xl border border-brand-cyan/30 bg-brand-cyan/[0.06] p-3 text-xs text-gray-700 dark:text-slate-300">
            <p className="flex items-center gap-1.5 font-semibold text-brand-teal"><Forward className="h-3.5 w-3.5" />{t.forwarded.label}</p>
            <p className="mt-1">{[t.forwarded.number && t.scope === 'team' && `Support ticket #${t.forwarded.number}`, t.forwarded.by && `By ${t.forwarded.by}`, t.forwarded.at && dateTimeOf(t.forwarded.at), t.forwarded.requester && `Requester: ${t.forwarded.requester}`].filter(Boolean).join(' · ')}</p>
            {t.forwarded.note && <p className="mt-1 italic">“{t.forwarded.note}”</p>}
          </div>
        )}
        {messages.map((r, i) => {
          const day = dayKey(r.at);
          return (
            <div key={r.id} className="space-y-4">
              {day && day !== dayKey(messages[i - 1]?.at ?? '') && <Divider>{dayLabel(r.at)}</Divider>}
              {i - 1 === firstNew && <Divider tone="new">New</Divider>}
              <Bubble r={r} scope={t.scope} picked={reactions[r.id]} onReact={draftKey ? e => toggleReaction(r.id, e) : undefined} />
            </div>
          );
        })}
        {t.replies.length === 0 && !desk.detailLoading && t.status !== 'closed' && (
          <p className="text-center text-xs text-gray-500">
            {t.scope === 'support' ? 'No replies yet. Our support team usually replies within 24 hours.'
              : t.scope === 'requests' ? 'No replies yet. Your administrator will reply here.' : 'No replies yet.'}
          </p>
        )}
        {desk.detailLoading && (
          <div className="space-y-4" aria-busy="true" aria-label="Loading the full conversation">
            {[false, true].map(mine => (
              <div key={String(mine)} className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <div className={`flex min-w-0 max-w-[85%] flex-1 flex-col gap-1.5 ${mine ? 'items-end' : ''}`}>
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className={`h-14 w-3/4 rounded-2xl ${mine ? 'rounded-tr-md' : 'rounded-tl-md'}`} />
                </div>
              </div>
            ))}
          </div>
        )}
        {desk.detailFailed && <p className="py-2 text-center text-xs text-destructive">Couldn’t load the full ticket — showing the summary.</p>}
      </div>
      {t.status === 'closed' ? (
        <div className="box-content flex h-11 items-center justify-center border-t border-gray-200 bg-gray-50 px-4 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-900">
          {/* 44px + the 1px top border — the same height as the Activity bar beside it.
              Keyboard tip from sm up; phones (no Esc key) keep the "closed" line. */}
          <span className="hidden items-center gap-2 sm:inline-flex"><Keyboard className="h-4 w-4" aria-hidden="true" />Tip: Use Esc to close the side panel</span>
          <span className="inline-flex items-center gap-2 sm:hidden"><Lock className="h-4 w-4" aria-hidden="true" />{can.reopen(t.scope) ? 'This ticket is closed — reopen it to reply.' : 'This ticket is closed.'}</span>
        </div>
      ) : (
        <ReplyBox scope={t.scope} draftKey={draftKey} onTicket={t.attachments.length} onDraftChange={onDraftChange} onSend={({ text, files }) => desk.actions.reply(t, text, files)} />
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <span className="shrink-0 text-gray-500">{label}</span>
      <span className="min-w-0 text-right text-gray-900 dark:text-slate-100">{children}</span>
    </div>
  );
}
export function TicketProperties({ t, desk }: { t: Ticket; desk: Desk }) {
  const editable = can.priority(t.scope) && t.status !== 'closed';
  return (
    <div className="divide-y divide-gray-100 dark:divide-slate-800">
      <Row label="Ticket ID">#{t.number}</Row>
      <Row label="Status"><StatusBadge status={t.status} /></Row>
      <Row label="Priority">
        {editable ? (
          <FilterSelect ariaLabel="Priority" className="h-8 text-xs" value={t.priority} disabled={!!desk.actions.busy}
            onChange={v => { if (v !== t.priority) void desk.actions.setPriority(t, v as Priority); }}
            options={priorityOptions(t.scope).map(p => ({ value: p, label: PRIORITY_STYLE[p].label }))} />
        ) : <PriorityBadge priority={t.priority} />}
      </Row>
      <Row label="Category"><CategoryTag scope={t.scope} category={t.category} plain /></Row>
      {t.requester && (
        <Row label="Requester">
          <span className="inline-flex min-w-0 items-center gap-1.5"><NameAvatar name={t.requester.name} fallback={t.requester.email} size="xs" />{t.requester.name}</span>
          {t.requester.email && t.requester.email !== t.requester.name && <span className="block truncate text-xs text-gray-500" title={t.requester.email}>{t.requester.email}</span>}
        </Row>
      )}
      <Row label={t.scope === 'support' ? 'Support agent' : 'Assigned to'}>{t.assignee ?? <span className="text-gray-500">Not assigned yet</span>}</Row>
      <Row label="Created">{dateTimeOf(t.createdAt)}<span className="block text-xs text-gray-500">{timeAgo(t.createdAt)}</span></Row>
      <Row label="Last updated">{dateTimeOf(t.updatedAt)}<span className="block text-xs text-gray-500">{timeAgo(t.updatedAt)}</span></Row>
    </div>
  );
}
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;
function fileIcon(name: string): { Icon: LucideIcon; tone: string } {
  if (IMAGE_EXT.test(name)) return { Icon: FileImage, tone: 'text-brand-teal' };
  if (/\.pdf$/i.test(name)) return { Icon: FileText, tone: 'text-destructive' };
  if (/\.(xlsx?|csv)$/i.test(name)) return { Icon: FileSpreadsheet, tone: 'text-success' };
  if (/\.(zip|rar|7z|gz)$/i.test(name)) return { Icon: FileArchive, tone: 'text-brand-orange' };
  if (/\.(docx?|txt|rtf)$/i.test(name)) return { Icon: FileText, tone: 'text-brand-blue' };
  return { Icon: FileIcon, tone: 'text-gray-500' };
}

export function AttachmentsList({ t, desk }: { t: Ticket; desk: Desk }) {
  const [preview, setPreview] = useState<{ id: string; name: string; url: string } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  // Release the preview's object URL when it closes or changes.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const openPreview = async (a: { id: string; name: string }) => {
    setLoadingId(a.id);
    try {
      setPreview({ id: a.id, name: a.name, url: URL.createObjectURL(await desk.svc.blob(t.id, a)) });
    } catch (e) {
      showErrorToast(e, `Couldn't open ${a.name}`);
    } finally {
      setLoadingId(null);
    }
  };
  const downloadAll = async () => {
    setDownloadingAll(true);
    for (const a of t.attachments) await desk.actions.download(t, a);
    setDownloadingAll(false);
  };

  // Opened from a list row: the summary has no attachments until the full ticket lands.
  if (t.attachments.length === 0 && desk.detailLoading) {
    return (
      <ul className="space-y-2" aria-busy="true" aria-label="Loading attachments">
        {[0, 1].map(i => (
          <li key={i} className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2.5 dark:border-slate-700">
            <Skeleton className="h-4 w-4 shrink-0" />
            <Skeleton className={`h-4 ${i ? 'w-1/2' : 'w-2/3'}`} />
            <Skeleton className="ml-auto h-4 w-4 shrink-0" />
          </li>
        ))}
      </ul>
    );
  }
  if (t.attachments.length === 0) return <p className="py-8 text-center text-sm text-gray-500">No attachments on this ticket.</p>;
  return (
    <>
      {t.attachments.length > 1 && (
        <div className="mb-2 flex justify-end">
          <button type="button" onClick={() => void downloadAll()} disabled={downloadingAll}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-blue hover:underline disabled:opacity-60">
            {downloadingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Download className="h-3.5 w-3.5" />}Download all ({t.attachments.length})
          </button>
        </div>
      )}
      <ul className="space-y-2">
        {t.attachments.map(a => {
          const { Icon, tone } = fileIcon(a.name);
          const image = IMAGE_EXT.test(a.name);
          return (
            <li key={a.id} className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2.5 dark:border-slate-700">
              {loadingId === a.id ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-blue motion-reduce:animate-none" /> : <Icon className={`h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />}
              {image ? (
                <button type="button" onClick={() => void openPreview(a)} disabled={!!loadingId} title={`Preview ${a.name}`}
                  className="min-w-0 flex-1 truncate text-left text-sm text-gray-800 hover:text-brand-blue hover:underline dark:text-slate-200">{a.name}</button>
              ) : (
                <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-slate-200" title={a.name}>{a.name}</span>
              )}
              {a.size && <span className="shrink-0 text-xs text-gray-500">{a.size}</span>}
              <IconButton bare label={`Download ${a.name}`} tooltip="Download" onClick={() => void desk.actions.download(t, a)}
                className="shrink-0 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-brand-blue dark:hover:bg-slate-800"><Download className="h-4 w-4" /></IconButton>
            </li>
          );
        })}
      </ul>
      {preview && (
        <AppModal open onCancel={() => setPreview(null)} size="lg" closeButton title={preview.name} cancelLabel="Close"
          actions={[{ label: 'Download', icon: <Download className="h-4 w-4" />, onClick: () => void desk.actions.download(t, preview) }]}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview, nothing for next/image to optimise */}
          <img src={preview.url} alt={preview.name} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg object-contain" />
        </AppModal>
      )}
    </>
  );
}
/** Activity from the ticket's own data (created, forwarded, replies). The current
    status is shown on its own: the API has no time for when it changed. */
export function ActivityLog({ t }: { t: Ticket }) {
  const items = [
    { at: t.createdAt, text: `${t.requester?.name ?? 'You'} created the ticket` },
    ...(t.forwarded?.at ? [{ at: t.forwarded.at, text: `${t.forwarded.by ?? 'Admin'} — ${t.forwarded.label.toLowerCase()}` }] : []),
    ...t.replies.map(r => ({ at: r.at, text: `${r.author} replied` })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <>
      <p className="mb-3 flex items-center gap-2 text-sm text-gray-600 dark:text-slate-300">Current status <StatusBadge status={t.status} /></p>
      <ol className="relative space-y-3 border-l border-gray-200 pl-4 dark:border-slate-700">
        {items.map((i, n) => (
          <li key={n} className="relative">
            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-brand-blue ring-2 ring-white dark:ring-slate-900" />
            <p className="text-sm text-gray-800 dark:text-slate-200">{i.text}</p>
            <p className="text-xs text-gray-500">{dateTimeOf(i.at)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Ticket actions as buttons (row / stack) or, on phones, a ⋯ menu. Resolve and
    Close ask first, and mention a reply that is typed but not sent. */
export function TicketActions({ t, desk, onForward, layout = 'row', pendingReply = false }: { t: Ticket; desk: Desk; onForward: (t: Ticket) => void; layout?: 'row' | 'stack' | 'menu'; pendingReply?: boolean }) {
  const dialog = useGlobalDialog();
  const done = t.status === 'resolved' || t.status === 'closed';
  const btn = layout === 'stack' ? 'w-full justify-center' : '';
  const { busy } = desk.actions;
  const spin = (key: string, icon: ReactNode) => (busy === `${key}:${t.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon);
  const unsent = pendingReply ? ' You have a reply that is not sent yet — it stays as a draft.' : '';
  const resolve = async () => {
    if (!await dialog.confirm({
      title: `Resolve ticket #${t.number}?`,
      message: `It will be marked as resolved. Replies can still be added.${unsent}`,
      variant: 'confirm', confirmText: 'Resolve', cancelText: 'Cancel', compact: true,
    })) return;
    void desk.actions.resolve(t);
  };
  const close = async () => {
    if (!await dialog.confirm({
      title: `Close ticket #${t.number}?`,
      message: `No more replies can be added ${can.reopen(t.scope) ? 'until it is reopened' : 'after this'}.${unsent}`,
      variant: 'warning', confirmText: 'Close ticket', cancelText: 'Keep open', compact: true,
    })) return;
    void desk.actions.close(t);
  };
  type ActionItem = { key: string; label: string; icon: ReactNode; primary?: boolean; run: () => void };
  const items = ([
    can.assign(t.scope) && !t.assignee && !done && { key: 'assign', label: 'Assign to me', icon: <UserCheck className="h-3.5 w-3.5" />, primary: true, run: () => void desk.actions.assign(t) },
    can.resolve(t.scope) && !done && { key: 'resolve', label: 'Resolve', icon: <CheckCircle2 className="h-3.5 w-3.5" />, run: () => void resolve() },
    can.forward(t.scope) && !t.forwarded && { key: 'forward', label: 'Forward to support', icon: <ArrowUpRight className="h-3.5 w-3.5" />, run: () => onForward(t) },
    can.close(t.scope) && t.status !== 'closed' && { key: 'close', label: 'Close ticket', icon: <XCircle className="h-3.5 w-3.5" />, run: () => void close() },
    can.reopen(t.scope) && t.status === 'closed' && { key: 'reopen', label: 'Reopen', icon: <RefreshCw className="h-3.5 w-3.5" />, run: () => void desk.actions.reopen(t) },
  ] as (ActionItem | false)[]).filter((a): a is ActionItem => !!a);

  if (layout === 'menu') {
    if (!items.length) return null;
    const working = !!busy && busy.endsWith(`:${t.id}`);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton bare label="Ticket actions" disabled={!!busy} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue dark:hover:bg-slate-800">
            {working ? <Loader2 className="h-5 w-5 animate-spin" /> : <MoreHorizontal className="h-5 w-5" />}
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={`!z-[60] w-52 ${MENU_PANEL_BORDER_CLASS}`}>
          {items.map(a => (
            <DropdownMenuItem key={a.key} className={`group gap-2 ${MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`} onSelect={a.run}>
              <span className="text-brand-blue">{a.icon}</span><span className={MENU_ITEM_SCALE_CLASS}>{a.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <div className={layout === 'stack' ? 'grid gap-2' : 'flex flex-wrap gap-2'}>
      {items.map(a => (
        <Button key={a.key} size="sm" variant={a.primary ? undefined : 'secondary'} className={btn} disabled={!!busy} icon={a.key === 'forward' ? a.icon : spin(a.key, a.icon)} onClick={a.run}>{a.label}</Button>
      ))}
    </div>
  );
}

/* ── Ticket drawer (right side) — Table and Kanban views ──
   Resizable: drag its left edge (or focus the handle and use ← / →), the
   expand button, or double-click the edge. The width is kept in this
   browser. The layout follows the drawer's own width (container queries):
     narrow (< 760px)  tabs — Conversation · Details · Attachments · Activity
     wide   (≥ 760px)  conversation left; Details / Attachments / Activity in a side column
   Phones: always full width, no handle. */
const DRAWER_TABS = [
  { key: 'conversation', label: 'Conversation', short: 'Chat', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { key: 'details', label: 'Details', short: 'Details', icon: <Info className="h-3.5 w-3.5" /> },
  { key: 'attachments', label: 'Attachments', short: 'Files', icon: <Paperclip className="h-3.5 w-3.5" /> },
  { key: 'activity', label: 'Activity', short: 'Activity', icon: <Activity className="h-3.5 w-3.5" /> },
] as const;
type DrawerTab = (typeof DRAWER_TABS)[number]['key'];

const DRAWER_WIDTH_KEY = 'support-tickets:drawer-width';
const DRAWER_MIN = 420;
const DRAWER_DEFAULT = 480;
const DRAWER_WIDE = 960;
const drawerMax = () => (typeof window === 'undefined' ? 1200 : Math.max(DRAWER_MIN, window.innerWidth - 64));
const clampWidth = (w: number) => Math.round(Math.min(Math.max(w, DRAWER_MIN), drawerMax()));
const readWidth = () => {
  try {
    const v = Number(localStorage.getItem(DRAWER_WIDTH_KEY));
    return v ? clampWidth(v) : DRAWER_DEFAULT;
  } catch {
    return DRAWER_DEFAULT;
  }
};
const saveWidth = (w: number) => { try { localStorage.setItem(DRAWER_WIDTH_KEY, String(w)); } catch { /* private mode */ } };
const sectionTitle = (text: string, extra?: ReactNode) => (
  <p className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-gray-500">{text}{extra}</p>
);

function DrawerBody({ t, desk, draftKey, onForward, onClose }: { t: Ticket; desk: Desk; draftKey: string | null; onForward: (t: Ticket) => void; onClose: () => void }) {
  const [tab, setTab] = useState<DrawerTab>('conversation');
  const [width, setWidth] = useState(readWidth);
  const [dragging, setDragging] = useState(false);
  const [pendingReply, setPendingReply] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const wide = width >= 760;

  // Previous / next ticket in the loaded list (buttons, or K / J).
  const index = desk.rows.findIndex(r => r.id === t.id);
  const prev = index > 0 ? desk.rows[index - 1] : null;
  const next = index >= 0 && index < desk.rows.length - 1 ? desk.rows[index + 1] : null;
  const go = (to: Ticket | null) => { if (to) void desk.open(to.id, to); };
  const goRef = useRef(go);
  useEffect(() => { goRef.current = go; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'j' && e.key !== 'k')) return;
      const el = e.target as HTMLElement | null;
      // Not while typing, and only when the key press belongs to this drawer (not a popup above it).
      if (!el || el.closest('input, textarea, select, [contenteditable="true"]') || !el.closest('[data-ticket-drawer]')) return;
      e.preventDefault();
      goRef.current(e.key === 'j' ? next : prev);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  const copyLink = async () => {
    const url = new URL(window.location.origin + window.location.pathname);
    if (t.scope === 'support') url.searchParams.set('tab', 'external');
    if (t.scope === 'team') url.searchParams.set('tab', 'team');
    url.searchParams.set('ticket', t.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      toast.success(`Link to #${t.number} copied`);
    } catch {
      showErrorToast(null, "Couldn't copy the link");
    }
  };
  // The window got smaller — keep the drawer inside it.
  useEffect(() => {
    const onResize = () => setWidth(w => clampWidth(w));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const setAndSave = (w: number) => { const next = clampWidth(w); setWidth(next); saveWidth(next); };
  const startDrag = (e: ReactPointerEvent) => {
    e.preventDefault();
    setDragging(true);
    const prevSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    const onMove = (ev: PointerEvent) => setWidth(clampWidth(window.innerWidth - ev.clientX));
    const onUp = (ev: PointerEvent) => {
      setDragging(false);
      document.body.style.userSelect = prevSelect;
      saveWidth(clampWidth(window.innerWidth - ev.clientX));
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  // Shrink goes all the way to the narrowest (tabbed) view; from the narrow view, expand goes wide.
  const toggleWide = () => setAndSave(wide ? DRAWER_MIN : DRAWER_WIDE);
  const toggleRef = useRef(toggleWide);
  useEffect(() => { toggleRef.current = toggleWide; });
  // Tab = expand / shrink, except while typing in a field (there Tab moves on as usual).
  // Capture phase so the drawer's focus trap doesn't also move focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (!window.matchMedia('(min-width: 640px)').matches) return; // phones: always full width
      const el = e.target as HTMLElement | null;
      // Not while typing, and not inside a popup opened over the drawer (e.g. the image preview).
      if (!el || el.closest('input, textarea, select, [contenteditable="true"]') || !el.closest('[data-ticket-drawer]')
        || el.closest('[role="dialog"]') !== el.closest('[data-ticket-drawer]')) return;
      e.preventDefault();
      e.stopPropagation();
      toggleRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const tabPanel = tab === 'details' ? <TicketProperties t={t} desk={desk} />
    : tab === 'attachments' ? <AttachmentsList t={t} desk={desk} />
      : tab === 'activity' ? <ActivityLog t={t} /> : null;

  return (
    <aside style={{ width }}
      className={`@container relative flex h-full max-w-full flex-col bg-white shadow-2xl dark:bg-slate-900 max-sm:!w-full ${dragging ? '' : 'transition-[width] duration-200 ease-out motion-reduce:transition-none'}`}>
      <div role="separator" aria-orientation="vertical" aria-label="Resize ticket panel"
        aria-valuemin={DRAWER_MIN} aria-valuemax={drawerMax()} aria-valuenow={width} tabIndex={0}
        title="Drag to resize · double-click to expand / shrink"
        onPointerDown={startDrag} onDoubleClick={toggleWide}
        onKeyDown={e => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); setAndSave(width + 40); }
          if (e.key === 'ArrowRight') { e.preventDefault(); setAndSave(width - 40); }
        }}
        className="group absolute inset-y-0 -left-1.5 z-20 hidden w-3 cursor-col-resize touch-none items-center justify-center focus-visible:outline-none sm:flex">
        <span className={`h-full w-0.5 transition-colors ${dragging ? 'bg-brand-blue' : 'bg-transparent group-hover:bg-brand-blue/60 group-focus-visible:bg-brand-blue'}`} />
        <span className={`absolute top-1/2 flex h-10 w-3 -translate-y-1/2 flex-col items-center justify-center gap-0.5 rounded-full border bg-white shadow-sm transition-colors dark:bg-slate-900 ${dragging ? 'border-brand-blue' : 'border-gray-300 group-hover:border-brand-blue/60 dark:border-slate-600'}`}>
          {[0, 1, 2].map(i => <span key={i} className={`h-0.5 w-0.5 rounded-full ${dragging ? 'bg-brand-blue' : 'bg-gray-400'}`} />)}
        </span>
      </div>

      <header className="border-b border-gray-200 px-4 pt-4 dark:border-slate-700 @min-[760px]:px-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 font-mono text-xs font-semibold text-brand-blue">
              #{t.number}
              <IconButton bare label="Copy link to this ticket" onClick={() => void copyLink()}
                className="rounded p-0.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue dark:hover:bg-slate-800"><Link2 className="h-3.5 w-3.5" /></IconButton>
            </p>
            <h2 className="mt-0.5 break-words text-base font-semibold leading-snug text-gray-900 [overflow-wrap:anywhere] dark:text-slate-50 @min-[760px]:text-lg">{t.title}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5"><StatusBadge status={t.status} /><PriorityBadge priority={t.priority} /><WaitingTag t={t} /><ForwardedTag t={t} /><UnassignedTag t={t} /></div>
          </div>
          <div className="hidden @min-[760px]:block"><TicketActions t={t} desk={desk} onForward={onForward} pendingReply={pendingReply} /></div>
          <div className="flex shrink-0 items-center">
            {index >= 0 && desk.rows.length > 1 && (
              <>
                <IconButton bare label="Previous ticket (K)" disabled={!prev} onClick={() => go(prev)}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue disabled:opacity-40 dark:hover:bg-slate-800"><ChevronUp className="h-4 w-4" /></IconButton>
                <IconButton bare label="Next ticket (J)" disabled={!next} onClick={() => go(next)}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue disabled:opacity-40 dark:hover:bg-slate-800"><ChevronDown className="h-4 w-4" /></IconButton>
              </>
            )}
            <IconButton bare label={wide ? 'Shrink panel (Tab)' : 'Expand panel (Tab)'} aria-keyshortcuts="Tab" onClick={toggleWide}
              className="hidden rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue dark:hover:bg-slate-800 sm:block">
              {wide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </IconButton>
            <div className="sm:hidden"><TicketActions t={t} desk={desk} onForward={onForward} pendingReply={pendingReply} layout="menu" /></div>
            <IconButton bare label="Close ticket panel" tooltip="Close" data-modal-close onClick={onClose} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></IconButton>
          </div>
        </div>
        <div className="mt-3 max-sm:hidden @min-[760px]:hidden"><TicketActions t={t} desk={desk} onForward={onForward} pendingReply={pendingReply} /></div>
        {/* Rounded segmented tabs (narrow panel / phones). data-tf-tabs="cards" opts out of the
            global phone tab restyle in globals.css, which squeezed these into boxes. */}
        <div role="tablist" aria-label="Ticket sections" data-tf-tabs="cards" className="relative mb-3 mt-3 grid grid-cols-4 gap-1 rounded-full bg-gray-100 p-1 dark:bg-slate-800 @min-[760px]:hidden">
          {/* The white pill slides to the picked tab (4 equal columns, 4px gaps, 4px inset). */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none dark:bg-slate-700"
            style={{ width: 'calc((100% - 1.25rem) / 4)', transform: `translateX(calc(${DRAWER_TABS.findIndex(d => d.key === tab)} * (100% + 0.25rem)))` }} />
          {DRAWER_TABS.map(d => (
            <button key={d.key} type="button" role="tab" aria-selected={tab === d.key} onClick={() => setTab(d.key)}
              className={`relative flex h-8 min-w-0 items-center justify-center gap-1 rounded-full px-1.5 text-xs font-medium transition-colors duration-300 motion-reduce:transition-none ${tab === d.key ? 'text-brand-blue dark:text-white' : 'text-gray-600 hover:text-gray-900 dark:text-slate-300 dark:hover:text-white'}`}>
              <span className="shrink-0" aria-hidden="true">{d.icon}</span>
              <span className="truncate @min-[520px]:hidden">{d.short}</span><span className="hidden truncate @min-[520px]:inline">{d.label}</span>
              {(d.key === 'conversation' || d.key === 'attachments') && (
                <span className={`shrink-0 rounded-full px-1.5 text-2xs font-semibold tabular-nums ${tab === d.key ? 'bg-brand-blue/10 text-brand-blue dark:bg-white/15 dark:text-white' : 'bg-white text-gray-600 dark:bg-slate-700 dark:text-slate-300'}`}>{d.key === 'conversation' ? t.replies.length + 1 : t.attachments.length}</span>
              )}
            </button>
          ))}
        </div>
        <div className="hidden h-4 @min-[760px]:block" />
      </header>

      {/* grid-cols-[minmax(0,1fr)] below 760px: an implicit `auto` column
          grew to its widest content (a long message, the forwarded note) and
          pushed the conversation and Send Reply past the drawer's edge. */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(280px,34%)]">
        {/* Conversation — always mounted (keeps a half-typed reply); on its tab, or always when wide */}
        <div className={`${tab === 'conversation' ? 'flex' : 'hidden'} min-h-0 flex-col bg-slate-50/50 animate-in fade-in duration-200 motion-reduce:animate-none dark:bg-slate-950/30 @min-[760px]:flex`}>
          <Conversation t={t} desk={desk} draftKey={draftKey} onDraftChange={setPendingReply} />
        </div>
        {tabPanel && <div key={tab} className="overflow-y-auto p-4 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none @min-[760px]:hidden">{tabPanel}</div>}
        {/* Side column: Details + Attachments on top; Activity is a bar pinned to
            the bottom that, when opened, grows up to fill the whole column. */}
        <aside className="hidden min-h-0 flex-col border-l border-gray-200 dark:border-slate-700 @min-[760px]:flex">
          <div inert={activityOpen} className={`min-h-0 basis-0 space-y-6 overflow-y-auto px-5 transition-[flex-grow,padding] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${activityOpen ? 'grow-0 py-0' : 'grow py-5'}`}>
            <section>{sectionTitle('Details')}<TicketProperties t={t} desk={desk} /></section>
            <section>
              {sectionTitle('Attachments', <span className="rounded-full bg-gray-100 px-1.5 text-2xs text-gray-600 dark:bg-slate-800">{t.attachments.length}</span>)}
              <AttachmentsList t={t} desk={desk} />
            </section>
          </div>
          <section className={`flex min-h-0 basis-auto flex-col border-t border-gray-200 transition-[flex-grow] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none dark:border-slate-700 ${activityOpen ? 'grow' : 'grow-0'}`}>
            <button type="button" onClick={() => setActivityOpen(o => !o)} aria-expanded={activityOpen} aria-controls={`activity-${t.id}`}
              className="flex h-11 w-full shrink-0 items-center gap-1.5 px-5 text-left text-2xs font-semibold uppercase tracking-wide text-gray-500 hover:bg-gray-50 hover:text-brand-blue dark:hover:bg-slate-800/60">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />Activity
              <span className="rounded-full bg-gray-100 px-1.5 text-2xs text-gray-600 dark:bg-slate-800">{t.replies.length + 1 + (t.forwarded?.at ? 1 : 0)}</span>
              <span className="ml-auto inline-flex items-center gap-1 normal-case tracking-normal">
                {activityOpen ? 'Collapse' : 'Expand'}
                <ChevronUp className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${activityOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </span>
            </button>
            {activityOpen && <div id={`activity-${t.id}`} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1"><ActivityLog t={t} /></div>}
          </section>
        </aside>
      </div>
    </aside>
  );
}

/** The open ticket in a resizable right-side drawer. Slides in from the right and
    out again on close; Esc (the top popup only), the backdrop or ✕ closes it. */
export function TicketDrawer({ desk, meId, onForward }: { desk: Desk; meId?: string; onForward: (t: Ticket) => void }) {
  const t = desk.detail;
  // Keep the last ticket on screen while the panel slides out.
  const [last, setLast] = useState(t);
  if (t && t !== last) setLast(t);
  const { mounted, closing } = useMenuPresence(!!t);
  const shown = t ?? last;
  if (!mounted || !shown) return null;
  const close = () => void desk.open(null);
  // Esc: AppModal popups (image preview, Forward) close themselves and are not on
  // ModalA11y's stack — leave the drawer open while one of them is showing.
  const escape = () => {
    const others = Array.from(document.querySelectorAll('[role="dialog"]')).filter(el => !el.hasAttribute('data-ticket-drawer'));
    if (!others.length) close();
  };
  const area = shown.scope === 'requests' ? 'helpdesk' : shown.scope;
  return (
    <ModalA11y onClose={escape}>
      <div data-ticket-drawer inert={closing} className={`fixed inset-0 z-50 flex justify-end ${closing ? 'pointer-events-none' : ''}`} aria-label={`Ticket ${shown.number}`}>
        <button type="button" aria-label="Close" tabIndex={-1} onClick={close}
          className={`absolute inset-0 bg-slate-900/30 motion-reduce:animate-none ${closing ? 'animate-out fade-out duration-150 fill-mode-forwards' : 'animate-in fade-in duration-200'}`} />
        <div className={`relative flex h-full max-w-full max-sm:w-full motion-reduce:animate-none ${closing ? 'animate-out slide-out-to-right duration-150 ease-in fill-mode-forwards' : 'animate-in slide-in-from-right duration-200 ease-[cubic-bezier(.22,1,.36,1)]'}`}>
          <DrawerBody key={shown.id} t={shown} desk={desk} draftKey={meId ? `${meId}:${area}:${shown.id}` : null} onForward={onForward} onClose={close} />
        </div>
      </div>
    </ModalA11y>
  );
}
