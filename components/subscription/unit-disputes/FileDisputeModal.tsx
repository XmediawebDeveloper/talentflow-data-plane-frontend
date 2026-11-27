'use client';

/**
 * File a Unit Dispute — two steps, no IDs or unit codes:
 *   1. Choose what to dispute: the units you used, in plain words (candidate,
 *      job / assessment, what happened, where the error came from).
 *   2. Tell us what went wrong: the recorded facts read-only, a heads-up on how
 *      the review team usually decides that kind of case, then reason + details.
 *
 * Records come from GET /disputes/records (backend services/dispute_records.py).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Copy, Search, Shield, X } from 'lucide-react';
import { toast } from 'sonner';
import AppModal from '@/components/ui/app-modal';
import { Skeleton } from '@/components/ui/skeleton';
import { handleUnauthorized, getAccessToken } from '@/lib/services/api';
import { showErrorToast } from '@/lib/utils/errorToast';
import { formatIST } from '@/lib/utils/dateUtils';
import {
  DisputeRecordSummary,
  ErrorOriginBadge,
  JobLine,
  RefundOutlookNotice,
  UnitTypeIcon,
  defaultReasonFor,
  ownTitle,
  reasonOptionsFor,
  shortRef,
  type DisputeRecord,
} from './disputeRecord';
import { IconButton } from '@/components/ui/icon-button';
import { useAuth } from '@/lib/hooks/useAuth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001/api/v1';
const PAGE_SIZE = 8;

// `short`: the phone label, so all five fit one row of the segmented tab bar.
const TYPE_FILTERS = [
  { value: '', label: 'All', short: 'All' },
  { value: 'AIU', label: 'AI Interviews', short: 'Interviews' },
  { value: 'AS', label: 'Assessments', short: 'Assessments' },
  { value: 'RS', label: 'Resume Scoring', short: 'Scoring' },
  { value: 'RU', label: 'Resume Storage', short: 'Storage' },
];

const DESCRIPTION_EXAMPLES: Record<string, string> = {
  RU: 'For example: the same resume was uploaded twice, or the upload failed but a unit was still used.',
  AIU: "For example: the candidate's video froze at question 3 and the interview couldn't continue.",
  AS: 'For example: the assessment page stopped loading halfway and the candidate lost their answers.',
  RS: 'For example: the same resume was scored twice for this job.',
};

/** Open / approved disputes per record — the API refuses another one for those. */
export type DisputeStateByRecord = Map<string, 'PENDING_REVIEW' | 'APPROVED'>;

/**
 * Open the modal on one charge instead of the whole list — from the place the
 * charge happened (a Usage History row, an interview / assessment result).
 *  - `recordId`: the consumption log id (Usage History rows carry it) — opens
 *    straight on step 2 for that charge.
 *  - `candidateEmail` (+ `title`): a result row has no consumption log id, so
 *    the candidate's charges of `unitType` are looked up instead; one match
 *    opens on step 2, several are listed for the user to pick.
 * Nothing found → the usual list, with a note.
 */
export interface DisputeTarget {
  unitType: 'AIU' | 'AS' | 'RS' | 'RU';
  recordId?: string;
  /** The AI interview session / assessment attempt — opens exactly its charge. */
  sessionId?: string;
  candidateEmail?: string;
  title?: string;
  /** "Riya · Data Engineer" — what the note above the list names. */
  label?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** A dispute was sent (refresh a list here). The modal stays open on its
   *  "sent" screen — closing is onClose, from Done. */
  onSubmitted?: () => void;
  /** Where "View my disputes" on the sent screen goes; null hides it (the
   *  Unit Disputes list itself). Default: the user's own Unit Disputes tab —
   *  Support Tickets for a tenant admin, Help Desk for everyone else. */
  disputesHref?: string | null;
  /** Disputes already filed (the Unit Disputes list passes it); elsewhere the
   *  API's own "already exists" answer covers a repeat. */
  disputeStateByRecord?: DisputeStateByRecord;
  target?: DisputeTarget | null;
}

/** Who may file a dispute — the Unit Disputes screen's own gate
 *  (/subscription/unit-disputes and the Support "Unit Disputes" tab). */
