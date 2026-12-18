'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import {
  AlertTriangle, Calendar, Check, ChevronLeft, ChevronRight, Eye, FileText, Folder, GitBranch, Info, Loader2,
  Mail, RefreshCw, Trash2, User, UserPlus,
} from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';

/**
 * "Resume Update Detected" — ONE look for both places a newer resume of an
 * existing candidate is decided:
 *   - a single upload (DuplicateResumeModal), one resume;
 *   - Upload History's New version rows (BulkVersionResolutionModal), one or
 *     several held files.
 * With several, one action covers them all and any single resume can be
 * given its own (Discard / Overwrite / New version) on its row; the list
 * shows 5 at a time with a pager.
 * This is the panel only (no backdrop); each host wraps it in its overlay.
 */

export type ResumeUpdateAction = 'discard' | 'overwrite' | 'version';

export interface ResumeUpdateSide {
  fileName: string;
  fileSize?: string;
  uploadDate?: string;
  uploadedBy?: ReactNode;
  location?: string;
  version?: number;
}

export interface ResumeUpdateItem {
  key: string;
  candidateName: string;
  email?: string;
  existing: ResumeUpdateSide;
  incoming: ResumeUpdateSide;
  /** This candidate already has the most versions allowed — no new version for it. */
  versionLimitReached?: boolean;
  /** Another recruiter's version: only its uploader or an admin may overwrite it. */
  overwriteBlocked?: boolean;
}

export interface ResumeUpdateResolution {
  key: string;
  action: ResumeUpdateAction;
}

export interface ResumeUpdatePanelProps {
  items: ResumeUpdateItem[];
  /** The action for every resume (the cards). */
  selectedAction: ResumeUpdateAction | null;
  onSelectAction: (action: ResumeUpdateAction) => void;
  onCancel: () => void;
  /** Each resume with the action it ends up with (its own, else the overall one). */
  onConfirm: (resolutions: ResumeUpdateResolution[]) => void;
  submitting?: boolean;
  /** Single upload: the candidate already has the most versions allowed. */
  versionLimitReached?: boolean;
  maxVersions?: number;
  /** Rows per page in the bulk list. */
  pageSize?: number;
  onPreviewExisting?: (item: ResumeUpdateItem) => void;
  /** Omitted: the new file can't be opened here (held on the server). */
  onPreviewNew?: (item: ResumeUpdateItem) => void;
  onCompare?: (item: ResumeUpdateItem) => void;
  compareLoading?: boolean;
  /** Why Preview New / Compare are off when their handlers are omitted. */
  unavailableReason?: string;
}

const initials = (name: string) =>
  name.split(' ').filter(Boolean).map((n) => n[0]).join('').slice(0, 2).toUpperCase() || '?';

const ACTION_LABEL: Record<ResumeUpdateAction, string> = { discard: 'Discard', overwrite: 'Overwrite', version: 'New version' };
const ACTION_ICON: Record<ResumeUpdateAction, ComponentType<{ className?: string }>> = { discard: Trash2, overwrite: RefreshCw, version: GitBranch };
/* A row's own choice (solid) and the overall one it inherits (tint). */
const ACTION_ON: Record<ResumeUpdateAction, string> = {
  discard: 'bg-brand-blue text-white border-brand-blue',
  overwrite: 'bg-brand-orange text-white border-brand-orange',
  version: 'bg-green-500 text-white border-green-500',
};
const ACTION_INHERITED: Record<ResumeUpdateAction, string> = {
  discard: 'bg-brand-blue/10 text-brand-blue border-brand-blue/30',
  overwrite: 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/30',
  version: 'bg-green-50 text-green-700 border-green-200',
};

