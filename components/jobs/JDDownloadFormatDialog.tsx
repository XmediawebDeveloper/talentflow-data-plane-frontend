'use client';

import { Download, X } from 'lucide-react';
import FileFormatIcon from '@/components/ui/file-format-icon';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import type { JDDownloadFormat } from '@/lib/utils/jdDownload';

/* DOWNLOAD FORMAT - the house dialog (overlay, panel, slate header with tile,
   title and close) around three option rows in the export dialogs' row style.
   Each format keeps the icon colour it already has in the app's export menus:
   Text the neutral file, DOCX brand blue, PDF destructive red. Picking one
   closes and calls onPick; the overlay and X close without downloading.
   Used by JD creation Step 1 and the Job Openings list (one JD or a ZIP). */
export default function JDDownloadFormatDialog({
  open,
  onClose,
  onPick,
  title = 'Download Job Description',
  subtitle = 'Choose a file format',
}: {
  open: boolean;
  onClose: () => void;
  onPick: (format: JDDownloadFormat) => void;
  title?: string;
  subtitle?: string;
}) {
  if (!open) return null;
  return (
    <ModalA11y innerDialog><div
      className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 max-sm:items-end max-sm:p-0"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="jd-download-format-title"
        className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-full max-w-sm overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-50 dark:bg-slate-950 border-b border-gray-100 dark:border-slate-700/60 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
              <Download className="w-5 h-5 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <h2 id="jd-download-format-title" className="tf-section-title sm:text-lg tracking-tight">{title}</h2>
              <p className="tf-body-secondary">{subtitle}</p>
            </div>
          </div>
          <IconButton label="Close"
            variant="secondary"
            size="sm"
            type="button"
            onClick={onClose}
            className="flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>
        <div className="p-4 sm:p-5 space-y-2.5">
          {/* The upload modal's folded-corner format icon (FileFormatIcon),
              as it is - DOCX its Word chip in blue, PDF in its own red,
              Text in the neutral gray the app's plain-text exports use. */}
          {([
            { format: 'txt', label: 'Text', icon: <FileFormatIcon color="var(--raw-6b7280)" accent="var(--raw-9ca3af)" label="TXT" className="h-7 w-7" /> },
            { format: 'docx', label: 'DOCX', icon: <FileFormatIcon color="var(--raw-2563eb)" accent="var(--raw-93c5fd)" label="W" className="h-7 w-7" /> },
            { format: 'pdf', label: 'PDF', icon: <FileFormatIcon color="var(--raw-dc2626)" accent="var(--raw-f87171)" label="PDF" className="h-7 w-7" /> },
          ] as const).map(option => (
            <button
              key={option.format}
              type="button"
              onClick={() => {
                onClose();
                onPick(option.format);
              }}
              className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-300 transition-all text-left"
            >
              {option.icon}
              <span className="tf-row-name">{option.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div></ModalA11y>
  );
}
