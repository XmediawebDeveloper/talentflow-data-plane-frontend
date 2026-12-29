'use client';

import { CheckSquare, FileText, Square, Users } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { scrollHandoffRef } from '@/lib/scrollHandoff';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Job } from '@/lib/types/types';
import type { JDLineageVersion, JDResponse } from '@/lib/services/jdService';
import { formatIST, formatISTDate } from '@/lib/utils/dateUtils';
import { formatJdExperience } from '@/lib/utils/jobExperience';
import {
  formatEmploymentType,
  formatIndustryType,
  getCreationMethodConfig,
  getDisplayStatus,
  getStatusConfig,
  resolveVersionHistoryRows,
} from '@/lib/utils/jobOpeningDisplay';
import { clickableRowProps } from '@/lib/a11y/clickableProps';

/**
 * The columns every surface shows. Select is prepended and Action appended per
 * surface — see `buildColumns`: the Job Openings list has actions and no
 * selection, the Apply to Job dialog is the other way round. "Scored By" is
 * likewise conditional: it only means anything on the Resume Scoring page, so
 * it's included only when that page passes `versionScoredBy` — Job Openings
 * and the Apply to Job dialog never see the column at all.
 *
 * Source (which module produced a score) is NOT one of these columns — a
 * version can carry scores from several different sources at once, so one
 * column per VERSION can't represent that. It's shown per SCORED RESUME
 * instead, in ScoredResumesTable, where each row has its own real answer.
 */
const buildBaseColumns = (showScoredBy: boolean, hideJdDetails: boolean, applicantsLabel: string): { label: string; minW: string }[] => [
  { label: 'Version', minW: 'min-w-[72px]' },
  { label: 'Job Title', minW: 'min-w-[160px]' },
  ...(hideJdDetails ? [] : [
    { label: 'Status', minW: 'min-w-[110px]' },
    { label: 'Experience / Industry', minW: 'min-w-[150px]' },
    { label: 'Location', minW: 'min-w-[120px]' },
    { label: 'Work Mode / Type', minW: 'min-w-[130px]' },
    { label: 'Posted On / By', minW: 'min-w-[130px]' },
    { label: 'Last Updated', minW: 'min-w-[110px]' },
  ]),
  ...(showScoredBy ? [{ label: 'Scored By', minW: 'min-w-[160px]' }] : []),
  { label: applicantsLabel, minW: 'min-w-[90px]' },
];

const buildColumns = (
  selectable: boolean,
  actionable: boolean,
  showScoredBy: boolean,
  extraColumns: ExtraVersionColumn[],
  hideJdDetails: boolean,
  applicantsLabel: string,
) => [
  ...(selectable ? [{ label: 'Select', minW: 'min-w-[64px]' }] : []),
  ...buildBaseColumns(showScoredBy, hideJdDetails, applicantsLabel),
  ...extraColumns.map(({ label, minW }) => ({ label, minW })),
  ...(actionable ? [{ label: 'Action', minW: 'min-w-[64px]' }] : []),
];

/**
 * A column a host adds after the shared ones, before Action.
 *
 * For a fact that belongs to THAT surface rather than to job versions in
 * general — the assessment each JD version does or does not have, on the
 * assessment JD picker. Kept as a column rather than crammed into the Action
 * cell so the table still reads as a table, and optional so every other host
 * renders exactly the columns it did before.
 */
export interface ExtraVersionColumn {
  label: string;
  minW: string;
  render: (versionJob: Job) => ReactNode;
}

