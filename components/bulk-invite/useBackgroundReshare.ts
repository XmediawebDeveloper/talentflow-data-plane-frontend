'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import { useOptionalBulkInviteProgress } from '@/contexts/BulkInviteProgressContext';
import { bulkInviteService, type BulkInviteKind } from '@/lib/services/bulkInviteService';

/**
 * Bulk "Re-share" as a background send (one per version among the ticked
 * candidates), like bulk invite and bulk Resend: it carries on if the page
 * closes and shows in My Activities with retry / pause / notifications.
 * Each candidate follows the single Re-share's rules; anyone still working
 * when their turn comes is skipped. Resolves true once the send has started.
 */
export function useBackgroundReshare(kind: BulkInviteKind) {
  const tracker = useOptionalBulkInviteProgress();
  return useCallback(async (ids: string[], reason: string, expiryDays?: number): Promise<boolean> => {
    if (ids.length === 0) return false;
    try {
      const jobs = await bulkInviteService.reshare(kind, ids, reason, expiryDays);
      for (const j of jobs) tracker?.track(j);
      tracker?.setWidget('mini');
      const queued = jobs.reduce((n, j) => n + Math.max(0, j.total - j.skipped), 0);
      toast.success(
        `Re-sharing ${queued} candidate${queued === 1 ? '' : 's'} in the background`,
        { description: 'Follow it in My Activities.' },
      );
      return true;
    } catch (err) {
      toast.error((err as Error)?.message || 'Could not start the re-share. Please try again.');
      return false;
    }
  }, [kind, tracker]);
}
