'use client';

import { BarChart3, UsersRound, TrendingUp, TrendingDown, Briefcase, Download, Activity, ClipboardCheck, Video, Sparkles, Zap, Upload, Info } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { Button } from '@/components/ui/button';
import FilterSelect from '@/components/ui/filter-select';
import ExportFormatModal from '@/components/ExportFormatModal';
import { Tooltip } from '@/components/ui/tooltip';
import { useAuth } from '@/components/providers/AuthProvider';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { reportsService, type PerformanceRange, type PerformanceReport } from '@/lib/services/reportsService';
import { showErrorToast } from '@/lib/utils/errorToast';
import { Skeleton } from '@/components/ui/skeleton';
import { exportRows, type ExportFileFormat } from '@/lib/utils/exportUtils';
import { tabPill } from '@/components/ui/filter-pills';
import TeamPerformance from '@/components/reports/TeamPerformance';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { activityLogsHref } from '@/lib/utils/activityLogLinks';
import PageHelp from '@/components/help/PageHelp';
import { IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { PAGE_HELP } from '@/lib/help/recruitmentGuides';

const RANGES: PerformanceRange[] = ['7days', '30days', '90days', '1year'];
const RANGE_LABEL: Record<PerformanceRange, string> = {
  '7days': 'Last 7 days',
  '30days': 'Last 30 days',
  '90days': 'Last 90 days',
  '1year': 'Last year',
};

/* One colour per module, from the brand palette only (CLAUDE.md §6):
   jobs → blue, scoring / AI interview → cyan, assessment → orange. Green and
   red are kept for "better / worse" trend chips. */
const TONE = {
  blue: { tile: 'bg-brand-blue/10 text-brand-blue dark:bg-brand-cyan/15 dark:text-brand-cyan', bar: 'bg-brand-blue dark:bg-brand-cyan' },
  cyan: { tile: 'bg-brand-cyan/10 text-brand-cyan', bar: 'bg-brand-cyan' },
  orange: { tile: 'bg-brand-orange/10 text-brand-orange-deep dark:text-brand-orange', bar: 'bg-brand-orange' },
} as const;
type Tone = keyof typeof TONE;

const ACTIVITY_STYLE: Record<string, { icon: typeof Activity; tone: Tone }> = {
  jd: { icon: Briefcase, tone: 'blue' },
  resume: { icon: Upload, tone: 'blue' },
  scoring: { icon: Sparkles, tone: 'cyan' },
  assessment: { icon: ClipboardCheck, tone: 'orange' },
  interview: { icon: Video, tone: 'cyan' },
  other: { icon: Activity, tone: 'blue' },
};

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v}%`);

/* Type scale for this page — every text role uses a shared class:
     page title     tf-page-title        (18–20px, semibold)
     page desc      tf-page-desc         (14px, muted)
     card title     tf-subsection-title  (14px, semibold)
     KPI label      tf-eyebrow           (12px, uppercase, muted)
     KPI value      text-2xl semibold    (24px)
     row text       tf-body              (14px)
     meta / helper  tf-meta              (12px, muted)
   Explanations live in an ⓘ tooltip, not as extra lines on the page. */

/** Up / down chip vs the previous period. `lowerIsBetter` flips the colour (response time). Hidden when there is no earlier period, or nothing changed. */
function Trend({ value, lowerIsBetter = false }: { value: number | null | undefined; lowerIsBetter?: boolean }) {
  if (!value) return null;
  const good = lowerIsBetter ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`tf-stat-chip shrink-0 ${good ? 'tf-stat-chip-success' : 'tf-stat-chip-danger'}`}>
      <Icon aria-hidden />
      <span className="sr-only">{value >= 0 ? 'Up' : 'Down'} </span>
      {Math.abs(value)}%
    </span>
  );
}

/** ⓘ next to a title: the explanation on hover / keyboard focus. */
function InfoHint({ text, topic }: { text: string; topic: string }) {
  return (
    <Tooltip content={<span className="block max-w-64">{text}</span>}>
      <button
        type="button"
        aria-label={`About ${topic}: ${text}`}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 motion-reduce:transition-none"
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
    </Tooltip>
  );
}

function Kpi({ label, value, sub, trend }: { label: string; value: ReactNode; sub?: ReactNode; trend?: ReactNode }) {
  return (
    <div className="tf-card-soft flex min-w-0 flex-col p-4">
      <span className="tf-eyebrow truncate" title={label}>{label}</span>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-2xl font-semibold leading-none tabular-nums text-gray-900">{value}</span>
        {trend}
      </div>
      {sub && <p className="tf-meta mt-2 truncate">{sub}</p>}
    </div>
  );
}

/** A card: title (+ ⓘ) on the left, one key figure or a link on the right. */
function Section({ title, info, aside, children, className = '' }: {
  title: string; info?: string; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`tf-card-soft flex min-w-0 flex-col p-4 ${className}`}>
      <header className="mb-4 flex min-h-6 items-center justify-between gap-3">
        <h2 className="tf-subsection-title flex min-w-0 items-center gap-1">
          <span className="truncate">{title}</span>
          {info && <InfoHint text={info} topic={title} />}
        </h2>
        {aside}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

/** The one figure a card leads with, in its header. */
function Aside({ children }: { children: ReactNode }) {
  return <span className="tf-meta shrink-0 whitespace-nowrap">{children}</span>;
}
const Strong = ({ children }: { children: ReactNode }) => <span className="font-semibold tabular-nums text-gray-900">{children}</span>;

/** A labelled thin bar: label on the left, value on the right. */
function BarRow({ label, value, width, tone }: { label: string; value: ReactNode; width: number; tone: Tone }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="tf-body min-w-0 truncate" title={label}>{label}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full ${TONE[tone].bar}`} style={{ width: `${Math.min(100, Math.max(0, width))}%` }} />
      </div>
    </div>
  );
}

