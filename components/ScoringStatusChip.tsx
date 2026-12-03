'use client';

import { useState } from 'react';
import { Loader2, AlertCircle, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { assessmentService } from '@/lib/services/assessmentService';
import { showErrorToast } from '@/lib/utils/errorToast';

interface ScoringStatusChipProps {
  /** pending | processing | completed | error (anything else renders nothing). */
  status?: string | null;
  /** Server's reason for the failure — shown as a tooltip only (rendered as text, never HTML). */
  error?: string | null;
  assessmentId?: string;
  resultId: string;
  /** Retry is only offered to users who may mutate assessments. */
  canRetry?: boolean;
  /** Called after the retry was accepted so the owner can refresh / resume polling. */
  onRetried?: () => void;
  className?: string;
}

/**
 * The scoring state of a finished attempt where a score would otherwise be:
 * "Scoring…" while pending/processing, "Scoring failed" + Retry on error.
 * Renders nothing for a completed score.
 */
export default function ScoringStatusChip({
  status, error, assessmentId, resultId, canRetry = false, onRetried, className = '',
}: ScoringStatusChipProps) {
  const [retrying, setRetrying] = useState(false);

  if (status === 'pending' || status === 'processing') {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-gray-500 ${className}`} role="status">
        <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        Scoring…
      </span>
    );
  }
  if (status !== 'error') return null;

  const handleRetry = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!assessmentId || retrying) return;
    setRetrying(true);
    try {
      const res = await assessmentService.retryScoring(assessmentId, resultId);
      toast.success(res.alreadyInProgress ? 'Scoring is already in progress.' : 'Scoring restarted.');
      onRetried?.();
    } catch (err) {
      showErrorToast(err, "Couldn't restart scoring");
    } finally {
      setRetrying(false);
    }
  };

  // Server text is clipped and only ever used as a plain-text tooltip.
  const reason = error ? String(error).slice(0, 300) : undefined;

  return (
    <span className={`inline-flex flex-wrap items-center justify-center gap-1.5 text-xs ${className}`} role="status" title={reason}>
      <span className="inline-flex items-center gap-1 font-medium text-destructive">
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        Scoring failed
      </span>
      {canRetry && assessmentId && (
        <button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-brand-blue ring-1 ring-brand-blue/20 hover:bg-brand-blue/10 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {retrying ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <RotateCw className="w-3 h-3" aria-hidden="true" />}
          Retry
        </button>
      )}
    </span>
  );
}
