'use client';

import React, { useState, useEffect } from 'react';
import { showErrorToast } from '@/lib/utils/errorToast';
import {
  FileCheck,
  RefreshCw,
  ChevronDown,
  Calendar,
  Monitor,
  Globe,
  Shield,
  CheckCircle,
  XCircle,
  ExternalLink,
  Download,
  X, FileSearch, ShieldCheck
} from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import ListEmptyState from '@/components/ui/list-empty-state';
import ListToolbar from '@/components/ui/list-toolbar';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import ListCountBadge from '@/components/ui/list-count-badge';
/* Renders the toolbar into the host page's reserved position — on the
   Assessments page, the one row above the tab pills. The AI Interview page
   mounts this `compact`, with no filter row at all, so it is unaffected. */
import { ListToolbarPortal } from '@/components/ui/list-toolbar-slot';
import ListPagination from '@/components/ListPagination';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import FilterSelect from '@/components/ui/filter-select';
import { FilterField, FILTER_FIELD_CLASS } from '@/components/ai-interview/ColumnFilterFields';
import consentService, { ConsentLog, ConsentAuditLog } from '@/lib/services/consentService';
import { assessmentService } from '@/lib/services/assessmentService';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { VersionPill } from '@/components/assessments/AllAssessmentsTable';
import { formatIST } from '@/lib/utils/dateUtils';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { FolderIconIllustration } from '@/components/ui/illustrated-empty-state';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { Button } from '@/components/ui/button';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';

interface ConsentLogsProps {
  compact?: boolean;
  defaultFeature?: string;
  /** Inside a tabbed module: the host's "module has no data at all" flag. The
   *  toolbar in the shared slot above the tab pills follows it (not this tab's
   *  own count), so every tab agrees and the pills never move. */
  moduleEmpty?: boolean;
}

/* The Feature column's labels, keyed by the API's `feature_name`
   (ConsentFeature). */
const FEATURE_LABELS: Record<string, string> = { ASSESSMENT: 'Assessment', AI_INTERVIEW: 'AI Interview' };