/** Nothing scored, sent, added or answered in the range. Jobs and Recent Activity
 *  don't count: a brand-new account already has its own logins there. */
const hasNoHiringActivity = (r: PerformanceReport) =>
  !r.timeline.total && !r.stats.candidates_scored && !r.stats.invites_sent && !r.stats.completed && !r.response_total
  && r.top_jobs.length === 0 && r.assessment_performance.length === 0
  && r.sources.every((x) => !x.count) && r.funnel.every((x) => !x.count) && r.stages.every((x) => !x.days);

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="tf-meta py-8 text-center">{children}</p>;
}

/** Mirrors the report below the header: KPI row, chart + funnel, jobs table,
 *  the 2×2 cards and recent activity. Also used by the route's loading.tsx. */
export function PerformanceReportSkeleton() {
  const card = (body: ReactNode, className = '') => <div className={`tf-card-soft p-4 ${className}`}>{body}</div>;
  const title = <Skeleton className="mb-5 h-4 w-40" />;
  const bars = (n: number) => (
    <div className="space-y-4">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="flex justify-between"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3.5 w-8" /></div>
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading your performance report">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="tf-card-soft space-y-3 p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-3 w-24 max-w-full" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        {card(<>{title}<div className="flex h-44 items-end gap-1.5">
          {[40, 65, 30, 80, 55, 70, 45, 90, 35, 60, 50, 75].map((h, i) => (
            <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />
          ))}
        </div></>, 'lg:col-span-3')}
        {card(<>{title}{bars(5)}</>, 'lg:col-span-2')}
      </div>
      {card(<>{title}<div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}
      </div></>)}
      <div className="grid gap-4 md:grid-cols-2">
        {[4, 3, 4, 4].map((n, i) => <div key={i}>{card(<>{title}{bars(n)}</>)}</div>)}
      </div>
      {card(<>{title}<div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-7 w-7 shrink-0" />
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div></>)}
    </div>
  );
}

