'use client';

import { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { aiInterviewService, type AIInterviewResponse } from '@/lib/services/aiInterviewService';
import AIInterviewDetailsView from './AIInterviewDetailsView';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Read-only popup of one interview's Interview Details → Configure Details
 * section, opened from the Send Invite picker's eye. Renders the details
 * page itself in `configureOnly` mode, so the preview is always exactly what
 * that tab shows. Stacks above the picker (z-60 over its z-50).
 */
export default function ConfigurePreviewDialog({
  configId,
  onClose,
  cancelInFooter = false,
}: {
  configId: string;
  onClose: () => void;
  /** Close from a Cancel button in a footer instead of the header's X. Off by default. */
  cancelInFooter?: boolean;
}) {
  const [config, setConfig] = useState<AIInterviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    aiInterviewService.get(configId)
      .then((full) => { if (!cancelled) setConfig(full); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load interview'); });
    return () => { cancelled = true; };
  }, [configId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title = config?.jd_title || config?.position || 'Interview';

  return (
    <ModalA11y closeOnEscape={false}><div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm p-3 sm:p-6 max-sm:items-end max-sm:p-0"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Interview configuration preview"
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 w-full max-w-[95vw] lg:max-w-5xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        <div className="flex-shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 dark:border-slate-700/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex-shrink-0">
              <Eye className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {config?.jd_short_id && <JobIdBadge className="flex-shrink-0">{config.jd_short_id}</JobIdBadge>}
                <h2 className="tf-section-title sm:text-lg tracking-tight truncate">{title}</h2>
              </div>
              <p className="tf-meta mt-0.5">Configure Details</p>
            </div>
          </div>
          {!cancelInFooter && (
            <IconButton label="Close" variant="secondary" size="sm" onClick={onClose} className="flex-shrink-0">
              <X className="w-5 h-5" />
            </IconButton>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          {error ? (
            <p className="text-sm text-destructive text-center py-12">{error}</p>
          ) : !config ? (
            <div aria-busy="true" aria-label="Loading interview configuration" className="space-y-4">
              {[3, 4].map((fields, s) => (
                <div key={s} className="tf-card-soft p-4 sm:p-5">
                  <div className="flex items-center gap-3 mb-4">
                    <Skeleton className="w-9 h-9 shrink-0 rounded-lg" />
                    <Skeleton className="h-4 w-40" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {Array.from({ length: fields }).map((_, i) => (
                      <div key={i} className="space-y-1.5">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-4 w-36 max-w-full" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <AIInterviewDetailsView config={config} onBack={onClose} configureOnly />
          )}
        </div>

        {/* Footer — outside the scrolling body, so Cancel stays in view; the
            Invite popup's footer chrome. */}
        {cancelInFooter && (
          <div className="flex-shrink-0 flex items-center justify-end gap-3 px-4 sm:px-6 py-3 sm:py-4 border-t border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50">
            <Button variant="secondary" onClick={onClose} className="flex-1 sm:flex-none !h-9">
              Cancel
            </Button>
          </div>
        )}
      </div>
    </div></ModalA11y>
  );
}
