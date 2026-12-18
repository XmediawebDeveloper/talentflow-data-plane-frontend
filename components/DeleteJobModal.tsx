'use client';

import { Trash2, Briefcase, Info, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { VersionPill } from '@/components/assessments/AllAssessmentsTable';
import type { Job } from '@/lib/types/types';

export interface DeleteJobModalProps {
  isOpen: boolean;
  /**
   * What is being deleted, already formatted for the pill — a single JD's
   * `formatJobVersionLabel(job)` ("JD-152 QA Test Engineer V2"), or a bulk
   * summary such as "12 Job Description Selected".
   */
  jobLabel: string;
  /**
   * The ONE job version being deleted (the row menu's Delete Job). Given, the
   * popup reads like DisableJobModal: Job ID badge, job name and version pill
   * in the header, and a red callout saying what deleting it removes. A later
   * version (V2+) is worded as deleting that version only. Bulk delete leaves
   * it out and keeps the grey selection pill.
   */
  job?: Pick<Job, 'job_id' | 'title' | 'versionNumber'> | null;
  /** How many JDs this will delete — switches the copy to the plural. */
  count?: number;
  /** Optional warning under the JD chip — e.g. which selected jobs a bulk
   *  delete will skip because they are in use. */
  note?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

/**
 * The confirm shown before a JD is deleted. It is the same popup component as
 * ArchiveJobModal / DisableJobModal — same frame, header (icon disc + title +
 * description + JD chip) and bordered footer — tinted destructive red, so delete
 * reads as one family with archive (orange) and disable (red). Only the icon,
 * title, description and primary action say "delete".
 */
export default function DeleteJobModal({
  isOpen,
  jobLabel,
  job,
  count = 1,
  note,
  onConfirm,
  onCancel,
  isLoading = false,
}: DeleteJobModalProps) {
  if (!isOpen) return null;

  const many = count > 1;
  const single = job && !many ? job : null;
  const laterVersion = single && (single.versionNumber ?? 1) > 1 ? single.versionNumber : null;

  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200 max-sm:items-end max-sm:p-0">
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] max-w-[95vw] sm:max-w-2xl w-full animate-in zoom-in-95 fade-in duration-200 max-h-[calc(100dvh-2rem)] flex flex-col tf-round-edges max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:zoom-in-100 max-sm:slide-in-from-bottom motion-reduce:animate-none">
        <div className="px-5 sm:px-8 pt-7 sm:pt-8 pb-5 overflow-y-auto">
          {/* Header: red disc + title + the JDs this is about */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 shrink-0 rounded-full bg-destructive-subtle flex items-center justify-center">
              <Trash2 className="w-6 h-6 text-destructive" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-slate-50 leading-snug">
                {single ? (laterVersion ? `Delete Version V${laterVersion}?` : 'Delete Job?') : 'Delete Job Openings'}
              </h2>
              <p className="mt-1.5 tf-body-secondary sm:text-base">
                {single
                  ? `Are you sure you want to delete ${laterVersion ? `version V${laterVersion} of ` : ''}the following job description?`
                  : `Are you sure you want to delete the following job opening${many ? 's' : ''}? This action cannot be undone.`}
              </p>
              {single ? (
                /* Wraps on a phone: the version pill drops below a long name. */
                <div className="mt-3 flex flex-wrap items-center gap-2 min-w-0">
                  {single.job_id && <JobIdBadge className="flex-shrink-0">{single.job_id}</JobIdBadge>}
                  <span className="min-w-0 [overflow-wrap:anywhere] tf-row-name sm:text-base">
                    {single.title || 'Untitled'}
                  </span>
                  {single.versionNumber ? <VersionPill kind="job" version={single.versionNumber} /> : null}
                </div>
              ) : (
              /* The house grey pill, so the selection reads as a chip and not as body copy. */
              <span className="mt-3 inline-flex max-w-full items-center gap-2 rounded-lg bg-gray-100 dark:bg-slate-800 px-3 py-1.5 ring-1 ring-gray-200 dark:ring-slate-700">
                <Briefcase className="w-4 h-4 shrink-0 text-gray-500 dark:text-slate-400" />
                <span className="truncate tf-row-title">
                  {jobLabel}
                </span>
              </span>
              )}
              {note && (
                <p className="mt-3 rounded-lg border border-warning-line bg-warning-subtle/60 px-3 py-2 tf-body">
                  {note}
                </p>
              )}
            </div>
          </div>

          {single && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/70 px-4 py-3">
              <Info className="w-5 h-5 shrink-0 text-destructive mt-0.5" />
              <p className="tf-body">
                {laterVersion ? (
                  <>
                    Only V{laterVersion} is deleted. The earlier versions of {single.job_id || 'this job'} and everything they were used in are kept.
                  </>
                ) : (
                  <>
                    Deleting this job opening will{' '}
                    <span className="font-semibold text-destructive">permanently</span>{' '}
                    remove it from your job openings and cannot be restored.
                  </>
                )}
              </p>
            </div>
          )}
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
            variant="destructive"
            onClick={onConfirm}
            disabled={isLoading}
            className="px-6"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Deleting...
              </span>
            ) : single ? (
              laterVersion ? 'Yes, Delete Version' : 'Yes, Delete'
            ) : (
              'Delete'
            )}
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}
