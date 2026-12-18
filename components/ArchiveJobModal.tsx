'use client';

import {
  Archive,
  Briefcase,
  Info,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { VersionPill } from '@/components/assessments/AllAssessmentsTable';
import type { Job } from '@/lib/types/types';

/**
 * What archiving actually does, spelled out before it happens.
 *
 * Kept as data, not markup: the list renders whatever is here, so adding a
 * fifth consequence is one entry and not a JSX change.
 */
const ARCHIVE_EFFECTS = [
  'Not appear in active job lists.',
  'Stop new candidate flow.',
  'Pause all related automations (AI Talent Match, Scoring, Assessments & AI Interviews).',
  'Keep all existing data safe.',
] as const;

export interface ArchiveJobModalProps {
  isOpen: boolean;
  /**
   * What is being archived, already formatted for the pill — pass
   * `formatJobVersionLabel(job)` so it reads "JD-152 QA Test Engineer V2"
   * exactly as every other surface that names one specific JD version does.
   * For a bulk archive, a summary such as "12 job descriptions".
   */
  jobLabel: string;
  /**
   * The ONE job version being archived. Given, the header names it the way
   * DisableJobModal does — Job ID badge, job name, job version pill — in place
   * of the grey `jobLabel` pill. Bulk archive has no single job and leaves it out.
   */
  job?: Pick<Job, 'job_id' | 'title' | 'versionNumber'> | null;
  /**
   * How many JDs this will archive. Omitted (or 1) is the single-JD wording;
   * anything higher switches the copy to the plural throughout, so the bulk
   * action gets the same warning rather than a second dialog that could drift
   * from this one.
   */
  count?: number;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

/**
 * The confirm shown before a JD is archived, from every surface that archives
 * one — the Job Openings list rows, its grid cards, the version-history rows,
 * the bulk action and the Job Details page. They all render THIS component
 * rather than their own dialog, so the warning cannot drift between them.
 *
 * Visual language is shared with `DisableJobModal` (icon disc + title + JD
 * chip, a tinted callout, a plain bullet list, a reassurance banner, a bordered
 * footer) so the two read as one family of confirm — archive tinted orange,
 * disable tinted red — rather than two different dialogs that happen to sit
 * next to each other in the same menu.
 */
export default function ArchiveJobModal({
  isOpen,
  jobLabel,
  job,
  count = 1,
  onConfirm,
  onCancel,
  isLoading = false,
}: ArchiveJobModalProps) {
  if (!isOpen) return null;

  /* One switch, read by every string below, so the singular and plural wordings
     cannot fall out of step with each other. */
  const many = count > 1;
  const subject = many ? 'these JDs' : 'this JD';

  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200 max-sm:items-end max-sm:p-0">
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] max-w-[95vw] sm:max-w-2xl w-full animate-in zoom-in-95 fade-in duration-200 max-h-[calc(100dvh-2rem)] flex flex-col tf-round-edges max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:zoom-in-100 max-sm:slide-in-from-bottom motion-reduce:animate-none">
        <div className="px-5 sm:px-8 pt-7 sm:pt-8 pb-5 overflow-y-auto">
          {/* Header: tinted disc + title + the JD this is about */}
          <div className="flex items-start gap-4 sm:pr-8">
            <div className="w-12 h-12 shrink-0 rounded-full bg-brand-orange/10 dark:bg-orange-500/15 flex items-center justify-center">
              <Archive className="w-6 h-6 text-brand-orange-deep dark:text-orange-300" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-slate-50 leading-snug">
                {many ? `Archive ${count} Jobs?` : 'Archive Job?'}
              </h2>
              <p className="mt-1.5 tf-body-secondary sm:text-base">
                Are you sure you want to archive the following job description{many ? 's' : ''}?
              </p>
              {job && !many ? (
                /* Wraps on a phone: the version pill drops below a long name. */
                <div className="mt-3 flex flex-wrap items-center gap-2 min-w-0">
                  {job.job_id && <JobIdBadge className="flex-shrink-0">{job.job_id}</JobIdBadge>}
                  <span className="min-w-0 [overflow-wrap:anywhere] tf-row-name sm:text-base">
                    {job.title || 'Untitled'}
                  </span>
                  {job.versionNumber ? <VersionPill kind="job" version={job.versionNumber} /> : null}
                </div>
              ) : (
              /* The house grey pill, so the JD reads as a chip and not as body copy. */
              <span className="mt-3 inline-flex max-w-full items-start sm:items-center gap-2 rounded-lg bg-gray-100 dark:bg-slate-800 px-3 py-1.5 ring-1 ring-gray-200 dark:ring-slate-700">
                <Briefcase className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-gray-500 dark:text-slate-400" />
                {/* Wraps on a phone: truncating there cut even "1 Job Description Selected" short. */}
                <span className="min-w-0 [overflow-wrap:anywhere] sm:truncate tf-row-title">
                  {jobLabel}
                </span>
              </span>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-xl border border-brand-orange/20 dark:border-orange-500/25 bg-brand-orange/[0.06] dark:bg-orange-500/10 px-4 py-3">
            <Info className="w-5 h-5 shrink-0 text-brand-orange-deep dark:text-orange-300 mt-0.5" />
            <div className="min-w-0 tf-body">
              <p>
                Archiving {subject} will move {many ? 'them' : 'it'} to the{' '}
                <span className="font-semibold text-brand-orange-deep dark:text-orange-300">Archived</span> section.
              </p>
              <p className="mt-0.5 text-gray-600 dark:text-slate-400">
                You can view the details, reports and history of {subject} anytime.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="tf-row-title">
              While archived, {subject} will:
            </p>
            <ul className="mt-3 space-y-2.5">
              {ARCHIVE_EFFECTS.map(effect => (
                <li key={effect} className="flex items-start gap-2.5 tf-body">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand-orange shrink-0" aria-hidden="true" />
                  <span>{effect}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-xl border border-success-line bg-success-subtle/60 px-4 py-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-success mt-0.5" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-gray-900 dark:text-slate-100">
                You can unarchive {subject} anytime to restore all features.
              </p>
              <p className="mt-0.5 text-gray-600 dark:text-slate-400">No data will be lost.</p>
            </div>
          </div>
        </div>

        <div className="px-5 sm:px-8 py-4 border-t border-gray-100 dark:border-slate-700/60 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 shrink-0">
          <Button
            variant="secondary"
            onClick={onCancel}
            disabled={isLoading}
            className="px-6"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={isLoading}
            className="px-6"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Archiving...
              </span>
            ) : (
              'Yes, Archive'
            )}
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}
