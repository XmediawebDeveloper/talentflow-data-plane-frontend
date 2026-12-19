'use client';

/**
 * Candidate Activity — the Resume View page's record of everything done with
 * this candidate: jobs the resume was scored against, AI Talent Match runs,
 * and every AI Assessment / AI Interview invite with its status and result,
 * across all of the candidate's resume versions (GET /resumes/{id}/activity).
 *
 * Access follows the rule used everywhere else: PERMISSION decides whether a
 * tab is shown (the backend returns `allowed: false` for a module the user may
 * not read), the PLAN only whether it is clickable (greyed, with the
 * plan-locked hover). Values, labels and colours are the ones each module's
 * own list shows — the interview cells reuse that list's helpers directly.
 */

import AttemptTag from '@/components/attempts/AttemptTag';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity, Target, Sparkles, ClipboardCheck, Bot, ChevronRight, Lock,
  Mail, Ban, Play, Monitor, Clock, CheckCircle, XCircle, X, RefreshCw,
} from 'lucide-react';
import {
  resumeService,
  type ResumeActivity,
  type ResumeActivityAssessment,
} from '@/lib/services/resumeService';
import { formatIST } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';
import { formatOverallScoreValue, matchBadgeClass, normalizeMatchResult, MATCH_SCORE_TEXT_CLASS } from '@/lib/utils/matchStatus';
import { usePlanLock } from '@/lib/hooks/usePlanFeature';
import ListPagination from '@/components/ListPagination';
import { Skeleton } from '@/components/ui/skeleton';
import { PLAN_LOCKED_MESSAGE, type PlanFeatureKey } from '@/lib/types/planFeatures';
import { AIInviteStatusBadge, displayInviteScore, inviteResult } from '@/components/AIInterviewInviteTable';
import { rememberResumeActivityTrail, resumeViewFromQuery, type TrailCrumb } from '@/lib/utils/resumeActivityTrail';

type TabKey = 'scores' | 'talent_matches' | 'assessments' | 'interviews';

const TABS: { key: TabKey; label: string; Icon: typeof Target; plan: PlanFeatureKey }[] = [
  { key: 'scores', label: 'Resume Scoring', Icon: Target, plan: 'resume_scoring' },
  { key: 'talent_matches', label: 'AI Talent Match', Icon: Sparkles, plan: 'ai_talent_match' },
  { key: 'assessments', label: 'AI Assessments', Icon: ClipboardCheck, plan: 'assessment' },
  { key: 'interviews', label: 'AI Interviews', Icon: Bot, plan: 'ai_interview' },
];

/** Rows per page to start with — ListPagination's smallest page size. */
const DEFAULT_PAGE_SIZE = 5;

/* The open tab, its page and the page size ride on the resume page's URL
   (`activity`, `activity_page`, `activity_size`), so coming back to the
   resume — its breadcrumb from a result, or the browser's Back — reopens the
   card as it was left. Written with replaceState (no history entry), and only
   when the recruiter picks something; the defaults leave the URL alone. */
const writeActivityUrl = (tab: TabKey, page: number, size?: number) => {
  const params = new URLSearchParams(window.location.search);
  params.set('activity', tab);
  if (page > 1) params.set('activity_page', String(page)); else params.delete('activity_page');
  // No size: a page move, which keeps the one on the URL (a size change is
  // followed by a move to page 1 that still sees the old size).
  if (size === undefined) { /* keep */ }
  else if (size !== DEFAULT_PAGE_SIZE) params.set('activity_size', String(size));
  else params.delete('activity_size');
  window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
};

/** What each tab's rows are, for the pagination's "Showing 1 to 5 of N …". */
const ITEM_LABEL: Record<TabKey, string> = {
  scores: 'scores',
  talent_matches: 'matches',
  assessments: 'assessments',
  interviews: 'interviews',
};

const BADGE = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ring-1';

/* Assessment invite status in the Assessments tracker's words and colours
   (Assessments.tsx badge): the backend already resolved the precedence. */
function AssessmentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'completed':
      return <span className={`${BADGE} bg-status-completed/10 text-status-completed ring-status-completed/20`}><CheckCircle className="w-3 h-3" /> Completed</span>;
    case 'expired':
      return <span className={`${BADGE} bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/20`}><Clock className="w-3 h-3" /> Expired</span>;
    case 'failed':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><X className="w-3 h-3" /> Invite Failed</span>;
    case 'bounced':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><RefreshCw className="w-3 h-3" /> Bounced</span>;
    case 'revoked':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><Ban className="w-3 h-3" /> Revoked</span>;
    case 'abandoned':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`} title="Ended before completion — the candidate left the assessment"><Ban className="w-3 h-3" /> Terminated</span>;
    case 'started':
      return <span className={`${BADGE} bg-status-progress/10 text-status-progress ring-status-progress/20`}><Play className="w-3 h-3" /> In Progress</span>;
    case 'opened':
      return <span className={`${BADGE} bg-status-progress/10 text-status-progress ring-status-progress/20`} title="Consent accepted — the candidate is on the system check step"><Monitor className="w-3 h-3" /> System Check</span>;
    case 'sent':
      return <span className={`${BADGE} bg-status-invited/10 text-status-invited ring-status-invited/20`}><Mail className="w-3 h-3" /> Invited</span>;
    default:
      return <span className={`${BADGE} bg-slate-100 text-gray-700 ring-gray-200`}><Clock className="w-3 h-3" /> Pending</span>;
  }
}

/* Each row names both versions it used: the resume version (blue) and the
   job version (grey) — a candidate's v1 and v2 can be scored against a job's
   v1 and v2 independently, so a bare "v2" would not say which. */
const VersionTag = ({ version }: { version: number | null | undefined }) =>
  version ? (
    <span
      className="px-1.5 py-0.5 rounded bg-brand-blue/10 text-brand-blue text-2xs font-medium ring-1 ring-brand-blue/15 whitespace-nowrap"
      title={`Resume version ${version}`}
    >
      Resume v{version}
    </span>
  ) : null;

const JobVersionTag = ({ version, jobId }: { version: number | null | undefined; jobId?: string | null }) =>
  version ? (
    <span
      className="px-1.5 py-0.5 rounded bg-slate-100 text-gray-700 text-2xs font-medium ring-1 ring-gray-200 whitespace-nowrap"
      title={`Job version ${version}${jobId ? ` of ${jobId}` : ''}`}
    >
      Job v{version}
    </span>
  ) : null;

const ViaEmailTag = () => (
  <span
    className="px-1.5 py-0.5 rounded bg-slate-100 tf-micro-hint ring-1 ring-gray-200"
    title="Invited by email address, not from a resume — matched to this candidate by the same email"
  >
    via email
  </span>
);

const PassFail = ({ passed }: { passed: boolean | null | undefined }) =>
  passed == null ? null : (
    <span className={`${BADGE} ${passed ? 'bg-success/10 text-success ring-success/20' : 'bg-destructive-subtle text-destructive ring-destructive-line'}`}>
      {passed ? 'Pass' : 'Fail'}
    </span>
  );

/* One column layout per tab, so every row of a tab lines up no matter what it
   carries: Details | <the tab's value columns> | View, each a fixed width. A
   missing value shows a dash instead of letting the row's badges slide over.
   Headings and values are centred. On a phone the cells simply wrap under the
   title. Grid classes are written out in full so Tailwind picks them up.
   The table grid starts at lg, not md: on a 768px tablet the fixed value
   columns left the Details column ~80px, wrapping it a word per line. */
const COLUMNS: Record<TabKey, { heads: string[]; grid: string }> = {
  scores: { heads: ['Score out of 10', 'Match'], grid: 'lg:grid-cols-[minmax(0,1fr)_8rem_9rem_7rem]' },
  talent_matches: { heads: ['Rating', 'Scored Status'], grid: 'lg:grid-cols-[minmax(0,1fr)_6rem_9rem_7rem]' },
  assessments: { heads: ['Tech %', 'Coding %', 'Result', 'Status'], grid: 'lg:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5.5rem_8.5rem_7rem]' },
  interviews: { heads: ['Match Score', 'Result', 'Status'], grid: 'lg:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_8.5rem_7rem]' },
};
const gridFor = (tab: TabKey) => `lg:grid ${COLUMNS[tab].grid} lg:items-center lg:gap-x-3`;

const NoValue = () => <span className="tf-body-muted">—</span>;

/* Every tab colours its score the same way: by that row's own result —
   Pass green / Fail red (assessments, interviews), the verdict's colour
   (resume scoring), plain where there is no result to judge by. */
const SCORE_TEXT = 'text-sm font-semibold';
const passColour = (passed: boolean | null | undefined) =>
  passed == null ? 'text-gray-900' : passed ? 'text-success' : 'text-destructive';
const verdictColour = (matchStatus: string) => {
  const verdict = normalizeMatchResult(matchStatus);
  return verdict ? MATCH_SCORE_TEXT_CLASS[verdict] : 'text-gray-900';
};

/* AI Talent Match shows its 0-100 score as a 0-10 rating everywhere — the
   same rounding as AITalentMatchPage's toMatchRating (rounded down: 85 -> 8). */
const toMatchRating = (score: number) => Math.max(0, Math.min(10, Math.floor(score / 10)));
/* The AI Talent Match page's rating badge (candidateScoreBadgeClass): green for 10 (exact),
   orange for 7–9 (partial), red below 7. */
const matchRatingBadgeClass = (rating: number) =>
  rating >= 10 ? 'bg-success-subtle text-success border-success-line'
    : rating >= 7 ? 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/20'
    : 'bg-destructive-subtle text-destructive border-destructive-line';

/* An assessment section score cell (Tech % / Coding %); undefined → dash. */
const sectionPct = (v: number | null | undefined, colour: string) =>
  v != null ? <span className={`${SCORE_TEXT} ${colour}`}>{formatScore(v)}%</span> : undefined;

function Row({
  tab, title, meta, cells, onOpen, openLabel,
}: {
  tab: TabKey;
  title: ReactNode;
  meta: ReactNode;
  /** One per COLUMNS[tab].heads entry; undefined renders a dash. */
  cells: (ReactNode | undefined)[];
  onOpen?: () => void;
  openLabel?: string;
}) {
  return (
    <div className={`flex flex-col gap-2 ${gridFor(tab)} py-3 px-3 rounded-lg ring-1 ring-gray-100 hover:ring-brand-blue/20 hover:bg-brand-blue/[0.02] transition-all`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 tf-row-name">{title}</div>
        <div className="mt-0.5 tf-meta flex flex-wrap gap-x-3 gap-y-0.5">{meta}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:contents">
        {cells.map((cell, i) => (
          <div key={i} className="lg:flex lg:justify-center lg:text-center">{cell ?? <NoValue />}</div>
        ))}
        <div className="lg:flex lg:justify-center">
          {onOpen && (
            <button
              onClick={onOpen}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:text-brand-blue-2 whitespace-nowrap"
            >
              {openLabel || 'View'} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* Column headings over the rows (desktop only), named per tab. */
function ColumnHeader({ tab }: { tab: TabKey }) {
  return (
    <div className={`hidden ${gridFor(tab)} px-3 pb-1 text-2xs font-semibold uppercase tracking-wide text-gray-500`}>
      <span>Details</span>
      {COLUMNS[tab].heads.map(h => <span key={h} className="text-center">{h}</span>)}
      <span className="text-center">View</span>
    </div>
  );
}

export default function CandidateActivityCard({
  resumeId,
  trail,
  headerAction,
  onTotalChange,
}: {
  resumeId: string;
  trail: TrailCrumb[];
  /** The host's own control at the right end of the card's header. */
  headerAction?: ReactNode;
  /** How many records the card lists (null until loaded) — for a tab title. */
  onTotalChange?: (total: number | null) => void;
}) {
  const router = useRouter();
  /* Every View goes through here: the destination shows THIS page's trail
     (Resume Database › My Resumes › <candidate>) instead of its own module's,
     and its Back returns to this resume. See lib/utils/resumeActivityTrail. */
  const openFromResume = (url: string) => {
    /* The resume crumb points at this page as it is now — its tab and this
       card's tab / page are on the URL — so Back lands right here. */
    const here = `${window.location.pathname}${window.location.search}`;
    rememberResumeActivityTrail(trail.length > 0
      ? [...trail.slice(0, -1), { ...trail[trail.length - 1], href: here }]
      : trail);
    router.push(`${url}${resumeViewFromQuery}`);
  };
  const { isPlanLocked } = usePlanLock();
  const [data, setData] = useState<ResumeActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<TabKey | null>(null);
  /* Each tab keeps its own page; one page size for the card. */
  const [pageByTab, setPageByTab] = useState<Partial<Record<TabKey, number>>>({});
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  /* The card itself as ListPagination's scroll target: it does not scroll,
     so a page change leaves the reader where they are — at the card, the
     page's last section — instead of taking the window back to the top. */
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    // log_view=true: opening this card is the candidate-timeline view audited
    // as CANDIDATE_TIMELINE_VIEWED (other getActivity callers don't log).
    resumeService.getActivity(resumeId, true)
      .then(d => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [resumeId]);

  // Every tab is always shown: a module the user cannot read (permission) or
  // that the plan excludes is greyed out with a hover reason, never hidden.
  const tabs = useMemo(() => (data ? TABS : []), [data]);
  const allowedTabs = useMemo(
    () => (data ? TABS.filter(t => data[t.key].allowed) : []),
    [data]
  );
  const usable = allowedTabs.filter(t => !isPlanLocked(t.plan));

  useEffect(() => {
    if (!data || active) return;
    // The tab, page and page size this card was left on (see writeActivityUrl).
    const params = new URLSearchParams(window.location.search);
    const fromUrl = usable.find(t => t.key === params.get('activity'));
    if (fromUrl) {
      const size = Number(params.get('activity_size'));
      const page = Number(params.get('activity_page'));
      if (Number.isInteger(size) && size > 0 && size <= 100) setPageSize(size);
      if (Number.isInteger(page) && page > 1) setPageByTab({ [fromUrl.key]: page });
      setActive(fromUrl.key);
      return;
    }
    // Open the first tab that has rows, else the first usable one.
    const withRows = usable.find(t => data[t.key].items.length > 0);
    setActive((withRows || usable[0])?.key ?? null);
  }, [data, usable, active]);

  // No module readable: the tabs still show (greyed, with the permission
  // reason on hover) and the body says why there is nothing to list.
  const noModules = !loading && !failed && allowedTabs.length === 0;

  const total = data ? allowedTabs.reduce((n, t) => n + (isPlanLocked(t.plan) ? 0 : data[t.key].items.length), 0) : 0;
  const totalKnown = data && !loading ? total : null;
  useEffect(() => {
    onTotalChange?.(totalKnown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalKnown]);

  const renderRows = () => {
    if (!data || !active) return null;
    const section = data[active];
    if (section.error) {
      return <p className="text-sm text-destructive py-6 text-center">Could not load this section. Please refresh to try again.</p>;
    }
    const items = section.items as any[];
    if (items.length === 0) {
      const empty: Record<TabKey, string> = {
        scores: 'This resume has not been scored against any job yet.',
        talent_matches: 'This candidate has not appeared in any AI Talent Match run yet.',
        assessments: 'This candidate has not been invited to any AI Assessment yet.',
        interviews: 'This candidate has not been invited to any AI Interview yet.',
      };
      return <p className="tf-body-muted py-6 text-center">{empty[active]}</p>;
    }
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(pageByTab[active] ?? 1, totalPages);
    const visible = items.slice((page - 1) * pageSize, page * pageSize);
    const tab = active;

    return (
      <div className="space-y-2">
        <ColumnHeader tab={active} />
        {active === 'scores' && visible.map(s => (
          <Row
            key={s.id}
            tab="scores"
            title={<>
              <span className="truncate">{s.jd_title || 'Untitled job'}</span>
              {s.jd_job_id && <span className="text-xs font-normal text-gray-500">{s.jd_job_id}</span>}
              <JobVersionTag version={s.jd_version} jobId={s.jd_job_id} />
              <VersionTag version={s.resume_version} />
            </>}
            meta={<>
              <span>Scored by {s.scored_by_name}</span>
              <span>{formatIST(s.created_at)}</span>
              {s.run_count > 1 && <span title="Same resume version scored against this job more than once — the latest run is shown">Re-scored {s.run_count - 1}×</span>}
            </>}
            cells={[
              <span key="rating" className={`${SCORE_TEXT} ${verdictColour(s.match_status)}`} title="Overall rating out of 10">
                {formatOverallScoreValue(s.overall_rating_10, s.overall_score)}
              </span>,
              <span key="match" className={`${BADGE} ${matchBadgeClass(s.match_status)}`}>{s.match_status}</span>,
            ]}
            onOpen={() => openFromResume(`/recruitment/resume-scoring?jd_id=${s.jd_id}&score_id=${s.id}`)}
            openLabel="View Score"
          />
        ))}

        {active === 'talent_matches' && visible.map(m => (
          <Row
            key={m.id}
            tab="talent_matches"
            title={<>
              <span className="truncate">{m.jd_title || 'Custom search'}</span>
              {m.jd_job_id && <span className="text-xs font-normal text-gray-500">{m.jd_job_id}</span>}
              <JobVersionTag version={m.jd_version} jobId={m.jd_job_id} />
              <VersionTag version={m.resume_version} />
            </>}
            meta={<>
              <span>Matched by {m.run_by_name}</span>
              <span>{formatIST(m.created_at)}</span>
            </>}
            cells={[
              m.final_score != null ? (
                <span key="rating" className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold ${matchRatingBadgeClass(toMatchRating(m.final_score))}`} title="AI Talent Match rating out of 10">{toMatchRating(m.final_score)}</span>
              ) : undefined,
              // "Scored Status" as AI Talent Match shows it: scored against this job in Resume Scoring.
              m.scored ? (
                <span key="scored" className={`${BADGE} bg-success-subtle text-success ring-success/20`}><CheckCircle className="w-3 h-3" /> Scored</span>
              ) : (
                <span key="scored" className={`${BADGE} bg-slate-100 text-gray-600 ring-gray-200`}><XCircle className="w-3 h-3" /> Not Scored</span>
              ),
            ]}
            onOpen={m.jd_id ? () => openFromResume(`/recruitment/ai-talent-match?jdId=${m.jd_id}&view=results`) : undefined}
            openLabel="View Match"
          />
        ))}

        {active === 'assessments' && visible.map((a: ResumeActivityAssessment) => {
          const canOpen = a.status === 'completed' && !!a.attempt_id && !!a.assessment_id;
          const cid = a.candidate_display_id ? `&cid=${encodeURIComponent(a.candidate_display_id)}` : '';
          return (
            <Row
              key={a.id}
              tab="assessments"
              title={<>
                <span className="truncate">{a.assessment_title || 'Assessment'}</span>
                {a.assessment_deleted && <span className="text-2xs text-destructive">(assessment deleted)</span>}
                {a.jd_job_id && <span className="text-xs font-normal text-gray-500" title="Job ID">{a.jd_job_id}</span>}
                <JobVersionTag version={a.jd_version} jobId={a.jd_job_id} />
                {a.linked_by === 'email' ? <ViaEmailTag /> : <VersionTag version={a.resume_version} />}
                <AttemptTag reshareCount={a.reshare_count} attemptNumber={a.attempt_number} />
              </>}
              meta={<>
                {a.invited_by_name && <span>Invited by {a.invited_by_name}</span>}
                <span>Invited {formatIST(a.invited_at)}</span>
                {a.completed_at && <span>Completed {formatIST(a.completed_at)}</span>}
              </>}
              cells={[
                sectionPct(a.technical_score, passColour(a.passed)),
                sectionPct(a.coding_score, passColour(a.passed)),
                a.passed != null ? <PassFail key="result" passed={a.passed} /> : undefined,
                <AssessmentStatusBadge key="status" status={a.status} />,
              ]}
              onOpen={canOpen ? () => openFromResume(`/recruitment/assessments/${a.assessment_id}/results/details?candidate_id=${a.attempt_id}${cid}`) : undefined}
              openLabel="View Result"
            />
          );
        })}

        {active === 'interviews' && visible.map(i => {
          const score = displayInviteScore(i);
          const result = inviteResult(i, score);
          const canOpen = i.status === 'completed' || i.status === 'terminated';
          return (
            <Row
              key={i.id}
              tab="interviews"
              title={<>
                <span className="truncate">{i.title || 'AI Interview'}</span>
                {i.jd_job_id && <span className="text-xs font-normal text-gray-500" title="Job ID">{i.jd_job_id}</span>}
                <JobVersionTag version={i.jd_version} jobId={i.jd_job_id} />
                {i.linked_by === 'email' ? <ViaEmailTag /> : <VersionTag version={i.resume_version} />}
              </>}
              meta={<>
                {i.invited_by_name && <span>Invited by {i.invited_by_name}</span>}
                <span>Invited {formatIST(i.invited_at)}</span>
                {i.completed_at && <span>Completed {formatIST(i.completed_at)}</span>}
              </>}
              cells={[
                score != null ? (
                  <span key="score" className={`${SCORE_TEXT} ${passColour(result ? result === 'Pass' : null)}`} title="Must-Have Skills score">{score}%</span>
                ) : undefined,
                result ? <PassFail key="result" passed={result === 'Pass'} /> : undefined,
                <AIInviteStatusBadge key="status" inv={i} />,
              ]}
              onOpen={canOpen ? () => openFromResume(`/recruitment/ai-interviews/${i.config_id}/results/details?session_id=${i.id}`) : undefined}
              openLabel="View Result"
            />
          );
        })}

        {/* The lists' ListPagination (Show … per page · Showing … · Go to ·
            ‹ n / N ›); it hides itself while a tab fits on one 5-row page. */}
        <ListPagination
          currentPage={page}
          itemsPerPage={pageSize}
          totalItems={items.length}
          itemLabel={ITEM_LABEL[tab]}
          scrollContainerRef={cardRef}
          onPageChange={(next) => {
            setPageByTab((prev) => ({ ...prev, [tab]: next }));
            writeActivityUrl(tab, next);
          }}
          onItemsPerPageChange={(size) => {
            setPageSize(size);
            setPageByTab({});
            writeActivityUrl(tab, 1, size);
          }}
        />
      </div>
    );
  };

  return (
    <div ref={cardRef} className="tf-card-soft p-4 sm:p-6">
      <div className="flex items-center gap-2 gap-y-1 mb-4 flex-wrap">
        <div className="w-9 h-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center shrink-0">
          <Activity className="w-4 h-4 text-brand-blue" />
        </div>
        <h3 className="tf-section-title tracking-tight whitespace-nowrap">Candidate Activity</h3>
        {!loading && data && (
          <span className="tf-badge bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/20 shrink-0">
            {total} record{total !== 1 ? 's' : ''}
          </span>
        )}
        <div className="ml-auto flex items-center gap-3">
          {data && data.version_count > 1 && (
            <span className="tf-meta">Across all {data.version_count} resume versions</span>
          )}
          {headerAction}
        </div>
      </div>

      {loading ? (
        /* Shape of the loaded card: the tab strip, then activity rows. */
        <div role="status" aria-label="Loading activity">
          <div className="flex gap-3 border-b border-gray-100 mb-4 pb-2.5">
            {['w-24', 'w-32', 'w-28', 'w-28'].map((w, i) => (
              <Skeleton key={i} className={`h-5 ${w} shrink-0 motion-reduce:animate-none`} />
            ))}
          </div>
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="py-3 px-3 rounded-lg ring-1 ring-gray-100 space-y-2">
                <Skeleton className="h-4 w-56 max-w-full motion-reduce:animate-none" />
                <Skeleton className="h-3 w-72 max-w-full motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        </div>
      ) : failed || !data ? (
        <p className="text-sm text-destructive py-6 text-center">Could not load candidate activity. Please refresh to try again.</p>
      ) : (
        <>
          {/* scrollbar-light: the slim 6px bar (the candidate scoring page's
              tab strip) instead of the app's 12px one under these tabs. */}
          <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden scrollbar-auto-hide scrollbar-light border-b border-gray-100 mb-4 -mx-1 px-1">
            {tabs.map(({ key, label, Icon, plan }) => {
              const planLocked = isPlanLocked(plan);
              const permissionLocked = !planLocked && !data[key].allowed;
              const locked = planLocked || permissionLocked;
              const selected = active === key;
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={selected}
                  disabled={planLocked}
                  aria-disabled={permissionLocked || undefined}
                  title={planLocked ? PLAN_LOCKED_MESSAGE : permissionLocked ? `You do not have permission to view ${label}` : undefined}
                  onClick={() => {
                    if (locked) return;
                    setActive(key);
                    writeActivityUrl(key, pageByTab[key] ?? 1, pageSize);
                  }}
                  className={`tf-tab-line -mb-px ${
                    locked
                      ? 'tf-tab-line-disabled'
                      : selected
                        ? 'tf-tab-line-active'
                        : ''
                  }`}
                >
                  {locked ? <Lock className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                  {label}
                  {!locked && (
                    <span className={`px-1.5 rounded-full text-2xs ${selected ? 'bg-brand-blue/10' : 'bg-slate-100 text-gray-500'}`}>
                      {data[key].items.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {active ? renderRows() : noModules ? (
            <p className="tf-body-muted py-6 text-center">You do not have access to this candidate&apos;s activity.</p>
          ) : usable.length === 0 ? (
            <p className="tf-body-muted py-6 text-center">{PLAN_LOCKED_MESSAGE}</p>
          ) : null}
        </>
      )}
    </div>
  );
}
