'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UsersRound, UserPlus, UserMinus, Pencil, Trash2, Clock, Loader2, AlertCircle, Search, Download, RefreshCw, X, List, Table2, Crown, ChevronDown } from 'lucide-react';
import type { IconComponent } from '@/lib/types/icon';
import teamService, { TeamHistoryEntry, type TeamHistoryFilterOptions, type TeamHistoryFilters, type TeamHistorySummary } from '@/lib/services/teamService';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatIST, formatISTDate, formatISTTime, parseIST, toISODateIST } from '@/lib/utils/dateUtils';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import NameAvatar from '@/components/ui/name-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, type ExportFileFormat } from '@/lib/utils/exportUtils';
import ListPagination from '@/components/ListPagination';
import { toast } from '@/components/ui/enhanced-toast';
import { useIsMobile } from '@/components/ui/use-mobile';
import { IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import FilterSelect from '@/components/ui/filter-select';
import SearchableSelect from '@/components/ui/searchable-select';
import { IconButton } from '@/components/ui/icon-button';

/* FilterSelect trigger sized to the filter row's h-9 band (grid cell on mobile). */
const FILTER_TRIGGER = 'min-w-0 sm:w-full lg:w-auto py-0 sm:py-0 data-[size=default]:h-9 sm:data-[size=default]:h-9 rounded-lg sm:rounded-lg text-xs sm:text-sm';

const PAGE_SIZES = [5, 10, 20, 40, 100]; // same as every other list

/** Largest page the history API accepts (limit ≤ 200). */
const HISTORY_PAGE = 200;
/** Export reads pages of this size, up to EXPORT_CAP entries. */
const EXPORT_PAGE = HISTORY_PAGE;
const EXPORT_CAP = 10_000;
const EXPORT_HEADERS = ['Date & Time', 'Event', 'Team', 'Member', 'By', 'Details'];

// Colour by what happened: created teal, updated blue, added green, removed / deleted red.
export const EVENT_CONFIG: Record<string, { label: string; icon: IconComponent; color: string; bg: string; dot: string }> = {
  TEAM_CREATED: { label: 'Team Created', icon: UsersRound, color: 'text-brand-teal', bg: 'bg-brand-teal/10 ring-1 ring-brand-teal/20', dot: 'bg-brand-teal' },
  TEAM_UPDATED: { label: 'Team Updated', icon: Pencil, color: 'text-brand-blue', bg: 'bg-brand-blue/10 ring-1 ring-brand-blue/15', dot: 'bg-brand-blue' },
  TEAM_DELETED: { label: 'Team Deleted', icon: Trash2, color: 'text-destructive', bg: 'bg-destructive-subtle ring-1 ring-destructive-line', dot: 'bg-destructive' },
  MEMBER_ADDED: { label: 'Member Added', icon: UserPlus, color: 'text-success', bg: 'bg-success-subtle ring-1 ring-success-line', dot: 'bg-success' },
  MEMBER_REMOVED: { label: 'Member Removed', icon: UserMinus, color: 'text-destructive', bg: 'bg-destructive-subtle ring-1 ring-destructive-line', dot: 'bg-destructive' },
  LEAD_CHANGED: { label: 'Lead Changed', icon: Crown, color: 'text-brand-orange-deep', bg: 'bg-brand-orange/10 ring-1 ring-brand-orange/20', dot: 'bg-brand-orange' },
};

const FILTERS = ['ALL', 'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_DELETED', 'MEMBER_ADDED', 'MEMBER_REMOVED', 'LEAD_CHANGED'] as const;
/** Export reads this many pages at once. */
const EXPORT_PARALLEL = 4;
type HistoryView = 'timeline' | 'table';
/** An actor id (vs. an actor name used as the key for rows without one). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Shown when the backend has no name for the member (e.g. the user was deleted). */
const UNKNOWN_USER = 'Unknown user';
/** Team / person dropdowns get a search box past this many options. */
const SEARCHABLE_AT = 8;

/** Date presets: IST days, both ends inclusive. "custom" shows the from / to fields. */
const DATE_PRESETS = [
  { value: '', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom range' },
] as const;
type DatePreset = (typeof DATE_PRESETS)[number]['value'];
const isDatePreset = (v: unknown): v is DatePreset => DATE_PRESETS.some((p) => p.value === v);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** From / to IST days for a preset, computed from today; null for Any time / Custom. */
function presetRange(preset: DatePreset): { from: string; to: string } | null {
  const today = toISODateIST(new Date());
  const daysAgo = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') return { from: daysAgo(6), to: today };
  if (preset === '30d') return { from: daysAgo(29), to: today };
  if (preset === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  return null;
}

/** Bulk actions: consecutive member adds / removes on one team by one person within
 *  this long of the first one show as one card. Export stays one row per entry. */
const GROUP_WINDOW_MS = 60_000;
const GROUPABLE = new Set(['MEMBER_ADDED', 'MEMBER_REMOVED']);
type HistoryRow = { key: string; entries: TeamHistoryEntry[] };

function groupBulk(items: TeamHistoryEntry[]): HistoryRow[] {
  const rows: HistoryRow[] = [];
  const who = (e: TeamHistoryEntry) => e.actor_id || e.actor_name || '';
  for (const e of items) {
    const last = rows[rows.length - 1];
    const head = last?.entries[0];
    if (
      head && GROUPABLE.has(e.event_type) && e.event_type === head.event_type && e.team_id === head.team_id
      && who(e) !== '' && who(e) === who(head) && toISODateIST(e.event_at) === toISODateIST(head.event_at)
      && Math.abs(parseIST(head.event_at).getTime() - parseIST(e.event_at).getTime()) <= GROUP_WINDOW_MS
    ) {
      last.entries.push(e);
    } else {
      rows.push({ key: e.id, entries: [e] });
    }
  }
  return rows;
}

type PageRow = HistoryRow & { fromPrev?: boolean; toNext?: boolean };

/** groupBulk for one page. `prev` / `next` are the entries just before / after the
 *  page (fetched only for this): a bulk action split by the page break gets a
 *  "continues" note on both sides instead of reading as two separate actions. */
function groupPage(items: TeamHistoryEntry[], prev: TeamHistoryEntry | null, next: TeamHistoryEntry | null): PageRow[] {
  if (items.length === 0) return [];
  const rows: PageRow[] = groupBulk([...(prev ? [prev] : []), ...items, ...(next ? [next] : [])]);
  if (prev) {
    const first = rows.shift()!;
    if (first.entries.length > 1) rows.unshift({ key: first.entries[1].id, entries: first.entries.slice(1), fromPrev: true });
  }
  if (next) {
    const last = rows.pop()!;
    if (last.entries.length > 1) rows.push({ ...last, entries: last.entries.slice(0, -1), toNext: true });
  }
  return rows;
}

/** "LEAD_CHANGED" → "Lead Changed" — for event types this screen doesn't know yet. */
const humanize = (raw: string) =>
  raw.toLowerCase().split(/[_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

export const eventLabel = (type: string) => EVENT_CONFIG[type]?.label ?? humanize(type);

/** Style for an event type, with a neutral fallback for types this screen doesn't know. */
const eventConfig = (type: string) => EVENT_CONFIG[type] ?? {
  label: humanize(type),
  icon: Clock,
  color: 'text-gray-700 dark:text-slate-300',
  bg: 'bg-gray-100 dark:bg-slate-800',
  dot: 'bg-gray-400',
};

function formatDate(iso: string) {
  return formatIST(iso);
}

/** "just now", "5m ago", "2h ago" for today; time of day for older entries
 *  (their day heading already says the date). Full date-time is the tooltip. */
export function entryTime(iso: string) {
  if (toISODateIST(iso) !== toISODateIST(new Date())) return formatISTTime(iso);
  const mins = Math.floor((Date.now() - parseIST(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

/** Day heading for an entry: Today, Yesterday, or the date. */
function dayLabel(iso: string) {
  const day = toISODateIST(iso);
  if (day === toISODateIST(new Date())) return 'Today';
  if (day === toISODateIST(new Date(Date.now() - 86_400_000))) return 'Yesterday';
  return formatISTDate(iso);
}


type Change = { field: string; from?: string; to?: string };

const show = (v: unknown): string | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  if (typeof v === 'object') return Array.isArray(v) ? `${v.length} item${v.length === 1 ? '' : 's'}` : undefined;
  const text = String(v);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};

/**
 * Reads the field changes out of an update's `details`, whichever shape the
 * backend sends: { changes: { name: { old, new } } }, { changes: [{ field, old, new }] },
 * { before: {...}, after: {...} }, or flat old_x / new_x pairs. Anything else
 * falls back to the changed field names. (The details were never shown before.)
 */
function readChanges(details: Record<string, unknown> | undefined): Change[] {
  if (!details) return [];
  const pick = (o: Record<string, unknown>, ...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined);
  const changes = details.changes;
  if (Array.isArray(changes)) {
    return changes
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c) => ({
        field: String(pick(c, 'field', 'name', 'key') ?? 'field'),
        from: show(pick(c, 'old', 'from', 'before', 'old_value')),
        to: show(pick(c, 'new', 'to', 'after', 'new_value')),
      }));
  }
  if (changes && typeof changes === 'object') {
    return Object.entries(changes as Record<string, unknown>).map(([field, v]) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? { field, from: show(pick(v as Record<string, unknown>, 'old', 'from', 'before')), to: show(pick(v as Record<string, unknown>, 'new', 'to', 'after')) }
        : { field, to: show(v) },
    );
  }
  const before = details.before ?? details.old ?? details.previous;
  const after = details.after ?? details.new ?? details.current;
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    const b = before as Record<string, unknown>;
    const a = after as Record<string, unknown>;
    return Array.from(new Set([...Object.keys(b), ...Object.keys(a)]))
      .filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
      .map((field) => ({ field, from: show(b[field]), to: show(a[field]) }));
  }
  const paired = Object.keys(details)
    .filter((k) => /^(old|previous)_/.test(k))
    .map((k) => {
      const field = k.replace(/^(old|previous)_/, '');
      return { field, from: show(details[k]), to: show(details[`new_${field}`] ?? details[field]) };
    });
  if (paired.length > 0) return paired;
  // Unknown shape: at least say which fields were touched.
  return Object.keys(details)
    .filter((k) => !['member_count', 'team_id', 'team_name', 'updated_by', 'actor_id'].includes(k))
    .map((field) => ({ field }));
}

/** Why a lead was cleared (LEAD_CHANGED details.reason). */
const LEAD_REASONS: Record<string, string> = {
  lead_deactivated: 'account deactivated',
  lead_removed_from_team: 'removed from the team',
  lead_moved_to_other_team: 'moved to another team',
};

const nameOf = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);

/** What a LEAD_CHANGED entry did. Rows written before the previous lead's name was
 *  stored fall back to the member name and "the previous lead". */
type LeadChange =
  | { kind: 'swap'; from: string; to: string }
  | { kind: 'set'; to: string; replacedUnnamed: boolean }
  | { kind: 'cleared'; who: string; why?: string };

function leadChange(e: TeamHistoryEntry): LeadChange {
  const d = e.details ?? {};
  if (d.new_lead_id) {
    const to = nameOf(d.new_lead_name) ?? e.target_user_name ?? UNKNOWN_USER;
    const from = nameOf(d.old_lead_name);
    return from ? { kind: 'swap', from, to } : { kind: 'set', to, replacedUnnamed: !!d.old_lead_id };
  }
  const why = typeof d.reason === 'string' ? LEAD_REASONS[d.reason] : undefined;
  return { kind: 'cleared', who: nameOf(d.old_lead_name) ?? e.target_user_name ?? UNKNOWN_USER, why };
}

/** "Asha → Priya", "Priya became team lead", "Priya is no longer team lead (account deactivated)". */
export function leadChangeText(e: TeamHistoryEntry): string {
  const c = leadChange(e);
  if (c.kind === 'swap') return `${c.from} → ${c.to}`;
  if (c.kind === 'set') return `${c.to} became team lead${c.replacedUnnamed ? ', replacing the previous lead' : ''}`;
  return `${c.who} is no longer team lead${c.why ? ` (${c.why})` : ''}`;
}

function LeadChangeLine({ entry }: { entry: TeamHistoryEntry }) {
  const c = leadChange(entry);
  if (c.kind === 'swap') {
    return <>Team lead: <span className="font-medium">{c.from}</span> → <span className="font-medium">{c.to}</span></>;
  }
  if (c.kind === 'set') {
    return <><span className="font-medium">{c.to}</span> became team lead{c.replacedUnnamed ? ', replacing the previous lead' : ''}</>;
  }
  return <><span className="font-medium">{c.who}</span> is no longer team lead{c.why ? ` (${c.why})` : ''}</>;
}

/** The sentence after the member's name, for member / lead events: "was moved to Sales". */
export function memberEventText(e: TeamHistoryEntry): string {
  const d = e.details ?? {};
  if (e.event_type === 'MEMBER_ADDED') {
    return d.reason === 'moved' ? `was moved in${d.from_team_name ? ` from ${d.from_team_name}` : ''}` : 'was added';
  }
  if (e.event_type === 'MEMBER_REMOVED') {
    if (d.reason === 'moved') return `was moved${d.to_team_name ? ` to ${d.to_team_name}` : ' to another team'}`;
    return d.reason === 'team_deleted' ? 'was removed (team deleted)' : 'was removed';
  }
  return '';
}

/** One line on what an entry changed: field changes for updates, initial members for
 *  creates, moves / lead changes for member events. */
export function describeEntryDetails(e: TeamHistoryEntry) {
  if (e.event_type === 'TEAM_UPDATED') {
    return readChanges(e.details)
      .map((c) => (c.from !== undefined || c.to !== undefined ? `${humanize(c.field)}: ${c.from ?? ''} → ${c.to ?? ''}` : humanize(c.field)))
      .join('; ');
  }
  if (e.event_type === 'TEAM_CREATED' && e.details?.member_count != null) return `${e.details.member_count} initial members`;
  if (e.event_type === 'LEAD_CHANGED') return leadChangeText(e);
  if (e.details?.reason) {
    const text = memberEventText(e);
    // "was moved to Sales" -> "Moved to Sales"; a plain add / remove says nothing extra.
    if (text && text !== 'was added' && text !== 'was removed') {
      const t = text.replace(/^(was|is) /, '');
      return t[0].toUpperCase() + t.slice(1);
    }
  }
  return '';
}

function ChangeList({ changes }: { changes: Change[] }) {
  if (changes.length === 0) return null;
  const known = changes.filter((c) => c.from !== undefined || c.to !== undefined);
  if (known.length === 0) {
    return (
      <span className="text-gray-500 dark:text-slate-500">
        {' '}· changed {changes.map((c) => humanize(c.field).toLowerCase()).join(', ')}
      </span>
    );
  }
  return (
    <ul className="mt-1 space-y-0.5">
      {known.map((c) => (
        <li key={c.field} className="tf-meta">
          <span className="font-medium text-gray-700 dark:text-slate-300">{humanize(c.field)}:</span>{' '}
          {c.from !== undefined && <span className="line-through decoration-gray-300 dark:decoration-slate-600">{c.from}</span>}
          {c.from !== undefined && c.to !== undefined && ' → '}
          {c.to !== undefined && <span className="font-medium text-gray-800 dark:text-slate-200">{c.to}</span>}
        </li>
      ))}
    </ul>
  );
}

/** A bulk action: "5 members added to Sales by Priya", with the names behind a toggle. */
function BulkCard({ entries, open, onToggle, teamName }: {
  entries: TeamHistoryEntry[];
  open: boolean;
  onToggle: () => void;
  teamName: React.ReactNode;
}) {
  const head = entries[0];
  const config = eventConfig(head.event_type);
  const Icon = config.icon;
  const listId = `team-history-group-${head.id}`;
  const added = head.event_type === 'MEMBER_ADDED';
  return (
    <div className="flex items-start gap-3 sm:gap-4 tf-card-soft p-3 sm:p-4 transition-colors motion-reduce:transition-none hover:border-brand-blue/30">
      <div className={`flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg sm:rounded-xl ${config.bg}`}>
        <Icon className={`h-4 w-4 ${config.color}`} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <span className={`rounded-full px-2 py-0.5 sm:px-2.5 sm:py-1 text-2xs sm:text-xs font-medium ${config.bg} ${config.color}`}>
          {config.label}
        </span>
        <p className="mt-1 tf-meta sm:text-sm">
          <span className="font-medium">{entries.length} members</span> {added ? 'added to' : 'removed from'} {teamName}
          {head.actor_name && <>{' '}by <span className="font-medium">{head.actor_name}</span></>}
        </p>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={listId}
          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          {open ? 'Hide names' : `Show ${entries.length} names`}
        </button>
        <ul id={listId} hidden={!open} className="mt-1.5 space-y-0.5">
          {entries.map((e) => {
            const extra = describeEntryDetails(e);
            return (
              <li key={e.id} className="tf-meta">
                {e.target_user_name ? <span className="font-medium text-gray-800 dark:text-slate-200">{e.target_user_name}</span> : <span className="italic text-gray-500 dark:text-slate-500">{UNKNOWN_USER}</span>}
                {extra && <span className="text-gray-500 dark:text-slate-500"> · {extra}</span>}
              </li>
            );
          })}
        </ul>
        <p className="mt-1.5 flex items-center gap-1.5 tf-micro-hint sm:hidden" title={formatDate(head.event_at)}>
          {head.actor_name && <NameAvatar name={head.actor_name} size="sm" className="h-5 w-5 text-2xs" />}
          {entryTime(head.event_at)}
        </p>
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
        {head.actor_name && <NameAvatar name={head.actor_name} size="sm" />}
        <span className="whitespace-nowrap tf-hint" title={formatDate(head.event_at)}>{entryTime(head.event_at)}</span>
      </div>
    </div>
  );
}

/** Team / person filter: a plain dropdown, or a searchable one when the list is long. */
function OptionFilter({ value, onChange, options, allLabel, ariaLabel, noun, loading }: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  allLabel: string;
  ariaLabel: string;
  noun: string;
  loading: boolean;
}) {
  // A saved choice shows as "Loading…" until the options arrive, not as blank.
  const shown = value && loading && !options.some((o) => o.value === value) ? [{ value, label: 'Loading…' }, ...options] : options;
  if (shown.length > SEARCHABLE_AT) {
    return (
      <SearchableSelect
        value={value}
        onChange={onChange}
        options={shown}
        placeholder={allLabel}
        allLabel={allLabel}
        searchPlaceholder={`Search ${noun}…`}
        emptyMessage={`No ${noun} match`}
        ariaLabel={ariaLabel}
        className="w-full min-w-0 lg:w-44"
      />
    );
  }
  return (
    <FilterSelect
      value={value}
      onChange={onChange}
      ariaLabel={ariaLabel}
      options={[{ value: '', label: allLabel }, ...shown]}
      className={`${FILTER_TRIGGER} lg:w-44`}
    />
  );
}

interface TeamHistoryProps {
  /** Opens a team's details popup. Only for teams that still exist (see `openableTeamIds`). */
  onOpenTeam?: (teamId: string) => void;
  /** Ids of teams that exist now — a deleted team's name isn't clickable. */
  openableTeamIds?: ReadonlySet<string>;
  /** Start filtered to this team (the Team popup's "View all"). */
  initialTeamId?: string | null;
  /** Called once the initial team filter is applied, so the page can forget it. */
  onInitialTeamApplied?: () => void;
}

export default function TeamHistory({ onOpenTeam, openableTeamIds, initialTeamId = null, onInitialTeamApplied }: TeamHistoryProps = {}) {
  const [serverItems, setItems] = useState<TeamHistoryEntry[]>([]);
  // The entries either side of the page — only to spot a bulk action split by the page break.
  const [pageEdges, setPageEdges] = useState<{ prev: TeamHistoryEntry | null; next: TeamHistoryEntry | null }>({ prev: null, next: null });
  const [serverTotal, setTotal] = useState(0);
  const [serverLoading, setLoading] = useState(true);
  // First load has no list to keep on screen; later loads keep it (dimmed).
  const [serverLoadedOnce, setLoadedOnce] = useState(false);
  const [serverError, setError] = useState(false);
  const [filter, setFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // Timeline (cards by day) or Table. Phones always get the timeline.
  const [view, setView] = useState<HistoryView>('timeline');
  const isMobile = useIsMobile();
  const shownView: HistoryView = isMobile ? 'timeline' : view;
  // Counts per event type + most active person / team for the current filters (server).
  const [summary, setSummary] = useState<TeamHistorySummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);
  // Team / person dropdown options from all the history in scope (server).
  const [filterOptions, setFilterOptions] = useState<TeamHistoryFilterOptions | null>(null);
  // Bumped by Refresh to reload the summary and the dropdown options.
  const [reloadKey, setReloadKey] = useState(0);
  // Bulk-action cards that are expanded (by their first entry's id).
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState(initialTeamId ?? '');
  useEffect(() => {
    if (initialTeamId) onInitialTeamApplied?.();
    // Mount only: the prop is just the starting filter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [actorFilter, setActorFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('');
  const [showExport, setShowExport] = useState(false);

  // Remember the filters, search, page and page size for the session, like the other tabs.
  useListStatePersistence('team-history', { filter, page, pageSize, view, search, teamFilter, actorFilter, dateFrom, dateTo, datePreset }, (saved) => {
    if (typeof saved.filter === 'string' && (FILTERS as readonly string[]).includes(saved.filter)) setFilter(saved.filter);
    if (saved.view === 'timeline' || saved.view === 'table') setView(saved.view);
    if (typeof saved.page === 'number' && saved.page >= 1) setPage(Math.floor(saved.page));
    if (typeof saved.pageSize === 'number' && PAGE_SIZES.includes(saved.pageSize)) setPageSize(saved.pageSize);
    if (typeof saved.search === 'string') setSearch(saved.search);
    // A team passed in by the caller (initialTeamId) wins over the saved one.
    if (!initialTeamId && typeof saved.teamFilter === 'string') setTeamFilter(saved.teamFilter);
    if (typeof saved.actorFilter === 'string') setActorFilter(saved.actorFilter);
    // A relative preset ("Last 7 days") is recomputed from today; otherwise the saved
    // days, if they are valid days in order.
    const preset = isDatePreset(saved.datePreset) ? saved.datePreset : '';
    const range = presetRange(preset);
    if (range) {
      setDatePreset(preset);
      setDateFrom(range.from);
      setDateTo(range.to);
    } else {
      let from = typeof saved.dateFrom === 'string' && ISO_DAY.test(saved.dateFrom) ? saved.dateFrom : '';
      let to = typeof saved.dateTo === 'string' && ISO_DAY.test(saved.dateTo) ? saved.dateTo : '';
      if (from && to && from > to) { from = ''; to = ''; }
      setDateFrom(from);
      setDateTo(to);
      setDatePreset(from || to || preset === 'custom' ? 'custom' : '');
    }
  });
  const applyDatePreset = (next: string) => {
    if (!isDatePreset(next)) return;
    setDatePreset(next);
    const range = presetRange(next);
    if (range) {
      setDateFrom(range.from);
      setDateTo(range.to);
    } else if (next === '') {
      setDateFrom('');
      setDateTo('');
    }
    // "Custom range" keeps the current days for editing.
    setPage(1);
  };
  // The API is asked once typing pauses; the page already went back to 1 on each keystroke.
  const debouncedSearch = useDebounce(search.trim(), 300);
  const advancedOn = !!(search.trim() || teamFilter || actorFilter || dateFrom || dateTo);
  // Every narrowing control, the event type included (for the Clear button's count).
  const activeFilterCount = [search.trim(), teamFilter, actorFilter, dateFrom || dateTo, filter !== 'ALL' ? filter : ''].filter(Boolean).length;
  const clearAdvanced = () => {
    setSearch(''); setTeamFilter(''); setActorFilter(''); setDateFrom(''); setDateTo(''); setDatePreset(''); setFilter('ALL'); setPage(1);
  };

  // What the API filters by (everything but the event type, sent separately). A person
  // is keyed by user id (what they did or what happened to them), or by name for an
  // actor without one (e.g. "System").
  const serverFilters = useMemo<TeamHistoryFilters>(() => ({
    teamId: teamFilter || undefined,
    ...(UUID_RE.test(actorFilter) ? { personId: actorFilter } : { actorName: actorFilter || undefined }),
    startDate: dateFrom || undefined,
    endDate: dateTo || undefined,
    search: debouncedSearch || undefined,
  }), [teamFilter, actorFilter, dateFrom, dateTo, debouncedSearch]);
  const teamOptions = useMemo(
    () => (filterOptions?.teams ?? []).map((t) => ({ value: t.id, label: t.is_deleted ? `${t.name} (deleted)` : t.name })),
    [filterOptions],
  );
  const actorOptions = useMemo(
    () => (filterOptions?.people ?? []).map((p) => ({ value: p.id ?? p.name, label: p.name })),
    [filterOptions],
  );

  // Known event types first, then any others the summary found — so they can be filtered too.
  const chipFilters = useMemo(() => {
    const extra = Object.keys(summary?.counts ?? {}).filter((k) => !(FILTERS as readonly string[]).includes(k));
    return [...FILTERS, ...extra.sort()];
  }, [summary]);
  const chipCounts = summary?.counts ?? null;
  const summaryCount = summary?.counts.ALL ?? 0;

  // The list is always the API's page, with every filter applied server-side.
  const items = serverItems;
  const total = serverTotal;
  const loading = serverLoading;
  const loadedOnce = serverLoadedOnce;
  const error = serverError;
  const rows = useMemo(() => groupPage(items, pageEdges.prev, pageEdges.next), [items, pageEdges]);
  const toggleGroup = (key: string) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  // Each request gets a number; a response for a filter / page the user has
  // already left is dropped instead of overwriting the newer one.
  const fetchSeq = useRef(0);

  const fetchHistory = useCallback(async () => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    setError(false);
    try {
      // One extra entry each side of the page (not shown, not counted) tells
      // whether the first / last card carries on across the page break.
      const offset = (page - 1) * pageSize;
      const before = offset > 0 ? 1 : 0;
      const result = await teamService.getTeamsHistory(pageSize + before + 1, offset - before, filter, serverFilters);
      if (seq !== fetchSeq.current) return;
      // A restored page past the end (history shrank) falls back to the last one.
      const lastPage = Math.max(1, Math.ceil(result.total / pageSize));
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setItems(result.items.slice(before, before + pageSize));
      setPageEdges({
        prev: before ? result.items[0] ?? null : null,
        next: result.items[before + pageSize] ?? null,
      });
      setTotal(result.total);
      setLoadedOnce(true);
    } catch {
      if (seq !== fetchSeq.current) return;
      // Was swallowed into an empty list, which read as "no history at all".
      setError(true);
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  }, [page, pageSize, filter, serverFilters]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  // Summary strip + event-type counts for the current filters (every event type).
  useEffect(() => {
    let live = true;
    teamService.getTeamHistorySummary(serverFilters).then(
      (next) => { if (live) { setSummary(next); setSummaryError(false); } },
      () => { if (live) setSummaryError(true); },
    );
    return () => { live = false; };
  }, [serverFilters, reloadKey]);

  // Team / person dropdown options (all history in scope, not just this page).
  useEffect(() => {
    let live = true;
    teamService.getTeamHistoryFilterOptions().then(
      (next) => { if (live) setFilterOptions(next); },
      () => { /* best effort: the dropdowns keep their last options */ },
    );
    return () => { live = false; };
  }, [reloadKey]);

  const refreshAll = () => {
    void fetchHistory();
    setReloadKey((k) => k + 1);
  };

  // ── Export: what the list shows, every page (all filters applied by the API) ──
  const describeForExport = describeEntryDetails;
  const runExport = async (format: ExportFileFormat, pickedColumns?: string[]) => {
    const rows: TeamHistoryEntry[] = [];
    const offsets: number[] = [];
    for (let offset = 0; offset < Math.min(serverTotal, EXPORT_CAP); offset += EXPORT_PAGE) offsets.push(offset);
    // A few pages at a time (was one by one); results keep their order.
    for (let i = 0; i < offsets.length; i += EXPORT_PARALLEL) {
      const pages = await Promise.all(offsets.slice(i, i + EXPORT_PARALLEL).map((o) => teamService.getTeamsHistory(EXPORT_PAGE, o, filter, serverFilters)));
      for (const p of pages) rows.push(...p.items);
    }
    const date = toISODateIST(new Date());
    // Only the columns ticked in the export popup, in their usual order.
    const keep = EXPORT_HEADERS.map((h, i) => (!pickedColumns || pickedColumns.includes(h) ? i : -1)).filter((i) => i >= 0);
    await exportRows(
      format,
      keep.map((i) => EXPORT_HEADERS[i]),
      rows.map((e) => {
        const cells = [formatIST(e.event_at), eventLabel(e.event_type), e.team_name, e.target_user_name ?? (e.event_type.startsWith('MEMBER_') || e.event_type === 'LEAD_CHANGED' ? UNKNOWN_USER : ''), e.actor_name ?? '', describeForExport(e)];
        return keep.map((i) => cells[i]);
      }),
      `teams-history-${date}`,
      { sheetName: 'Teams History' },
    );
    setShowExport(false);
    if (serverTotal > EXPORT_CAP) {
      toast.warning({
        title: `Exported the latest ${EXPORT_CAP.toLocaleString()} activities`,
        description: `There are ${serverTotal.toLocaleString()} in all — narrow it with the filters to export older ones.`,
      });
    }
  };

  const handleFilterChange = (nextFilter: string) => {
    setFilter(nextFilter);
    setPage(1);
  };

  const filterLabel = filter === 'ALL' ? '' : eventLabel(filter);

  let body: React.ReactNode;
  if (error) {
    body = (
      <div className="rounded-xl border border-destructive-line bg-destructive-subtle py-10 text-center">
        <AlertCircle className="mx-auto mb-3 h-8 w-8 text-destructive" />
        <p className="text-sm font-medium text-destructive-strong">Could not load the team history</p>
        <p className="mt-1 text-xs text-destructive">Check your connection and try again.</p>
        <Button variant="secondary" size="sm" onClick={refreshAll} className="mt-4">
          Retry
        </Button>
      </div>
    );
  } else if (!loadedOnce) {
    // First load: skeleton rows in the shape of the entries.
    body = (
      <div className="space-y-2 sm:space-y-3" aria-busy="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="tf-panel flex items-start gap-3 p-3 sm:p-4">
            <Skeleton className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <div className="flex gap-2"><Skeleton className="h-5 w-24 rounded-full" /><Skeleton className="h-5 w-32" /></div>
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="hidden h-3 w-28 sm:block" />
          </div>
        ))}
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <IllustratedEmptyState
        illustration={<IconTileIllustration icon={Clock} />}
        title={
          advancedOn
            ? 'No activity matches these filters'
            : filter === 'ALL'
              ? 'No activity recorded yet'
              : `No “${filterLabel}” activity`
        }
        description={
          !advancedOn && filter === 'ALL'
            ? 'Changes to teams, members and team leads will appear here.'
            : undefined
        }
        action={
          advancedOn
            ? { label: 'Clear filters', onClick: clearAdvanced, variant: 'link' }
            : filter === 'ALL'
              ? undefined
              : { label: 'Show all activity', onClick: () => handleFilterChange('ALL'), variant: 'link' }
        }
      />
    );
  } else {
    body = (
      <>
        {/* Later loads keep the current list (dimmed) instead of swapping it for a
            big spinner, so the page doesn't jump on every page change. */}
        {shownView === 'table' ? (
          <KeepHeight settled={!loading} resetKey={`${pageSize}-${total}`} className={`relative overflow-hidden tf-card transition-opacity ${loading ? 'pointer-events-none opacity-50' : ''}`} aria-busy={loading}>
            <div className="overflow-x-auto tf-table-shell">
              <table className="w-full min-w-[900px]">
                <thead className="border-b border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <tr>
                    {['Date & time', 'Event', 'Team', 'Member', 'By', 'Details'].map((h) => (
                      <th key={h} className="tf-th-cell text-left tf-th">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {items.map((entry) => {
                    const config = eventConfig(entry.event_type);
                    const teamOpenable = !!onOpenTeam && entry.event_type !== 'TEAM_DELETED' && !!openableTeamIds?.has(entry.team_id);
                    const details = describeForExport(entry);
                    const memberEvent = entry.event_type.startsWith('MEMBER_') || entry.event_type === 'LEAD_CHANGED';
                    return (
                      <tr key={entry.id} className="align-top hover:bg-brand-blue/[0.02]">
                        <td className="tf-td whitespace-nowrap tf-meta tabular-nums">{formatDate(entry.event_at)}</td>
                        <td className="tf-td whitespace-nowrap">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${config.bg} ${config.color}`}>{config.label}</span>
                        </td>
                        <td className="tf-td max-w-[14rem] text-sm">
                          {teamOpenable ? (
                            <button type="button" onClick={() => onOpenTeam!(entry.team_id)} title="Open team details" className="block max-w-full truncate text-left font-medium text-gray-900 hover:text-brand-blue hover:underline dark:text-slate-50">
                              {entry.team_name}
                            </button>
                          ) : (
                            <span className="block truncate font-medium text-gray-900 dark:text-slate-50" title={entry.team_name}>{entry.team_name}</span>
                          )}
                        </td>
                        <td className="tf-td max-w-[12rem] truncate tf-body">
                          {entry.target_user_name || (memberEvent ? <span className="italic text-gray-500 dark:text-slate-500">{UNKNOWN_USER}</span> : <span className="text-gray-300 dark:text-slate-600">—</span>)}
                        </td>
                        <td className="tf-td whitespace-nowrap tf-body">
                          {entry.actor_name ? (
                            <span className="inline-flex items-center gap-2">
                              <NameAvatar name={entry.actor_name} size="sm" className="h-6 w-6 text-2xs" />
                              {entry.actor_name}
                            </span>
                          ) : <span className="text-gray-300 dark:text-slate-600">—</span>}
                        </td>
                        <td className="tf-td max-w-[18rem] tf-meta">
                          {details ? <span className="line-clamp-2" title={details}>{details}</span> : <span className="text-gray-300 dark:text-slate-600">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </KeepHeight>
        ) : (
        <KeepHeight settled={!loading} resetKey={`${pageSize}-${total}`} className={`relative space-y-2 sm:space-y-3 transition-opacity ${loading ? 'pointer-events-none opacity-50' : ''}`} aria-busy={loading}>
          {loading && (
            <div className="absolute inset-x-0 top-6 z-10 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 tf-meta shadow-md ring-1 ring-gray-200 dark:bg-slate-800 dark:ring-slate-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-blue" /> Loading…
              </span>
            </div>
          )}
          {rows.map((row, index) => {
            // One entry, or a bulk action (row.entries.length > 1) shown as one card.
            const entry = row.entries[0];
            // Day heading whenever the day changes (entries come newest first).
            const day = toISODateIST(entry.event_at);
            const newDay = index === 0 || toISODateIST(rows[index - 1].entries[0].event_at) !== day;
            const teamOpenable = !!onOpenTeam && entry.event_type !== 'TEAM_DELETED' && !!openableTeamIds?.has(entry.team_id);
            const config = eventConfig(entry.event_type);
            const Icon = config.icon;
            const isTeamEvent =
              entry.event_type === 'TEAM_CREATED' || entry.event_type === 'TEAM_UPDATED' || entry.event_type === 'TEAM_DELETED';
            const byActor = entry.actor_name && (
              <>
                {' '}by <span className="font-medium">{entry.actor_name}</span>
              </>
            );

            return (
              <Fragment key={row.key}>
              {newDay && (
                <h3 className={`flex items-center gap-2 text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500 ${index === 0 ? '' : 'pt-2'}`}>
                  {dayLabel(entry.event_at)}
                  <span className="h-px flex-1 bg-gray-100 dark:bg-slate-700/60" />
                </h3>
              )}
              {row.fromPrev && <p className="pl-1 tf-micro-hint italic">…continued from the previous page</p>}
              {row.entries.length > 1 ? (
                <BulkCard
                  entries={row.entries}
                  open={expanded.has(row.key)}
                  onToggle={() => toggleGroup(row.key)}
                  teamName={teamOpenable ? (
                    <button type="button" onClick={() => onOpenTeam!(entry.team_id)} title="Open team details" className="font-medium text-gray-900 hover:text-brand-blue hover:underline dark:text-slate-50">
                      {entry.team_name}
                    </button>
                  ) : <span className="font-medium">{entry.team_name}</span>}
                />
              ) : (
              <div
                className="flex items-start gap-3 sm:flex-wrap sm:gap-4 tf-card-soft p-3 sm:p-4 transition-colors motion-reduce:transition-none hover:border-brand-blue/30"
              >
                <div className={`flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg sm:rounded-xl ${config.bg}`}>
                  <Icon className={`h-4 w-4 ${config.color}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className={`rounded-full px-2 py-0.5 sm:px-2.5 sm:py-1 text-2xs sm:text-xs font-medium ${config.bg} ${config.color}`}>
                      {config.label}
                    </span>
                    {/* Opens the team's details — not for teams that no longer exist. */}
                    {teamOpenable ? (
                      <button
                        type="button"
                        onClick={() => onOpenTeam!(entry.team_id)}
                        title="Open team details"
                        className="truncate text-left text-sm font-medium text-gray-900 hover:text-brand-blue hover:underline dark:text-slate-50"
                      >
                        {entry.team_name}
                      </button>
                    ) : (
                      <span
                        className="truncate tf-row-name"
                        title={onOpenTeam && entry.event_type !== 'TEAM_DELETED' && !openableTeamIds?.has(entry.team_id) ? 'This team no longer exists' : undefined}
                      >
                        {entry.team_name}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 tf-meta sm:text-sm">
                    {(entry.event_type === 'MEMBER_ADDED' || entry.event_type === 'MEMBER_REMOVED') && (
                      <span>
                        {entry.target_user_name ? <span className="font-medium">{entry.target_user_name}</span> : <span className="italic text-gray-500 dark:text-slate-500">{UNKNOWN_USER}</span>} {memberEventText(entry)}
                        {byActor}
                      </span>
                    )}
                    {entry.event_type === 'LEAD_CHANGED' && (
                      <span>
                        <LeadChangeLine entry={entry} />
                        {/* "… no longer team lead (reason) · by System" reads better than a trailing "by". */}
                        {byActor && <>{' ·'}{byActor}</>}
                      </span>
                    )}
                    {isTeamEvent && (
                      <span>
                        {entry.event_type === 'TEAM_CREATED' && 'Created'}
                        {entry.event_type === 'TEAM_UPDATED' && 'Updated'}
                        {entry.event_type === 'TEAM_DELETED' && 'Deleted'}
                        {byActor}
                        {entry.event_type === 'TEAM_CREATED' && entry.details?.member_count != null && (
                          <span className="text-gray-500 dark:text-slate-500">
                            {' '}· {entry.details.member_count} initial member{entry.details.member_count !== 1 ? 's' : ''}
                          </span>
                        )}
                      </span>
                    )}
                    {/* Event types this screen doesn't know: still say who did it. */}
                    {!isTeamEvent && !(entry.event_type in EVENT_CONFIG) && (
                      <span>
                        {entry.target_user_name && <span className="font-medium">{entry.target_user_name}</span>}
                        {byActor && <>{entry.target_user_name ? '' : 'Changed'}{byActor}</>}
                      </span>
                    )}
                    {entry.event_type === 'TEAM_UPDATED' && <ChangeList changes={readChanges(entry.details)} />}
                  </div>
                  {/* Phones: who + when on one line under the text. */}
                  <p className="mt-1.5 flex items-center gap-1.5 tf-micro-hint sm:hidden" title={formatDate(entry.event_at)}>
                    {entry.actor_name && <NameAvatar name={entry.actor_name} size="sm" className="h-5 w-5 text-2xs" />}
                    {entryTime(entry.event_at)}
                  </p>
                </div>
                <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                  {entry.actor_name && (
                    <NameAvatar name={entry.actor_name} size="sm" />
                  )}
                  <span className="whitespace-nowrap tf-hint" title={formatDate(entry.event_at)}>{entryTime(entry.event_at)}</span>
                </div>
              </div>
              )}
              {row.toNext && <p className="-mt-1 pl-1 tf-micro-hint italic">Continues on the next page…</p>}
              </Fragment>
            );
          })}
        </KeepHeight>

        )}

        <div className="mt-4">
          <ListPagination
            currentPage={page}
            itemsPerPage={pageSize}
            totalItems={total}
            onPageChange={setPage}
            onItemsPerPageChange={(size) => { setPageSize(size); setPage(1); }}
            pageSizeOptions={PAGE_SIZES}
            itemLabel={filterLabel ? `${filterLabel.toLowerCase()} activities` : 'activities'}
            alwaysShow
            minimalOnMobile
          />
        </div>
      </>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Controls: search + filters on top; event chips, view, Refresh and Export below.
          No team activity at all (loaded, nothing narrowing) → no controls:
          the empty state stands alone. */}
      {!(loadedOnce && !loading && !error && total === 0 && !advancedOn && filter === 'ALL') && (
      <div className="flex flex-col gap-3 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 p-3 sm:p-4 ring-1 ring-black/[0.02] dark:ring-white/[0.02]">
        {/* Search (wide) + team / person / dates — all applied by the API. */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative w-full min-w-0 lg:flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search team, member or person…"
            aria-label="Search history"
            className="tf-input pl-8 pr-8 text-xs sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <IconButton bare label="Clear search" tooltip="Clear search"
              type="button"
              onClick={() => { setSearch(''); setPage(1); }}
              className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue dark:text-slate-400"
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
          {/* Event type — was a row of chips; the counts moved into the options. */}
          <FilterSelect
            value={filter}
            onChange={handleFilterChange}
            ariaLabel="Filter by event"
            options={chipFilters.map((f) => ({
              value: f,
              label: `${f === 'ALL' ? 'All events' : eventLabel(f)}${chipCounts?.[f] !== undefined ? ` (${chipCounts[f].toLocaleString()})` : ''}`,
            }))}
            className={`${FILTER_TRIGGER} lg:w-48 ${filter !== 'ALL' ? 'border-brand-blue/40 text-brand-blue' : ''}`}
          />
          <OptionFilter
            value={teamFilter}
            onChange={(v) => { setTeamFilter(v); setPage(1); }}
            ariaLabel="Filter by team"
            allLabel="All teams"
            noun="teams"
            options={teamOptions}
            loading={filterOptions === null}
          />
          <OptionFilter
            value={actorFilter}
            onChange={(v) => { setActorFilter(v); setPage(1); }}
            ariaLabel="Filter by person"
            allLabel="Anyone"
            noun="people"
            options={actorOptions}
            loading={filterOptions === null}
          />
          <FilterSelect
            value={datePreset}
            onChange={applyDatePreset}
            ariaLabel="Filter by date"
            options={DATE_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
            className={`${FILTER_TRIGGER} lg:w-36 ${datePreset ? 'border-brand-blue/40 text-brand-blue' : ''}`}
          />
        </div>
        {datePreset === 'custom' && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 lg:flex">
          <DateField
            aria-label="History from date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(v) => { setDateFrom(v); setPage(1); }}
            className="w-full lg:w-[140px] max-sm:px-2 max-sm:!text-xs"
          />
          <span className="tf-hint">to</span>
          <DateField
            aria-label="History to date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(v) => { setDateTo(v); setPage(1); }}
            className="w-full lg:w-[140px] max-sm:px-2 max-sm:!text-xs"
          />
        </div>
        )}
        {activeFilterCount > 0 && (
          <button type="button" onClick={clearAdvanced} className="inline-flex shrink-0 items-center gap-1 self-start whitespace-nowrap text-xs font-semibold text-brand-blue hover:underline lg:self-center">
            <X className="h-3.5 w-3.5" /> Clear filters ({activeFilterCount})
          </button>
        )}
        </div>
        <div className="flex flex-col gap-3 border-t border-gray-200/70 pt-3 dark:border-slate-700/60 lg:flex-row lg:items-center lg:justify-between">
          {/* What's in view (filters applied, every event type). */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 tf-meta">
            {summary && !summaryError && summaryCount > 0 ? (
              <>
                <span className="font-semibold text-gray-900 dark:text-slate-50">
                  {summaryCount.toLocaleString()} {summaryCount === 1 ? 'activity' : 'activities'}
                </span>
                {chipFilters.filter((f) => f !== 'ALL' && summary.counts[f]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleFilterChange(filter === f ? 'ALL' : f)}
                    aria-pressed={filter === f}
                    title={filter === f ? 'Show all events' : `Show only ${eventLabel(f).toLowerCase()}`}
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors ${filter === f ? 'bg-brand-blue/10 text-brand-blue' : 'hover:text-brand-blue'}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${eventConfig(f).dot}`} />
                    {summary.counts[f].toLocaleString()} {eventLabel(f).toLowerCase()}
                  </button>
                ))}
                {summary.top_actor && (
                  <span className="text-gray-500 dark:text-slate-400">
                    · Most active: <span className="font-medium text-gray-800 dark:text-slate-200">{summary.top_actor.name}</span> ({summary.top_actor.count})
                  </span>
                )}
                {summary.top_team && (
                  <span className="text-gray-500 dark:text-slate-400">
                    · Most changed team: <span className="font-medium text-gray-800 dark:text-slate-200">{summary.top_team.name}</span> ({summary.top_team.count})
                  </span>
                )}
              </>
            ) : (
              <span className="text-gray-500 dark:text-slate-500">{summaryError ? "Couldn't load the activity summary" : summary === null ? 'Loading activity…' : 'No activity in view'}</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end lg:self-auto">
            <div role="group" aria-label="History view" className="hidden rounded-lg bg-white p-0.5 ring-1 ring-gray-200 dark:bg-slate-900 dark:ring-slate-700 sm:inline-flex">
              {([['timeline', 'Timeline', List], ['table', 'Table', Table2]] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-pressed={view === id}
                  title={`${label} view`}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    view === id ? 'bg-brand-blue/10 text-brand-blue' : 'text-gray-600 hover:text-brand-blue dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <IconButton bare label="Refresh history" tooltip="Refresh"
              type="button"
              onClick={refreshAll}
              disabled={serverLoading}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition-colors hover:text-brand-blue disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${serverLoading ? 'animate-spin' : ''}`} />
            </IconButton>
            <button
              type="button"
              onClick={() => setShowExport(true)}
              disabled={total === 0}
              className="tf-btn tf-btn-secondary h-8 gap-1.5 border border-gray-200 bg-white px-3 text-xs text-gray-700 transition-colors hover:text-brand-blue dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 whitespace-normal justify-start hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" /> Export
            </button>
          </div>
        </div>
      </div>
      )}

      {body}

      <ExportFormatModal
        tone="plain"
        open={showExport}
        onClose={() => setShowExport(false)}
        title="Export Teams History"
        recordCount={Math.min(serverTotal, EXPORT_CAP)}
        columns={EXPORT_HEADERS}
        // Pick the columns, as on the other exports; remembered for next time.
        columnPrefsKey="teamsHistoryExportColumns"
        onExport={runExport}
      />
    </div>
  );
}
