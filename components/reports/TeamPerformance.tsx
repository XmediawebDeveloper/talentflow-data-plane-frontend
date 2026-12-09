'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Trophy } from 'lucide-react';
import ListToolbar from '@/components/ui/list-toolbar';
import SearchableSelect from '@/components/ui/searchable-select';
import { IconButton } from '@/components/ui/icon-button';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import ExportFormatModal from '@/components/ExportFormatModal';
import { Skeleton } from '@/components/ui/skeleton';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import {
  reportsService,
  type PerformanceRange,
  type TeamPerformanceReport,
  type TeamPerformanceRow,
  type TeamPerformanceMetric,
} from '@/lib/services/reportsService';
import { showErrorToast } from '@/lib/utils/errorToast';
import { exportRows, type ExportFileFormat } from '@/lib/utils/exportUtils';

/* Column order = table order = export order. */
const COLUMNS: { key: TeamPerformanceMetric; label: string; hint: string }[] = [
  { key: 'jobs_created', label: 'Jobs Created', hint: 'Job descriptions created in the period (drafts included)' },
  { key: 'jobs_published', label: 'Jobs Published', hint: 'Job descriptions published in the period' },
  { key: 'resumes_scored', label: 'Resumes Scored', hint: 'Resumes scored in the period' },
  { key: 'assessments_sent', label: 'Assessments Sent', hint: 'Assessment invites sent in the period' },
  { key: 'ai_interviews_sent', label: 'AI Interviews Sent', hint: 'AI interview invites sent in the period' },
];

/** Candidates who finished an assessment or AI interview this recruiter sent. */
const completed = (r: TeamPerformanceRow) => r.assessments_completed + r.ai_interviews_completed;

type SortKey = TeamPerformanceMetric | 'completed' | 'name';

const TOP_CARDS: { key: TeamPerformanceMetric; label: string }[] = [
  { key: 'jobs_created', label: 'Most jobs created' },
  { key: 'resumes_scored', label: 'Most resumes scored' },
  { key: 'assessments_sent', label: 'Most assessments sent' },
  { key: 'ai_interviews_sent', label: 'Most AI interviews sent' },
];

