'use client';

import { BarChart3, TrendingUp, TrendingDown, Users, Briefcase, Clock, Target, Award, Calendar, Download, CheckCircle, Activity, ThumbsUp, Zap, FileText, ClipboardCheck, Video, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { Button } from '@/components/ui/button';
import FilterSelect from '@/components/ui/filter-select';
import { useAuth } from '@/components/providers/AuthProvider';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { reportsService, type PerformanceRange, type PerformanceReport } from '@/lib/services/reportsService';
import { showErrorToast } from '@/lib/utils/errorToast';

const RANGES: PerformanceRange[] = ['7days', '30days', '90days', '1year'];

const ACTIVITY_STYLE: Record<string, { icon: typeof Activity; color: string; bg: string }> = {
  assessment: { icon: ClipboardCheck, color: 'text-gray-800', bg: 'bg-gray-100' },
  interview: { icon: Video, color: 'text-orange-600', bg: 'bg-orange-100' },
  scoring: { icon: Sparkles, color: 'text-success', bg: 'bg-success-subtle' },
  resume: { icon: FileText, color: 'text-gray-800', bg: 'bg-gray-100' },
  jd: { icon: Briefcase, color: 'text-gray-800', bg: 'bg-gray-100' },
  other: { icon: Activity, color: 'text-gray-800', bg: 'bg-gray-100' },
};

const FUNNEL_COLORS = ['bg-gray-800', 'bg-gray-800', 'bg-gray-800', 'bg-gray-600', 'bg-fuchsia-600', 'bg-orange-600', 'bg-success'];
const RESPONSE_COLORS = ['bg-success', 'bg-gray-800', 'bg-warning', 'bg-destructive'];
const SOURCE_COLORS = ['bg-gray-800', 'bg-orange-600', 'bg-gray-800', 'bg-success', 'bg-gray-600'];
const STAGE_COLORS = ['bg-gray-800', 'bg-gray-800', 'bg-gray-800', 'bg-gray-600', 'bg-fuchsia-600'];

/** Up/down % badge. `lowerIsBetter` flips the colour (response time). Hidden when there is no earlier period to compare. */
function Trend({ value, lowerIsBetter = false }: { value: number | null | undefined; lowerIsBetter?: boolean }) {
  if (value === null || value === undefined) return null;
  const good = lowerIsBetter ? value <= 0 : value >= 0;
  return (
    <div className={`flex items-center gap-1 text-sm ${good ? 'text-success' : 'text-destructive'}`}>
      {value >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
      <span>{Math.abs(value)}%</span>
    </div>
  );
}

function SmallTrend({ value, suffix }: { value: number | null | undefined; suffix: string }) {
  if (value === null || value === undefined) return <div className="tf-meta">{suffix}</div>;
  const good = value >= 0;
  return (
    <div className={`flex items-center gap-1 text-xs ${good ? 'text-success' : 'text-destructive'}`}>
      {good ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      <span>{Math.abs(value)}% {suffix}</span>
    </div>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <div className="tf-body-secondary py-6 text-center">{children}</div>;
}

export default function Analytics() {
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  const canExportAnalytics = isTenantAdmin || hasPermissionCode('analytics:export');
  const [timeRange, setTimeRange] = useState<PerformanceRange>('30days');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [loading, setLoading] = useState(true);

  // Only the time-range selector changes what's shown, so persist just that plus the scroll position.
  const rootRef = useScrollRestoration<HTMLElement>('reports-performance', true);
  useListStatePersistence(
    'reports-performance',
    { timeRange },
    (s) => {
      if (typeof s.timeRange === 'string' && (RANGES as string[]).includes(s.timeRange)) setTimeRange(s.timeRange as PerformanceRange);
    },
  );

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reportsService
      .getPerformance(timeRange)
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .catch((err) => {
        if (cancelled) return;
        showErrorToast(err, "Couldn't load your performance report", { id: 'performance-report', retry: () => setReloadKey((k) => k + 1) });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [timeRange, reloadKey]);

  const stats = report?.stats;
  const trends = report?.trends;
  const vs = report?.comparison ?? '';
  const timeline = report?.timeline.points ?? [];
  const timelineMax = Math.max(1, ...timeline.map((p) => p.value));
  const topJobs = report?.top_jobs ?? [];
  const funnel = report?.funnel ?? [];
  const stages = report?.stages ?? [];
  const sources = report?.sources ?? [];
  const bands = report?.response_bands ?? [];
  const assessmentPerf = report?.assessment_performance ?? [];
  const activity = report?.recent_activity ?? [];
  const myAvg = stats?.avg_response_hours ?? null;
  const teamAvg = stats?.team_avg_response_hours ?? null;
  const bestSource = sources[0];
  const slowestStage = [...stages].filter((x) => x.days != null).sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];

  const highlights: string[] = [];
  if (trends?.candidates_scored != null && trends.candidates_scored > 0) highlights.push(`scored ${trends.candidates_scored}% more candidates`);
  if (trends?.response_time != null && trends.response_time < 0) highlights.push(`candidates started ${Math.abs(trends.response_time)}% sooner after your invites`);
  if (trends?.completed != null && trends.completed > 0) highlights.push(`${trends.completed}% more assessments and interviews were completed`);

  const jobStatusPill = (status: string) =>
    `px-3 py-1 rounded-full text-xs font-medium ${status === 'Active' ? 'bg-success-subtle text-success' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300'}`;

  const rateTone = (rate: number | null) =>
    rate === null ? 'text-gray-500' : rate >= 60 ? 'text-success' : rate >= 30 ? 'text-gray-800 dark:text-slate-100' : 'text-orange-600';

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
      <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Reports' }, { label: 'Performance Reports' }]} />
      <div className="mb-8">
        {/* flex-col below sm: at 390px the icon+title block and the
            select+button block used to share one row, leaving "Export
            Report" squeezed down to "Exp" before it hit the viewport edge. */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
              <BarChart3 className="h-5 w-5 text-brand-blue" aria-hidden />
            </div>
            <div>
              <h1 className="tf-page-title">My Recruitment Analytics</h1>
              <p className="tf-body-secondary">Track your personal recruitment performance and insights</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <FilterSelect
              value={timeRange}
              onChange={(v) => setTimeRange(v as PerformanceRange)}
              ariaLabel="Time range"
              options={[
                { value: '7days', label: 'Last 7 days' },
                { value: '30days', label: 'Last 30 days' },
                { value: '90days', label: 'Last 90 days' },
                { value: '1year', label: 'Last year' },
              ]}
              className="w-auto sm:w-auto flex-1 sm:flex-initial min-w-0 pl-4 sm:pl-4 pr-4 sm:pr-4 py-2 sm:py-2 rounded-lg sm:rounded-lg border-gray-300"
            />
            <Button
              variant="primary"
              icon={<Download className="w-4 h-4" />}
              onClick={() => {
                if (!canExportAnalytics) return;
              }}
              aria-disabled={!canExportAnalytics}
              title={!canExportAnalytics ? 'You do not have permission to export analytics reports' : undefined}
              className={`${(!canExportAnalytics ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
            >
              Export Report
            </Button>
          </div>
        </div>
      </div>

      {loading && !report && (
        <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading your performance report">
          <div className="tf-grid-3">
            {[0, 1, 2].map((i) => <div key={i} className="tf-card-soft h-40" />)}
          </div>
          <div className="tf-grid-3">
            {[0, 1, 2].map((i) => <div key={i} className="tf-card-soft h-28" />)}
          </div>
          <div className="tf-card-soft h-80" />
        </div>
      )}

      {!loading && !report && (
        <div className="tf-card-soft p-8 text-center">
          <p className="tf-body mb-4">We couldn&apos;t load your performance report.</p>
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      )}

      {report && stats && (
      <div className={loading ? 'opacity-60 transition-opacity pointer-events-none' : 'transition-opacity'}>
      {highlights.length > 0 && (
        <div className="mb-6 bg-gradient-to-r from-green-50 to-gray-50 border border-success-line rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-success-subtle rounded-lg flex items-center justify-center">
              <ThumbsUp className="w-5 h-5 text-success" />
            </div>
            <div className="flex-1">
              <div className="tf-row-name mb-1">Great Performance!</div>
              <div className="tf-body">
                Compared to the previous period you{' '}
                {highlights.map((h, i) => (
                  <span key={h}>
                    <span className="font-semibold text-success">{h}</span>
                    {i < highlights.length - 2 ? ', ' : i === highlights.length - 2 ? ' and ' : ''}
                  </span>
                ))}
                .
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="tf-grid-3 mb-8">
        <div className="tf-card-soft p-6 hover:shadow-xl transition-all">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-gray-100 dark:bg-slate-800 rounded-lg flex items-center justify-center">
              <Briefcase className="w-6 h-6 text-gray-800 dark:text-slate-100" />
            </div>
            <Trend value={trends?.jobs_published} />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-slate-50 mb-1">{stats.active_jobs}</div>
          <div className="tf-body-secondary mb-3">My Active Jobs</div>
          <div className="tf-meta">{stats.jobs_published_in_period} published {vs ? `(trend ${vs})` : 'in this period'}</div>
        </div>

        <div className="tf-card-soft p-6 hover:shadow-xl transition-all">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-gray-100 dark:bg-slate-800 rounded-lg flex items-center justify-center">
              <Users className="w-6 h-6 text-gray-800 dark:text-slate-100" />
            </div>
            <Trend value={trends?.candidates_scored} />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-slate-50 mb-1">{stats.candidates_scored}</div>
          <div className="tf-body-secondary mb-3">Candidates Scored</div>
          <div className="tf-meta">Avg {stats.avg_scored_per_job} per active job</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-success-line p-6 hover:shadow-xl transition-all">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-success-subtle rounded-lg flex items-center justify-center">
              <Clock className="w-6 h-6 text-success" />
            </div>
            <Trend value={trends?.response_time} lowerIsBetter />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-slate-50 mb-1">{myAvg === null ? '—' : `${myAvg}h`}</div>
          <div className="tf-body-secondary mb-3">Avg Candidate Response</div>
          {myAvg !== null && teamAvg !== null ? (
            <div className={`text-xs flex items-center gap-1 ${myAvg <= teamAvg ? 'text-success' : 'text-orange-600'}`}>
              <CheckCircle className="w-3 h-3" />
              {myAvg <= teamAvg ? 'Faster' : 'Slower'} than team avg ({teamAvg}h)
            </div>
          ) : (
            <div className="tf-meta">Invite sent to candidate start</div>
          )}
        </div>
      </div>

      <div className="tf-grid-3 mb-8">
        <div className="tf-card-soft p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-gray-100 dark:bg-slate-800 rounded-lg flex items-center justify-center">
              <Calendar className="w-5 h-5 text-gray-800 dark:text-slate-100" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900 dark:text-slate-50">{stats.invites_sent}</div>
              <div className="tf-body-secondary">Invites Sent</div>
            </div>
          </div>
          <SmallTrend value={trends?.invites_sent} suffix={vs} />
        </div>

        <div className="tf-card-soft p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
              <Target className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900 dark:text-slate-50">{stats.assessments_sent}</div>
              <div className="tf-body-secondary">Assessments Sent</div>
            </div>
          </div>
          <div className="tf-meta">{stats.ai_interviews_sent} AI interviews sent</div>
        </div>

        <div className="tf-card-soft p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-success-subtle rounded-lg flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-success" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900 dark:text-slate-50">{stats.completed}</div>
              <div className="tf-body-secondary">Completed by Candidates</div>
            </div>
          </div>
          <SmallTrend value={trends?.completed} suffix={vs} />
        </div>
      </div>

      <div className="tf-grid-2 mb-8">
        {/* A column, so the chart (flex-1 below) takes the height the row gives
            this card beside the taller funnel, instead of leaving blank space. */}
        <div className="tf-card-soft p-6 flex flex-col">
          <div className="mb-6">
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">Candidates Scored Over Time</h3>
            <p className="tf-meta mt-1">Resumes you scored against your jobs</p>
          </div>

          {report.timeline.total === 0 ? (
            <EmptyNote>No candidates scored in this period.</EmptyNote>
          ) : (
            <div className="min-h-64 flex-1 flex items-end justify-between gap-1 sm:gap-2">
              {timeline.map((p, idx) => (
                <div key={idx} className="flex-1 min-w-0 h-full flex flex-col items-center gap-2">
                  <div className="relative w-full flex-1 min-h-0 flex items-end justify-center">
                    <div
                      className="w-full bg-brand-blue rounded-t-lg hover:opacity-80 transition-opacity motion-reduce:transition-none cursor-pointer group relative"
                      style={{ height: `${Math.max((p.value / timelineMax) * 100, p.value ? 2 : 0)}%` }}
                    >
                      <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-gray-700 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {p.value} scored
                      </div>
                    </div>
                  </div>
                  {/* On narrow screens the labels don't all fit — show every other one */}
                  <div className={`tf-meta whitespace-nowrap ${idx % 2 === 1 ? 'invisible sm:visible' : ''}`}>{p.label}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700 flex items-center justify-between text-sm">
            <div className="text-gray-600 dark:text-slate-400">Total: <span className="font-semibold text-gray-900 dark:text-slate-50">{report.timeline.total} scored</span></div>
            <Trend value={trends?.candidates_scored} />
          </div>
        </div>

        <div className="tf-card-soft p-6">
          <div className="mb-6">
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">My Hiring Funnel</h3>
            <p className="tf-meta mt-1">Candidates at each stage of your pipeline</p>
          </div>

          <div className="space-y-4">
            {funnel.map((stage, idx) => (
              <div key={stage.stage}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="tf-body">{stage.stage}</span>
                    {stage.conversion !== null && (
                      <span className="tf-meta bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                        {stage.conversion}% conversion
                      </span>
                    )}
                  </div>
                  <span className="tf-row-name">{stage.count}</span>
                </div>
                <div className="w-full h-8 bg-gray-100 dark:bg-slate-800 rounded-lg overflow-hidden">
                  <div
                    className={`h-full ${FUNNEL_COLORS[idx % FUNNEL_COLORS.length]} flex items-center justify-end pr-3 text-white text-xs font-medium transition-all`}
                    style={{ width: stage.count ? `max(${stage.percentage}%, 2.75rem)` : '0%' }}
                  >
                    {stage.count ? `${stage.percentage}%` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-slate-400">Assessment Pass Rate:</span>
              <span className="text-lg font-bold text-success">{report.assessment_pass_rate === null ? '—' : `${report.assessment_pass_rate}%`}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="tf-card-soft p-6 mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">My Top Performing Jobs</h3>
            <p className="tf-meta mt-1">Jobs posted by you, ranked by candidate completions</p>
          </div>
          <Link href="/recruitment/job-openings" className="text-sm text-gray-800 dark:text-slate-100 hover:text-gray-900">View All My Jobs</Link>
        </div>

        {topJobs.length === 0 ? (
          <EmptyNote>No activity on your jobs in this period.</EmptyNote>
        ) : (
          <>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-slate-700">
                    <th className="text-left tf-th pb-3">Job Title</th>
                    <th className="text-left tf-th pb-3">Scored</th>
                    <th className="text-left tf-th pb-3">Assessments</th>
                    <th className="text-left tf-th pb-3">AI Interviews</th>
                    <th className="text-left tf-th pb-3">Completed</th>
                    <th className="text-left tf-th pb-3">Completion</th>
                    <th className="text-left tf-th pb-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {topJobs.map((job, idx) => (
                    <tr key={idx} className="border-b border-gray-100 dark:border-slate-700/60 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
                      <td className="tf-td tf-body">{job.title}</td>
                      <td className="tf-td tf-body">{job.scored}</td>
                      <td className="tf-td tf-body">{job.assessments}</td>
                      <td className="tf-td tf-body">{job.interviews}</td>
                      <td className="tf-td tf-row-name">{job.completed}</td>
                      <td className="tf-td">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-medium ${rateTone(job.completion_rate)}`}>
                            {job.completion_rate === null ? '—' : `${job.completion_rate}%`}
                          </span>
                          {job.completion_rate !== null && job.completion_rate >= 60 && <Zap className="w-4 h-4 text-success" />}
                        </div>
                      </td>
                      <td className="tf-td">
                        <span className={jobStatusPill(job.status)}>{job.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <MobileRecordList>
              {topJobs.map((job, idx) => (
                <MobileRecordCard
                  key={idx}
                  badges={<span className={jobStatusPill(job.status)}>{job.status}</span>}
                  title={job.title}
                  fields={[
                    {
                      label: 'Completion',
                      value: (
                        <span className="inline-flex items-center gap-1">
                          <span className={`font-medium ${rateTone(job.completion_rate)}`}>
                            {job.completion_rate === null ? '—' : `${job.completion_rate}%`}
                          </span>
                          {job.completion_rate !== null && job.completion_rate >= 60 && <Zap className="w-4 h-4 text-success" />}
                        </span>
                      ),
                    },
                  ]}
                  footer={
                    <>
                      <MobileStatChip tone="neutral" icon={<Users className="w-3.5 h-3.5" />}>{job.scored} Scored</MobileStatChip>
                      <MobileStatChip tone="info" icon={<Calendar className="w-3.5 h-3.5" />}>{job.assessments} Assessments</MobileStatChip>
                      <MobileStatChip tone="warning" icon={<Award className="w-3.5 h-3.5" />}>{job.interviews} Interviews</MobileStatChip>
                      <MobileStatChip tone="success" icon={<CheckCircle className="w-3.5 h-3.5" />}>{job.completed} Completed</MobileStatChip>
                    </>
                  }
                />
              ))}
            </MobileRecordList>
          </>
        )}
        <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700 tf-body-secondary">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-success" />
            <span>High performer = 60% or more of invited candidates completed</span>
          </div>
        </div>
      </div>

      <div className="tf-grid-2 mb-8">
        <div className="tf-card-soft p-6">
          <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium mb-1">Candidate Response Time</h3>
          <p className="tf-meta mb-6">How quickly candidates started after your invite</p>
          {report.response_total === 0 ? (
            <EmptyNote>No candidates have started an invite from this period yet.</EmptyNote>
          ) : (
            <div className="space-y-4">
              {bands.map((metric, idx) => (
                <div key={metric.timeframe}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="tf-body">{metric.timeframe}</span>
                      <span className="tf-meta bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">{metric.label}</span>
                    </div>
                    <span className="tf-row-name">{metric.count} responses</span>
                  </div>
                  <div className="w-full h-6 bg-gray-100 dark:bg-slate-800 rounded-lg overflow-hidden">
                    <div
                      className={`h-full ${RESPONSE_COLORS[idx]} flex items-center justify-end pr-3 text-white text-xs font-medium`}
                      style={{ width: metric.count ? `max(${metric.percentage}%, 2.75rem)` : '0%' }}
                    >
                      {metric.count ? `${metric.percentage}%` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {report.response_total > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
              <div className="flex items-center gap-2 text-sm text-success">
                <CheckCircle className="w-4 h-4" />
                <span>{(bands[0]?.percentage ?? 0) + (bands[1]?.percentage ?? 0)}% of candidates started within 6 hours</span>
              </div>
            </div>
          )}
        </div>

        <div className="tf-card-soft p-6">
          <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium mb-6">Assessment Performance</h3>
          {assessmentPerf.length === 0 ? (
            <EmptyNote>No assessment invites sent in this period.</EmptyNote>
          ) : (
            <div className="space-y-6">
              {assessmentPerf.map((assessment, idx) => (
                <div key={idx} className="pb-4 border-b border-gray-200 dark:border-slate-700 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="tf-row-name truncate">{assessment.type}</div>
                      <div className="tf-meta mt-1">
                        {assessment.sent} sent • {assessment.completed} completed ({assessment.sent ? Math.round((assessment.completed / assessment.sent) * 100) : 0}%) • {assessment.passed} passed
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-2xl font-bold text-gray-900 dark:text-slate-50">{assessment.rate}%</div>
                      <div className="tf-meta">pass rate</div>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-blue rounded-full" style={{ width: `${assessment.rate}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-slate-400">Overall Assessment Completion:</span>
              <span className="tf-section-title">{report.assessment_completion_rate === null ? '—' : `${report.assessment_completion_rate}%`}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="tf-grid-2 mb-8">
        <div className="tf-card-soft p-6">
          <div className="mb-6">
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">Resume Sources</h3>
            <p className="tf-meta mt-1">How the resumes you added reached your pipeline</p>
          </div>
          {sources.length === 0 ? (
            <EmptyNote>No resumes added in this period.</EmptyNote>
          ) : (
            <div className="space-y-4">
              {sources.map((source, idx) => (
                <div key={source.source}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="tf-body">{source.source}</span>
                      <span className="tf-meta">({source.scored_rate}% scored)</span>
                    </div>
                    <span className="tf-row-name">{source.count}</span>
                  </div>
                  <div className="w-full h-6 bg-gray-100 dark:bg-slate-800 rounded-lg overflow-hidden">
                    <div
                      className={`h-full ${SOURCE_COLORS[idx % SOURCE_COLORS.length]} flex items-center justify-end pr-3 text-white text-xs font-medium`}
                      style={{ width: `max(${source.percentage}%, 2.75rem)` }}
                    >
                      {source.percentage}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {bestSource && (
            <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
              <div className="flex items-center gap-2 text-sm">
                <Zap className="w-4 h-4 text-success" />
                <span className="text-gray-600 dark:text-slate-400">Top source: <span className="font-semibold text-success">{bestSource.source} ({bestSource.count} resumes)</span></span>
              </div>
            </div>
          )}
        </div>

        <div className="tf-card-soft p-6">
          <div className="mb-6">
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">Time Between Stages</h3>
            <p className="tf-meta mt-1">Average days candidates spend moving through your pipeline</p>
          </div>
          {stages.every((x) => x.days === null) ? (
            <EmptyNote>Not enough activity in this period to measure.</EmptyNote>
          ) : (
            <div className="space-y-4">
              {stages.map((stage, idx) => (
                <div key={stage.stage}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="tf-body">{stage.stage}</span>
                    <span className="tf-row-name">{stage.days === null ? '—' : `${stage.days} days`}</span>
                  </div>
                  <div className="w-full h-6 bg-gray-100 dark:bg-slate-800 rounded-lg overflow-hidden">
                    {stage.days !== null && (
                      <div
                        className={`h-full ${STAGE_COLORS[idx % STAGE_COLORS.length]} flex items-center justify-end pr-3 text-white text-xs font-medium`}
                        style={{ width: `max(${Math.round(((stage.days ?? 0) / Math.max(...stages.map((x) => x.days ?? 0), 0.1)) * 100)}%, 2.75rem)` }}
                      >
                        {stage.percentage}%
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {slowestStage && (
            <div className="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600 dark:text-slate-400">Slowest stage:</span>
                <span className="tf-section-title">{slowestStage.stage} ({slowestStage.days} days)</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="tf-card-soft p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg text-gray-900 dark:text-slate-50 font-medium">My Recent Activity</h3>
            <p className="tf-meta mt-1">Your latest actions across jobs, resumes, assessments and interviews</p>
          </div>
          <Link href="/audits/activity" className="text-sm text-gray-800 dark:text-slate-100 hover:text-gray-900">View All Activity</Link>
        </div>

        {activity.length === 0 ? (
          <EmptyNote>No recent activity yet.</EmptyNote>
        ) : (
          <div className="space-y-4">
            {activity.map((a) => {
              const style = ACTIVITY_STYLE[a.kind] ?? ACTIVITY_STYLE.other;
              const Icon = style.icon;
              return (
                <div key={a.id} className="flex items-start gap-4 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
                  <div className={`w-10 h-10 rounded-lg ${style.bg} flex items-center justify-center flex-shrink-0`}>
                    <Icon className={`w-5 h-5 ${style.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {a.entity_id && <span className="tf-eyebrow tracking-wider">{a.entity_id}</span>}
                      {a.entity_id && <span className="tf-hint">•</span>}
                      <span className="tf-meta">{a.time_ago}</span>
                    </div>
                    <p className="tf-body">{a.action}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
      )}
      </div>
      </div>
    </main>
  );
}
