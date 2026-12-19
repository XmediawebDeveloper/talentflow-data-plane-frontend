'use client';

/* Support desk — Table view (the default): KPI cards that filter by status,
   search + filters, the ticket table (Ticket ID · Title · Category ·
   Priority · Status · Created On), server-side pagination. A row opens the
   ticket in the drawer. */

import { useState, type ReactNode } from 'react';
import { Archive, CheckCircle2, CircleDot, Download, Eye, Loader, Plus, RefreshCw, Ticket as TicketIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { DESKTOP_TABLE_ONLY, MobileRecordCard, MobileRecordList } from '@/components/ui/mobile-record-card';
import ListToolbar from '@/components/ui/list-toolbar';
import ListPagination from '@/components/ListPagination';
import KeepHeight from '@/components/ui/keep-height';
import { formatISTDate, formatISTTime } from '@/lib/utils/dateUtils';
import { can, categoryLabel, statusLabel, type Status, type Ticket } from './model';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { exportRows } from '@/lib/utils/exportUtils';
import type { Desk } from './useDesk';
import {
  CategoryTag, EmptyState, ErrorState, FilterFields, ForwardedTag, LoadingRows, PriorityBadge, SortSelect, StatusBadge, UnassignedTag, WaitingTag,
  clearedFilters, countActiveFilters,
} from './ui';

/** Ticket export columns; Description is long, so it starts unticked. */
const TICKET_EXPORT_COLUMNS = ['Ticket ID', 'Title', 'Category', 'Priority', 'Status', 'Requester', 'Requester email', 'Assigned to', 'Created', 'Last updated', 'Replies', 'Forwarded to support', 'Description'];
const EXPORT_MAX = 1000;

export default function TableView({ desk, scope, onNew }: { desk: Desk; scope: 'support' | 'team' | 'requests'; onNew: () => void }) {
  const { filters: f, setFilters, stats } = desk;
  const [showExport, setShowExport] = useState(false);

  // Every ticket the current search / filters match (not just this page), 100 per request, up to 1,000.
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const wanted = Math.min(desk.total, EXPORT_MAX);
    const all: Ticket[] = [];
    for (let page = 1; all.length < wanted; page++) {
      const res = await desk.svc.list({
        page, pageSize: 100, status: f.status, priority: f.priority, category: f.category,
        assignment: f.assignment, search: f.q.trim(), sort: f.sort,
      });
      all.push(...res.items);
      if (res.items.length < 100) break;
    }
    const rows = all.slice(0, wanted).map(t => [
      t.number, t.title, categoryLabel(t.scope, t.category), t.priority.replace(/^\w/, c => c.toUpperCase()), statusLabel(t.status),
      t.requester?.name ?? '', t.requester?.email ?? '', t.assignee ?? '',
      `${formatISTDate(t.createdAt)}, ${formatISTTime(t.createdAt)}`, `${formatISTDate(t.updatedAt)}, ${formatISTTime(t.updatedAt)}`,
      t.replies.length, t.forwarded ? (t.forwarded.number || 'Yes') : '', t.description,
    ]);
    const keep = TICKET_EXPORT_COLUMNS.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter(i => i >= 0);
    await exportRows(format, keep.map(i => TICKET_EXPORT_COLUMNS[i]), rows.map(r => keep.map(i => r[i])), `support-tickets-${scope}-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Tickets' });
  };
  const activeCount = countActiveFilters(scope, f);
  const kpis: { key: Status | 'all'; label: string; value: number; icon: ReactNode; tile: string }[] = [
    { key: 'all', label: 'All tickets', value: stats.total, icon: <TicketIcon className="h-4 w-4" />, tile: 'bg-brand-blue/10 text-brand-blue' },
    { key: 'open', label: 'Open', value: stats.open, icon: <CircleDot className="h-4 w-4" />, tile: 'bg-brand-blue/10 text-brand-blue' },
    { key: 'in-progress', label: 'In progress', value: stats.inProgress, icon: <Loader className="h-4 w-4" />, tile: 'bg-brand-orange/10 text-brand-orange-deep' },
    { key: 'resolved', label: 'Resolved', value: stats.resolved, icon: <CheckCircle2 className="h-4 w-4" />, tile: 'bg-success-subtle text-success' },
    { key: 'closed', label: 'Closed', value: stats.closed, icon: <Archive className="h-4 w-4" />, tile: 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300' },
  ];
  const filtered = f.q || f.status !== 'all' || f.priority !== 'all' || f.category !== 'all' || f.assignment !== 'all';
  // No tickets at all (whole-scope count, nothing narrowing): hide the toolbar;
  // the empty state below keeps the New ticket button.
  const noTicketsYet = desk.statsReady && stats.total === 0 && !filtered && desk.state === 'ready';

  return (
    <div className="space-y-4">
      {/* Phones: the 5th card spans the row instead of sitting alone at half width. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
        {kpis.map(k => {
          const active = f.status === k.key;
          return (
            <button key={k.key} type="button" onClick={() => setFilters({ ...f, status: k.key })} aria-pressed={active}
              className={`flex items-center gap-3 rounded-xl border bg-white px-3.5 py-3 text-left transition-colors dark:bg-slate-900 ${active ? 'border-brand-blue ring-2 ring-brand-blue/15' : 'border-gray-200 hover:border-brand-blue/40 dark:border-slate-700'}`}>
              <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${k.tile}`}>{k.icon}</span>
              <span className="min-w-0">
                <span className="block text-xl font-semibold leading-tight tabular-nums text-gray-900 dark:text-slate-50">
                  {desk.statsReady ? k.value : desk.statsFailed ? '—' : <span className="inline-block h-6 w-8 animate-pulse rounded bg-gray-100 align-middle dark:bg-slate-800" />}
                </span>
                <span className="block truncate text-xs text-gray-500">{k.label}</span>
              </span>
            </button>
          );
        })}
      </div>
      {desk.statsFailed && (
        <p className="-mt-2 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
          Couldn’t load the ticket counts.
          <button type="button" onClick={desk.retryStats} className="inline-flex items-center gap-1 font-semibold text-brand-blue underline-offset-2 hover:underline">
            <RefreshCw className="h-3 w-3" aria-hidden="true" />Retry
          </button>
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {/* Search, Filters (status / priority / category / assignment in the panel), Reset and Sort. */}
        {!noTicketsYet && (
        <div className="border-b border-gray-200 p-3 dark:border-slate-700">
          <ListToolbar
            // Fixed-width search: stop the controls stretching into its spare width (uneven gaps) from sm.
            className="mb-0 sm:[&_.tf-tb-controls>*]:!flex-none"
            searchValue={f.q}
            onSearchChange={q => setFilters({ ...f, q })}
            searchDebounceMs={0}
            searchPlaceholder="Search ticket ID, title…"
            // A fixed-width search; the filters sit right after it instead of in a panel.
            searchClassName="sm:flex-none sm:w-80 xl:w-[28rem]"
            controlsFollowSearch
            activeFilterCount={activeCount}
            filtersApplied={activeCount > 0}
            onClearFilters={() => setFilters(clearedFilters(f))}
          >
            <FilterFields scope={scope} f={f} onChange={setFilters} />
            <SortSelect scope={scope} f={f} onChange={setFilters} />
            <Button
              size="sm"
              variant="secondary"
              className="h-9"
              icon={<Download className="h-4 w-4" />}
              onClick={() => setShowExport(true)}
              disabled={desk.state !== 'ready' || desk.total === 0}
              aria-label="Export tickets"
              title="Export the tickets that match your search and filters"
            >
              <span className="max-sm:sr-only">Export</span>
            </Button>
            {/* From lg the button sits here; below lg it moves to the bottom bar (thumb reach). */}
            {can.create(scope) && <Button size="sm" className="max-lg:hidden h-9" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button>}
          </ListToolbar>
        </div>
        )}

        {desk.state === 'loading' && desk.rows.length === 0 ? <LoadingRows /> : desk.state === 'error' ? <ErrorState message={desk.error} onRetry={desk.retry} /> : desk.rows.length === 0 ? (
          <EmptyState
            title={filtered ? 'No tickets match' : 'No tickets yet'}
            hint={filtered ? 'Clear a filter or try another search.' : scope === 'team' ? 'Requests your team raises show up here.' : 'Tickets you raise show up here.'}
            action={!filtered && can.create(scope) ? <Button size="sm" className="mt-2" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button> : undefined}
          />
        ) : (
          <KeepHeight settled={desk.state !== 'loading'} resetKey={`${desk.pageSize}-${desk.total}`} className={desk.state === 'loading' ? 'tf-table-refreshing' : undefined} aria-busy={desk.state === 'loading' || undefined}>
          {/* Phones / tablets: cards (the list rule — table from lg). The
              760px table scrolled sideways on a phone with Category, Priority
              and Status off-screen. */}
          <MobileRecordList className="p-3">
            {desk.rows.map(t => (
              <MobileRecordCard
                key={t.id}
                className="tf-jdv-actions-inline"
                selected={desk.openId === t.id}
                onClick={() => void desk.open(t.id, t)}
                idBadge={<span className="inline-block max-w-full truncate tf-id-chip">#{t.number}</span>}
                title={t.title}
                wrapTitle
                badges={
                  <>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                    <WaitingTag t={t} />
                    <ForwardedTag t={t} />
                    <UnassignedTag t={t} />
                  </>
                }
                fields={[
                  { label: 'Category', value: <CategoryTag scope={t.scope} category={t.category} /> },
                  { label: 'Created', value: `${formatISTDate(t.createdAt)}, ${formatISTTime(t.createdAt)}` },
                ]}
                actions={
                  <IconButton bare label={`View ticket ${t.number}`} tooltip="View" type="button" onClick={() => void desk.open(t.id, t)} className="tf-icon-btn-outline">
                    <Eye />
                  </IconButton>
                }
              />
            ))}
          </MobileRecordList>
          <div className={`${DESKTOP_TABLE_ONLY} overflow-x-auto tf-table-shell`}>
            <table className="w-full min-w-[760px] text-sm">
              {/* Shared table header (tf-th-cell / tf-th, sticky in tf-table-shell); !px-4 lines up with the body cells. */}
              <thead className="border-b border-gray-200 dark:border-slate-700">
                <tr>
                  <th className="tf-th-cell tf-th text-left !px-4">Ticket ID</th>
                  <th className="tf-th-cell tf-th text-left !px-4">Title</th>
                  <th className="tf-th-cell tf-th text-left !px-4">Category</th>
                  <th className="tf-th-cell tf-th text-left !px-4">Priority</th>
                  <th className="tf-th-cell tf-th text-left !px-4">Status</th>
                  <th className="tf-th-cell tf-th text-left !px-4">Created On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {desk.rows.map(t => (
                  <tr key={t.id} onClick={() => void desk.open(t.id, t)}
                    className={`cursor-pointer transition-colors hover:bg-brand-blue/[0.03] ${desk.openId === t.id ? 'bg-brand-blue/[0.05]' : ''}`}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-blue">#{t.number}</td>
                    <td className="max-w-[360px] px-4 py-3">
                      <button type="button" className="block max-w-full truncate text-left font-medium text-gray-900 hover:text-brand-blue dark:text-slate-100" onClick={e => { e.stopPropagation(); void desk.open(t.id, t); }}>{t.title}</button>
                      <span className="mt-1 flex flex-wrap gap-1"><WaitingTag t={t} /><ForwardedTag t={t} /><UnassignedTag t={t} /></span>
                    </td>
                    <td className="px-4 py-3"><CategoryTag scope={t.scope} category={t.category} /></td>
                    <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="block text-sm text-gray-900 dark:text-slate-100">{formatISTDate(t.createdAt)}</span>
                      <span className="block text-xs text-gray-500">{formatISTTime(t.createdAt)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </KeepHeight>
        )}
        {desk.state !== 'error' && desk.total > 0 && (
          <div className="border-t border-gray-200 px-3 py-2 dark:border-slate-700">
            <ListPagination currentPage={desk.page} itemsPerPage={desk.pageSize} totalItems={desk.total}
              onPageChange={desk.setPage} onItemsPerPageChange={desk.setPageSize} itemLabel="tickets" />
          </div>
        )}
      </div>

      {/* Phones/tablets: primary action pinned to the bottom, in thumb reach. */}
      {can.create(scope) && (
        <div className="sticky bottom-0 z-10 rounded-xl border border-gray-200 bg-white/95 p-3 backdrop-blur lg:hidden dark:border-slate-700 dark:bg-slate-900/95">
          <Button className="h-11 w-full" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button>
        </div>
      )}
      <ExportFormatModal
        open={showExport}
        onClose={() => setShowExport(false)}
        title={`Export ${scope === 'support' ? 'Support Tickets' : scope === 'team' ? 'Team Support Tickets' : 'My Requests'}`}
        recordCount={Math.min(desk.total, EXPORT_MAX)}
        columns={TICKET_EXPORT_COLUMNS}
        columnPrefsKey="supportTicketsExportColumns"
        defaultOffColumns={['Description']}
        defaultFormat="xlsx"
        onExport={handleExport}
      />
    </div>
  );
}