export default function Analytics() {
  const { user, isTenantAdmin, hasPermissionCode } = useAuth();
  const router = useRouter();
  /* Top Jobs rows open that job (older backends send no id: row stays plain). */
  const openJob = (id?: string) => { if (id) router.push(`/recruitment/job-details?id=${encodeURIComponent(id)}`); };
  const canExportAnalytics = isTenantAdmin || hasPermissionCode('analytics:export');
  const [timeRange, setTimeRange] = useState<PerformanceRange>('30days');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  /* Not even the longest range has anything: the range dropdown has nothing to offer. */
  const [neverActive, setNeverActive] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  /* Which request finished last (ok or failed): loading = it isn't the current one. */
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  /* Team Performance tab: admins see everyone, team leads their members. Whether
     this user may see it is asked of the server (a 403 hides the tab), so the
     team-lead rule lives in one place. */
  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const [teamAllowed, setTeamAllowed] = useState(false);
  const requestKey = `${timeRange}:${reloadKey}`;
  const loading = settledFor !== requestKey;

  // Only the time-range selector changes what's shown, so persist just that plus the scroll position.
  const rootRef = useScrollRestoration<HTMLElement>('reports-performance', true);
  useListStatePersistence(
    'reports-performance',
    { timeRange, tab },
    (s) => {
      if (typeof s.timeRange === 'string' && (RANGES as string[]).includes(s.timeRange)) setTimeRange(s.timeRange as PerformanceRange);
      if (s.tab === 'team' || s.tab === 'mine') setTab(s.tab);
    },
  );

  useEffect(() => {
    let cancelled = false;
    reportsService
      .getTeamPerformance('7days')
      .then(() => { if (!cancelled) setTeamAllowed(true); })
      .catch(() => { if (!cancelled) setTeamAllowed(false); });
    return () => { cancelled = true; };
  }, []);
  const showTeam = teamAllowed && tab === 'team';

  useEffect(() => {
    let cancelled = false;
    reportsService
      .getPerformance(timeRange)
      .then(async (data) => {
        const empty = hasNoHiringActivity(data);
        // Asked only for an empty range, before the skeleton goes, so the message doesn't change on screen.
        const never = empty && (timeRange === '1year'
          || await reportsService.getPerformance('1year').then(hasNoHiringActivity).catch(() => false));
        if (cancelled) return;
        setNeverActive(never);
        setReport(data);
      })
      .catch((err) => {
        if (cancelled) return;
        showErrorToast(err, "Couldn't load your performance report", { id: 'performance-report', retry: () => setReloadKey((k) => k + 1) });
      })
      .finally(() => {
        if (!cancelled) setSettledFor(`${timeRange}:${reloadKey}`);
      });
    return () => {
      cancelled = true;
    };
  }, [timeRange, reloadKey]);

  const stats = report?.stats;
  const trends = report?.trends;
  const timeline = report?.timeline.points ?? [];
  const timelineMax = Math.max(1, ...timeline.map((p) => p.value));
  const topJobs = report?.top_jobs ?? [];
  const funnel = report?.funnel ?? [];
  const stages = report?.stages ?? [];
  const stageMax = Math.max(0.1, ...stages.map((x) => x.days ?? 0));
  const sources = report?.sources ?? [];
  const bands = report?.response_bands ?? [];
  const assessmentPerf = report?.assessment_performance ?? [];
  const activity = report?.recent_activity ?? [];
  const noActivity = !!report && hasNoHiringActivity(report);
  const funnelEmpty = funnel.every((f) => !f.count);
  // No reply yet is "—", not an instant "0h".
  const myAvg = report?.response_total ? stats?.avg_response_hours ?? null : null;
  const teamAvg = stats?.team_avg_response_hours ?? null;
  const slowestStage = [...stages].filter((x) => x.days != null).sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];
  const within6h = (bands[0]?.percentage ?? 0) + (bands[1]?.percentage ?? 0);

  const statusChip = (status: string) => `tf-badge shrink-0 ${status === 'Active' ? 'bg-success-subtle text-success-strong' : 'bg-gray-100 text-gray-700'}`;

  /* One sheet: every section of the report as Section / Item / Value / Detail rows. */
  const exportReport = async (format: ExportFileFormat) => {
    if (!report || !stats) return;
    const rows: unknown[][] = [
      ['Summary', 'Active jobs', stats.active_jobs, `${stats.jobs_published_in_period} published in period`],
      ['Summary', 'Candidates scored', stats.candidates_scored, `Avg ${stats.avg_scored_per_job} per job scored`],
      ['Summary', 'Assessments sent', stats.assessments_sent, ''],
      ['Summary', 'AI interviews sent', stats.ai_interviews_sent, ''],
      ['Summary', 'Invites sent', stats.invites_sent, ''],
      ['Summary', 'Completed by candidates', stats.completed, ''],
      ['Summary', 'Avg candidate response (hours)', myAvg ?? '', teamAvg !== null ? `Team avg ${teamAvg}h` : ''],
      ...timeline.map((p) => ['Candidates scored over time', p.label, p.value, '']),
      ...funnel.map((f) => ['Hiring funnel', f.stage, f.count, `${f.percentage}%${f.conversion !== null ? ` · ${f.conversion}% conversion` : ''}`]),
      ...topJobs.map((j) => ['Top jobs', j.title, j.completed, `${j.scored} scored · ${j.assessments} assessments · ${j.interviews} AI interviews · ${pct(j.completion_rate)} completion · ${j.status}`]),
      ...bands.map((b) => ['Candidate response time', `${b.timeframe} (${b.label})`, b.count, `${b.percentage}%`]),
      ...assessmentPerf.map((a) => ['Assessment performance', a.type, a.passed, `${a.sent} sent · ${a.completed} completed · ${a.rate}% pass rate`]),
      ...sources.map((s) => ['Resume sources', s.source, s.count, `${s.percentage}% · ${s.scored_rate}% scored`]),
      ...stages.map((s) => ['Time between stages', s.stage, s.days ?? '', 'days']),
    ];
    await exportRows(format, ['Section', 'Item', 'Value', 'Detail'], rows, `performance-report-${timeRange}`, { sheetName: 'Performance' });
    toast.success(`Performance report (${RANGE_LABEL[timeRange]}) downloaded`);
  };

  const viewAll = (href: string, label: string) => (
    <Link href={href} className="shrink-0 text-xs font-medium text-brand-blue hover:underline dark:text-brand-cyan">{label}</Link>
  );

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
      <PageBreadcrumb className="mb-4" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Reports' }]} />
      <PageHelp id="reports" title={PAGE_HELP.reports.title} tips={PAGE_HELP.reports.tips} guideHref="/help?article=performance-reports" className="mb-4" />

      {/* Header: title + one-line description left, range + Export top-right. */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE.blue.tile}`} aria-hidden>
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="tf-page-title">Performance Reports</h1>
            <p className="tf-page-desc">{showTeam ? 'How each recruiter is performing' : 'How your hiring is performing'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(showTeam || !neverActive) && <FilterSelect
            value={timeRange}
            onChange={(v) => setTimeRange(v as PerformanceRange)}
            ariaLabel="Time range"
            options={RANGES.map((r) => ({ value: r, label: RANGE_LABEL[r] }))}
            className="min-w-0 flex-1 rounded-lg border-gray-300 py-2 pl-3 pr-3 sm:w-auto sm:flex-initial"
          />}
          {!showTeam && !noActivity && <Button
            variant="primary"
            size="sm"
            icon={<Download className="h-4 w-4" />}
            onClick={() => { if (canExportAnalytics && report) setExportOpen(true); }}
            aria-disabled={!canExportAnalytics || !report}
            title={!canExportAnalytics ? 'You do not have permission to export analytics reports' : undefined}
            className={!canExportAnalytics || !report ? 'cursor-not-allowed opacity-50' : ''}
          >
            Export
          </Button>}
        </div>
      </div>

      {teamAllowed && (
        <nav role="tablist" aria-label="Report views" className="tf-card-soft mb-5 flex flex-wrap items-center gap-2 p-1.5">
          {([
            { id: 'mine', label: 'My Performance', icon: BarChart3 },
            { id: 'team', label: 'Team Performance', icon: UsersRound },
          ] as const).map(({ id, label, icon: TabIcon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`${tabPill(tab === id)} whitespace-nowrap`}
            >
              <TabIcon className="h-4 w-4 flex-shrink-0" />
              {label}
            </button>
          ))}
        </nav>
      )}

      {showTeam && <TeamPerformance range={timeRange} rangeLabel={RANGE_LABEL[timeRange]} canExport={canExportAnalytics} />}

      {/* Skeleton on first load AND on every range change / retry. */}
      {!showTeam && loading && <PerformanceReportSkeleton />}

      {!showTeam && !loading && !report && (
        <div className="tf-card-soft p-8 text-center">
          <p className="tf-body mb-4">We couldn&apos;t load your performance report.</p>
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      )}

      {!showTeam && !loading && report && stats && (
      <div className="space-y-4">
        {/* KPIs: label, number + change vs the previous period, one short fact. */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Active Jobs" value={stats.active_jobs}
            trend={<Trend value={trends?.jobs_published} />} sub={`${stats.jobs_published_in_period} published`} />
          <Kpi label="Scored" value={stats.candidates_scored}
            trend={<Trend value={trends?.candidates_scored} />} sub={`${stats.avg_scored_per_job} per job scored`} />
          <Kpi label="Assessments" value={stats.assessments_sent}
            sub={`${pct(report.assessment_completion_rate)} completed`} />
          <Kpi label="AI Interviews" value={stats.ai_interviews_sent}
            trend={<Trend value={trends?.invites_sent} />} sub={`${stats.invites_sent} invites total`} />
          <Kpi label="Completed" value={stats.completed}
            trend={<Trend value={trends?.completed} />} sub={`${pct(report.assessment_pass_rate)} pass rate`} />
          <Kpi label="Avg Response" value={myAvg === null ? '—' : `${myAvg}h`}
            trend={myAvg === null ? undefined : <Trend value={trends?.response_time} lowerIsBetter />}
            sub={teamAvg !== null ? `Team ${teamAvg}h` : undefined} />
        </div>

        {noActivity ? (
          <IllustratedEmptyState
            illustration={<IconTileIllustration icon={BarChart3} />}
            title={neverActive ? 'No reports yet' : 'No activity in this period'}
            description={neverActive
              ? 'Your hiring numbers will appear here once you score resumes or send assessments and AI interviews.'
              : 'Choose a longer period to see your earlier numbers.'}
          />
        ) : (
        <>
        <div className="grid gap-4 lg:grid-cols-5">
          <Section className="lg:col-span-3" title="Candidates Scored" info="Resumes you scored against your jobs in this period."
            aside={report.timeline.total > 0 ? <Aside><Strong>{report.timeline.total}</Strong> total</Aside> : undefined}>
            {report.timeline.total === 0 ? (
              <EmptyNote>No candidates scored in this period.</EmptyNote>
            ) : (
              <div
                className="flex h-44 items-end gap-1 sm:gap-1.5"
                role="img"
                aria-label={`Candidates scored: ${timeline.map((p) => `${p.label} ${p.value}`).join(', ')}`}
              >
                {timeline.map((p, idx) => (
                  <div key={idx} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
                    <div className="relative flex w-full min-h-0 flex-1 items-end justify-center">
                      <div
                        className={`group relative w-full max-w-8 rounded-t ${TONE.blue.bar} transition-opacity hover:opacity-80 motion-reduce:transition-none`}
                        style={{ height: `${Math.max((p.value / timelineMax) * 100, p.value ? 3 : 0)}%` }}
                        title={`${p.label}: ${p.value} scored`}
                      >
                        <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-1.5 py-0.5 text-2xs text-white opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none" aria-hidden>
                          {p.value}
                        </span>
                      </div>
                    </div>
                    {/* Narrow screens: every other label. */}
                    <span className={`text-2xs whitespace-nowrap text-gray-500 ${idx % 2 === 1 ? 'invisible sm:visible' : ''}`} aria-hidden>{p.label}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section className="lg:col-span-2" title="Hiring Funnel" info="Candidates at each stage of your pipeline. The bar is the share of the first stage."
            aside={funnelEmpty ? undefined : <Aside>Pass rate <Strong>{pct(report.assessment_pass_rate)}</Strong></Aside>}>
            {funnelEmpty ? (
              <EmptyNote>No candidates in your pipeline yet.</EmptyNote>
            ) : (
              <div className="space-y-4">
                {funnel.map((stage) => (
                  <BarRow key={stage.stage} label={stage.stage} tone="blue" width={stage.percentage} value={stage.count} />
                ))}
              </div>
            )}
          </Section>
        </div>

        <Section title="Top Jobs" info="Your jobs ranked by candidate completions. ⚡ = 60% or more of invited candidates completed."
          aside={topJobs.length > 0 || stats.active_jobs > 0 ? viewAll('/recruitment/job-openings', 'View all jobs') : undefined}>
          {topJobs.length === 0 ? (
            <EmptyNote>No activity on your jobs in this period.</EmptyNote>
          ) : (
            <>
              <div className={`tf-table-shell overflow-x-auto ${DESKTOP_TABLE_ONLY}`}>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="tf-th pb-2 text-left">Job</th>
                      <th className="tf-th pb-2 text-right">Scored</th>
                      <th className="tf-th pb-2 text-right">Assessments</th>
                      <th className="tf-th pb-2 text-right">AI Interviews</th>
                      <th className="tf-th pb-2 text-right">Completed</th>
                      <th className="tf-th w-44 pb-2 pl-6 text-left">Completion</th>
                      <th className="tf-th pb-2 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {topJobs.map((job, idx) => (
                      <tr
                        key={job.id ?? idx}
                        className={job.id ? 'cursor-pointer hover:bg-gray-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue/40' : 'hover:bg-gray-50'}
                        {...(job.id ? { ...clickableRowProps, onClick: () => openJob(job.id), 'aria-label': `Open job ${job.title}` } : {})}
                      >
                        <td className="max-w-xs py-2.5 pr-3"><span className={`tf-cell-name block truncate ${job.id ? 'text-brand-blue' : ''}`} title={job.title}>{job.title}</span></td>
                        <td className="tf-td py-2.5 text-right tabular-nums">{job.scored}</td>
                        <td className="tf-td py-2.5 text-right tabular-nums">{job.assessments}</td>
                        <td className="tf-td py-2.5 text-right tabular-nums">{job.interviews}</td>
                        <td className="tf-cell-name py-2.5 text-right tabular-nums">{job.completed}</td>
                        <td className="py-2.5 pl-6">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                              <div className={`animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full ${TONE.cyan.bar}`} style={{ width: `${job.completion_rate ?? 0}%` }} />
                            </div>
                            <span className="w-10 text-right text-xs font-medium tabular-nums text-gray-700">{pct(job.completion_rate)}</span>
                            {job.completion_rate !== null && job.completion_rate >= 60
                              ? <Zap className="h-3.5 w-3.5 shrink-0 text-success" aria-label="High performer" />
                              : <span className="w-3.5 shrink-0" aria-hidden />}
                          </div>
                        </td>
                        <td className="py-2.5"><span className={statusChip(job.status)}>{job.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <MobileRecordList>
                {topJobs.map((job, idx) => (
                  <MobileRecordCard
                    key={job.id ?? idx}
                    title={job.title}
                    onClick={job.id ? () => openJob(job.id) : undefined}
                    badges={<span className={statusChip(job.status)}>{job.status}</span>}
                    meta={[{ icon: <Briefcase className="h-3.5 w-3.5" aria-hidden />, label: `${pct(job.completion_rate)} completion` }]}
                    fields={[
                      { label: 'Scored', value: job.scored },
                      { label: 'Assessments', value: job.assessments },
                      { label: 'AI Interviews', value: job.interviews },
                      { label: 'Completed', value: job.completed },
                    ]}
                  />
                ))}
              </MobileRecordList>
            </>
          )}
        </Section>

        <div className="grid gap-4 md:grid-cols-2">
          <Section title="Response Time" info="How soon candidates started after your assessment or AI interview invite."
            aside={report.response_total > 0 ? <Aside><Strong>{within6h}%</Strong> within 6h</Aside> : undefined}>
            {report.response_total === 0 ? (
              <EmptyNote>No candidates have started yet.</EmptyNote>
            ) : (
              <div className="space-y-4">
                {bands.map((b) => (
                  <BarRow key={b.timeframe} label={b.timeframe} tone="cyan" width={b.percentage} value={b.count} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Assessment Pass Rate" info="Pass rate by assessment type. Hover a row for sent / completed / passed."
            aside={assessmentPerf.length > 0 ? <Aside><Strong>{pct(report.assessment_completion_rate)}</Strong> completed</Aside> : undefined}>
            {assessmentPerf.length === 0 ? (
              <EmptyNote>No assessments sent in this period.</EmptyNote>
            ) : (
              <div className="space-y-4">
                {assessmentPerf.map((a, idx) => (
                  <div key={idx} title={`${a.sent} sent · ${a.completed} completed · ${a.passed} passed`}>
                    <BarRow label={a.type} tone="orange" width={a.rate} value={`${a.rate}%`} />
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Resume Sources" info="How the resumes you added reached your pipeline."
            aside={sources[0] ? <Aside>Top <Strong>{sources[0].source}</Strong></Aside> : undefined}>
            {sources.length === 0 ? (
              <EmptyNote>No resumes added in this period.</EmptyNote>
            ) : (
              <div className="space-y-4">
                {sources.map((s) => (
                  <BarRow key={s.source} label={s.source} tone="blue" width={s.percentage} value={s.count} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Time Between Stages" info="Average days candidates spend at each step of your pipeline."
            aside={slowestStage ? <Aside>Slowest <Strong>{slowestStage.stage}</Strong></Aside> : undefined}>
            {stages.every((x) => x.days === null) ? (
              <EmptyNote>Not enough activity to measure yet.</EmptyNote>
            ) : (
              <div className="space-y-4">
                {stages.map((s) => (
                  <BarRow key={s.stage} label={s.stage} tone="cyan" width={((s.days ?? 0) / stageMax) * 100}
                    value={s.days === null ? '—' : `${s.days}d`} />
                ))}
              </div>
            )}
          </Section>
        </div>

        </>
        )}

        {/* Under the page's empty state, an empty activity box would only repeat it. */}
        {!(noActivity && activity.length === 0) && (
        <Section title="Recent Activity" aside={activity.length > 0 && isTenantAdmin && user?.id ? viewAll(activityLogsHref({ user: user.id, userName: user.name }), 'View all') : undefined}>
          {activity.length === 0 ? (
            <EmptyNote>No recent activity yet.</EmptyNote>
          ) : (
            <ul className="grid gap-x-8 lg:grid-cols-2">
              {activity.map((a) => {
                const style = ACTIVITY_STYLE[a.kind] ?? ACTIVITY_STYLE.other;
                const Icon = style.icon;
                return (
                  <li key={a.id} className="flex min-w-0 items-center gap-3 border-b border-gray-100 py-2.5">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${TONE[style.tone].tile}`} aria-hidden>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="tf-body min-w-0 flex-1 truncate" title={a.action}>{a.action}</span>
                    <span className="tf-meta shrink-0">{a.time_ago}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        )}
      </div>
      )}
      </div>
      </div>

      <ExportFormatModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`Export Performance Report · ${RANGE_LABEL[timeRange]}`}
        columns={['Section', 'Item', 'Value', 'Detail']}
        onExport={exportReport}
      />
    </main>
  );
}
