'use client';

import { useEffect, useState } from 'react';
import { Trash2, Lock, AlertCircle, HelpCircle, Layers, Eye } from 'lucide-react';
import { resumeService } from '@/lib/services/resumeService';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import ResumeTextPreviewModal from '@/components/ResumeTextPreviewModal';
import { IconButton } from '@/components/ui/icon-button';

/** A single version picked in the version picker. Absent → every version. */
export interface DeleteResumeVersionTarget {
  id: string;
  version: number;
}

/** "Version 3", "Versions 3 and 2", "Versions 4, 3 and 2" (newest first). */
export function versionsLabel(versions: DeleteResumeVersionTarget[]): string {
  const n = [...versions].sort((a, b) => b.version - a.version).map((v) => String(v.version));
  if (n.length <= 1) return `Version ${n[0] ?? ''}`;
  return `Versions ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/** Deletes the picked versions one at a time (each with onlyThisVersion, so
 *  the versions not picked stay and the newest of them becomes the latest).
 *  One after another, not in parallel: each delete may hand "latest" on. */
export async function deleteResumeVersions(versions: DeleteResumeVersionTarget[]): Promise<void> {
  for (const v of versions) {
    await resumeService.delete(v.id, { onlyThisVersion: true });
  }
}

interface VersionRow {
  id: string;
  version: number;
  created_at?: string | null;
  file_name?: string | null;
  is_latest_version?: boolean;
  is_archived?: boolean;
  uploaded_by_name?: string | null;
}

interface DeleteResumeDialogProps {
  open: boolean;
  /** Display names of the resumes being deleted — one entry per resume. */
  names: string[];
  /** The resume being deleted, when it is one. Its versions are loaded and,
   *  if there are two or more, the user picks which ones to delete. */
  resumeId?: string;
  onCancel: () => void;
  /** No argument: delete the resume (every version). Targets: delete only
   *  those versions (deleteResumeVersions). */
  onConfirm: (versions?: DeleteResumeVersionTarget[]) => void;
}

const uploadedOn = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * The one Delete Resume confirmation — Search Resume (Job Openings → ⋮ →
 * Search Resume) and My Resumes both render this, so the warnings, layout and
 * buttons can't drift apart again. No corner X (`hideClose`): it is dismissed
 * by the footer's Cancel (or Esc), next to the destructive Delete.
 */
export default function DeleteResumeDialog({ open, names, resumeId, onCancel, onConfirm }: DeleteResumeDialogProps) {
  const count = names.length;
  const single = count <= 1;

  /* Versions of the one resume being deleted. Loaded each time the dialog
     opens; the picker shows only when there are two or more. */
  const pickFor = open && single && resumeId ? resumeId : null;
  const [versions, setVersions] = useState<{ for: string; rows: VersionRow[] } | null>(null);
  /* Ticked versions. Starts with only the version that was clicked. */
  const [chosen, setChosen] = useState<string[]>([]);
  /* The version shown in the preview popup (View). */
  const [preview, setPreview] = useState<{ id: string; title: string; fileName?: string } | null>(null);
  useEffect(() => {
    if (!pickFor) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen([]);
    resumeService.getVersions(pickFor)
      .then((data: VersionRow[]) => {
        if (!alive) return;
        const rows = (Array.isArray(data) ? data : [])
          .map((v) => ({ id: String(v.id), version: Number(v.version) || 1, created_at: v.created_at, file_name: v.file_name, is_latest_version: !!v.is_latest_version, is_archived: !!v.is_archived, uploaded_by_name: v.uploaded_by_name }))
          .sort((a, b) => b.version - a.version);
        setVersions({ for: pickFor, rows });
        /* Open with only the clicked version ticked. */
        if (rows.some((r) => r.id === pickFor)) setChosen([pickFor]);
      })
      .catch(() => { if (alive) setVersions({ for: pickFor, rows: [] }); });
    return () => { alive = false; };
  }, [pickFor]);
  const rows = versions && versions.for === pickFor ? versions.rows : null;
  const loadingVersions = !!pickFor && rows === null;
  const multi = !!rows && rows.length > 1;
  const pickedRows = multi ? rows.filter((r) => chosen.includes(r.id)) : [];
  /* Every version ticked = the whole resume (picked stays null). */
  const picked = pickedRows.length && pickedRows.length < (rows?.length ?? 0) ? pickedRows.map((r) => ({ id: r.id, version: r.version })) : null;
  const pickedLabel = picked ? versionsLabel(picked) : null;
  /* Nothing ticked: nothing to delete, so Delete is disabled. */
  const nothingPicked = multi && pickedRows.length === 0;
  const allOn = multi && pickedRows.length === rows.length;
  /* "All versions" ticks every version; unticking it clears them all. */
  const toggle = (id: string) => {
    if (id === 'all') { setChosen(allOn ? [] : (rows ?? []).map((r) => r.id)); return; }
    setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };
  /* "Latest" is the row the lists show (is_latest_version) — after a version
     is archived on its own that is not the highest number. */
  const hasLatestFlag = !!rows?.some((r) => r.is_latest_version);
  /* Show who uploaded each version only when more than one person did. */
  const multipleUploaders = new Set((rows ?? []).map((r) => r.uploaded_by_name).filter(Boolean)).size > 1;
  const isLatest = (r: VersionRow, i: number) => (hasLatestFlag ? !!r.is_latest_version : i === 0);
  const isOn = (id: string) => (id === 'all' ? allOn : chosen.includes(id));

  return (
    <>
    <AlertDialog open={open && !preview} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <AlertDialogContent className="sm:max-w-lg" hideClose>
        <AlertDialogHeader className="text-left">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
              <Trash2 className="h-6 w-6 text-red-600" />
            </div>
            <div className="flex-1 pt-1">
              <AlertDialogTitle className="text-2xl font-bold text-gray-900">
                {single ? 'Delete Resume' : `Delete ${count} Resumes`}
              </AlertDialogTitle>
              <p className="mt-1 tf-body-muted">This action is permanent and cannot be undone.</p>
            </div>
          </div>
          <AlertDialogDescription asChild>
            <div className="mt-2 space-y-4">
              <div className="space-y-4 rounded-xl border border-red-100 bg-red-50/60 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                    <Lock className="h-4 w-4" />
                  </span>
                  <span className="h-6 w-px flex-shrink-0 bg-red-200" aria-hidden="true" />
                  <p className="tf-body">
                    {picked ? `Deleted ${pickedLabel?.toLowerCase()}` : single ? 'Deleted resume' : 'Deleted resumes'}{' '}
                    <span className="font-semibold text-red-600">cannot be restored</span>.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                    <AlertCircle className="h-4 w-4" />
                  </span>
                  <span className="h-6 w-px flex-shrink-0 bg-red-200" aria-hidden="true" />
                  <p className="tf-body">
                    Its <span className="font-semibold text-red-600">Resume Scoring and AI Talent Match results are deleted too</span>;
                    only the candidate&apos;s name and email stay there. Assessments and AI Interviews are kept.
                  </p>
                </div>
              </div>
              {loadingVersions && (
                <div aria-busy="true" aria-label="Loading versions" className="space-y-2">
                  <Skeleton className="mb-2 h-4 w-64 max-w-full" />
                  {[0, 1].map((i) => (
                    <div key={i} className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2">
                      <Skeleton className="mt-1 h-4 w-4 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-48 max-w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {multi && rows && (
                <fieldset className="space-y-2">
                  <legend className="mb-2 flex items-center gap-2 tf-row-title">
                    <Layers className="h-4 w-4 text-brand-blue" />
                    This resume has {rows.length} versions — which ones do you want to delete?
                  </legend>
                  {[{ id: 'all', title: `All versions (${rows.length})`, label: `All versions (${rows.length})`, latestBadge: false, archivedBadge: false, sub: 'Removes the whole resume' },
                    ...rows.map((r, i) => ({
                      id: r.id,
                      title: `Version ${r.version}${isLatest(r, i) ? ' · Latest' : ''}${r.is_archived ? ' · Archived' : ''}`,
                      label: `Version ${r.version}`,
                      latestBadge: isLatest(r, i),
                      archivedBadge: !!r.is_archived,
                      sub: [uploadedOn(r.created_at) ? `Uploaded ${uploadedOn(r.created_at)}` : null, r.uploaded_by_name && multipleUploaders ? `by ${r.uploaded_by_name}` : null, r.file_name].filter(Boolean).join(' · ')
                        + (isLatest(r, i) ? ' — the newest version you keep becomes the latest' : ''),
                    }))].map((o) => (
                    <label
                      key={o.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition-colors ${isOn(o.id)
                        ? 'border-red-300 bg-red-50/60'
                        : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      <input
                        type="checkbox"
                        name="delete-resume-version"
                        value={o.id}
                        checked={isOn(o.id)}
                        onChange={() => toggle(o.id)}
                        className="mt-1 accent-red-600"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-medium text-gray-900">{o.label}</span>
                          {o.latestBadge && <span className="shrink-0 rounded bg-brand-blue px-2 py-0.5 text-xs font-medium text-white">Latest</span>}
                          {o.archivedBadge && <span className="shrink-0 rounded bg-brand-orange/10 px-2 py-0.5 text-xs font-medium text-brand-orange-deep ring-1 ring-brand-orange/30 dark:text-orange-300">Archived</span>}
                        </span>
                        {o.sub && <span className="block text-xs text-gray-500 [overflow-wrap:anywhere]">{o.sub}</span>}
                      </span>
                      {/* Look at this version before deciding — in the resume preview
                          popup; closing it comes back here with the ticks kept. */}
                      {o.id !== 'all' && (
                        <IconButton
                          bare
                          label="View this version"
                          type="button"
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); const r = rows?.find((x) => x.id === o.id); setPreview({ id: o.id, title: o.title, fileName: r?.file_name ?? undefined }); }}
                          className="ml-auto inline-flex h-7 shrink-0 items-center justify-center self-center rounded-md border border-gray-200 bg-white w-7 text-xs font-medium text-brand-blue hover:bg-brand-blue/5"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </IconButton>
                      )}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="flex items-start gap-3 border-t border-gray-100 pt-4">
                <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border-2 border-brand-orange text-brand-orange">
                  <HelpCircle className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="break-words tf-row-title">
                    {picked ? (
                      <>Are you sure you want to delete {pickedLabel} of &ldquo;{names[0] ?? ''}&rdquo;?</>
                    ) : single ? (
                      <>Are you sure you want to delete &ldquo;{names[0] ?? ''}&rdquo;{multi ? ' and all its versions' : ''}?</>
                    ) : (
                      <>Are you sure you want to delete {count} resumes?</>
                    )}
                  </p>
                  <p className="mt-0.5 tf-body-muted">This action cannot be reversed.</p>
                </div>
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="border-t border-gray-100 pt-4">
          {/* The dialog focuses Cancel when it opens, so the base focus ring
              showed on every open. Ring only for keyboard focus. */}
          <AlertDialogCancel
            onClick={onCancel}
            className="focus:ring-0 focus-visible:ring-2 focus-visible:ring-brand-blue/30"
          >
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => onConfirm(picked ?? undefined)}
            disabled={loadingVersions || nothingPicked}
            className="gap-2 bg-red-600 text-white hover:bg-red-700"
          >
            <Trash2 className="h-4 w-4" />
            {picked ? (picked.length === 1 ? `Delete ${pickedLabel}` : `Delete ${picked.length} Versions`) : single ? 'Delete Resume' : 'Delete Resumes'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {open && preview && (
      <ResumeTextPreviewModal
        resumeId={preview.id}
        title={preview.title}
        subtitle={preview.fileName}
        onClose={() => setPreview(null)}
      />
    )}
    </>
  );
}