export default function ConsentLogs({ compact = false, defaultFeature = '', moduleEmpty }: ConsentLogsProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [logs, setLogs] = useState<ConsentLog[]>([]);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [total, setTotal] = useState(0);
  const [selectedLog, setSelectedLog] = useState<ConsentLog | null>(null);
  const [auditTrail, setAuditTrail] = useState<ConsentAuditLog[]>([]);
  const [showAuditTrail, setShowAuditTrail] = useState(false);

  const [featureFilter, setFeatureFilter] = useState<string>(defaultFeature);

  /* JD ID and Assessment Version, for the Assessments page's copy of this
     list. A consent log names its assessment (`feature_context_id`) but
     carries neither field, so each assessment on screen is read once from
     /assessments/{id} — the record Candidate Results takes the same two
     fields from (`jd_short_id`, `version`). Cached by id across pages; a
     failed read stays `null` and its cells show a dash. */
  const showAssessmentColumns = defaultFeature === 'ASSESSMENT';
  const [assessmentMeta, setAssessmentMeta] = useState<Record<string, { jdShortId?: string; jdTitle?: string; version?: number } | null>>({});
  useEffect(() => {
    if (!showAssessmentColumns) return;
    const ids = [...new Set(
      logs
        .filter((log) => log.feature_name === 'ASSESSMENT' && log.feature_context_id)
        .map((log) => log.feature_context_id as string),
    )].filter((id) => !(id in assessmentMeta));
    if (ids.length === 0) return;
    let cancelled = false;
    Promise.allSettled(ids.map((id) => assessmentService.get(id))).then((results) => {
      if (cancelled) return;
      setAssessmentMeta((prev) => {
        const next = { ...prev };
        results.forEach((result, i) => {
          next[ids[i]] = result.status === 'fulfilled'
            ? { jdShortId: result.value.jd_short_id, jdTitle: result.value.jd_title, version: result.value.version }
            : null;
        });
        return next;
      });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, showAssessmentColumns]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [emailFilter, setEmailFilter] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  /* Column filters, matched on the server (contains, case-insensitive). */
  const [colFilters, setColFilters] = useState({ jdId: '', jobRole: '', device: '', ip: '' });

  const [showFilters, setShowFilters] = useState(false);
  /* What the More Filters popup edits: copied from the filters when it opens,
     written back on Apply, dropped when it closes without Apply. */
  const [filtersDraft, setFiltersDraft] = useState({ feature: defaultFeature, status: '', start: '', end: '', jdId: '', jobRole: '', device: '', ip: '' });

  /* What the count badge reads as its "before narrowing" figure.

     The list is paged and filtered by the SERVER, so `total` is only ever the
     count for the current query — there is no second number to compare it
     with. This captures one: the total from whichever load ran with nothing
     narrowing it, which the first load always is. Until then the badge simply
     shows the two as equal, which is the truth at that moment. */
  const [baselineTotal, setBaselineTotal] = useState(0);

  /* True once the first request has come back, either way.
     It gates the full-screen spinner below, which used to be `isLoading &&
     logs.length === 0` — a test the search can now satisfy over and over: type
     a query that matches nothing, and the next keystroke has `isLoading` true
     with `logs` empty, so the whole component (the search box with it) is
     replaced by the spinner and the caret is thrown out of the field
     mid-word. That was harmless while the only control here was a Search
     button. Now the first load gets the spinner and every load after it
     refreshes the rows underneath a toolbar that stays put. */
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(showAssessmentColumns ? 10 : 20);

  /* Keep the filters, search and page across sub-tab switches and navigation —
     one entry per host (its pinned feature and compact variant). The baseline
     count comes back with them, since a restored narrowed list can't take it. */
  const listStateRestored = useListStatePersistence(
    `consent-logs:${defaultFeature || 'all'}:${compact ? 'compact' : 'full'}`,
    { featureFilter, statusFilter, emailFilter, startDate, endDate, colFilters, page, limit, baselineTotal },
    (s) => {
      if (typeof s.featureFilter === 'string') setFeatureFilter(s.featureFilter);
      if (typeof s.statusFilter === 'string') setStatusFilter(s.statusFilter);
      if (typeof s.emailFilter === 'string') setEmailFilter(s.emailFilter);
      if (typeof s.startDate === 'string') setStartDate(s.startDate);
      if (typeof s.endDate === 'string') setEndDate(s.endDate);
      if (s.colFilters && typeof s.colFilters === 'object') setColFilters((p) => ({ ...p, ...s.colFilters }));
      if (typeof s.page === 'number' && s.page >= 0) setPage(s.page);
      if (typeof s.limit === 'number' && s.limit >= 1) setLimit(s.limit);
      if (typeof s.baselineTotal === 'number') setBaselineTotal(s.baselineTotal);
    },
  );

  /* `emailFilter` joins the dependency list. It has been in this component's
     state since it was written and was passed to the API, but no control ever
     set it — the filter row had a Search BUTTON and no search box, so the
     candidate filter the backend supports could not be reached. The toolbar's
     search box writes it now, debounced, exactly like every other tab's. */
  useEffect(() => {
    // Wait for the saved filters/page so the first load uses them.
    if (!listStateRestored) return;
    loadLogs();
  }, [listStateRestored, page, limit, featureFilter, statusFilter, emailFilter, startDate, endDate, colFilters]);

  const anyColFilter = Object.values(colFilters).some((v) => v.trim() !== '');
  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const params: any = {
        limit,
        offset: page * limit,
      };
      if (featureFilter) params.feature_name = featureFilter;
      if (statusFilter) params.consent_status = statusFilter === 'accepted';
      if (emailFilter) params.candidate_email = emailFilter;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (colFilters.jdId.trim()) params.jd_short_id = colFilters.jdId.trim();
      if (colFilters.jobRole.trim()) params.job_role = colFilters.jobRole.trim();
      if (colFilters.device.trim()) params.device = colFilters.device.trim();
      if (colFilters.ip.trim()) params.ip_address = colFilters.ip.trim();

      const result = await consentService.getConsentLogs(params);
      setLogs(result.items);
      setLoadError(null);
      setTotal(result.total);
      /* Only an unnarrowed load can set the baseline — see `baselineTotal`.
         `featureFilter` is excluded from that test for the same reason
         `hasNarrowingFilters` excludes it: the host page pins it. */
      if (featureFilter === defaultFeature && !statusFilter && !emailFilter.trim() && !startDate && !endDate && !anyColFilter) {
        setBaselineTotal(result.total);
      }
    } catch (error: any) {
      setLoadError(error);
      showErrorToast(error, "Couldn't load consent logs", { id: 'consent-logs-load', retry: loadLogs });
    } finally {
      setIsLoading(false);
      setHasLoadedOnce(true);
    }
  };

  const loadAuditTrail = async (consentLogId: string) => {
    try {
      const result = await consentService.getConsentAuditTrail({
        consent_log_id: consentLogId,
        limit: 50,
      });
      setAuditTrail(result.items);
      setShowAuditTrail(true);
    } catch (error: any) {
      showErrorToast(error, "Couldn't load consent audit trail", {
        id: 'consent-audit-trail',
        retry: () => loadAuditTrail(consentLogId),
      });
    }
  };

  const clearFilters = () => {
    /* Back to `defaultFeature`, not to nothing. The host page PINS this one —
       the Assessments tab mounts with 'ASSESSMENT' — so clearing it to '' does
       not un-narrow the list, it widens it past what this tab is for and starts
       showing AI Interview consents under an Assessments heading. It is also
       the value `hasNarrowingFilters` treats as "not narrowed", so the two now
       agree. */
    setFeatureFilter(defaultFeature);
    setStatusFilter('');
    setEmailFilter('');
    setStartDate('');
    setEndDate('');
    setColFilters({ jdId: '', jobRole: '', device: '', ip: '' });
    setPage(0);
  };

  /* Whether a filter is what emptied the list, which decides which flavour of
     the shared empty state shows. `featureFilter` counts only when the user
     moved it off the value this tab was mounted with — the Assessments page
     pins it to ASSESSMENT and AI Interview to its own feature, so treating that
     as "narrowed" would put a Reset button in front of every empty tab. */
  const hasNarrowingFilters =
    featureFilter !== defaultFeature ||
    statusFilter !== '' ||
    emailFilter.trim() !== '' ||
    startDate !== '' ||
    endDate !== '' ||
    anyColFilter;

  /* No consent logs at all (settled load, nothing narrowing — so `total` is the
     unfiltered count): hide the search/filter toolbar, show only the empty state. */
  const noLogsYet = hasLoadedOnce && !isLoading && !hasNarrowingFilters && total === 0;

  /* Active filter tags — one per filter the More Filters badge counts: Status,
     and the consent date range as ONE tag (it counts once). Each X clears only
     its own filter. */
  const formatChipDate = (v: string) => {
    const d = new Date(`${v}T00:00:00`);
    return Number.isNaN(d.getTime())
      ? v
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const STATUS_LABELS: Record<string, string> = { accepted: 'Accepted', declined: 'Declined' };
  const activeFilterChips: FilterChip[] = [
    featureFilter !== defaultFeature && {
      key: 'feature',
      label: 'Feature',
      value: FEATURE_LABELS[featureFilter] ?? featureFilter,
      onRemove: () => { setFeatureFilter(defaultFeature); setPage(0); },
    },
    !!statusFilter && {
      key: 'status',
      label: 'Status',
      value: STATUS_LABELS[statusFilter] ?? statusFilter,
      onRemove: () => { setStatusFilter(''); setPage(0); },
    },
    !!(startDate || endDate) && {
      key: 'date',
      label: 'Consented',
      value: startDate && endDate
        ? `${formatChipDate(startDate)} – ${formatChipDate(endDate)}`
        : startDate
          ? `From ${formatChipDate(startDate)}`
          : `Until ${formatChipDate(endDate)}`,
      onRemove: () => { setStartDate(''); setEndDate(''); setPage(0); },
    },
    ...([['jdId', 'JD ID'], ['jobRole', 'Job Role'], ['device', 'Device'], ['ip', 'IP Address']] as const)
      .filter(([k]) => !!colFilters[k].trim() && (showAssessmentColumns || (k !== 'jdId' && k !== 'jobRole')))
      .map(([k, label]) => ({
        key: k, label, value: colFilters[k],
        onRemove: () => { setColFilters((p) => ({ ...p, [k]: '' })); setPage(0); },
      })),
  ].filter(Boolean) as FilterChip[];

  if (isLoading && !hasLoadedOnce) {
    /* The loaded card's shape: header, then the table from `lg` and record
       cards below it. */
    return (
      <div className="tf-card-soft" aria-busy="true" aria-label="Loading consent logs">
        <div className="px-3 sm:px-6 py-3 sm:py-4 border-b border-gray-200 flex items-center gap-2 sm:gap-3">
          <Skeleton className="h-7 w-7 sm:h-9 sm:w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-3.5 w-80 max-w-full" />
          </div>
        </div>
        <div className={DESKTOP_TABLE_ONLY}>
          <div className="flex items-center gap-6 border-b border-gray-200 dark:border-slate-700 px-4 py-3">
            {['w-24', 'w-28', 'w-20', 'w-16', 'w-20', 'w-20', 'w-24'].map((w, i) => (
              <Skeleton key={i} className={`h-3.5 ${w}`} />
            ))}
          </div>
          <div className="divide-y divide-gray-100 dark:divide-slate-700/60">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-6 px-4 py-3.5">
                <Skeleton className="h-3.5 w-24" />
                <div className="w-28 flex items-center gap-2">
                  <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                  <Skeleton className="h-3.5 flex-1" />
                </div>
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            ))}
          </div>
        </div>
        <div className="tf-record-list lg:hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="tf-record-card space-y-2.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-5 w-20 shrink-0 rounded-full" />
              </div>
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="tf-card-soft">
      <div className="px-3 sm:px-6 py-3 sm:py-4 border-b border-gray-200">
        {/* `gap-3` + `min-w-0` + `shrink-0`, which this row did without while
            the subtitle was "340 consent records". It is a full sentence now,
            and a flex item defaults to `min-width: auto` — it refuses to shrink
            below its content — so on a phone the text pushed the Refresh button
            off the right edge instead of wrapping. `min-w-0` lets the text
            column shrink and the sentence wrap; `shrink-0` keeps the icon chip
            and the button at their own size; the gap stops the two ever
            touching. */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 bg-purple-100 rounded-lg shrink-0">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-purple-600" />
            </div>
            <div className="min-w-0">
              <h2 className="tf-section-title">Candidate Consent Logs</h2>
              {/* The count moved to the toolbar's badge, which also states what
                  the filters narrowed away ("12 of 340"). It stays here in
                  `compact`, where there is no toolbar to carry it. */}
              <p className="tf-body-muted">
                {compact
                  ? `${total} consent records`
                  : 'Every consent a candidate has given or declined, with the record behind it.'}
              </p>
            </div>
          </div>
          <IconButton bare label="Refresh logs"
            onClick={loadLogs}
            disabled={isLoading}
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center shrink-0 self-start text-gray-500 hover:text-gray-600 rounded-lg hover:bg-gray-100"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </IconButton>
        </div>
      </div>

      {/* Search + filters — the shared toolbar, in the host page's one
          position for it.

          What stood here was a hand-built row: a Filters glyph, a status
          select, two date inputs, a Search button and a Clear link, laid out
          and coloured to its own rules. It was the last list on the
          Assessments page still drawing its own, so the search box jumped
          into this card the moment you opened the Consent Logs tab — and it
          had no search box at all, only a button, so the candidate filter
          this component has always sent to the API was unreachable.

          Now: the same `ListToolbar` as every other tab (search, More
          Filters, Reset, count badge, in that order). The fields are the ones
          that were already here, and they now edit a draft in the More Filters
          popup — Apply commits it.

          `compact` (the AI Interview page) had no filter row before and has
          none now. */}
      {!compact && !(moduleEmpty !== undefined ? moduleEmpty && !hasNarrowingFilters : noLogsYet) && (
        <ListToolbarPortal>
          <ListToolbar
            searchValue={emailFilter}
            onSearchChange={(value) => {
              setEmailFilter(value);
              setPage(0);
            }}
            searchPlaceholder="Search by candidate email..."
            // More Filters opens a popup beside the button (a bottom sheet on
            // phones). Its controls edit a draft: Apply commits it, closing
            // without Apply drops it.
            onFiltersOpenChange={(open) => {
              if (open) setFiltersDraft({ feature: featureFilter, status: statusFilter, start: startDate, end: endDate, ...colFilters });
              setShowFilters(open);
            }}
            filtersPopover={
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                  <FilterRangeRow>
                    <div>
                      <label htmlFor="consent-from" className="block tf-caption mb-1.5">
                        Consented from
                      </label>
                      <DateField
                        id="consent-from"
                        value={filtersDraft.start}
                        max={filtersDraft.end || undefined}
                        onChange={(v) => setFiltersDraft((d) => ({ ...d, start: v }))}
                      />
                    </div>

                    <div>
                      <label htmlFor="consent-to" className="block tf-caption mb-1.5">
                        Consented to
                      </label>
                      <DateField
                        id="consent-to"
                        value={filtersDraft.end}
                        min={filtersDraft.start || undefined}
                        onChange={(v) => setFiltersDraft((d) => ({ ...d, end: v }))}
                      />
                    </div>
                  </FilterRangeRow>
                  {/* Feature — only when no host pins it (`defaultFeature`). */}
                  {!defaultFeature && (
                    <div>
                      <label htmlFor="consent-feature" className="block tf-caption mb-1.5">
                        Feature
                      </label>
                      <FilterSelect
                        id="consent-feature"
                        value={filtersDraft.feature}
                        onChange={(v) => setFiltersDraft((d) => ({ ...d, feature: v }))}
                        options={[
                          { value: '', label: 'All features' },
                          ...Object.entries(FEATURE_LABELS).map(([value, label]) => ({ value, label })),
                        ]}
                        className="w-full sm:w-full min-w-0 h-9 data-[size=default]:h-[38px] sm:data-[size=default]:h-[38px] px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="consent-status" className="block tf-caption mb-1.5">
                      Status
                    </label>
                    <FilterSelect
                      id="consent-status"
                      value={filtersDraft.status}
                      onChange={(v) => setFiltersDraft((d) => ({ ...d, status: v }))}
                      options={[
                        { value: '', label: 'All statuses' },
                        { value: 'accepted', label: 'Accepted' },
                        { value: 'declined', label: 'Declined' },
                      ]}
                      className="w-full sm:w-full min-w-0 h-9 data-[size=default]:h-[38px] sm:data-[size=default]:h-[38px] px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                    />
                  </div>


                  {([
                    ['jdId', 'JD ID', 'e.g. JD-014', showAssessmentColumns],
                    ['jobRole', 'Job Role', 'Job title', showAssessmentColumns],
                    ['device', 'Device', 'Desktop, Chrome...', true],
                    ['ip', 'IP Address', 'e.g. 203.0.113', true],
                  ] as const).filter(([, , , show]) => show).map(([k, label, ph]) => (
                    <FilterField key={k} id={`consent-${k}`} label={label}>
                      <input
                        id={`consent-${k}`}
                        type="text"
                        placeholder={ph}
                        value={filtersDraft[k]}
                        onChange={(e) => setFiltersDraft((d) => ({ ...d, [k]: e.target.value }))}
                        className={FILTER_FIELD_CLASS}
                      />
                    </FilterField>
                  ))}
                </div>
                {/* Active filter tags — phones / tablets (desktop shows them on hover). */}
                <FilterChipsPanelLine chips={activeFilterChips} />
              </>
            }
            filtersPopoverFooter={
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={filtersDraft.feature === defaultFeature && !filtersDraft.status && !filtersDraft.start && !filtersDraft.end && !filtersDraft.jdId && !filtersDraft.jobRole && !filtersDraft.device && !filtersDraft.ip}
                  onClick={() => setFiltersDraft({ feature: defaultFeature, status: '', start: '', end: '', jdId: '', jobRole: '', device: '', ip: '' })}
                >
                  Clear all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setFeatureFilter(filtersDraft.feature);
                    setStatusFilter(filtersDraft.status);
                    setStartDate(filtersDraft.start);
                    setEndDate(filtersDraft.end);
                    setColFilters({ jdId: filtersDraft.jdId, jobRole: filtersDraft.jobRole, device: filtersDraft.device, ip: filtersDraft.ip });
                    setPage(0);
                    setShowFilters(false);
                  }}
                >
                  Apply
                </Button>
              </div>
            }
            filtersOpen={showFilters}
            activeFilterCount={(featureFilter !== defaultFeature ? 1 : 0) + (statusFilter ? 1 : 0) + (startDate || endDate ? 1 : 0) + Object.entries(colFilters).filter(([k, v]) => !!v.trim() && (showAssessmentColumns || (k !== 'jdId' && k !== 'jobRole'))).length}
            filtersApplied={featureFilter !== defaultFeature || !!statusFilter || !!startDate || !!endDate || anyColFilter}
            onClearFilters={clearFilters}
            /* Active filter tags: hover popup on More Filters (lg+). */
            filterChips={activeFilterChips}
            className="mb-0"
            countBadge={
              <ListCountBadge
                filtered={total}
                total={Math.max(baselineTotal, total)}
                noun="consent log"
                nounPlural="consent logs"
              />
            }
          />
        </ListToolbarPortal>
      )}

      {/* Nothing to list: the shared ListEmptyState, INSTEAD of the table —
          the message used to sit under a live table header drawn over zero
          rows, which is exactly the drift these shared states exist to stop.
          It picks its own wording: a filter that matched nothing gets "No
          consent logs match …" and a Reset, an empty log gets the plain line.

          The toolbar above stays for a narrowed zero (hidden only when there
          are no logs at all — `noLogsYet`); `clearFilters` here is the same
          handler its Reset calls.

          No `!isLoading` in the test any more. Now that the search box fires
          requests, a refresh over an empty result would otherwise fall through
          to the table and draw a header above no rows for the length of the
          request — the very thing this state replaced. It shows the last
          settled answer instead, and the header's spinner says a newer one is
          on its way. */}
      {loadError && logs.length === 0 ? (
        <LoadErrorState what="consent logs" error={loadError} onRetry={() => { void loadLogs(); }} retrying={isLoading} />
      ) : logs.length === 0 ? (
        <ListEmptyState
          icon={Shield}
          isNarrowed={hasNarrowingFilters}
          query={emailFilter}
          entityLabel="consent log"
          emptyTitle="No consent logs found"
          emptyDescription="Consent records appear here once candidates accept the terms for an assessment or interview."
          onReset={clearFilters}
          illustration={<FolderIconIllustration icon={ShieldCheck} />}
          narrowedIllustration={<FolderIconIllustration icon={FileSearch} />}
        />
      ) : (
        <KeepHeight settled={!isLoading} resetKey={`${limit}-${total}`} className={isLoading ? 'tf-table-refreshing' : undefined} aria-busy={isLoading || undefined}>
        <div className={`overflow-x-auto ${DESKTOP_TABLE_ONLY}`}>
          {/* Every column on screen at every width, the table scrolling
              sideways instead. No height cap and no vertical scroller: the
              page's rows show in full and the pagination below reaches the
              rest. */}
          <table className={`w-full table-auto ${showAssessmentColumns ? 'min-w-[1200px]' : 'min-w-[960px]'}`}>
            <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
              <tr>
                {showAssessmentColumns && <th className="tf-th-cell text-left tf-th">JD ID</th>}
                <th className="tf-th-cell text-left tf-th">{showAssessmentColumns ? 'Job Role' : 'Assessment'}</th>
                {showAssessmentColumns && <th className="tf-th-cell text-left tf-th">Assessment Version</th>}
                <th className="tf-th-cell text-left tf-th">Candidate</th>
                <th className="tf-th-cell text-left tf-th">Feature</th>
                <th className="tf-th-cell text-left tf-th">Status</th>
                <th className="tf-th-cell text-left tf-th">Device</th>
                <th className="tf-th-cell text-left tf-th">IP Address</th>
                <th className="tf-th-cell text-left tf-th">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
              {logs.map((log) => {
                const meta = log.feature_context_id ? assessmentMeta[log.feature_context_id] : undefined;
                return (
                <tr key={log.id} className="transition-colors hover:bg-gray-50 dark:hover:bg-slate-800">
                  {showAssessmentColumns && (
                    <td className="tf-td whitespace-nowrap">
                      {meta?.jdShortId ? (
                        <JobIdBadge>{meta.jdShortId}</JobIdBadge>
                      ) : (
                        <span className="tf-hint">—</span>
                      )}
                    </td>
                  )}
                  {/* Job Role on the Assessments page: the job's own title
                      (`jd_title` on the assessment record), not the
                      assessment's "Doctor - Assessment" title. Until that
                      record has loaded, or if it cannot be read, the
                      assessment title up to its first " - ". Elsewhere the
                      assessment title as it was. No AS- number either way. */}
                  {(() => {
                    const label = showAssessmentColumns
                      ? meta?.jdTitle || (log.assessment_title || '').split(' - ')[0].trim()
                      : log.assessment_title;
                    return (
                      <td className="tf-td">
                        <span
                          className="block max-w-[16rem] truncate tf-row-name"
                          title={label || undefined}
                        >
                          {label || '—'}
                        </span>
                      </td>
                    );
                  })()}
                  {showAssessmentColumns && (
                    <td className="tf-td whitespace-nowrap">
                      {meta?.version ? (
                        <VersionPill kind="assessment" version={meta.version} />
                      ) : (
                        <span className="tf-hint">—</span>
                      )}
                    </td>
                  )}
                  <td className="tf-td">
                    <div className="flex items-center gap-3">
                      <NameAvatar name={log.candidate_name} fallback={log.candidate_email} size="md" />
                      <div className="min-w-0 max-w-[240px]">
                        <p className="tf-row-name truncate" title={log.candidate_name || 'Unknown'}>
                          {log.candidate_name || 'Unknown'}
                        </p>
                        <p className="tf-meta truncate" title={log.candidate_email}>{log.candidate_email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="tf-td whitespace-nowrap">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
                      log.feature_name === 'ASSESSMENT'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-purple-100 text-purple-700'
                    }`}>
                      {log.feature_name === 'ASSESSMENT' ? 'Assessment' : 'AI Interview'}
                    </span>
                  </td>
                  <td className="tf-td whitespace-nowrap">
                    {log.consent_status ? (
                      <div className="flex items-center gap-2 text-sm text-success">
                        <CheckCircle className="w-4 h-4 flex-shrink-0" />
                        Accepted
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-destructive">
                        <XCircle className="w-4 h-4 flex-shrink-0" />
                        Declined
                      </div>
                    )}
                  </td>
                  <td className="tf-td whitespace-nowrap">
                    <div className="flex items-center gap-2 tf-body-secondary">
                      <Monitor className="w-4 h-4 flex-shrink-0" />
                      {log.device_type || 'Unknown'} / {log.browser_name || 'Unknown'}
                    </div>
                  </td>
                  <td className="tf-td whitespace-nowrap">
                    <div className="flex items-center gap-2 tf-body-secondary">
                      <Globe className="w-4 h-4 flex-shrink-0" />
                      {log.ip_address}
                    </div>
                  </td>
                  <td className="tf-td whitespace-nowrap">
                    <div className="flex items-center gap-2 tf-body-secondary">
                      <Calendar className="w-4 h-4 flex-shrink-0" />
                      {new Date(log.created_at).toLocaleDateString()}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MobileRecordList>
          {logs.map((log) => {
            const meta = log.feature_context_id ? assessmentMeta[log.feature_context_id] : undefined;
            const label = showAssessmentColumns
              ? meta?.jdTitle || (log.assessment_title || '').split(' - ')[0].trim()
              : log.assessment_title;
            return (
              <MobileRecordCard
                key={log.id}
                idBadge={showAssessmentColumns && meta?.jdShortId ? <JobIdBadge>{meta.jdShortId}</JobIdBadge> : undefined}
                badges={
                  <>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
                      log.feature_name === 'ASSESSMENT'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-purple-100 text-purple-700'
                    }`}>
                      {log.feature_name === 'ASSESSMENT' ? 'Assessment' : 'AI Interview'}
                    </span>
                    {log.consent_status ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                        <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
                        Accepted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                        <XCircle className="w-3.5 h-3.5 flex-shrink-0" />
                        Declined
                      </span>
                    )}
                  </>
                }
                title={label || '—'}
                titleAddon={showAssessmentColumns && meta?.version ? <VersionPill kind="assessment" version={meta.version} /> : undefined}
                meta={[
                  { icon: <Monitor className="w-3.5 h-3.5 flex-shrink-0" />, label: `${log.device_type || 'Unknown'} / ${log.browser_name || 'Unknown'}` },
                  { icon: <Globe className="w-3.5 h-3.5 flex-shrink-0" />, label: log.ip_address },
                  { icon: <Calendar className="w-3.5 h-3.5 flex-shrink-0" />, label: new Date(log.created_at).toLocaleDateString() },
                ]}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <NameAvatar name={log.candidate_name} fallback={log.candidate_email} size="md" />
                  <div className="min-w-0">
                    <p className="tf-row-name truncate" title={log.candidate_name || 'Unknown'}>
                      {log.candidate_name || 'Unknown'}
                    </p>
                    <p className="tf-meta truncate" title={log.candidate_email}>{log.candidate_email}</p>
                  </div>
                </div>
              </MobileRecordCard>
            );
          })}
        </MobileRecordList>
        </KeepHeight>
      )}

      {/* Candidate Results / Draft / Archived pagination — the shared
          ListPagination, under the table. Hidden while there are no rows,
          as on those tabs. The page stays 0-based here for the API's offset;
          the pager is 1-based. */}
      {logs.length > 0 && (
        <ListPagination
          currentPage={page + 1}
          itemsPerPage={limit}
          totalItems={total}
          onPageChange={(next) => setPage(next - 1)}
          onItemsPerPageChange={(size) => { setLimit(size); setPage(0); }}
          itemLabel="consent logs"
        />
      )}

      {selectedLog && showAuditTrail && (
        <ModalA11y><div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-3 sm:p-6 max-sm:items-end max-sm:p-0">
            <div
              className="fixed inset-0 bg-gray-500 bg-opacity-75"
              onClick={() => {
                setSelectedLog(null);
                setShowAuditTrail(false);
              }}
            />
            <div className="relative bg-white rounded-lg shadow-xl max-w-[95vw] sm:max-w-2xl w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[85dvh] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
              <div className="flex-shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="tf-section-title">Consent Log Details</h3>
                <IconButton bare label="Close"
                  onClick={() => {
                    setSelectedLog(null);
                    setShowAuditTrail(false);
                  }}
                  className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </IconButton>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 sm:py-4 space-y-3 sm:space-y-4">
                <div className="tf-grid-2 [&>div]:min-w-0">
                  <div>
                    <p className="tf-body-muted">Candidate</p>
                    <p className="tf-row-name sm:text-base break-all">{selectedLog.candidate_email}</p>
                  </div>
                  <div>
                    <p className="tf-body-muted">Feature</p>
                    <p className="tf-row-name sm:text-base">{selectedLog.feature_name}</p>
                  </div>
                  <div>
                    <p className="tf-body-muted">Status</p>
                    <p className={`text-sm sm:text-base font-medium ${selectedLog.consent_status ? 'text-success' : 'text-destructive'}`}>
                      {selectedLog.consent_status ? 'Accepted' : 'Declined'}
                    </p>
                  </div>
                  <div>
                    <p className="tf-body-muted">Proctoring Consent</p>
                    <p className="tf-row-name sm:text-base">
                      {selectedLog.proctoring_consent ? 'Yes' : 'No'}
                    </p>
                  </div>
                  <div>
                    <p className="tf-body-muted">IP Address</p>
                    <p className="tf-row-name sm:text-base [overflow-wrap:anywhere]">{selectedLog.ip_address}</p>
                  </div>
                  <div>
                    <p className="tf-body-muted">Device</p>
                    <p className="tf-row-name sm:text-base [overflow-wrap:anywhere]">
                      {selectedLog.device_type} / {selectedLog.browser_name} {selectedLog.browser_version}
                    </p>
                  </div>
                  <div>
                    <p className="tf-body-muted">OS</p>
                    <p className="tf-row-name sm:text-base">
                      {selectedLog.os_name} {selectedLog.os_version}
                    </p>
                  </div>
                  <div>
                    <p className="tf-body-muted">Date</p>
                    <p className="tf-row-name sm:text-base">
                      {formatIST(selectedLog.created_at)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 sm:mt-6">
                  <h4 className="tf-row-name sm:text-base mb-2 sm:mb-3">Audit Trail</h4>
                  <div className="space-y-2">
                    {auditTrail.map((audit) => (
                      <div
                        key={audit.id}
                        className="p-2.5 sm:p-3 bg-gray-50 rounded-lg text-sm"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <span className="font-medium text-gray-900">{audit.action}</span>
                          <span className="tf-meta">
                            {formatIST(audit.created_at)}
                          </span>
                        </div>
                        <p className="text-gray-600 mt-0.5 sm:mt-1 break-all">
                          By {audit.actor_email || 'System'} ({audit.actor_type})
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div></ModalA11y>
      )}
    </div>
  );
}
