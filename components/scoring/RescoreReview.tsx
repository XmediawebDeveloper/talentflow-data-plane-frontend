'use client';

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { History, Users } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import JobIdBadge, { JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import { scoringService, type RescoreEarlierScore, type RescoreReviewData } from '@/lib/services/scoringService';
import { formatDateTimeIST } from '@/lib/utils/timezone';
import { formatOverallScore } from '@/lib/utils/matchStatus';
import type { ScoringSource } from '@/lib/utils/scoringSource';
import { toast } from 'sonner';

/*
 * Asked before a scoring run (user rules, 2026-12-24). The server's
 * check-existing works out what needs a decision; an exact repeat (same resume
 * version, same job version) is not asked about - it is skipped as before.
 *  - The candidate already has a score for this job (another resume version,
 *    another job version, or both): Score again / Skip, Skip pre-selected.
 *  - Several resume versions of one candidate are in this run: the latest is
 *    pre-selected to score, the others Skip - unless the candidate was scored
 *    for this job before, then all Skip.
 */

export interface RescoreJob {
  id: string;
  title: string;
  jobCode?: string;
  version?: number;
}

interface RescoreCandidate {
  key: string;
  name: string;
  /** Newest resume version first. */
  resumes: Array<{ resumeId: string; version?: number | null }>;
  earlier: RescoreEarlierScore[];
}

function candidatesOf(review: RescoreReviewData): RescoreCandidate[] {
  const earlierByResume = new Map(review.prior_scores.map(p => [p.resume_id, p]));
  const grouped = new Set<string>();
  const out: RescoreCandidate[] = review.same_candidate_groups.map(g => {
    g.resumes.forEach(r => grouped.add(r.resume_id));
    const prior = g.resumes.map(r => earlierByResume.get(r.resume_id)).find(Boolean);
    return {
      key: g.candidate_id,
      name: g.candidate_name,
      resumes: g.resumes.map(r => ({ resumeId: r.resume_id, version: r.resume_version })),
      earlier: prior?.earlier ?? [],
    };
  });
  review.prior_scores.forEach(p => {
    if (grouped.has(p.resume_id)) return;
    out.push({ key: p.resume_id, name: p.candidate_name, resumes: [{ resumeId: p.resume_id, version: p.resume_version }], earlier: p.earlier });
  });
  return out;
}

/** The resume ids pre-selected to score again. */
function initialChoices(candidates: RescoreCandidate[]): Set<string> {
  const chosen = new Set<string>();
  candidates.forEach(c => {
    if (c.resumes.length > 1 && c.earlier.length === 0) chosen.add(c.resumes[0].resumeId);
  });
  return chosen;
}

/** True when the check found something the recruiter must decide. */
export function needsRescoreReview(review: Partial<RescoreReviewData> | null | undefined): review is RescoreReviewData {
  return !!review && ((review.prior_scores?.length ?? 0) > 0 || (review.same_candidate_groups?.length ?? 0) > 0);
}

/** The review narrowed to `resumeIds` (e.g. without resumes another run is scoring). */
export function limitRescoreReview(review: Partial<RescoreReviewData> | null | undefined, resumeIds: string[]): RescoreReviewData {
  const keep = new Set(resumeIds);
  return {
    prior_scores: (review?.prior_scores ?? []).filter(p => keep.has(p.resume_id)),
    same_candidate_groups: (review?.same_candidate_groups ?? [])
      .map(g => ({ ...g, resumes: g.resumes.filter(r => keep.has(r.resume_id)) }))
      .filter(g => g.resumes.length > 1),
  };
}

/** `resumeIds` minus the reviewed ones the recruiter left on Skip. */
export function applyRescoreChoices(resumeIds: string[], review: RescoreReviewData, chosen: Set<string>): string[] {
  const asked = new Set(candidatesOf(review).flatMap(c => c.resumes.map(r => r.resumeId)));
  return resumeIds.filter(id => !asked.has(id) || chosen.has(id));
}

export function useRescoreChoices(review: RescoreReviewData | null) {
  const candidates = useMemo(() => (review ? candidatesOf(review) : []), [review]);
  const [chosen, setChosen] = useState<Set<string>>(() => initialChoices(candidates));
  const [forReview, setForReview] = useState(review);
  if (forReview !== review) {
    setForReview(review);
    setChosen(initialChoices(candidates));
  }
  const set = useCallback((resumeId: string, score: boolean) => {
    setChosen(prev => {
      const next = new Set(prev);
      if (score) next.add(resumeId); else next.delete(resumeId);
      return next;
    });
  }, []);
  const setAll = useCallback((score: boolean) => {
    setChosen(score ? new Set(candidates.flatMap(c => c.resumes.map(r => r.resumeId))) : new Set());
  }, [candidates]);
  return { candidates, chosen, set, setAll };
}

const versionLabel = (v?: number | null) => (v ? `v${v}` : 'v1');

function EarlierLine({ score }: { score: RescoreEarlierScore }) {
  const when = score.scored_at ? formatDateTimeIST(score.scored_at) : '';
  const rating = typeof score.overall_rating_10 === 'number' ? `${score.overall_rating_10.toFixed(1)}/10` : null;
  return (
    <li className="tf-meta [overflow-wrap:anywhere]">
      Resume {versionLabel(score.resume_version)} · Job {versionLabel(score.jd_version)}
      {when && <> · {when}</>}
      {score.scored_by_name && <> · {score.in_progress ? 'started by' : 'by'} {score.scored_by_name}</>}
      {score.in_progress ? <> · <b className="font-semibold">Scoring in progress</b></> : rating && <> · {rating} {score.match_status}</>}
    </li>
  );
}

function ChoiceToggle({ name, score, onChange }: { name: string; score: boolean; onChange: (score: boolean) => void }) {
  const base = 'flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-md transition-colors motion-reduce:transition-none';
  return (
    <div role="radiogroup" aria-label={name} className="flex w-full sm:w-auto shrink-0 gap-1 rounded-lg p-0.5 bg-gray-100 dark:bg-slate-800 ring-1 ring-gray-200 dark:ring-slate-700">
      <button type="button" role="radio" aria-checked={!score} onClick={() => onChange(false)}
        className={`${base} ${!score ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 shadow-sm' : 'text-gray-600 dark:text-slate-400'}`}>
        Skip
      </button>
      <button type="button" role="radio" aria-checked={score} onClick={() => onChange(true)}
        className={`${base} ${score ? 'bg-brand-blue text-white shadow-sm' : 'text-gray-600 dark:text-slate-400'}`}>
        Score again
      </button>
    </div>
  );
}

/** The decision list - inline in a summary step, or inside RescoreReviewDialog. */
export function RescoreReviewList({ choices }: { choices: ReturnType<typeof useRescoreChoices> }) {
  const { candidates, chosen, set, setAll } = choices;
  const total = candidates.reduce((n, c) => n + c.resumes.length, 0);
  return (
    <section aria-label="Needs your decision" className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
        <p className="tf-body">
          <b className="font-semibold">{candidates.length}</b> {candidates.length === 1 ? 'candidate needs' : 'candidates need'} your decision
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setAll(false)} disabled={chosen.size === 0}
            className="text-xs font-semibold text-brand-blue hover:underline disabled:opacity-50 disabled:no-underline">
            Skip all
          </button>
          <span aria-hidden className="text-gray-300 dark:text-slate-600">|</span>
          <button type="button" onClick={() => setAll(true)} disabled={chosen.size === total}
            className="text-xs font-semibold text-brand-blue hover:underline disabled:opacity-50 disabled:no-underline">
            Score all again
          </button>
        </div>
      </div>
      <ul className="space-y-2.5">
        {candidates.map(c => (
          <li key={c.key} className="rounded-lg border border-gray-200 dark:border-slate-700 p-3 space-y-2">
            <div className="min-w-0">
              <p className="tf-row-name truncate" title={c.name}>{c.name}</p>
              {c.earlier.length > 0 && (
                <div className="mt-1">
                  <p className="flex items-center gap-1.5 tf-meta font-medium text-amber-700 dark:text-amber-400">
                    <History className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    {c.earlier.every(s => s.in_progress) ? 'Being scored for this job right now' : 'Already scored for this job'}
                  </p>
                  <ul className="mt-0.5 ml-5 space-y-0.5">
                    {c.earlier.slice(0, 3).map(s => <EarlierLine key={s.score_id ?? `${s.resume_id}-${s.jd_id}`} score={s} />)}
                    {c.earlier.length > 3 && <li className="tf-meta">and {c.earlier.length - 3} more</li>}
                  </ul>
                </div>
              )}
              {c.resumes.length > 1 && (
                <p className="mt-1 flex items-center gap-1.5 tf-meta font-medium text-brand-blue">
                  <Users className="w-3.5 h-3.5 shrink-0" aria-hidden />
                  {c.resumes.length} resume versions of this candidate are in this run
                </p>
              )}
            </div>
            <ul className="space-y-1.5">
              {c.resumes.map((r, i) => (
                <li key={r.resumeId} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 sm:justify-between">
                  <span className="tf-meta">
                    Resume {versionLabel(r.version)}
                    {c.resumes.length > 1 && i === 0 && <span className="ml-1.5 tf-badge bg-brand-blue/10 text-brand-blue">Latest</span>}
                  </span>
                  <ChoiceToggle
                    name={`${c.name}, resume ${versionLabel(r.version)}`}
                    score={chosen.has(r.resumeId)}
                    onChange={score => set(r.resumeId, score)}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RescoreReviewDialog({ job, review, onCancel, onConfirm }: {
  job: RescoreJob;
  review: RescoreReviewData;
  onCancel: () => void;
  onConfirm: (chosen: Set<string>) => void;
}) {
  const choices = useRescoreChoices(review);
  return (
    <AppModal
      open
      mobileSheet
      size="md"
      tone="warning"
      title="Scored before?"
      subtitle={(
        <span className="flex items-center gap-2 min-w-0">
          {job.jobCode && <JobIdBadge className={JOB_ID_BADGE_FIT} title={job.jobCode}>{job.jobCode}</JobIdBadge>}
          <span className="truncate">{job.title}</span>
          {job.version && <span className="shrink-0">v{job.version}</span>}
        </span>
      )}
      icon={<History className="w-4 h-4" />}
      onCancel={onCancel}
      actions={[{ label: 'Continue', onClick: () => onConfirm(choices.chosen) }]}
    >
      <RescoreReviewList choices={choices} />
    </AppModal>
  );
}

/**
 * For a scoring start without a summary step of its own: `review` checks the
 * resumes and, only when something needs a decision, opens the popup. It
 * resolves with the ids to score, or null when the recruiter cancels.
 * Render `dialog` somewhere in the host.
 */
export function useRescoreReview() {
  const [pending, setPending] = useState<{ job: RescoreJob; review: RescoreReviewData; resumeIds: string[] } | null>(null);
  const resolveRef = useRef<((ids: string[] | null) => void) | null>(null);

  const review = useCallback(async (job: RescoreJob, resumeIds: string[]): Promise<string[] | null> => {
    let data: Partial<RescoreReviewData> | null = null;
    try {
      data = await scoringService.checkExistingScores(job.id, resumeIds);
    } catch (error) {
      // The check is advice: startScoringNewOnly still skips exact repeats.
      console.warn('[RescoreReview] check failed, scoring without review', error);
    }
    if (!needsRescoreReview(data)) return resumeIds;
    const reviewData = data;
    return new Promise(resolve => {
      resolveRef.current = resolve;
      setPending({ job, review: reviewData, resumeIds });
    });
  }, []);

  const finish = (ids: string[] | null) => {
    resolveRef.current?.(ids);
    resolveRef.current = null;
    setPending(null);
  };

  const dialog: ReactNode = pending ? (
    <RescoreReviewDialog
      job={pending.job}
      review={pending.review}
      onCancel={() => finish(null)}
      onConfirm={chosen => finish(applyRescoreChoices(pending.resumeIds, pending.review, chosen))}
    />
  ) : null;

  return { review, dialog };
}

/**
 * Starts a run the way Resume Scoring's Score Resumes does: the server leaves
 * out the resumes already scored for this job version (an exact repeat) and
 * checks units for the rest, and the recruiter is told which were left out.
 * The other entry points used to send them all and score a repeat again.
 * `started` is the resume ids queued - empty means no run was started.
 */
export async function startScoringNewOnly(jobId: string, jobTitle: string, resumeIds: string[], scoringSource?: ScoringSource) {
  const response = await scoringService.startBulkScoringAsync(jobId, resumeIds, { skipExisting: true, validateUnits: true }, scoringSource);
  const existing = response.existing_scores ?? [];
  const scoredIds = new Set(existing.map(s => s.resume_id));
  const started = resumeIds.filter(id => !scoredIds.has(id));
  if (existing.length > 0) {
    const names = existing.length <= 3
      ? existing.map(s => `${s.candidate_name} (${formatOverallScore(s.overall_rating_10, s.overall_score)})`).join(', ')
      : undefined;
    if (started.length === 0) {
      toast.error(
        existing.length === 1
          ? `This resume was already scored for "${response.jd_title || jobTitle}"`
          : `All ${existing.length} resumes were already scored for "${response.jd_title || jobTitle}"`,
        { duration: 6000, description: names },
      );
    } else {
      toast.warning(
        `${existing.length} ${existing.length === 1 ? 'resume was' : 'resumes were'} already scored for this job and will be skipped`,
        { duration: 5000, description: names },
      );
    }
  }
  if (started.length > 0) {
    const unitRefusal = scoringService.bulkUnitRefusal(response);
    if (unitRefusal) throw unitRefusal;
  }
  return { response, started, existing };
}
