import { scoringService, normalizeScoringStatus, type BatchScoringStatus } from '@/lib/services/scoringService';
import { dispatchUnitsConsumed } from '@/lib/services/api';
import { pollBackoffDelay, shouldStopPolling } from '@/lib/utils/pollBackoff';
import type { useScoringProgress, ScoringJobMeta, ScoringJob, ScoringProgressItem } from '@/contexts/ScoringProgressContext';

type ScoringProgressApi = Pick<ReturnType<typeof useScoringProgress>, 'startScoringJob' | 'updateItemStatus'>;

/**
 * Hand a just-started scoring batch to the app-wide progress popup
 * (ScoringProgressContext → GlobalScoringProgressIndicator, which lives in the
 * dashboard layout) and keep it current by polling the batch — the same
 * register-then-poll JobDetailView does for its own AI-match scoring.
 *
 * Lives outside any page on purpose: the caller usually navigates away right
 * after (to the job's details page), and the poll has to outlive it. Stops when
 * the batch settles, or after 10 minutes as a circuit breaker.
 */
/** Backend match_status ('exact_match', 'Partial Match', …) → the popup's verdict. */
function toMatchResult(status?: string): 'Exact Match' | 'Partial Match' | 'No Match' | undefined {
  if (!status) return undefined;
  const s = status.toLowerCase().replace(/_/g, ' ').trim();
  if (s === 'exact match' || s === 'excellent') return 'Exact Match';
  if (s === 'partial match' || s === 'partial') return 'Partial Match';
  return 'No Match';
}

export function trackScoringBatch(
  progress: ScoringProgressApi,
  batch: {
    batchId: string;
    jobId: string;
    jobTitle: string;
    items: Array<{ resumeId: string; candidateName: string; resumeVersion?: number }>;
    returnUrl?: string;
    /** Which pool the resumes came from, as the popup labels it. */
    source?: 'Internal DB' | 'My Resumes';
    /** JD ID, version and whether to announce the finish (corner widget / toast). */
    meta?: ScoringJobMeta;
  },
): void {
  const { batchId, jobId, jobTitle, items, returnUrl, source = 'Internal DB', meta } = batch;
  progress.startScoringJob(
    batchId,
    jobTitle,
    items.map(item => ({
      id: `${batchId}-${item.resumeId}`,
      resumeId: item.resumeId,
      resumeVersion: item.resumeVersion,
      candidateName: item.candidateName,
      jobTitle,
      jobId,
      source,
    })),
    returnUrl,
    { ...meta, batchId },
  );

  let failures = 0;
  let poll: ReturnType<typeof setTimeout>;
  const tick = async () => {
    try {
      const status = await scoringService.getBatchStatus(batchId);
      failures = 0;
      (status.items || []).forEach(item => {
        const itemId = `${batchId}-${item.resume_id}`;
        const itemStatus = normalizeScoringStatus(item.status);
        if (item.status === 'cancelled') {
          progress.updateItemStatus(batchId, itemId, 'Cancelled', {
            errorReason: item.error_message || 'Cancelled before scoring started',
          });
        } else if (itemStatus === 'completed') {
          // Verdict + 0-10 rating too, so the popup shows Match Status and
          // Score as Resume Scoring's does (it read "Pending" without them).
          progress.updateItemStatus(batchId, itemId, 'Scored successfully', {
            score: item.overall_score,
            overallRating10: item.overall_rating_10,
            matchResult: toMatchResult(item.match_status),
            scoredDateTime: new Date().toISOString(),
          });
        } else if (itemStatus === 'failed') {
          progress.updateItemStatus(batchId, itemId, 'Failed', {
            errorReason: item.error_message || 'Scoring failed',
          });
        } else if (itemStatus === 'processing') {
          progress.updateItemStatus(batchId, itemId, 'Scoring in progress');
        }
      });

      const aggregate = normalizeScoringStatus(status.status);
      if (aggregate === 'completed' || aggregate === 'failed' || (status.queued === 0 && status.processing === 0)) {
        clearTimeout(breaker);
        dispatchUnitsConsumed();
        return;
      }
    } catch (error) {
      // One transient failure must not freeze the popup: back off and retry,
      // but stop for a batch that is gone or after a long run of failures.
      console.error('[trackScoringBatch] Error polling batch status:', error);
      failures += 1;
      if (shouldStopPolling(error, failures)) { clearTimeout(breaker); return; }
    }
    poll = setTimeout(tick, pollBackoffDelay(3000, failures));
  };
  poll = setTimeout(tick, 3000);

  const breaker = setTimeout(() => clearTimeout(poll), 600000);
}

/**
 * A batch snapshot — from a progress popup's own poll or its Cancel / Retry —
 * written into the tracked run, so the corner widget and the popup agree.
 * `trackScoringBatch`'s poll stops once the batch settles, so a Retry after
 * that (or a Cancel all) only reaches the run through here.
 */
export function applyBatchStatusToRun(
  progress: Pick<ScoringProgressApi, 'updateItemStatus'>,
  run: ScoringJob,
  status: BatchScoringStatus,
): void {
  const STATUS: Record<string, ScoringProgressItem['status']> = {
    queued: 'Queued', pending: 'Queued', processing: 'Scoring in progress',
    completed: 'Scored successfully', failed: 'Failed', cancelled: 'Cancelled',
  };
  const byResume = new Map(run.items.map(i => [i.resumeId, i]));
  for (const b of status.items || []) {
    const row = byResume.get(b.resume_id);
    const next = STATUS[(b.status || '').toLowerCase()];
    /* A row already Scored but missing its verdict (older runs) still takes
       it, so Exact Match counts are right. */
    const needsVerdict = next === 'Scored successfully' && !row?.matchResult && !!b.match_status;
    /* The server's own resume pool for the row (the starting screen only
       guessed it), so the popup's Source reads My Resumes / Shared Database
       correctly. */
    const pool: ScoringProgressItem['source'] | undefined = b.source === 'my_resumes' ? 'My Resumes'
      : b.source === 'shared_database' || b.source === 'ai_talent_match' ? 'Internal DB'
      : undefined;
    const needsPool = !!pool && row?.source !== pool;
    if (!row || !next || (row.status === next && !needsVerdict && !needsPool)) continue;
    progress.updateItemStatus(run.jobId, row.id, next, {
      ...(pool ? { source: pool } : {}),
      ...(next === 'Scored successfully'
        ? { score: b.overall_score, overallRating10: b.overall_rating_10, matchResult: toMatchResult(b.match_status), scoredDateTime: b.scored_at || row.scoredDateTime || new Date().toISOString() }
        : next === 'Failed' || next === 'Cancelled' ? { errorReason: b.error_message } : {}),
    });
  }
}
