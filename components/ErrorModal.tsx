import { X, AlertCircle, FileX } from 'lucide-react';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

interface ErrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  error: {
    title?: string;
    error?: string;
    message: string;
    file_name?: string;
    suggestion?: string;
  };
}

export default function ErrorModal({ isOpen, onClose, error }: ErrorModalProps) {
  if (!isOpen) return null;

  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 ring-1 ring-black/[0.02] w-full max-w-[95vw] sm:max-w-md max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        {/* Header */}
        <div className="flex-shrink-0 flex items-center justify-between p-4 sm:p-5 border-b border-red-200 bg-gradient-to-r from-red-50 to-rose-50 rounded-t-xl">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-red-100 ring-1 ring-red-200 rounded-lg flex items-center justify-center flex-shrink-0">
              <AlertCircle className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-red-900 truncate">
                {error.title || 'Upload Error'}
              </h2>
              {error.error && (
                <p className="text-sm text-red-700 font-medium truncate">
                  {error.error}
                </p>
              )}
            </div>
          </div>
          <IconButton bare label="Close"
            onClick={onClose}
            className="p-1.5 text-gray-500 dark:text-slate-500 hover:text-gray-700 dark:hover:text-slate-300 rounded-md hover:bg-white/50 dark:hover:bg-[var(--surface-hover)] flex-shrink-0">
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* File Name */}
          {error.file_name && (
            <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-slate-800/50 rounded-lg border border-gray-200 dark:border-slate-700">
              <FileX className="w-5 h-5 text-gray-600 dark:text-slate-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="tf-meta mb-1">File Name</div>
                <div className="tf-row-name break-all">
                  {error.file_name}
                </div>
              </div>
            </div>
          )}

          {/* Error Message */}
          <div className="space-y-2">
            <div className="tf-row-name">Error Details:</div>
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">
                {error.message}
              </p>
            </div>
          </div>

          {/* Suggestion */}
          {error.suggestion && (
            <div className="space-y-2">
              <div className="tf-row-name">Suggestion:</div>
              <div className="p-4 bg-brand-blue/5 ring-1 ring-brand-blue/15 rounded-lg">
                <p className="tf-body">
                  {error.suggestion}
                </p>
              </div>
            </div>
          )}
        </div>

      </div>
    </div></ModalA11y>
  );
}
