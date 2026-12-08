'use client';

import { Archive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';

/**
 * The one Archive Resume confirmation — the Resume Database row ⋮ menu
 * (ResumeTable) and the resume page (resume-view) both render this, so the
 * wording, layout and buttons can't drift apart. Render it while open.
 */
export default function ArchiveResumeDialog({
  name,
  onCancel,
  onConfirm,
}: {
  /** The candidate's name, as "Archive {name}'s resume?". */
  name: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white rounded-xl shadow-2xl max-w-[95vw] sm:max-w-md w-full max-h-[90dvh] flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        <div className="p-6 border-b border-gray-200 shrink-0 flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-brand-orange rounded-xl flex items-center justify-center shadow-sm shadow-brand-orange/25 ring-1 ring-white/10">
                <Archive className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-gray-900">Archive Resume</h2>
            </div>
            <p className="tf-body-secondary">
              Archive {name}&apos;s resume?
            </p>
          </div>
        </div>
        <div className="p-6 overflow-y-auto flex-1">
          <div className="bg-brand-orange/5 border border-brand-orange/20 rounded-lg p-4">
            <p className="tf-body">
              <strong>What happens when you archive?</strong>
            </p>
            <ul className="tf-body mt-2 space-y-1 ml-4 list-disc">
              <li>Resume moved to archived section</li>
              <li>Removed from active database</li>
              <li>All data preserved</li>
              <li>Can be restored anytime</li>
            </ul>
          </div>
        </div>
        <div className="flex gap-3 p-6 border-t border-gray-200 shrink-0">
          <Button variant="secondary" size="md" onClick={onCancel} className="flex-1">
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={onConfirm} icon={<Archive className="w-4 h-4" />} className="flex-1">
            Archive
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}