export function useCanFileDispute(): boolean {
  const { isTenantAdmin, hasPermission } = useAuth();
  // Same flag the API checks on /disputes/records and /disputes/request-refund.
  return isTenantAdmin || hasPermission('canUpgradePlan');
}

/** Tooltip on a greyed "Request unit refund" (RBAC: shown, never hidden). */
export const NO_UNIT_REFUND_PERMISSION = 'You do not have permission to request unit refunds';

/**
 * "Request unit refund" on any results / invitations row: the permission, the
 * greyed reason, and the dispute form opened on that row's own charge.
 * Render `modal` once in the host.
 */
export function useUnitRefund() {
  const canFile = useCanFileDispute();
  const [target, setTarget] = useState<DisputeTarget | null>(null);
  return {
    canFile,
    deniedReason: canFile ? undefined : NO_UNIT_REFUND_PERMISSION,
    request: (t: DisputeTarget) => { if (canFile) setTarget(t); },
    modal: <FileDisputeModal open={!!target} target={target} onClose={() => setTarget(null)} />,
  };
}

/** AI interview session / invitation row → its charge (the row id is the session id). */
export const aiInterviewRefundTarget = (s: { id: string; candidate_email?: string | null; candidate_name?: string | null; jd_title?: string | null; position?: string | null }): DisputeTarget => ({
  unitType: 'AIU',
  sessionId: s.id,
  candidateEmail: s.candidate_email || undefined,
  title: s.jd_title || s.position || undefined,
  label: s.candidate_name || s.candidate_email || undefined,
});

/** Assessment attempt → its charge. */
export const assessmentRefundTarget = (attemptId: string, email?: string | null, name?: string | null, title?: string | null): DisputeTarget => ({
  unitType: 'AS',
  sessionId: attemptId,
  candidateEmail: email || undefined,
  title: title || undefined,
  label: name || email || undefined,
});

/** AI interview statuses that used a unit (the interview was started). */
export const AI_UNIT_USED_STATUSES = new Set(['in_progress', 'completed', 'terminated']);

/** Pages scanned (of SCAN_PAGE_SIZE) when looking for a target's charge. */
const SCAN_PAGES = 10;
const SCAN_PAGE_SIZE = 50;
const NO_DISPUTES: DisputeStateByRecord = new Map();

const authHeaders = () => {
  const token = typeof window !== 'undefined' ? getAccessToken() : null;
  return token ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } : null;
};

/** Why a row can't be picked, in words (the list used to say it only on hover). */
const blockedReasonText = (r: DisputeRecord, state: 'PENDING_REVIEW' | 'APPROVED' | undefined) =>
  !r.disputable
    ? r.not_disputable_reason || "This charge can't be disputed."
    : state === 'APPROVED'
      ? 'The units for this were already returned.'
      : state
        ? 'A dispute for this is already under review.'
        : null;

/** Does a record match the search box (candidate, CID, job / assessment / file, type)? */
const recordMatches = (r: DisputeRecord, q: string) =>
  [r.jd_code, r.jd_title, r.candidate_name, r.candidate_email, r.candidate_cid, r.title, r.unit_label, r.outcome]
    .some(v => (v || '').toLowerCase().includes(q));

