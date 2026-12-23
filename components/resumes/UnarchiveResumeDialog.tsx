'use client';

import { useEffect, useState } from 'react';
import { ArchiveRestore, Eye, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { Skeleton } from '@/components/ui/skeleton';
import { IconButton } from '@/components/ui/icon-button';
import { resumeService } from '@/lib/services/resumeService';
import ResumeTextPreviewModal from '@/components/ResumeTextPreviewModal';
import { versionsLabel, type DeleteResumeVersionTarget } from '@/components/resumes/DeleteResumeDialog';

interface VersionRow {
  id: string;
  version: number;
  created_at?: string | null;
  file_name?: string | null;
  is_archived?: boolean;
  is_latest_version?: boolean;
}

const uploadedOn = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

/* "All versions" archives a resume by flagging only its latest row, so an
   archived latest row means every version is archived. */
const archivedIdsOf = (rows: VersionRow[]) => {
  const wholeArchived = rows.some((r) => r.is_latest_version && r.is_archived);
  return rows.filter((r) => r.is_archived || wholeArchived).map((r) => r.id);
};

/**
 * Unarchive a resume with several versions: every version is listed, the
 * archived ones with a checkbox, and only the ticked ones are restored —
 * only the clicked version is ticked at first, as in Delete Resume. Same layout
 * as Archive Resume. Render it while open; the caller opens it only for a resume with two or more versions.
 */
export default function UnarchiveResumeDialog({
  name,
  resumeId,
  onCancel,
  onConfirm,
}: {
  /** The candidate's name, as "Unarchive {name}'s resume". */
  name: string;
  resumeId: string;
  onCancel: () => void;
  /** The ticked versions (at least one). */
  onConfirm: (versions: DeleteResumeVersionTarget[]) => void;
}) {
  const [rows, setRows] = useState<VersionRow[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  /* The version shown in the preview popup (View). */
  const [preview, setPreview] = useState<{ id: string; title: string; fileName?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    resumeService.getVersions(resumeId)
      .then((data: VersionRow[]) => {
        if (!alive) return;
        const loaded = (Array.isArray(data) ? data : [])
          .map((v) => ({ id: String(v.id), version: Number(v.version) || 1, created_at: v.created_at, file_name: v.file_name, is_archived: !!v.is_archived, is_latest_version: !!v.is_latest_version }))
          .sort((a, b) => b.version - a.version);
        setRows(loaded);
        /* Open with only the clicked version ticked. */
        setChosen(archivedIdsOf(loaded).filter((id) => id === resumeId));
      })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [resumeId]);

  const archivedIds = archivedIdsOf(rows ?? []);
  const picked = (rows ?? []).filter((r) => chosen.includes(r.id)).map((r) => ({ id: r.id, version: r.version }));
  const pickedLabel = picked.length ? versionsLabel(picked) : null;
  const toggle = (id: string) => setChosen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  /* "All versions" ticks every archived version; unticking it clears them all. */
  const allOn = archivedIds.length > 0 && archivedIds.every((id) => chosen.includes(id));
  const toggleAll = () => setChosen(allOn ? [] : archivedIds);

  if (preview) {
    return (
      <ResumeTextPreviewModal
        resumeId={preview.id}
        title={preview.title}
        subtitle={preview.fileName}
        onClose={() => setPreview(null)}
      />
    );
  }

  return (
    <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white rounded-xl shadow-2xl max-w-[95vw] sm:max-w-md w-full max-h-[90dvh] flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        <div className="p-6 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-sm shadow-emerald-500/25 ring-1 ring-white/10">
              <ArchiveRestore className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-gray-900">Unarchive Resume</h2>
          </div>
          <p className="tf-body-secondary">
            {pickedLabel ? <>Unarchive {pickedLabel} of {name}&apos;s resume?</> : <>Choose which versions of {name}&apos;s resume to unarchive.</>}
          </p>
        </div>
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
            <p className="tf-body"><strong>What happens when you unarchive?</strong></p>
            <ul className="tf-body mt-2 space-y-1 ml-4 list-disc">
              <li>Only the versions you tick are restored</li>
              <li>The other versions stay archived</li>
              <li>The newest restored version becomes the latest</li>
            </ul>
          </div>
          {rows === null ? (
            <div aria-busy="true" aria-label="Loading versions" className="space-y-2">
              <Skeleton className="mb-2 h-4 w-64 max-w-full" />
              {[0, 1].map((i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2">
                  <Skeleton className="mt-1 h-4 w-4 shrink-0 rounded" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="tf-body-muted">Couldn&apos;t load the versions. Close this and try again.</p>
          ) : (
            <fieldset className="space-y-2">
              <legend className="mb-2 flex items-center gap-2 tf-row-title">
                <Layers className="h-4 w-4 text-brand-blue" />
                This resume has {rows.length} versions — which ones do you want to unarchive?
              </legend>
              {archivedIds.length > 0 && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition-colors ${allOn
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-gray-200 hover:bg-gray-50'}`}
                >
                  <input
                    type="checkbox"
                    checked={allOn}
                    onChange={toggleAll}
                    className="mt-1 accent-emerald-600"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-900">All versions ({rows.length})</span>
                    <span className="block text-xs text-gray-500">
                      {archivedIds.length === rows.length ? 'Restores the whole resume' : 'Restores every archived version'}
                    </span>
                  </span>
                </label>
              )}
              {rows.map((r, i) => {
                const archived = archivedIds.includes(r.id);
                const on = chosen.includes(r.id);
                const latest = rows.some((o) => o.is_latest_version) ? r.is_latest_version : i === 0;
                const title = `Version ${r.version}${latest ? ' · Latest' : ''}${archived ? ' · Archived' : ''}`;
                return (
                  <label
                    key={r.id}
                    className={`flex items-start gap-3 rounded-lg border px-3 py-2 transition-colors ${!archived
                      ? 'cursor-not-allowed border-gray-200 opacity-60'
                      : on
                        ? 'cursor-pointer border-emerald-300 bg-emerald-50'
                        : 'cursor-pointer border-gray-200 hover:bg-gray-50'}`}
                  >
                    <input
                      type="checkbox"
                      name="unarchive-resume-version"
                      value={r.id}
                      checked={on}
                      disabled={!archived}
                      onChange={() => toggle(r.id)}
                      className="mt-1 accent-emerald-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-gray-900">Version {r.version}</span>
                        {latest && <span className="shrink-0 rounded bg-brand-blue px-2 py-0.5 text-xs font-medium text-white">Latest</span>}
                        {archived && <span className="shrink-0 rounded bg-brand-orange/10 px-2 py-0.5 text-xs font-medium text-brand-orange-deep ring-1 ring-brand-orange/30 dark:text-orange-300">Archived</span>}
                      </span>
                      <span className="block text-xs text-gray-500 [overflow-wrap:anywhere]">
                        {[uploadedOn(r.created_at) ? `Uploaded ${uploadedOn(r.created_at)}` : null, r.file_name].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {/* Look at this version before deciding; closing the preview
                        comes back here with the ticks kept. */}
                    <IconButton
                      bare
                      label="View this version"
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreview({ id: r.id, title, fileName: r.file_name ?? undefined }); }}
                      className="ml-auto inline-flex h-7 shrink-0 items-center justify-center self-center rounded-md border border-gray-200 bg-white w-7 text-xs font-medium text-brand-blue hover:bg-brand-blue/5"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </IconButton>
                  </label>
                );
              })}
            </fieldset>
          )}
        </div>
        <div className="flex gap-3 p-6 border-t border-gray-200 shrink-0 max-sm:flex-col-reverse">
          <Button variant="secondary" size="md" onClick={onCancel} className="flex-1 max-sm:flex-none max-sm:w-full">
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => { if (picked.length) onConfirm(picked); }}
            disabled={picked.length === 0}
            icon={<ArchiveRestore className="w-4 h-4" />}
            className="flex-1 max-sm:flex-none max-sm:w-full"
          >
            {picked.length === 0 ? 'Unarchive' : picked.length === 1 ? `Unarchive ${pickedLabel}` : `Unarchive ${picked.length} Versions`}
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}
