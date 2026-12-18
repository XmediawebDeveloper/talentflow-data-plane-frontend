'use client';

import { useEffect, useState } from 'react';
import { resumeService } from '@/lib/services';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { ModalA11y } from '@/components/ui/modal-a11y';
import ResumeUpdatePanel, { type ResumeUpdateAction, type ResumeUpdateItem, type ResumeUpdateResolution } from '@/components/resumes/ResumeUpdatePanel';

export interface VersionedBatchItem {
  id: string;          // batch_item_id
  fileName: string;
  candidateName: string;
  resumeId?: string;
  canOverwrite?: boolean;
}

interface BulkVersionResolutionModalProps {
  items: VersionedBatchItem[];
  onClose: () => void;
  onResolved: () => void;
}

/* Most versions one candidate may hold — the single-upload popup's limit. */
const MAX_VERSIONS_PER_RESUME = 5;

const formatFileSize = (bytes?: number) => {
  if (!bytes) return undefined;
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

/**
 * Upload History's New version files, resolved together — the same
 * "Resume Update Detected" panel the single upload shows: one action for all,
 * or a file's own on its row, 5 a page. Each file is resolved on its batch
 * item (the file is held on the server, so it can't be previewed here).
 */
export default function BulkVersionResolutionModal({ items, onClose, onResolved }: BulkVersionResolutionModalProps) {
  const [selectedAction, setSelectedAction] = useState<ResumeUpdateAction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /* The matched resume of each file (email, version count, size…), read once
     the popup opens — the batch item carries only the names. */
  const [details, setDetails] = useState<Record<string, Awaited<ReturnType<typeof resumeService.get>>>>({});

  const resumeIds = items.map((item) => item.resumeId).filter((id): id is string => !!id).join(',');
  useEffect(() => {
    if (!resumeIds) return;
    let cancelled = false;
    Promise.all(resumeIds.split(',').map((id) => resumeService.get(id).then((r) => [id, r] as const).catch(() => null)))
      .then((pairs) => {
        if (cancelled) return;
        setDetails(Object.fromEntries(pairs.filter((pair): pair is NonNullable<typeof pair> => !!pair)));
      });
    return () => { cancelled = true; };
  }, [resumeIds]);

  const panelItems: ResumeUpdateItem[] = items.map((item) => {
    const r = item.resumeId ? details[item.resumeId] : undefined;
    return {
      key: item.id,
      candidateName: item.candidateName || r?.candidate_name || 'Unknown',
      email: r?.email || r?.candidate_email,
      versionLimitReached: !!r && (r.version_count || r.version || 1) >= MAX_VERSIONS_PER_RESUME,
      overwriteBlocked: item.canOverwrite === false,
      existing: {
        fileName: r?.file_name || '-',
        fileSize: formatFileSize(r?.file_size),
        uploadDate: r?.created_at ? formatISTDate(r.created_at) : undefined,
        uploadedBy: r?.uploaded_by_name,
        location: r?.folder_name,
        version: r?.version,
      },
      incoming: { fileName: item.fileName },
    };
  });

  const handleConfirm = async (resolutions: ResumeUpdateResolution[]) => {
    if (isSubmitting || resolutions.length === 0) return;
    setIsSubmitting(true);
    const n = resolutions.length;
    const toastId = toast.loading(`Resolving ${n} resume${n !== 1 ? 's' : ''}…`);
    try {
      const results = await Promise.allSettled(
        resolutions.map((r) => resumeService.resolveDuplicate(r.key, r.action)),
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;

      if (failed === 0) {
        toast.success(`All ${succeeded} resume${succeeded !== 1 ? 's' : ''} resolved successfully`, { id: toastId });
      } else if (succeeded > 0) {
        toast.warning(`${succeeded} resolved, ${failed} failed`, { id: toastId });
      } else {
        const firstFailure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        showErrorToast(firstFailure?.reason ?? null, "Couldn't resolve the resumes", { id: toastId });
      }

      // Every item failed: nothing changed, so stay open with the same items
      // (and the caller's selection) for a retry instead of reporting "resolved".
      if (succeeded > 0) onResolved();
    } catch (error) {
      console.error('Bulk resolution error:', error);
      showErrorToast(error, "Couldn't resolve the versioned resumes", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalA11y onClose={isSubmitting ? undefined : onClose}><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-[70] p-3 sm:p-6 max-sm:items-end max-sm:p-0 max-sm:[&>*:first-child]:!max-w-full max-sm:[&>*:first-child]:!max-h-[92dvh] max-sm:[&>*:first-child]:!rounded-b-none max-sm:[&>*:first-child]:!rounded-t-2xl max-sm:[&>*:first-child]:!mb-0">
      <ResumeUpdatePanel
        items={panelItems}
        selectedAction={selectedAction}
        onSelectAction={setSelectedAction}
        onCancel={onClose}
        onConfirm={(resolutions) => { void handleConfirm(resolutions); }}
        submitting={isSubmitting}
        maxVersions={MAX_VERSIONS_PER_RESUME}
        unavailableReason="The uploaded file is held on the server until you choose an action, so it cannot be previewed here"
      />
    </div></ModalA11y>
  );
}