/* Label · colon · value on one line, labels at a fixed width so the values line up. */
function DetailRow({ icon: Icon, label, value }: { icon: ComponentType<{ className?: string }>; label: string; value?: ReactNode }) {
  return (
    <div className="flex items-start gap-1.5 py-1.5 text-xs sm:text-[0.8125rem]">
      <Icon className="w-3.5 h-3.5 text-gray-500 flex-shrink-0 mt-px" aria-hidden />
      <span className="w-[4.5rem] sm:w-20 flex-shrink-0 text-gray-500">{label}</span>
      <span className="flex-shrink-0 text-gray-500" aria-hidden>:</span>
      <span className="min-w-0 flex-1 text-gray-900 dark:text-slate-100 [overflow-wrap:anywhere]">{value || '-'}</span>
    </div>
  );
}

function SideCard({ title, tone, side, candidateName, email, onPreview, previewLabel, unavailableReason }: {
  title: string;
  tone: 'existing' | 'new';
  side: ResumeUpdateSide;
  candidateName: string;
  email?: string;
  onPreview?: () => void;
  previewLabel: string;
  unavailableReason?: string;
}) {
  const isNew = tone === 'new';
  return (
    <div className={`rounded-xl border overflow-hidden flex flex-col ${isNew ? 'border-brand-blue/30' : 'border-gray-200 dark:border-slate-700'}`}>
      <div className={`px-3 py-2 border-b flex items-center gap-2 ${isNew ? 'bg-brand-blue/5 border-brand-blue/20' : 'bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700'}`}>
        <FileText className={`w-3.5 h-3.5 ${isNew ? 'text-brand-blue' : 'text-gray-700 dark:text-slate-300'}`} aria-hidden />
        <h3 className={`text-sm font-semibold ${isNew ? 'text-brand-blue' : 'text-gray-900 dark:text-slate-50'}`}>{title}</h3>
        {side.version && side.version > 1 && (
          <span className="tf-badge ml-auto shrink-0 bg-gray-100 text-gray-700">v{side.version}</span>
        )}
      </div>
      <div className="px-3 py-0.5 flex-1 divide-y divide-gray-100 dark:divide-slate-800">
        <DetailRow icon={User} label="Candidate" value={candidateName} />
        <DetailRow icon={Mail} label="Email" value={email} />
        <DetailRow icon={Folder} label="Location" value={side.location} />
        <DetailRow icon={Calendar} label="Upload Date" value={side.uploadDate} />
        <DetailRow icon={UserPlus} label="Upload By" value={side.uploadedBy} />
        <DetailRow icon={FileText} label="File Name" value={side.fileName} />
        <DetailRow icon={Info} label="File Size" value={side.fileSize} />
      </div>
      <button
        type="button"
        onClick={onPreview}
        aria-disabled={!onPreview || undefined}
        title={onPreview ? undefined : unavailableReason}
        className={`flex items-center justify-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-2 text-xs sm:text-sm font-medium text-brand-blue transition-colors ${
          isNew ? 'bg-brand-blue/5' : 'bg-gray-50 dark:bg-slate-800'
        } ${onPreview ? (isNew ? 'hover:bg-brand-blue/10 cursor-pointer' : 'hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer') : 'opacity-50 cursor-not-allowed'}`}
      >
        <Eye className="w-3.5 h-3.5" aria-hidden />
        {previewLabel}
      </button>
    </div>
  );
}

