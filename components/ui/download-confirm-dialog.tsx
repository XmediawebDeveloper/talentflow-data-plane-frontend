'use client';

import { Download, FileDown, Info, Users } from 'lucide-react';
import { ModalA11y } from '@/components/ui/modal-a11y';

/**
 * Confirm before a bulk download — the Resume Database "Download as ZIP"
 * popup's look (MyResumesView), shared by every bulk Download PDF Reports.
 * Continue closes it at once: the caller shows the progress in a toast
 * (toast.loading → success / error on the same id), so the recruiter can keep
 * working and no loader sits in the Actions button.
 */
export default function DownloadConfirmDialog({
  open,
  title,
  subtitle,
  count,
  countLabel,
  description,
  question,
  confirmLabel = 'Continue',
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  /** The big number, e.g. how many rows are ticked. */
  count: number;
  /** Beside the number: "results selected". */
  countLabel: string;
  description: string;
  question: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50 animate-in fade-in duration-200 motion-reduce:animate-none" onClick={onCancel} />
      <ModalA11y onClose={onCancel}>
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pointer-events-none max-sm:items-end max-sm:p-0">
          <div className="pointer-events-auto bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto animate-in zoom-in-95 duration-200 motion-reduce:animate-none max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:zoom-in-100 max-sm:slide-in-from-bottom">
            {/* Header */}
            <div className="flex items-center gap-3 sm:gap-4 p-4 sm:p-6 border-b border-gray-200">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-brand-blue/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                <FileDown className="w-6 h-6 sm:w-7 sm:h-7 text-brand-blue" aria-hidden />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">{title}</h3>
                <p className="tf-body-muted mt-0.5">{subtitle}</p>
              </div>
            </div>

            {/* Count */}
            <div className="p-4 sm:p-6 flex items-center gap-3 sm:gap-4 border-b border-gray-200">
              <div className="w-12 h-12 sm:w-16 sm:h-16 bg-brand-blue/5 rounded-2xl flex items-center justify-center flex-shrink-0">
                <Users className="w-6 h-6 sm:w-7 sm:h-7 text-brand-blue" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-xl sm:text-2xl font-bold text-brand-blue">
                  {count.toLocaleString()}
                  <span className="tf-section-title ml-2">{countLabel}</span>
                </p>
                <p className="tf-body-muted mt-1">{description}</p>
              </div>
            </div>

            {/* Question */}
            <div className="flex items-center gap-3 px-4 sm:px-6 py-4">
              <div className="w-7 h-7 bg-brand-blue/10 rounded-full flex items-center justify-center flex-shrink-0">
                <Info className="w-4 h-4 text-brand-blue" aria-hidden />
              </div>
              <p className="tf-body">{question}</p>
            </div>

            {/* Footer — phones: full-width buttons, Continue on top. */}
            <div className="flex flex-col-reverse gap-2 xs:flex-row xs:items-center xs:justify-end xs:gap-3 px-4 sm:px-6 py-4 bg-gray-50 rounded-b-2xl border-t border-gray-200">
              <button
                type="button"
                onClick={onCancel}
                className="tf-btn tf-btn-secondary w-full xs:w-auto px-5 py-2.5 text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-brand-blue/30"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="tf-btn tf-btn-primary w-full xs:w-auto px-5 py-2.5 bg-brand-blue hover:bg-brand-blue-2 shadow-sm shadow-brand-blue/25 ring-1 ring-white/10"
              >
                <Download className="w-4 h-4" aria-hidden />
                {confirmLabel}
              </button>
            </div>
          </div>
        </div>
      </ModalA11y>
    </>
  );
}