interface JobVersionHistoryPanelProps {
  /** The latest-version row this history hangs off. */
  job: Job;
  /** Lineage for this job, or undefined while it is still being fetched. */
  versions: JDLineageVersion[] | undefined;
  loading: boolean;
  versionDetails: Record<string, JDResponse>;
  versionApplicants: Record<string, number>;
  /**
   * Who most recently scored a resume against each version, and when —
   * renders as a "Scored By" column just before Applicants. Omit it (the
   * default) and the column is dropped entirely, header included: only the
   * Resume Scoring page's version history has anything meaningful to put
   * there. `null` means the version has never been scored; an unset key means
   * still loading.
   */
  versionScoredBy?: Record<string, { name: string; scoredAt: string; source?: string } | null>;
  /**
   * The Action cell for one version, built from a Job-shaped stand-in pointed
   * at THAT version's id — so a host's existing per-job handlers work unchanged.
   * Omit it and the Action COLUMN itself is dropped, header included: the Apply
   * to Job dialog has no per-version actions, and an always-present empty
   * column there was just a dead pinned strip.
   */
  renderAction?: (versionJob: Job) => ReactNode;
  /**
   * Turns on the Select column: one radio per version row, so a specific
   * version can be picked instead of the latest. The argument is the same
   * Job-shaped stand-in `renderAction` receives, pointed at that version's id,
   * which is what the caller then acts on.
   *
   * Only published versions are offered — a draft or archived version cannot
   * receive candidates, so its radio is disabled with the reason attached
   * rather than hidden.
   */
  onSelectVersion?: (versionJob: Job) => void;
  /** Which version is currently picked, if any — the checked radio. */
  selectedVersionId?: string | null;
  /**
   * Keep the LATEST version's row when the Select column is on.
   *
   * Off by default, because on most selectable surfaces the row this panel
   * hangs off is itself a radio for the latest version, and listing it again
   * would put two radios on screen for one pick. The assessment JD picker sets
   * it: its table carries an Assessment column and a per-version Create action
   * that have to answer for v3 beside v2 and v1, so the latest row cannot be
   * dropped. A host that turns this on must keep its own card radio in a
   * SEPARATE `radioGroupName`, or the browser will strip the checked state off
   * one of the two inputs that represent the same pick.
   */
  keepLatestWhenSelectable?: boolean;
  /**
   * Per-version veto on selection, replacing the panel's default
   * published-only rule. Return `null` where the version can be picked, or the
   * reason it cannot — which becomes the disabled radio's tooltip.
   *
   * Assessments are built against drafts as freely as against published
   * versions, and are blocked instead by a version already having one, so that
   * surface answers this question for itself.
   */
  versionSelectionState?: (versionJob: Job) => string | null;
  /** Tooltip on a selectable version's radio. Defaults to "Apply to vN". */
  selectHint?: (versionJob: Job) => string;
  /**
   * Turn every radio off without dropping the column — set when the host has
   * already committed the pick elsewhere (another job is chosen in the Apply to
   * Job dialog), so this table stays legible and consistent with the row above
   * it instead of quietly offering a pick that would override that choice.
   */
  selectionDisabled?: boolean;
  /** Why selection is off, for the disabled radios' tooltip. */
  selectionDisabledReason?: string;
  /**
   * Radio group name. Share it with the caller's other radios (the job rows in
   * the Apply to Job dialog) and picking a version un-picks whatever else was
   * chosen, at the browser level as well as in state.
   */
  radioGroupName?: string;
  /** Where a version's title links to. Defaults to its Job Details page. */
  versionHref?: (versionId: string) => string;
  /**
   * Open version links in a new tab. Set inside a dialog, where following a
   * link in place would throw away whatever the user had selected.
   */
  openInNewTab?: boolean;
  /** Row click — omitted inside a dialog, where the title link is the way in. */
  onRowClick?: (versionId: string) => void;
  /**
   * Drop the row's hover flourish — the job-title text scaling up under the
   * cursor. Set where the rows are things you click to SELECT rather than to
   * navigate: on a selectable row that little scale reads as the control
   * twitching when you tick it.
   */
  staticRows?: boolean;
  /**
   * Status the host knows a version is now in, by version id — applied over
   * whatever the cached lineage says.
   *
   * The lineage is fetched once and cached, so a version whose status the host
   * has just changed (Archive, Disable, Unarchive, Re-enable from the row's own
   * menu) would keep rendering the status it was fetched with until the panel is
   * reopened. The host sets an entry here only AFTER the backend confirmed the
   * change, so this can only ever show a status the database actually holds.
   *
   * Keyed by version id, so it moves exactly one row and leaves every sibling
   * version alone.
   */
  statusOverrides?: Record<string, string>;
  /** Drop still-drafted versions from the chain — see resolveVersionHistoryRows. */
  publishedOnly?: boolean;
  /** With `publishedOnly`: still list every archived/disabled version
   *  (unselectable) instead of only those that were scored. */
  includeInactiveVersions?: boolean;
  /**
   * Render the job role as plain text instead of a link to Job Details.
   *
   * Opt-in, so every surface that reads this table as a way INTO a job keeps
   * its navigation untouched. Create Assessment opts in: there the table is a
   * picker mid-task, and a link out of a half-made assessment is a trapdoor
   * rather than a route. The Eye action in the same row is how a version gets
   * read there — in a popup, without leaving the page.
   */
  plainTitle?: boolean;
  /**
   * With `onSelectVersion`: clicking a version's row — its job title included —
   * picks that version, exactly as its radio does, instead of the title
   * linking to the JD page. For a picker page where the rows ARE the choice
   * (AI Talent Match's job picker). An unpickable version's row does nothing.
   */
  selectOnRowClick?: boolean;
  /** Host-specific columns, inserted after the shared ones and before Action. */
  extraColumns?: ExtraVersionColumn[];
  /**
   * Pin the Version column to the left edge while the table scrolls
   * sideways, the same way Select/Action already pin. Resume Scoring's job
   * list turns this on: that table is wide enough that scrolling right to
   * read Scored By/Applicants otherwise loses track of which version a row
   * even is. Off by default — Job Openings and the Apply to Job dialog keep
   * Version as an ordinary column, and neither host sets this alongside a
   * Select column (the two would fight over the left edge).
   */
  stickyVersionColumn?: boolean;
  /**
   * Drop the JD's own descriptive columns — Status, Experience / Industry,
   * Location, Work Mode / Type, Posted On / By and Last Updated. Resume Scoring opts in:
   * its job rows no longer repeat the JD's details, so the version table under
   * them doesn't either. Off by default; every other host is unchanged.
   */
  hideJdDetails?: boolean;
  /** The count column's heading ("Scored" on Resume Scoring). */
  applicantsLabel?: string;
  /**
   * Multi-select checkboxes in the Version cell, for bulk actions (Job
   * Openings). Separate from the single-pick Select radio column above.
   */
  checkedVersionIds?: Set<string>;
  onToggleVersionChecked?: (versionJob: Job) => void;
}