export default function TeamPerformance({ range, rangeLabel, canExport }: {
  range: PerformanceRange;
  rangeLabel: string;
  canExport: boolean;
}) {
  const [report, setReport] = useState<TeamPerformanceReport | null>(null);
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey>('jobs_created');
  const [sortDesc, setSortDesc] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [activityFilter, setActivityFilter] = useState<'' | 'with' | 'none'>('');
  const filtersApplied = !!(search.trim() || teamFilter || statusFilter || activityFilter);
  const clearFilters = () => { setSearch(''); setTeamFilter(''); setStatusFilter(''); setActivityFilter(''); };
  const requestKey = `${range}:${reloadKey}`;
  const loading = settledFor !== requestKey;

  useEffect(() => {
    let cancelled = false;
    reportsService
      .getTeamPerformance(range)
      .then((data) => { if (!cancelled) setReport(data); })
      .catch((err) => {
        if (cancelled) return;
        showErrorToast(err, "Couldn't load team performance", { id: 'team-performance', retry: () => setReloadKey((k) => k + 1) });
      })
      .finally(() => { if (!cancelled) setSettledFor(`${range}:${reloadKey}`); });
    return () => { cancelled = true; };
  }, [range, reloadKey]);

  const teamOptions = useMemo(
    () => [...new Set((report?.rows ?? []).flatMap((r) => r.teams))].sort((a, b) => a.localeCompare(b)),
    [report],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (report?.rows ?? []).filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !(r.email ?? '').toLowerCase().includes(q)) return false;
      if (teamFilter === '__none__' ? r.teams.length > 0 : teamFilter && !r.teams.includes(teamFilter)) return false;
      if (statusFilter === 'active' && !r.is_active) return false;
      if (statusFilter === 'inactive' && r.is_active) return false;
      const busy = COLUMNS.some((c) => r[c.key] > 0) || completed(r) > 0;
      if (activityFilter === 'with' && !busy) return false;
      if (activityFilter === 'none' && busy) return false;
      return true;
    });
  }, [report, search, teamFilter, statusFilter, activityFilter]);

  /* Totals of what is on screen, so the footer always adds up the visible rows. */
  const totals = useMemo(() => {
    const t = Object.fromEntries(COLUMNS.map((c) => [c.key, 0])) as Record<TeamPerformanceMetric, number>;
    let done = 0;
    for (const r of filtered) {
      for (const c of COLUMNS) t[c.key] += r[c.key];
      done += completed(r);
    }
    return { ...t, completed: done };
  }, [filtered]);

  const rows = useMemo(() => {
    const list = [...filtered];
    const value = (r: TeamPerformanceRow) => (sortKey === 'completed' ? completed(r) : sortKey === 'name' ? 0 : r[sortKey]);
    list.sort((a, b) => {
      if (sortKey === 'name') return (sortDesc ? -1 : 1) * a.name.localeCompare(b.name);
      return (sortDesc ? value(b) - value(a) : value(a) - value(b)) || a.name.localeCompare(b.name);
    });
    return list;
  }, [filtered, sortKey, sortDesc]);

  /* The leader per metric; nobody when everyone is at 0. */
  const leaders = useMemo(() => TOP_CARDS.map(({ key, label }) => {
    const best = filtered.reduce<TeamPerformanceRow | null>((top, r) => (r[key] > (top ? top[key] : 0) ? r : top), null);
    return { key, label, best };
  }), [filtered]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDesc((d) => !d);
    else { setSortKey(key); setSortDesc(key !== 'name'); }
  };

  const exportReport = async (format: ExportFileFormat) => {
    if (!report) return;
    const header = ['Recruiter', 'Email', 'Teams', ...COLUMNS.map((c) => c.label), 'Completed by Candidates'];
    const data = rows.map((r) => [r.name, r.email ?? '', r.teams.join(', '), ...COLUMNS.map((c) => r[c.key]), completed(r)]);
    await exportRows(format, header, data, `team-performance-${range}`, { sheetName: 'Team Performance' });
    toast.success(`Team performance (${rangeLabel}) downloaded`);
  };

  const sortHeader = (key: SortKey, label: string, hint: string, align: 'left' | 'right') => {
    const active = sortKey === key;
    const Icon = !active ? ArrowUpDown : sortDesc ? ArrowDown : ArrowUp;
    return (
      <th
        className={`tf-th pb-2 ${align === 'right' ? 'text-right' : 'text-left'}`}
        aria-sort={active ? (sortDesc ? 'descending' : 'ascending') : 'none'}
      >
        <button
          type="button"
          onClick={() => sortBy(key)}
          title={hint}
          className={`inline-flex items-center gap-1 rounded hover:text-gray-900 ${align === 'right' ? 'flex-row-reverse' : ''}`}
        >
          {label}
          <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-brand-blue' : 'text-gray-500'}`} aria-hidden />
        </button>
      </th>
    );
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TOP_CARDS.map((c) => <Skeleton key={c.key} className="h-24 rounded-xl" />)}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="tf-card-soft p-8 text-center">
        <p className="tf-body mb-4">We couldn&apos;t load team performance.</p>
        <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {leaders.map(({ key, label, best }) => (
          <div key={key} className="tf-card-soft flex min-w-0 flex-col p-4">
            <span className="tf-eyebrow truncate" title={label}>{label}</span>
            {best ? (
              <>
                <span className="mt-2 flex min-w-0 items-center gap-1.5">
                  <Trophy className="h-4 w-4 shrink-0 text-brand-orange-deep" aria-hidden />
                  <span className="tf-cell-name truncate" title={best.name}>{best.name}</span>
                </span>
                <span className="tf-meta mt-1">{best[key]} in {rangeLabel.toLowerCase()}</span>
              </>
            ) : (
              <span className="tf-meta mt-2">No activity yet</span>
            )}
          </div>
        ))}
      </div>

      <section className="tf-card-soft flex min-w-0 flex-col p-4">
        <header className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="tf-subsection-title">Recruiter Performance</h2>
            <p className="tf-meta">
              {report.scope === 'all' ? 'Everyone in your organization' : 'Members of the teams you lead'} · {rangeLabel}. Click a column to sort.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="h-4 w-4" />}
            onClick={() => { if (canExport && rows.length) setExportOpen(true); }}
            aria-disabled={!canExport || !rows.length}
            title={!canExport ? 'You do not have permission to export analytics reports' : undefined}
            className={!canExport || !rows.length ? 'cursor-not-allowed opacity-50' : ''}
          >
            Export
          </Button>
        </header>

        {/* No recruiters in the report at all → no toolbar: nothing to search. */}
        {(report.rows.length > 0 || filtersApplied) && (
        <div className="mb-4">
          <ListToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchDebounceMs={0}
            searchPlaceholder="Search recruiter or email..."
            controlsFollowSearch
            compactOnMobile
            leadingActions={
              <>
                {teamOptions.length > 0 && (
                  <SearchableSelect
                    className="w-full sm:w-44"
                    value={teamFilter}
                    onChange={(v) => setTeamFilter(v || '')}
                    options={[...teamOptions.map((t) => ({ value: t, label: t })), { value: '__none__', label: 'No team' }]}
                    allLabel="All Teams"
                    placeholder="All Teams"
                    searchPlaceholder="Search team..."
                    ariaLabel="Filter by team"
                  />
                )}
                <SearchableSelect
                  className="w-full sm:w-40"
                  value={statusFilter}
                  onChange={(v) => setStatusFilter((v || '') as '' | 'active' | 'inactive')}
                  options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]}
                  allLabel="All Statuses"
                  placeholder="All Statuses"
                  searchPlaceholder="Search status..."
                  ariaLabel="Filter by status"
                />
                <SearchableSelect
                  className="w-full sm:w-44"
                  value={activityFilter}
                  onChange={(v) => setActivityFilter((v || '') as '' | 'with' | 'none')}
                  options={[{ value: 'with', label: 'Has activity' }, { value: 'none', label: 'No activity' }]}
                  allLabel="All Activity"
                  placeholder="All Activity"
                  searchPlaceholder="Search..."
                  ariaLabel="Filter by activity"
                />
                <div className="flex w-full items-center gap-1 sm:w-auto">
                  <SearchableSelect
                    className="w-full sm:w-48"
                    value={sortKey}
                    onChange={(v) => { if (v) { setSortKey(v as SortKey); setSortDesc(v !== 'name'); } }}
                    options={[
                      { value: 'name', label: 'Sort: Name' },
                      ...COLUMNS.map((c) => ({ value: c.key, label: `Sort: ${c.label}` })),
                      { value: 'completed', label: 'Sort: Completed' },
                    ]}
                    placeholder="Sort by"
                    searchPlaceholder="Search..."
                    ariaLabel="Sort by"
                  />
                  <IconButton
                    label={sortDesc ? 'Sorted high to low — click for low to high' : 'Sorted low to high — click for high to low'}
                    onClick={() => setSortDesc((d) => !d)}
                    className="tf-btn tf-btn-secondary h-9 w-9 shrink-0 border border-gray-200 bg-white"
                  >
                    {sortDesc ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                  </IconButton>
                </div>
              </>
            }
            filtersApplied={filtersApplied}
            onClearFilters={clearFilters}
          />
        </div>
        )}

        {rows.length === 0 ? (
          <p className="tf-meta py-6 text-center">
            {filtersApplied ? 'No recruiters match these filters.' : 'No recruiters to show.'}
          </p>
        ) : (
          <>
            <div className={`tf-table-shell overflow-x-auto ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    {sortHeader('name', 'Recruiter', 'Sort by name', 'left')}
                    {COLUMNS.map((c) => sortHeader(c.key, c.label, c.hint, 'right'))}
                    {sortHeader('completed', 'Completed', 'Candidates who finished an assessment or AI interview this recruiter sent', 'right')}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((r) => (
                    <tr key={r.user_id} className="hover:bg-gray-50">
                      <td className="max-w-xs py-2.5 pr-3">
                        <span className="tf-cell-name block truncate" title={r.name}>
                          {r.name}
                          {!r.is_active && <span className="tf-badge ml-2 bg-gray-100 text-gray-700">Inactive</span>}
                        </span>
                        {r.email && <span className="tf-meta block truncate" title={r.email}>{r.email}</span>}
                        {r.teams.length > 0 && <span className="tf-meta block truncate" title={r.teams.join(', ')}>Team: {r.teams.join(', ')}</span>}
                      </td>
                      {COLUMNS.map((c) => (
                        <td key={c.key} className="tf-td py-2.5 text-right tabular-nums">{r[c.key]}</td>
                      ))}
                      <td className="tf-cell-name py-2.5 text-right tabular-nums">{completed(r)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-gray-200">
                    <td className="tf-cell-name py-2.5">Total{filtersApplied ? ' (filtered)' : ''}</td>
                    {COLUMNS.map((c) => (
                      <td key={c.key} className="tf-cell-name py-2.5 text-right tabular-nums">{totals[c.key]}</td>
                    ))}
                    <td className="tf-cell-name py-2.5 text-right tabular-nums">{totals.completed}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <MobileRecordList>
              {rows.map((r) => (
                <MobileRecordCard
                  key={r.user_id}
                  title={r.name}
                  meta={r.teams.length > 0 ? [{ label: `Team: ${r.teams.join(', ')}` }] : undefined}
                  badges={!r.is_active ? <span className="tf-badge shrink-0 bg-gray-100 text-gray-700">Inactive</span> : undefined}
                  fields={[
                    ...COLUMNS.map((c) => ({ label: c.label, value: r[c.key] })),
                    { label: 'Completed', value: completed(r) },
                  ]}
                />
              ))}
            </MobileRecordList>
          </>
        )}
      </section>

      <ExportFormatModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`Export Team Performance · ${rangeLabel}`}
        columns={['Recruiter', 'Email', 'Teams', ...COLUMNS.map((c) => c.label), 'Completed by Candidates']}
        onExport={exportReport}
      />
    </div>
  );
}