export default function FileDisputeModal({
  open, onClose, onSubmitted, disputesHref: disputesHrefProp, disputeStateByRecord = NO_DISPUTES, target,
}: Props) {
  const router = useRouter();
  const { isTenantAdmin } = useAuth();
  const disputesHref = disputesHrefProp !== undefined ? disputesHrefProp
    : isTenantAdmin ? '/support-tickets?tab=unit-disputes' : '/help-desk?tab=unit-disputes';
  const [step, setStep] = useState<1 | 2 | 'sent'>(1);
  /** The sent dispute's id (for its reference), when the API returned one. */
  const [sentId, setSentId] = useState<string | null>(null);
  /* Search: the API has no search, so a query scans the latest charges
     (SCAN_PAGES × SCAN_PAGE_SIZE of the chosen type) and filters them here.
     `searchResults` null = no search; the list pages as usual. */
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DisputeRecord[] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);
  /** Shown above the list when it was opened for a target: the candidate's
   *  charges only, or "couldn't find it". `filtered` = the list holds only
   *  the target's matches (no paging; "Show all" goes back to the full list). */
  const [targetNote, setTargetNote] = useState<{ text: string; filtered: boolean } | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [records, setRecords] = useState<DisputeRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  // True until the first list request settles (and again once closed), so opening
  // shows the skeleton rather than "Nothing to dispute here yet".
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<DisputeRecord | null>(null);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [units, setUnits] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async (nextPage: number, unitType: string) => {
    const headers = authHeaders();
    if (!headers) return;
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextPage * PAGE_SIZE) });
      if (unitType) qs.set('unit_type', unitType);
      const res = await fetch(`${API_URL}/disputes/records?${qs}`, { headers });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (res.status === 403) { setLoadError("You don't have permission to file disputes."); return; }
      if (!res.ok) throw new Error('load failed');
      const body = await res.json();
      setRecords(body.data?.items || []);
      setTotal(body.data?.total || 0);
      setPage(nextPage);
    } catch {
      setLoadError("We couldn't load your usage. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  /* Find the target's charge(s): page through its unit type's records until
     the consumption log id turns up, collecting the candidate's charges on
     the way. Bounded (SCAN_PAGES) — older charges fall back to the list. */
  const findTarget = useCallback(async (t: DisputeTarget) => {
    const headers = authHeaders();
    if (!headers) return;
    setLoading(true);
    setLoadError(null);
    setTypeFilter(t.unitType);
    const email = t.candidateEmail?.trim().toLowerCase();
    const matches: DisputeRecord[] = [];
    try {
      for (let p = 0; p < SCAN_PAGES; p++) {
        const qs = new URLSearchParams({ limit: String(SCAN_PAGE_SIZE), offset: String(p * SCAN_PAGE_SIZE), unit_type: t.unitType });
        const res = await fetch(`${API_URL}/disputes/records?${qs}`, { headers });
        if (res.status === 401) { handleUnauthorized(); return; }
        if (res.status === 403) { setLoadError("You don't have permission to file disputes."); return; }
        if (!res.ok) throw new Error('load failed');
        const body = await res.json();
        const items: DisputeRecord[] = body.data?.items || [];
        const exact = items.find((r) => (t.recordId && r.id === t.recordId) || (t.sessionId && r.session_id === t.sessionId));
        if (exact) { matches.splice(0, matches.length, exact); break; }
        if (email) matches.push(...items.filter((r) => r.candidate_email?.trim().toLowerCase() === email));
        const total = body.data?.total || 0;
        if (items.length < SCAN_PAGE_SIZE || (p + 1) * SCAN_PAGE_SIZE >= total) break;
      }
    } catch {
      setLoadError("We couldn't load your usage. Please try again.");
      setLoading(false);
      return;
    }
    // No exact charge (older API, or past the scan): the candidate's charges
    // for this job / assessment ("… - Version 1" ignored). A row that named its
    // session never falls back to every charge the candidate has.
    const norm = (v?: string | null) => (v || '').trim().toLowerCase().replace(/\s*-\s*version\s*\d+$/, '');
    const title = norm(t.title);
    const sameTitle = title ? matches.filter((r) => norm(r.title) === title || norm(r.jd_title) === title) : [];
    const found = sameTitle.length ? sameTitle : t.sessionId ? [] : matches;
    const state = found.length === 1 ? disputeStateByRecord.get(found[0].id) : undefined;
    if (found.length === 1 && found[0].disputable && !state) {
      // Straight to step 2 for it (what choose() does from the list).
      const r = found[0];
      setSelected(r);
      setReason(defaultReasonFor(r));
      setUnits(String(r.units_consumed));
      setAcknowledged(false);
      setStep(2);
      setLoading(false);
      return;
    }
    if (found.length) {
      setRecords(found);
      setTotal(found.length);
      setPage(0);
      setTargetNote({ text: `Showing the charges for ${t.label || t.candidateEmail || 'this item'}.`, filtered: true });
      setLoading(false);
      return;
    }
    setTargetNote({ text: `We couldn't find the charge for ${t.label || 'this item'} — pick it from the list below.`, filtered: false });
    setLoading(false);
    load(0, t.unitType);
  }, [load, disputeStateByRecord]);

  useEffect(() => {
    if (!open) { setLoading(true); return; }
    setStep(1);
    setSelected(null);
    setTargetNote(null);
    if (target) findTarget(target);
    else load(0, typeFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const showAll = () => {
    setTargetNote(null);
    setTypeFilter('');
    load(0, '');
  };

  /** Scan the latest charges of `unitType` for `q` (see the search state). */
  const runSearch = useCallback(async (q: string, unitType: string) => {
    const headers = authHeaders();
    if (!headers) return;
    const seq = ++searchSeq.current;
    setSearching(true);
    setLoadError(null);
    const needle = q.trim().toLowerCase();
    const found: DisputeRecord[] = [];
    try {
      for (let p = 0; p < SCAN_PAGES; p++) {
        const qs = new URLSearchParams({ limit: String(SCAN_PAGE_SIZE), offset: String(p * SCAN_PAGE_SIZE) });
        if (unitType) qs.set('unit_type', unitType);
        const res = await fetch(`${API_URL}/disputes/records?${qs}`, { headers });
        if (res.status === 401) { handleUnauthorized(); return; }
        if (!res.ok) throw new Error('search failed');
        const body = await res.json();
        const items: DisputeRecord[] = body.data?.items || [];
        found.push(...items.filter(r => recordMatches(r, needle)));
        const total = body.data?.total || 0;
        if (items.length < SCAN_PAGE_SIZE || (p + 1) * SCAN_PAGE_SIZE >= total) break;
      }
      if (seq === searchSeq.current) setSearchResults(found);
    } catch {
      if (seq === searchSeq.current) setLoadError("We couldn't search your usage. Please try again.");
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
  }, []);

  /** Typing searches after a short pause; under 2 characters is the plain list. */
  const onQueryChange = (value: string) => {
    setQuery(value);
    setTargetNote(null);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      searchSeq.current++;
      setSearching(false);
      setSearchResults(null);
      return;
    }
    searchTimer.current = setTimeout(() => runSearch(value, typeFilter), 300);
  };

  const clearSearch = () => onQueryChange('');

  /** Type chips: re-run an active search for the new type, else page 1 of it. */
  const changeType = (unitType: string) => {
    setTargetNote(null);
    setTypeFilter(unitType);
    if (query.trim().length >= 2) runSearch(query, unitType);
    else load(0, unitType);
  };

  const reset = () => {
    setStep(1);
    setSelected(null);
    setReason('');
    setDescription('');
    setUnits('');
    setAcknowledged(false);
    setRecords([]);
    setTypeFilter('');
    setTargetNote(null);
    setSentId(null);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchSeq.current++;
    setQuery('');
    setSearchResults(null);
    setSearching(false);
  };

  const close = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const choose = (r: DisputeRecord) => {
    setSelected(r);
    setReason(defaultReasonFor(r));
    setUnits(String(r.units_consumed));
    setAcknowledged(false);
    setStep(2);
  };

  const needsAck = selected?.refund_outlook === 'unlikely';
  const multiUnit = (selected?.units_consumed || 0) > 1;
  const unitsNum = parseFloat(units);
  const unitsValid = !multiUnit || (!isNaN(unitsNum) && unitsNum > 0 && unitsNum <= (selected?.units_consumed || 0));
  const canSubmit = !!selected && !!reason && description.trim().length >= 10 && unitsValid && (!needsAck || acknowledged);
  /* What still stands between the user and "Send dispute" — said under the
     form, since a disabled button's tooltip never shows. */
  const descLeft = 10 - description.trim().length;
  const missing = [
    !reason && 'choose a reason',
    descLeft > 0 && `describe what went wrong (${descLeft} more character${descLeft === 1 ? '' : 's'})`,
    !unitsValid && `enter the units, up to ${selected?.units_consumed ?? 0}`,
    needsAck && !acknowledged && 'tick the box above',
  ].filter((m): m is string => !!m);
  const missingText = missing.length
    ? `To send it, ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]}.`
    : '';

  const submit = async () => {
    if (!selected || !canSubmit) return;
    const headers = authHeaders();
    if (!headers) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/disputes/request-refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          consumption_log_id: selected.id,
          unit_type: selected.unit_type,
          units_to_refund: multiUnit ? unitsNum : selected.units_consumed,
          reason,
          description: description.trim(),
        }),
      });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (res.status === 403) { toast.error("You don't have permission to file disputes."); return; }
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const raw = err?.detail;
        const detail: string = Array.isArray(raw)
          ? raw.map((d: { msg?: string }) => d?.msg).filter(Boolean).join('; ')
          : typeof raw === 'string' ? raw : '';
        if (/already exists|duplicate/i.test(detail)) {
          toast.error('A dispute is already open for this. You can follow it in the list.');
          reset();
          onSubmitted?.();
          onClose();
          return;
        }
        throw new Error(detail || 'submit failed');
      }
      // The decision (and any units back) comes only from the Control Plane —
      // the sent screen says what happens next; the list shows its status.
      const body = await res.json().catch(() => null);
      const id = body?.data?.id ?? body?.data?.dispute?.id ?? body?.id ?? null;
      setSentId(typeof id === 'string' ? id : null);
      setStep('sent');
      onSubmitted?.();
    } catch (e) {
      showErrorToast(e, "Couldn't send the dispute");
    } finally {
      setSubmitting(false);
    }
  };

  const stepOne = (
    <>
      <p className="mb-3 tf-body-secondary">Pick the interview, assessment, scoring or resume upload you were charged for and want reviewed.</p>

      {/* Phones: the app's segmented tab bar (globals.css) — one connected row, no gaps. */}
      <div className="mb-4 flex flex-wrap gap-2 max-md:flex-nowrap" role="tablist" aria-label="Show">
        {TYPE_FILTERS.map(f => (
          <button
            key={f.value || 'all'}
            type="button"
            role="tab"
            aria-selected={typeFilter === f.value}
            onClick={() => changeType(f.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors max-md:!px-2 ${
              typeFilter === f.value
                ? 'bg-brand-blue text-white ring-brand-blue'
                : 'bg-white text-gray-600 ring-gray-200 hover:text-brand-blue hover:ring-brand-blue/30 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
            }`}
          >
            <span className="md:hidden">{f.short}</span>
            <span className="max-md:hidden">{f.label}</span>
          </button>
        ))}
      </div>

      {/* Search — candidate name / email / CID, job, assessment or file. */}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={e => onQueryChange(e.target.value)}
          placeholder="Search by candidate, email, CID, job or file"
          aria-label="Search your charges"
          className="tf-input rounded-xl !pl-9 !pr-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <IconButton bare label="Clear search" type="button" onClick={clearSearch}
            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue">
            <X className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>

      {!loading && !searching && !!searchResults?.length && (
        <p className="mb-2 tf-meta" role="status">
          {searchResults.length} match{searchResults.length === 1 ? '' : 'es'} in your latest {SCAN_PAGES * SCAN_PAGE_SIZE} charges
        </p>
      )}

      {!loading && targetNote && (
        <div className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-brand-blue/20 bg-brand-blue/[0.05] px-3.5 py-2.5" role="status">
          <p className="text-sm text-gray-700 dark:text-slate-200">{targetNote.text}</p>
          {targetNote.filtered && (
            <button type="button" onClick={showAll} className="shrink-0 text-sm font-medium text-brand-blue hover:underline dark:text-blue-300">
              Show all
            </button>
          )}
        </div>
      )}

      {(loading || searching) && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="tf-panel flex gap-3 p-3">
              <Skeleton className="h-9 w-9 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && loadError && (
        <div className="rounded-xl border border-destructive-line bg-destructive-subtle/70 px-4 py-3 text-sm text-destructive">{loadError}</div>
      )}

      {!loading && !searching && !loadError && (searchResults ?? records).length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-10 text-center">
          <Shield className="mx-auto mb-2 h-8 w-8 text-muted-foreground dark:text-gray-300" />
          <p className="tf-body-muted">
            {searchResults
              ? `No charges match “${query.trim()}” in your latest ${SCAN_PAGES * SCAN_PAGE_SIZE}.`
              : "Nothing to dispute here yet. Units show up after they're used."}
          </p>
        </div>
      )}

      {!loading && !searching && !loadError && (searchResults ?? records).length > 0 && (
        <ul className="space-y-2">
          {(searchResults ?? records).map(r => {
            const state = disputeStateByRecord.get(r.id);
            const blockedText = !r.disputable ? "Can't be disputed" : state === 'APPROVED' ? 'Already refunded' : state ? 'Dispute open' : null;
            const blockedReason = blockedReasonText(r, state);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => !blockedText && choose(r)}
                  aria-disabled={!!blockedText}
                  className={`group flex w-full gap-3 rounded-xl border p-3 text-left transition-colors ${
                    blockedText
                      ? 'cursor-not-allowed border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50'
                      : 'border-gray-200 bg-white hover:border-brand-blue/30 hover:bg-brand-blue/[0.03] dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <UnitTypeIcon unitType={r.unit_type} />
                  <span className="min-w-0 flex-1">
                    <JobLine record={r} className="mb-1" />
                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                      <span className="tf-row-title">
                        {r.unit_label}{r.candidate_name ? ` · ${r.candidate_name}` : ''}
                      </span>
                      <span className="tf-meta whitespace-nowrap">{r.consumed_at ? formatIST(r.consumed_at) : ''}</span>
                    </span>
                    {(r.candidate_email || r.candidate_cid) && (
                      <span className="block truncate tf-meta">
                        {[r.candidate_email, r.candidate_cid].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {ownTitle(r) && <span className="block truncate tf-meta">{ownTitle(r)}</span>}
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="tf-body-secondary">{r.outcome}</span>
                      <ErrorOriginBadge origin={r.error_origin} />
                      {r.units_consumed !== 1 && <span className="tf-meta">· {r.units_consumed} units</span>}
                    </span>
                    {/* Why it can't be picked — on the row, not only on hover. */}
                    {blockedReason && (
                      <span className="mt-1.5 block rounded-lg bg-gray-100 px-2 py-1 text-xs text-gray-700 dark:bg-slate-800 dark:text-slate-300">
                        {blockedReason}
                      </span>
                    )}
                  </span>
                  {blockedText ? (
                    <span className="self-center whitespace-nowrap tf-meta font-medium">{blockedText}</span>
                  ) : (
                    <ChevronRight className="h-4 w-4 self-center text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-blue motion-reduce:transition-none" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !searching && !searchResults && total > PAGE_SIZE && !targetNote?.filtered && (
        <div className="mt-4 flex items-center justify-between border-t border-gray-100 dark:border-slate-700/60 pt-3">
          <p className="tf-meta">Page {page + 1} of {totalPages}</p>
          <div className="flex items-center gap-2">
            <IconButton bare label="Previous page" type="button" onClick={() => load(page - 1, typeFilter)} disabled={page === 0}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 dark:border-slate-700 text-gray-600 disabled:cursor-not-allowed disabled:opacity-50">
              <ChevronLeft className="h-4 w-4" />
            </IconButton>
            <IconButton bare label="Next page" type="button" onClick={() => load(page + 1, typeFilter)} disabled={page + 1 >= totalPages}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 dark:border-slate-700 text-gray-600 disabled:cursor-not-allowed disabled:opacity-50">
              <ChevronRight className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      )}
    </>
  );

  const stepTwo = selected && (
    <div className="space-y-5">
      <DisputeRecordSummary record={selected} />
      <RefundOutlookNotice record={selected} />

      <fieldset>
        <legend className="mb-2 tf-label">Why should these units be returned? <span className="text-brand-orange">*</span></legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {/* Only the reasons that fit this kind of charge (disputeRecord.reasonOptionsFor). */}
          {reasonOptionsFor(selected.unit_type).map(o => (
            <label
              key={o.value}
              className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 transition-colors ${
                reason === o.value
                  ? 'border-brand-blue/40 bg-brand-blue/[0.05] ring-1 ring-brand-blue/20'
                  : 'border-gray-200 hover:border-brand-blue/25 dark:border-slate-700'
              }`}
            >
              <input type="radio" name="dispute-reason" value={o.value} checked={reason === o.value}
                onChange={() => setReason(o.value)} className="mt-0.5 accent-brand-blue" />
              <span>
                <span className="block tf-row-title">{o.label}</span>
                <span className="block tf-meta">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-2 block tf-label">What went wrong? <span className="text-brand-orange">*</span></span>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder={DESCRIPTION_EXAMPLES[selected.unit_type] || 'Tell us what happened.'}
          rows={4}
          maxLength={1000}
          className="tf-textarea resize-none rounded-xl py-2.5"
        />
        <span className="mt-1 flex justify-between tf-hint">
          <span>{description.trim().length < 10 ? 'At least 10 characters' : 'Thanks — the more detail, the faster the review'}</span>
          <span>{description.length}/1000</span>
        </span>
      </label>

      {multiUnit ? (
        <label className="block">
          <span className="mb-2 block tf-label">How many units should be returned? <span className="text-brand-orange">*</span></span>
          <input type="number" value={units} onChange={e => setUnits(e.target.value)}
            min={0.01} max={selected.units_consumed} step={0.01} className="tf-input rounded-xl" />
          <span className="mt-1 block tf-hint">Up to {selected.units_consumed} (what was used)</span>
        </label>
      ) : (
        <p className="tf-body-secondary">If approved, <strong>1 {selected.unit_label} unit</strong> goes back to your balance.</p>
      )}

      {needsAck && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-warning-line bg-warning-subtle/40 p-3">
          <input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)}
            className="mt-0.5 accent-brand-blue" />
          <span className="text-sm text-gray-700 dark:text-slate-300">
            I understand this will probably not be refunded, and I still want it reviewed.
          </span>
        </label>
      )}

      {/* What's still needed before Send works (a disabled button can't say it). */}
      <p className="tf-hint" role="status" aria-live="polite">{missingText}</p>
    </div>
  );

  /* After sending: what happens next, the reference to quote, and the way
     to follow it — instead of a toast that's gone in a few seconds. */
  const sentView = (
    <div className="flex flex-col items-center px-2 py-4 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-subtle text-success-strong">
        <CheckCircle2 className="h-6 w-6" aria-hidden />
      </span>
      <h3 className="tf-section-title">Dispute sent</h3>
      <p className="mt-1 max-w-md tf-body-secondary">
        Our team reviews it within 2&ndash;3 business days. If it&rsquo;s approved, the units go straight back to your balance.
      </p>
      {sentId && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
          <span className="tf-meta">Reference</span>
          <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">{shortRef(sentId)}</span>
          <IconButton bare label="Copy reference" type="button"
            onClick={() => { navigator.clipboard.writeText(shortRef(sentId)).then(() => toast.success('Reference copied')); }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue">
            <Copy className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      )}
      <p className="mt-4 tf-hint">
        {disputesHref ? 'You can follow its status under Unit Disputes.' : 'You can follow its status in the list.'}
      </p>
    </div>
  );

  return (
    <AppModal
      open={open}
      onCancel={close}
      size="md"
      mobileSheet
      /* Step 1 loads its list in (skeleton, then cards): hold the sheet's height. */
      sheetFullHeight={step === 1}
      icon={<Shield className="h-5 w-5" />}
      title="File a Unit Dispute"
      subtitle={step === 1 ? 'Step 1 of 2 · Choose what to dispute' : step === 2 ? 'Step 2 of 2 · Tell us what went wrong' : 'Sent for review'}
      cancelDisabled={submitting}
      closeButton={step === 'sent'}
      actions={step === 2 ? [
        { label: 'Back', variant: 'secondary', onClick: () => { setStep(1); if (!records.length) load(0, typeFilter); }, icon: <ArrowLeft className="h-4 w-4" />, disabled: submitting },
        {
          label: 'Send dispute',
          onClick: submit,
          disabled: !canSubmit,
          loading: submitting,
          title: !canSubmit ? missingText : undefined,
        },
      ] : step === 'sent' ? [
        ...(disputesHref ? [{
          label: 'View my disputes',
          variant: 'secondary' as const,
          onClick: () => { const href = disputesHref; close(); router.push(href); },
        }] : []),
        { label: 'Done', onClick: close },
      ] : undefined}
    >
      {step === 1 ? stepOne : step === 2 ? stepTwo : sentView}
    </AppModal>
  );
}