export default function ResumeUpdatePanel({
  items,
  selectedAction,
  onSelectAction,
  onCancel,
  onConfirm,
  submitting = false,
  versionLimitReached = false,
  maxVersions = 5,
  pageSize = 5,
  onPreviewExisting,
  onPreviewNew,
  onCompare,
  compareLoading = false,
  unavailableReason = 'Not available for this upload',
}: ResumeUpdatePanelProps) {
  const count = items.length;
  const many = count > 1;
  const single = !many ? items[0] : undefined;
  const s = many ? 's' : '';

  /* A resume's own action, set on its row; the rest follow the overall one. */
  const [overrides, setOverrides] = useState<Record<string, ResumeUpdateAction>>({});
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  // A list that shrank while on a later page shows its last page.
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  const limitOf = (item: ResumeUpdateItem) => !!item.versionLimitReached || (!many && versionLimitReached);
  const actionOf = (item: ResumeUpdateItem): ResumeUpdateAction | null => overrides[item.key] ?? selectedAction;
  const customised = items.filter((i) => overrides[i.key]).length;
  /* What Confirm would do, and what still stops it. */
  const tally = { discard: 0, overwrite: 0, version: 0 };
  let undecided = 0;
  let blocked = 0;
  let overwriteBlockedCount = 0;
  for (const item of items) {
    const a = actionOf(item);
    if (!a) undecided += 1;
    else if (a === 'version' && limitOf(item)) blocked += 1;
    else if (a === 'overwrite' && item.overwriteBlocked) overwriteBlockedCount += 1;
    else tally[a] += 1;
  }
  const units = tally.overwrite + tally.version;
  const canConfirm = count > 0 && undecided === 0 && blocked === 0 && overwriteBlockedCount === 0 && !submitting;
  const everyAtLimit = count > 0 && items.every(limitOf);
  const everyOverwriteBlocked = count > 0 && items.every((i) => !!i.overwriteBlocked);

  const setRowAction = (key: string, action: ResumeUpdateAction) =>
    setOverrides((prev) => {
      const next = { ...prev };
      // Its own choice again, or the overall one: back to following the overall.
      if (prev[key] === action || (!prev[key] && action === selectedAction)) delete next[key];
      else next[key] = action;
      return next;
    });

  /* The three choices, with what each does to the old and new resume. */
  const unitText = many ? '1 upload unit per resume' : '1 upload unit';
  const OPTIONS: {
    key: ResumeUpdateAction;
    title: string;
    text: string;
    effects: { label: string; value: string; tone: 'muted' | 'bad' | 'good' | 'cost' }[];
    picked: string;
    pickedIcon: string;
    check: string;
    recommended?: boolean;
  }[] = [
    {
      key: 'discard',
      title: `Discard New Resume${s}`,
      text: `Keep the existing resume${s} unchanged. ${many ? 'The new uploads are' : 'The new upload is'} deleted.`,
      effects: [
        { label: 'Old resume', value: 'Unchanged', tone: 'muted' },
        { label: 'New resume', value: 'Deleted', tone: 'bad' },
        { label: 'Storage', value: 'No impact', tone: 'muted' },
      ],
      picked: 'border-brand-blue/40 bg-brand-blue/5', pickedIcon: 'bg-brand-blue text-white', check: 'text-brand-blue',
    },
    {
      key: 'overwrite',
      title: `Overwrite Existing Resume${s}`,
      text: `Replace the old resume${s} with the new one${s}. The original${s} ${many ? 'are' : 'is'} permanently deleted.`,
      effects: [
        { label: 'Old resume', value: 'Deleted', tone: 'bad' },
        { label: 'New resume', value: 'Saved', tone: 'good' },
        { label: 'Consumes', value: unitText, tone: 'cost' },
      ],
      picked: 'border-brand-orange/50 bg-brand-orange/5', pickedIcon: 'bg-brand-orange text-white', check: 'text-brand-orange',
    },
    {
      key: 'version',
      title: `Save as New Version${s}`,
      text: `Keep both the old and new resume${s}. ${many ? 'The new resumes are' : 'The new resume is'} stored as a newer version.`,
      effects: [
        { label: 'Old resume', value: 'Kept', tone: 'good' },
        { label: 'New resume', value: 'Saved as new version', tone: 'good' },
        { label: 'Consumes', value: unitText, tone: 'cost' },
      ],
      picked: 'border-green-500 bg-green-50', pickedIcon: 'bg-green-500 text-white', check: 'text-green-600',
      recommended: true,
    },
  ];
  const toneClass = { muted: 'text-gray-700 dark:text-slate-300', bad: 'text-red-600', good: 'text-green-600', cost: 'text-orange-600' } as const;

  const summary = (['version', 'overwrite', 'discard'] as const)
    .filter((a) => tally[a] > 0)
    .map((a) => `${tally[a]} ${ACTION_LABEL[a].toLowerCase()}`)
    .join(' · ');
  const hint = count === 0
    ? 'No resumes to resolve.'
    : undecided > 0
      ? (many ? `Choose an action for all resumes, or for each of the ${undecided} left.` : 'Choose an action to continue.')
      : blocked > 0
        ? `${blocked} resume${blocked === 1 ? '' : 's'} already ${blocked === 1 ? 'has' : 'have'} ${maxVersions} versions — choose Overwrite or Discard for ${blocked === 1 ? 'it' : 'them'}.`
        : overwriteBlockedCount > 0
          ? `${overwriteBlockedCount} resume${overwriteBlockedCount === 1 ? ' was' : 's were'} uploaded by another recruiter — only they or an admin can overwrite. Choose New version or Discard.`
          : null;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-gray-200 dark:border-slate-700 w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden">
      <div className="flex items-start gap-3 p-3 sm:p-4 border-b border-gray-200 dark:border-slate-700 bg-gradient-to-r from-amber-50 to-orange-50">
        <div className="w-9 h-9 sm:w-10 sm:h-10 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
          <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="tf-section-title">Resume Update Detected</h2>
          <p className="tf-meta mt-0.5">
            {many
              ? `${count} candidates already exist in the system. Choose one action for all, or change it for any single resume.`
              : 'This candidate already exists in the system. Choose how to handle this update.'}
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4">
        {single ? (
          <>
            <div className="flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between px-3 py-2.5 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-200 dark:border-slate-700">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-brand-blue flex items-center justify-center text-white text-xs font-medium flex-shrink-0" aria-hidden>
                  {initials(single.candidateName)}
                </div>
                <div className="min-w-0">
                  <h3 className="tf-row-title truncate" title={single.candidateName}>{single.candidateName}</h3>
                  <p className="tf-meta truncate" title={single.email}>{single.email || '-'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCompare ? () => onCompare(single) : undefined}
                disabled={compareLoading}
                aria-disabled={!onCompare || undefined}
                title={onCompare ? undefined : unavailableReason}
                className={`shrink-0 w-full xs:w-auto inline-flex items-center justify-center gap-1.5 min-h-10 xs:min-h-0 px-3 py-1.5 text-xs sm:text-sm font-medium text-brand-blue border border-brand-blue/30 rounded-lg transition-colors disabled:opacity-60 ${
                  onCompare ? 'hover:bg-brand-blue/5 cursor-pointer' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                {compareLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <GitBranch className="w-4 h-4" aria-hidden />}
                Compare Resumes
              </button>
            </div>

            {/* Existing | New — stacked on phones, side by side from md. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SideCard
                title="Existing Resume" tone="existing" side={single.existing}
                candidateName={single.candidateName} email={single.email}
                onPreview={onPreviewExisting ? () => onPreviewExisting(single) : undefined}
                previewLabel="Preview Existing" unavailableReason={unavailableReason}
              />
              <SideCard
                title="New Resume (Uploading)" tone="new" side={single.incoming}
                candidateName={single.candidateName} email={single.email}
                onPreview={onPreviewNew ? () => onPreviewNew(single) : undefined}
                previewLabel="Preview New" unavailableReason={unavailableReason}
              />
            </div>
          </>
        ) : count > 0 ? (
          /* Several: every resume with its own action (following the overall
             one until changed), 5 a page. */
          <div className="rounded-xl border border-gray-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-brand-blue" aria-hidden />
              <h3 className="tf-row-title">Affected Resumes ({count})</h3>
              {/* Rows given their own action — one click puts them back on the overall one. */}
              {customised > 0 && (
                <span className="tf-meta ml-auto shrink-0">
                  {customised} customised ·{' '}
                  <button
                    type="button"
                    onClick={() => setOverrides({})}
                    disabled={submitting}
                    className="font-medium text-brand-blue hover:underline disabled:opacity-50"
                  >
                    Reset
                  </button>
                </span>
              )}
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {pageItems.map((item) => {
                const own = overrides[item.key];
                const effective = actionOf(item);
                const atLimit = limitOf(item);
                const overwriteOff = !!item.overwriteBlocked;
                const isBlocked = (effective === 'version' && atLimit) || (effective === 'overwrite' && overwriteOff);
                return (
                  <li key={item.key} className={`px-3 py-2 ${isBlocked ? 'bg-red-50' : ''}`}>
                    <div className="flex flex-col gap-2 xs:flex-row xs:items-center">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-full bg-brand-blue flex items-center justify-center text-white text-2xs font-medium flex-shrink-0" aria-hidden>
                          {initials(item.candidateName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="tf-row-name truncate" title={item.candidateName}>{item.candidateName}</span>
                            {atLimit && (
                              <span className="tf-badge shrink-0 bg-gray-100 text-gray-700" title={`Already has ${maxVersions} versions`}>
                                {maxVersions}/{maxVersions}
                              </span>
                            )}
                          </div>
                          <div className="tf-meta truncate flex items-center gap-1" title={item.incoming.fileName}>
                            <FileText className="w-3 h-3 flex-shrink-0" aria-hidden />
                            {item.incoming.fileName}
                          </div>
                        </div>
                      </div>
                      {/* This resume's action: solid = its own, tint = following all. */}
                      <div className="flex items-center gap-1.5 self-end xs:self-auto shrink-0" role="group" aria-label={`Action for ${item.candidateName}`}>
                        {(['discard', 'overwrite', 'version'] as const).map((a) => {
                          const Icon = ACTION_ICON[a];
                          const off = (a === 'version' && atLimit) || (a === 'overwrite' && overwriteOff);
                          const state = own === a ? ACTION_ON[a] : !own && effective === a ? ACTION_INHERITED[a] : 'bg-white dark:bg-slate-900 text-gray-500 border-gray-200 dark:border-slate-700 hover:border-brand-blue/30 hover:text-brand-blue';
                          return (
                            <IconButton
                              bare
                              key={a}
                              label={`${ACTION_LABEL[a]} — ${item.candidateName}`}
                              tooltip={off ? (a === 'overwrite' ? 'Uploaded by another recruiter — only they or an admin can overwrite' : `Already has ${maxVersions} versions — the most allowed`) : own === a ? `${ACTION_LABEL[a]} (this resume) · click to follow all` : ACTION_LABEL[a]}
                              tooltipPosition="top"
                              onClick={() => { if (!off && !submitting) setRowAction(item.key, a); }}
                              aria-pressed={effective === a}
                              aria-disabled={off || submitting || undefined}
                              className={`w-9 h-9 xs:w-8 xs:h-8 inline-flex items-center justify-center rounded-lg border transition-colors ${off ? 'opacity-40 cursor-not-allowed bg-white dark:bg-slate-900 text-gray-400 border-gray-200 dark:border-slate-700' : state}`}
                            >
                              <Icon className="w-4 h-4" aria-hidden />
                            </IconButton>
                          );
                        })}
                      </div>
                    </div>
                    {isBlocked && (
                      <p className="mt-1.5 text-xs text-red-700">
                        {effective === 'overwrite'
                          ? 'Uploaded by another recruiter — choose New version or Discard for this resume.'
                          : `Already has ${maxVersions} versions — choose Overwrite or Discard for this resume.`}
                      </p>
                    )}
                    {own && !isBlocked && (
                      <p className="mt-1 text-2xs text-gray-500">Own choice: {ACTION_LABEL[own]}</p>
                    )}
                  </li>
                );
              })}
            </ul>
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700">
                <span className="tf-meta tabular-nums">
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, count)} of {count}
                </span>
                <div className="flex items-center gap-1.5">
                  <IconButton
                    bare
                    label="Previous page"
                    onClick={() => setPage(Math.max(1, safePage - 1))}
                    disabled={safePage <= 1}
                    className="w-9 h-9 xs:w-8 xs:h-8 inline-flex items-center justify-center rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                  </IconButton>
                  <span className="tf-meta tabular-nums min-w-[3rem] text-center">{safePage} / {totalPages}</span>
                  <IconButton
                    bare
                    label="Next page"
                    onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                    disabled={safePage >= totalPages}
                    className="w-9 h-9 xs:w-8 xs:h-8 inline-flex items-center justify-center rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  </IconButton>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Actions — with several, the one every resume follows unless changed on its row. */}
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-gray-900 dark:text-slate-50">Choose an action{many ? ' for all resumes' : ''}:</h4>
          {OPTIONS.map((opt) => {
            const Icon = ACTION_ICON[opt.key];
            const locked = (opt.key === 'version' && everyAtLimit) || (opt.key === 'overwrite' && everyOverwriteBlocked);
            const isPicked = selectedAction === opt.key && !locked;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => { if (!locked && !submitting) onSelectAction(opt.key); }}
                aria-pressed={isPicked}
                aria-disabled={locked || submitting || undefined}
                className={`w-full px-3 py-2.5 border-2 rounded-lg text-left transition-all ${
                  locked ? 'border-gray-200 dark:border-slate-700 opacity-60 cursor-not-allowed'
                    : isPicked ? opt.picked
                      : 'border-gray-200 dark:border-slate-700 hover:border-brand-blue/30 hover:bg-brand-blue/[0.03]'
                }`}
              >
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    isPicked ? opt.pickedIcon : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400'
                  }`}>
                    <Icon className="w-4 h-4" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h5 className="tf-row-title">{opt.title}</h5>
                        {opt.recommended && !locked && (
                          <span className="tf-badge bg-green-50 text-green-700 ring-1 ring-green-200">Recommended</span>
                        )}
                      </div>
                      {isPicked && <Check className={`w-4 h-4 shrink-0 ${opt.check}`} aria-hidden />}
                    </div>
                    <p className="tf-meta mt-0.5">
                      {locked
                        ? opt.key === 'overwrite'
                          ? `Uploaded by another recruiter — only they or an admin can overwrite ${many ? 'these resumes' : 'it'}. Save as a new version instead.`
                          : `${many ? 'Every one of these candidates already has' : 'This candidate already has'} ${maxVersions} versions — the most allowed. Overwrite or discard instead.`
                        : opt.text}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
                      {opt.effects.map((e) => (
                        <span key={e.label}>{e.label}: <span className={toneClass[e.tone]}>{e.value}</span></span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* What Confirm will do (several), or what is still missing. */}
      {(hint || (many && summary)) && (
        <div className={`px-3 sm:px-4 py-2 border-t text-xs ${hint ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300'}`} role="status">
          {hint ?? (
            <>
              <span className="font-medium">Will apply:</span> {summary}
              {units > 0 && <> · <span className="text-orange-600">{units} upload unit{units === 1 ? '' : 's'}</span></>}
            </>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 xs:flex-row xs:items-center xs:justify-end xs:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-t border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-950">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="tf-btn tf-btn-secondary w-full xs:w-auto min-h-10 xs:min-h-0 px-4 py-2 text-sm text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-brand-blue/30"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            if (!canConfirm) return;
            onConfirm(items.map((item) => ({ key: item.key, action: actionOf(item) as ResumeUpdateAction })));
          }}
          disabled={!canConfirm}
          className="tf-btn tf-btn-primary w-full xs:w-auto min-h-10 xs:min-h-0 px-4 py-2 text-sm bg-brand-blue hover:bg-brand-blue-2 shadow-sm shadow-brand-blue/25 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden />
              Resolving…
            </>
          ) : (
            `Confirm${many ? ` (${count} resumes)` : ''}`
          )}
        </button>
      </div>
    </div>
  );
}