/**
 * Version History, expanded in place under a job row.
 *
 * The columns mirror the main list's, so a version row reads like the job row
 * above it. Every cell is real data — lineage fields plus the version's own JD
 * record; anything still loading or unavailable shows a dash, never a
 * placeholder.
 *
 * Shared by the Job Openings list and the Apply to Job dialog: one table, so
 * the history a recruiter reads is the same in both places.
 */
export default function JobVersionHistoryPanel({
  job,
  versions,
  loading,
  versionDetails,
  versionApplicants,
  versionScoredBy,
  renderAction,
  onSelectVersion,
  selectedVersionId = null,
  keepLatestWhenSelectable = false,
  versionSelectionState,
  selectHint = (versionJob) => `Apply to v${versionJob.versionNumber ?? 1}`,
  selectionDisabled = false,
  selectionDisabledReason,
  radioGroupName = 'job-version-selection',
  versionHref = (id) => `/recruitment/job-details?id=${id}`,
  openInNewTab = false,
  onRowClick,
  staticRows = false,
  statusOverrides,
  publishedOnly = false,
  includeInactiveVersions = false,
  plainTitle = false,
  selectOnRowClick = false,
  extraColumns = [],
  stickyVersionColumn = false,
  hideJdDetails = false,
  applicantsLabel = 'Applicants',
  checkedVersionIds,
  onToggleVersionChecked,
}: JobVersionHistoryPanelProps) {
  const columns = buildColumns(!!onSelectVersion, !!renderAction, !!versionScoredBy, extraColumns, hideJdDetails, applicantsLabel);
  /* Which versions this table lists: the WHOLE chain — v1, v2 … up to and
     including the latest.

     The latest used to be dropped here, on the reasoning that the row this
     panel hangs off already IS the latest, so listing it again duplicated what
     the user was looking at. In practice that left the history reading as an
     incomplete story: a job at v2 showed a Version History of "v1" alone, with
     no row for the version actually live. The version the whole lineage leads
     up to belongs in its own history, marked as the latest (see `isLatest` per
     row below) so it is never mistaken for one of the superseded ones.

     Deduplicated by version NUMBER rather than id: a republished JD can report
     several entries sharing one version number — republishing bumps
     current_version, not the lineage version — and those are one version, not
     several. The first entry for a number wins.

     Sorted newest-first, so the table opens on the live version — v3 (Latest)
     → v2 → v1. The version a recruiter is most likely to want is the one they
     read without scrolling, and it matches the rest of the page, where the
     newest thing is always at the top.

     No status test: the latest is listed whatever it is, so a Published latest
     and a Republished one (the same DB status — `getDisplayStatus` below derives
     the "Republished" label from current_version) both appear without either
     being special-cased.

     Resolution itself (dedup by version number, newest-first sort, isLatest)
     lives in `resolveVersionHistoryRows` — shared with the compact
     JobVersionHistoryCards on Resume Scoring's grid view, so both always
     render the identical chain. The `excludeId` exception below is specific to
     CONTROL surfaces: in the Apply to Job dialog the row above this table is
     itself a radio for this same version, and selection is keyed on the job
     id — so listing it here would put two checked radios on screen for one
     pick. A read-only table has no such clash, which is why this is gated on
     selection mode rather than applied everywhere. */
  const jobVersions = resolveVersionHistoryRows(job, versions, {
    excludeId: onSelectVersion && !keepLatestWhenSelectable ? job.id : undefined,
    publishedOnly,
    versionApplicants,
    includeInactive: includeInactiveVersions,
  });

  /* Everything a version row shows, worked out once — the table (sm and up)
     and the phone cards below read the same values, so they cannot drift. */
  const rowModels = jobVersions.map((version) => {
      /* Lineage rows carry the raw DB status ('published'); the status
         helpers speak the Job type's capitalised form. */
      const rawStatus = statusOverrides?.[version.id] || version.status || '';
      const { isLatest } = version;
      const versionStatus = getDisplayStatus(
        rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase(),
        version.current_version,
      );
      const versionStatusConfig = getStatusConfig(versionStatus);
      /* A Job-shaped stand-in pointed at THIS version's id, so a
         host's Action menu reuses the exact handlers its job rows
         call — no duplicate logic. The plain capitalised status (not
         the display label, which can read "Republished") drives the
         same per-status gates. */
      const versionPlainStatus = rawStatus
        ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase()
        : job.status;
      const versionJob: Job = {
        ...job,
        id: version.id,
        title: version.title || job.title,
        status: versionPlainStatus as Job['status'],
        currentVersion: version.current_version ?? job.currentVersion,
        versionNumber: version.version_number,
      };
      const detail = versionDetails[version.id];
      const experienceText = detail
        ? formatJdExperience({
            jobLevel: detail.job_level || detail.experience_level,
            experienceMin: detail.experience_min,
            experienceMax: detail.experience_max,
          })
        : '';
      const postedOn = version.published_at || detail?.published_at || version.created_at || detail?.created_at;
      const lastUpdated = detail?.updated_at || version.published_at || version.created_at;
      const locationText =
        detail?.location
        || (detail?.locations || []).map((loc) => loc?.city).filter(Boolean).join(', ');
      const isSelected = !!onSelectVersion && selectedVersionId === version.id;
      /* Only a published version can receive candidates — the same
         rule the dialog's job list is built on, applied per version
         here so a draft in the history can't be picked. A host that
         answers this question itself (`versionSelectionState`)
         replaces the rule outright: the assessment picker builds
         against drafts, and blocks on an existing assessment
         instead. */
      const hostVeto = versionSelectionState ? versionSelectionState(versionJob) : undefined;
      const selectableByRule =
        hostVeto === undefined ? versionPlainStatus === 'Published' : hostVeto === null;
      const selectable = selectableByRule && !selectionDisabled;
      const notSelectableReason = selectionDisabled
        ? selectionDisabledReason
        : hostVeto ?? (versionPlainStatus === 'Disabled' || versionPlainStatus === 'Archived'
          ? `This version is ${versionPlainStatus} — only published versions can be selected`
          : 'Only published versions can receive candidates');
    const isChecked = !!checkedVersionIds?.has(version.id);
    return { isChecked, version, isLatest, versionStatus, versionStatusConfig, versionPlainStatus, versionJob, detail, experienceText, postedOn, lastUpdated, locationText, isSelected, selectable, notSelectableReason };
  });

  /* What a click on a version's row does: the host's onRowClick, or — under
     selectOnRowClick — pick that version as its radio would (pickable ones
     only). Undefined = the row is not clickable. */
  const selectsOnRowClick = selectOnRowClick && !!onSelectVersion;
  const titleIsPlain = plainTitle || selectsOnRowClick;
  const rowActivation = (versionId: string, versionJob: Job, selectable: boolean): (() => void) | undefined =>
    onRowClick ? () => onRowClick(versionId)
      : selectsOnRowClick && selectable ? () => onSelectVersion?.(versionJob)
      : undefined;

  /* Same Square / CheckSquare icons as the job rows' own checkbox. */
  const renderVersionCheckbox = (versionJob: Job, isChecked: boolean) => onToggleVersionChecked && (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggleVersionChecked(versionJob); }}
      title={isChecked ? 'Deselect' : 'Select'}
      aria-pressed={isChecked}
      className="flex items-center flex-shrink-0"
    >
      {isChecked
        ? <CheckSquare className="w-4 h-4 text-brand-blue" />
        : <Square className="w-4 h-4 text-gray-500 hover:text-brand-blue" />}
      <span className="sr-only">Select version v{versionJob.versionNumber ?? 1}</span>
    </button>
  );

  return (
    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-700">
      <div className="flex items-center gap-2 mb-2.5">
        <FileText className="w-4 h-4 text-brand-blue" />
        <p className="tf-row-title">Version History</p>
      </div>
      {loading && !versions ? (
        <div className="space-y-2.5" role="status" aria-label="Loading versions">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-lg border border-gray-200 dark:border-slate-700 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-10 rounded-md motion-reduce:animate-none" />
                <Skeleton className="h-4 w-48 max-w-full motion-reduce:animate-none" />
                <Skeleton className="ml-auto h-5 w-16 rounded-full motion-reduce:animate-none" />
              </div>
              <Skeleton className="h-3 w-2/3 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : jobVersions.length === 0 ? (
        <p className="py-2 tf-meta">No versions recorded for this job.</p>
      ) : (
        /* One shell owns BOTH scroll axes (x on narrow screens, y past 3 rows),
           so header and body live in one <table> and their columns can never
           drift apart. The y-cap only exists when there are more than 3
           versions: header (~37px) + 3 typical two-line rows (~66px each). The
           header row is sticky top; the Action column is sticky right; the
           Action HEADER is pinned on both axes so the corner never scrolls
           away. The brand-tinted border marks this as the ACTIVE version table
           — it only exists while View Versions is open. */
        <>
        {/* Phones + tablets: one compact card per version instead of the
            640-960px table. Header line (select, vN, Latest, status, actions),
            the title, then every value under its own small label in an aligned
            grid: 2 columns on phones, 3 from sm, 4 from md. Same values
            (rowModels), same radio / checkbox / actions as the table. */}
        <div
          ref={scrollHandoffRef}
          className={`lg:hidden tf-ver-list ${
            jobVersions.length > 3 ? 'overflow-y-auto max-h-[420px]' : ''
          }`}
        >
          {rowModels.map(({ isChecked, version, isLatest, versionStatus, versionStatusConfig, versionJob, detail, experienceText, postedOn, lastUpdated, locationText, isSelected, selectable, notSelectableReason }) => {
            const activateRow = rowActivation(version.id, versionJob, selectable);
            const scoredInfo = versionScoredBy ? versionScoredBy[version.id] : undefined;
            const scoredLoaded = !!versionScoredBy && Object.prototype.hasOwnProperty.call(versionScoredBy, version.id);
            const dash = <span className="text-gray-400 dark:text-slate-500">—</span>;
            const jobType = [detail?.employment_type, detail?.remote_type]
              .filter(Boolean)
              .map((t) => formatEmploymentType(t as string))
              .join(' · ');
            /* [label, value, full row?] */
            const details: [string, ReactNode, boolean?][] = [
              ...(hideJdDetails ? [] : [
                ['Experience', experienceText || dash],
                ['Industry', detail?.industry_type ? formatIndustryType(detail.industry_type) : dash],
                ['Location', locationText || dash],
                ['Job type', jobType || dash],
                ['Posted on', postedOn ? formatISTDate(postedOn) : dash],
                ['Posted by', detail?.created_by_name || dash],
                ['Last updated', lastUpdated ? formatISTDate(lastUpdated) : dash],
              ] as [string, ReactNode][]),
              [applicantsLabel, (
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500" />
                  {versionApplicants[version.id] ?? '—'}
                </span>
              )],
              ...(versionScoredBy ? [[
                'Scored by',
                scoredInfo
                  ? `${scoredInfo.name}, ${formatIST(scoredInfo.scoredAt)}`
                  : <span className="text-gray-500 dark:text-slate-500 italic">{scoredLoaded ? 'Not scored yet' : '—'}</span>,
                true,
              ] as [string, ReactNode, boolean]] : []),
              ...extraColumns.map(({ label, render }) => [label, render(versionJob)] as [string, ReactNode]),
            ];
            const titleText = version.title || detail?.title || '—';
            return (
              <div
                key={version.id}
                role={activateRow ? 'button' : undefined}
                tabIndex={activateRow ? 0 : undefined}
                onClick={activateRow}
                onKeyDown={activateRow ? (e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateRow(); }
                } : undefined}
                className={`tf-ver-card ${isSelected ? 'tf-ver-card-selected' : isLatest ? 'tf-ver-card-latest' : ''} ${activateRow ? 'cursor-pointer' : ''}`}
              >
                <div className="tf-ver-card-top">
                  {onSelectVersion && (
                    <label
                      className={`flex items-center flex-shrink-0 ${selectable ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                      title={selectable ? selectHint(versionJob) : notSelectableReason}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="radio"
                        name={`${radioGroupName}-m`}
                        checked={isSelected}
                        disabled={!selectable}
                        onChange={() => selectable && onSelectVersion(versionJob)}
                        onClick={() => isSelected && onSelectVersion(versionJob)}
                        className="tf-radio-tinted focus:ring-brand-blue/40 flex-shrink-0"
                      />
                      <span className="sr-only">Select version v{version.version_number ?? 1}</span>
                    </label>
                  )}
                  {renderVersionCheckbox(versionJob, isChecked)}
                  <span className="px-2 py-0.5 rounded-md text-xs font-semibold text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35">
                    v{version.version_number ?? 1}
                  </span>
                  {isLatest && (
                    <span className="px-1.5 py-0.5 rounded-md text-2xs font-semibold uppercase tracking-wide text-white bg-brand-blue ring-1 ring-white/10">
                      Latest
                    </span>
                  )}
                  {!hideJdDetails && (
                    <span className={`inline-flex min-w-0 items-center gap-1 px-2 py-0.5 rounded-full text-xs whitespace-nowrap ${versionStatusConfig.bg} ${versionStatusConfig.text} border ${versionStatusConfig.border}`}>
                      <span className={`tf-ver-dot w-1.5 h-1.5 flex-shrink-0 rounded-full ${versionStatusConfig.dot}`} />
                      <span className="truncate">{versionStatus}</span>
                    </span>
                  )}
                  {renderAction && (
                    <div className="tf-ver-card-actions" onClick={(e) => e.stopPropagation()}>
                      {renderAction(versionJob)}
                    </div>
                  )}
                </div>
                <div className="tf-ver-card-title" title={titleText}>
                  {titleIsPlain ? titleText : (
                    <Link
                      href={versionHref(version.id)}
                      target={openInNewTab ? '_blank' : undefined}
                      rel={openInNewTab ? 'noopener noreferrer' : undefined}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:text-brand-blue hover:underline"
                    >
                      {titleText}
                    </Link>
                  )}
                </div>
                <dl className="tf-ver-card-grid">
                  {details.map(([label, value, wide]) => (
                    <div key={label} className={`tf-ver-card-field ${wide ? 'tf-ver-card-field-wide' : ''}`}>
                      <dt className="tf-ver-card-label">{label}</dt>
                      <dd className="tf-ver-card-value">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
        <div
          ref={scrollHandoffRef}
          className={`max-lg:hidden overflow-x-auto 2xl:overflow-x-hidden rounded-lg border border-brand-blue/50 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10 dark:bg-slate-900 dark:border-brand-blue/40 dark:ring-brand-blue/25 dark:shadow-black/20 ${
            jobVersions.length > 3 ? 'overflow-y-auto max-h-[240px]' : ''
          }`}
        >
          <table className={`w-full ${hideJdDetails ? 'min-w-[640px]' : 'min-w-[960px]'} text-left`}>
            <thead>
              {/* The bottom hairline is an inset shadow, not border-b —
                  collapsed-table borders detach from sticky cells and would
                  scroll away with the body. The background is on every th, NOT
                  on the tr: a sticky th only carries a background painted on
                  the cell itself, and a bg-less th lets body text show
                  through. */}
              <tr>
                {columns.map(({ label, minW }) => (
                  <th
                    key={label}
                    /* z order, back to front: body cells (auto) < sticky
                       Select/Action td (5) < sticky header (7) < their pinned
                       corners (8) — so rows slide under the header and the
                       header slides under nothing. Select pins left, Action
                       right; both stay reachable while the table scrolls
                       sideways. */
                    className={`sticky top-0 py-2.5 px-3 text-xs text-gray-600 whitespace-nowrap bg-white dark:bg-slate-900 dark:text-slate-300 ${hideJdDetails ? 'font-semibold' : 'font-semibold'} ${minW} ${
                      label === 'Action'
                        ? 'right-0 z-[8] shadow-[inset_0_-1px_0_var(--raw-e5e7eb),-1px_0_0_0_var(--raw-e5e7eb)] dark:shadow-[inset_0_-1px_0_var(--raw-334155),-1px_0_0_0_var(--raw-334155)]'
                        : label === 'Select' || (label === 'Version' && stickyVersionColumn)
                          ? 'left-0 z-[8] shadow-[inset_0_-1px_0_var(--raw-e5e7eb),1px_0_0_0_var(--raw-e5e7eb)] dark:shadow-[inset_0_-1px_0_var(--raw-334155),1px_0_0_0_var(--raw-334155)]'
                          : 'z-[7] shadow-[inset_0_-1px_0_var(--raw-e5e7eb)] dark:shadow-[inset_0_-1px_0_var(--raw-334155)]'
                    }`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
              {rowModels.map(({ isChecked, version, isLatest, versionStatus, versionStatusConfig, versionPlainStatus, versionJob, detail, experienceText, postedOn, lastUpdated, locationText, isSelected, selectable, notSelectableReason }) => {
                const activateRow = rowActivation(version.id, versionJob, selectable);
                return (
                  /* NO transform on the row itself: a transformed <tr> becomes
                     the containing block for its cells, which silently kills
                     position:sticky on the pinned Action cell. The hover pop
                     lives on the Job Title text instead (group-hover below). */
                  <tr key={version.id} {...(activateRow ? clickableRowProps : {})}
                    /* The latest version carries a faint brand tint, so it
                       reads as the live one among the superseded rows. Kept
                       below the selected tint, which is the state the user just
                       acted on, and light enough that the pinned Action/Select
                       cells' own backgrounds still sit cleanly over it. */
                    className={`group transition-colors duration-200 ease-out ${
                      isSelected
                        ? 'bg-brand-blue/[0.07] dark:bg-brand-blue/[0.14]'
                        : isLatest
                          ? 'bg-brand-blue/[0.025] hover:bg-brand-blue/[0.05] dark:bg-brand-blue/[0.06] dark:hover:bg-brand-blue/[0.1]'
                          : 'hover:bg-brand-blue/[0.03] dark:hover:bg-brand-blue/[0.08]'
                    } ${activateRow ? 'cursor-pointer' : ''}`}
                    onClick={activateRow}
                  >
                    {onSelectVersion && (
                      /* Pinned left, mirroring the Action column's treatment on
                         the surfaces that have one: opaque background so cells
                         sliding underneath never show through, plus the hairline
                         that makes it read as floating over them. */
                      <td
                        /* Solid colour, not the row's own translucent
                           `bg-brand-blue/[x]`: a sticky cell needs an opaque
                           background so cells sliding underneath during
                           horizontal scroll never show through. #eff3f9 per
                           spec, static — not just on hover — so the cell
                           reads the same whether the row is being hovered
                           or not. */
                        className={`py-2.5 px-3 whitespace-nowrap align-middle sticky left-0 z-[5] shadow-[1px_0_0_0_var(--raw-e5e7eb)] transition-colors duration-200 dark:shadow-[1px_0_0_0_var(--raw-334155)] ${
                          isSelected
                            ? 'bg-[var(--raw-eef2fb)] dark:bg-slate-800'
                            : 'bg-[var(--raw-eff3f9)] dark:bg-slate-900'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <label
                          /* An unpickable radio is dimmed as well as disabled —
                             a greyed native control alone is easy to miss on a
                             table where every other row still ticks. */
                          className={`flex items-center ${selectable ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                          title={selectable ? selectHint(versionJob) : notSelectableReason}
                        >
                          <input
                            type="radio"
                            name={radioGroupName}
                            checked={isSelected}
                            disabled={!selectable}
                            onChange={() => selectable && onSelectVersion(versionJob)}
                            /* Clicking the picked one lets go of it, the same
                               way the job rows behave. */
                            onClick={() => isSelected && onSelectVersion(versionJob)}
                            /* Same size, colour and focus ring as the job
                               rows' own radio, so a version tick and a job tick
                               read as the same control. .tf-radio-tinted
                               (globals.css) — see that radio's own comment for
                               why this is a plain CSS rule rather than a
                               Tailwind arbitrary-value class. */
                            className="tf-radio-tinted focus:ring-brand-blue/40 flex-shrink-0"
                          />
                          <span className="sr-only">
                            Select version v{version.version_number ?? 1}
                          </span>
                        </label>
                      </td>
                    )}
                    <td className={`py-2.5 px-3 whitespace-nowrap align-middle ${
                      stickyVersionColumn
                        /* Opaque (not the row's own translucent tint) so cells
                           sliding underneath never show through — but plain
                           white/slate, NOT the #eff3f9 tint, which is
                           reserved for the Select column so the two sticky
                           columns don't read as one merged block. */
                        ? 'sticky left-0 z-[5] bg-white shadow-[1px_0_0_0_var(--raw-e5e7eb)] transition-colors duration-200 dark:bg-slate-900 dark:shadow-[1px_0_0_0_var(--raw-334155)]'
                        : ''
                    }`}>
                      <span className="inline-flex items-center gap-1.5">
                        {renderVersionCheckbox(versionJob, isChecked)}
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35">
                          v{version.version_number ?? 1}
                        </span>
                        {/* Marks the live version, so the row added to the
                            bottom of the chain is never read as just another
                            superseded one. */}
                        {isLatest && (
                          <span className="px-1.5 py-0.5 rounded-md text-2xs font-semibold uppercase tracking-wide text-white bg-brand-blue ring-1 ring-white/10">
                            Latest
                          </span>
                        )}
                      </span>
                    </td>
                    <td
                      className="p-0 tf-body max-w-[220px] overflow-hidden align-middle"
                      title={version.title || detail?.title || ''}
                    >
                      {/* The job role pops on row hover — a gentle scale from
                          the left edge. Scoped to this span so the sticky
                          Action column is unaffected.

                          Under `plainTitle` the same cell renders without the
                          link: identical padding and truncation, so the column
                          keeps its metrics and only the navigation goes. */}
                      {titleIsPlain ? (
                        <span className="block h-full w-full py-2.5 px-3">
                          <span className={`inline-block max-w-full truncate ${
                            staticRows ? '' : 'transform-gpu transition-transform duration-200 ease-out origin-left group-hover:scale-105'
                          }`}>
                            {version.title || detail?.title || '—'}
                          </span>
                        </span>
                      ) : (
                        <Link
                          href={versionHref(version.id)}
                          target={openInNewTab ? '_blank' : undefined}
                          rel={openInNewTab ? 'noopener noreferrer' : undefined}
                          onClick={(e) => e.stopPropagation()}
                          className="block h-full w-full py-2.5 px-3 hover:text-brand-blue hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                        >
                          <span className={`inline-block max-w-full truncate ${
                            staticRows ? '' : 'transform-gpu transition-transform duration-200 ease-out origin-left group-hover:scale-105'
                          }`}>
                            {version.title || detail?.title || '—'}
                          </span>
                        </Link>
                      )}
                    </td>
                    {!hideJdDetails && (
                    <td className="tf-td whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${versionStatusConfig.bg} ${versionStatusConfig.text} border ${versionStatusConfig.border}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${versionStatusConfig.dot}`} />
                          {versionStatus}
                        </span>
                        {/* AI / Manual — same badge the job rows carry, from
                            this version's own record. Rendered only once the
                            detail fetch lands so a loading row doesn't claim
                            "Manual" by default. */}
                        {detail && (() => {
                          const methodConfig = getCreationMethodConfig(detail.creation_method);
                          return (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${methodConfig.bg} ${methodConfig.text} border ${methodConfig.border}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${methodConfig.dot}`} />
                              {methodConfig.label}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    )}
                    {!hideJdDetails && (<>
                    {/* Experience / Industry — one column, stacked, same
                        space-saving treatment as Posted On / By below.
                        Industry runs through the same formatter as the job rows
                        so it never shows the raw snake_case value. */}
                    <td className="tf-td whitespace-nowrap">
                      <div className="tf-body">
                        {experienceText || '—'}
                      </div>
                      <div
                        className="tf-meta max-w-[180px] truncate"
                        title={detail?.industry_type ? formatIndustryType(detail.industry_type) : ''}
                      >
                        {detail?.industry_type ? formatIndustryType(detail.industry_type) : '—'}
                      </div>
                    </td>
                    {/* Location — this version's own record; single field
                        first, else the cities from the locations list. */}
                    <td
                      className="tf-td tf-body whitespace-nowrap max-w-[160px] truncate"
                      title={locationText || ''}
                    >
                      {locationText || '—'}
                    </td>
                    {/* Work Mode / Type — stacked: employment type over remote
                        mode, from this version's own record. A missing half
                        simply drops out; nothing is invented. */}
                    <td className="tf-td whitespace-nowrap">
                      <div className="tf-body">
                        {detail?.employment_type ? formatEmploymentType(detail.employment_type) : '—'}
                      </div>
                      {detail?.remote_type && (
                        <div className="tf-meta">
                          {formatEmploymentType(detail.remote_type)}
                        </div>
                      )}
                    </td>
                    {/* Posted On / By — one column, date over author, so the
                        table stays narrower without dropping either fact. */}
                    <td className="tf-td whitespace-nowrap">
                      <div className="tf-body">
                        {postedOn ? formatISTDate(postedOn) : '—'}
                      </div>
                      <div className="tf-meta max-w-[160px] truncate" title={detail?.created_by_name || ''}>
                        {detail?.created_by_name || '—'}
                      </div>
                    </td>
                    <td className="tf-td tf-body whitespace-nowrap">
                      {lastUpdated ? formatISTDate(lastUpdated) : '—'}
                    </td>
                    </>)}
                    {versionScoredBy && (() => {
                      /* Unset key = still loading; explicit null = loaded and
                         genuinely never scored — those read differently, so
                         they're not collapsed into one fallback. */
                      const scoredByLoaded = Object.prototype.hasOwnProperty.call(versionScoredBy, version.id);
                      const info = versionScoredBy[version.id];
                      return (
                        <td className="tf-td whitespace-nowrap">
                          {info ? (
                            <div className="tf-body">
                              <div className="truncate max-w-[170px]" title={info.name}>
                                Scored by {info.name}
                              </div>
                              <div className="tf-meta">
                                {formatIST(info.scoredAt)}
                              </div>
                            </div>
                          ) : (
                            <span className="tf-body-muted">
                              {scoredByLoaded ? 'Not scored yet' : '—'}
                            </span>
                          )}
                        </td>
                      );
                    })()}
                    <td className="tf-td whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 tf-body">
                        <Users className="w-4 h-4 text-gray-500 dark:text-slate-500" />
                        {/* Resumes scored against this version. Dash only while
                            the count is still in flight (or if it failed) — a
                            real zero prints as 0. */}
                        {versionApplicants[version.id] ?? '—'}
                      </span>
                    </td>
                    {extraColumns.map(({ label, render }) => (
                      <td key={label} className="tf-td whitespace-nowrap">
                        {render(versionJob)}
                      </td>
                    ))}
                    {renderAction && (
                      /* Action — pinned right so it stays reachable while the
                         table scrolls sideways. Opaque background (plus a solid
                         hover tint matching the row's translucent one) so
                         content sliding underneath never shows through; the
                         left hairline makes it read as floating over the
                         scrolling cells. */
                      <td className="tf-td whitespace-nowrap sticky right-0 z-[5] bg-[var(--raw-eff3f9)] shadow-[-1px_0_0_0_var(--raw-e5e7eb)] transition-colors duration-200 dark:bg-slate-900 dark:shadow-[-1px_0_0_0_var(--raw-334155)]">
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {renderAction(versionJob)}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
