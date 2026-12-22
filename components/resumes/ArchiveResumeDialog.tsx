'use client';

import { useEffect, useState } from 'react';
import { Archive, Eye, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { Skeleton } from '@/components/ui/skeleton';
import { resumeService, archiveResumeToArchivedFolder } from '@/lib/services/resumeService';
import ResumeTextPreviewModal from '@/components/ResumeTextPreviewModal';
import { IconButton } from '@/components/ui/icon-button';
import { versionsLabel, type DeleteResumeVersionTarget } from '@/components/resumes/DeleteResumeDialog';

/** A single version picked in the version picker. Absent → the resume (as before). */
export type ArchiveResumeVersionTarget = DeleteResumeVersionTarget;

/** Archives the picked versions one at a time (each with onlyThisVersion, so
 *  the versions not picked stay active and the newest of them becomes the
 *  latest), filing each into Archived Resumes. One after another, not in
 *  parallel: each archive may hand "latest" on. Returns the Archived folder id. */
export async function archiveResumeVersions(
  versions: ArchiveResumeVersionTarget[],
  fromFolderId?: string | null,
  archivedFolderId?: string,
): Promise<string | undefined> {
  let folderId: string | undefined;
  for (const v of versions) {
    folderId = await archiveResumeToArchivedFolder(v.id, fromFolderId, archivedFolderId, { onlyThisVersion: true });
  }
  return folderId;
}

interface VersionRow {
  id: string;
  version: number;
  created_at?: string | null;
  file_name?: string | null;
  is_archived?: boolean;
  is_latest_version?: boolean;
  /** False for another recruiter's version of a shared candidate. */
  can_archive?: boolean;
  uploaded_by_name?: string | null;
}

const uploadedOn = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * The one Archive Resume confirmation — the Resume Database row ⋮ menu
 * (ResumeTable) and the resume page (resume-view) both render this, so the
 * wording, layout and buttons can't drift apart. Render it while open.
 *
 * Given `resumeId`, its versions are loaded and, when there are two or more,
 * the user picks which ones to archive — the same picker as Delete Resume.
 */
export default function ArchiveResumeDialog({
  name,
  resumeId,
  onCancel,
  onConfirm,
}: {
  /** The candidate's name, as "Archive {name}'s resume?". */
  name: string;
  /** The resume being archived. Its versions are listed when there are two or more. */
  resumeId?: string;
  onCancel: () => void;
  /** No argument: archive the resume, as before. Targets: archive only those
   *  versions (archiveResumeVersions). */
  onConfirm: (versions?: ArchiveResumeVersionTarget[]) => void;
}) {
  /* Versions of the resume. Loaded once per resume; the picker shows only when
     there are two or more. */
  const [versions, setVersions] = useState<{ for: string; rows: VersionRow[] } | null>(null);
  /* Ticked versions. Starts with only the version that was clicked. */
  const [chosen, setChosen] = useState<string[]>([]);
  /* The version shown in the preview popup (View). */
  const [preview, setPreview] = useState<{ id: string; title: string; fileName?: string } | null>(null);
  useEffect(() => {
    if (!resumeId) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen([]);
    resumeService.getVersions(resumeId)
      .then((data: VersionRow[]) => {
        if (!alive) return;
        const rows = (Array.isArray(data) ? data : [])
          .map((v) => ({ id: String(v.id), version: Number(v.version) || 1, created_at: v.created_at, file_name: v.file_name, is_archived: !!v.is_archived, is_latest_version: !!v.is_latest_version, can_archive: v.can_archive !== false, uploaded_by_name: v.uploaded_by_name }))
          .sort((a, b) => b.version - a.version);
        setVersions({ for: resumeId, rows });
        /* Several versions: open with only the clicked version ticked. When
           that one can't be archived (already archived, or another
           recruiter's), open with nothing ticked so the user picks what to
           archive (as Unarchive does). A single version has no picker and is
           archived as a whole. */
        if (rows.length > 1 && rows.some((r) => r.id === resumeId && !r.is_archived && r.can_archive)) setChosen([resumeId]);
      })
      .catch(() => { if (alive) setVersions({ for: resumeId, rows: [] }); });
    return () => { alive = false; };
  }, [resumeId]);
  const rows = resumeId && versions && versions.for === resumeId ? versions.rows : null;
  const loadingVersions = !!resumeId && rows === null;
  const multi = !!rows && rows.length > 1;
  const othersVersions = !!rows && rows.some((r) => !r.can_archive);
  const pickedRows = multi ? rows.filter((r) => chosen.includes(r.id)) : [];
  /* Every version ticked = the whole resume (picked stays null). */
  const picked = pickedRows.length && pickedRows.length < (rows?.length ?? 0) ? pickedRows.map((r) => ({ id: r.id, version: r.version })) : null;
  const pickedLabel = picked ? versionsLabel(picked) : null;
  /* Nothing ticked: nothing to archive, so Archive is disabled. */
  const nothingPicked = multi && pickedRows.length === 0;
  /* Versions that can be ticked (not archived yet, and this user's own). */
  const selectableIds = (rows?.filter((r) => !r.is_archived && r.can_archive) ?? []).map((r) => r.id);
  const allOn = selectableIds.length > 0 && selectableIds.every((id) => chosen.includes(id));
  /* "All versions" ticks every version it can; unticking it clears them all. */
  const toggle = (id: string) => {
    if (id === 'all') { setChosen(allOn ? [] : selectableIds); return; }
    setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };
  /* "Latest" is the row the lists show (is_latest_version) — after a version
     is archived on its own that is not the highest number. */
  const hasLatestFlag = !!rows?.some((r) => r.is_latest_version);
  const isLatest = (r: VersionRow, i: number) => (hasLatestFlag ? !!r.is_latest_version : i === 0);
  const isOn = (id: string) => (id === 'all' ? allOn : chosen.includes(id));
  /* The newest version not archived yet: archiving it alone hands "latest" to
     the next one down, as Delete does. */
  const newestActiveId = rows?.find((r) => !r.is_archived)?.id;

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
        <div className="p-6 border-b border-gray-200 shrink-0 flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-brand-orange rounded-xl flex items-center justify-center shadow-sm shadow-brand-orange/25 ring-1 ring-white/10">
                <Archive className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-gray-900">Archive Resume</h2>
            </div>
            <p className="tf-body-secondary">
              {picked ? <>Archive {pickedLabel} of {name}&apos;s resume?</> : <>Archive {name}&apos;s resume?</>}
            </p>
          </div>
        </div>
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="bg-brand-orange/5 border border-brand-orange/20 rounded-lg p-4">
            <p className="tf-body">
              <strong>What happens when you archive?</strong>
            </p>
            <ul className="tf-body mt-2 space-y-1 ml-4 list-disc">
              <li>{picked ? `${pickedLabel} moved to archived section` : 'Resume moved to archived section'}</li>
              <li>{picked ? 'Other versions stay active' : 'Removed from active database'}</li>
              <li>All data preserved</li>
              <li>Can be restored anytime</li>
            </ul>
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
                This resume has {rows.length} versions — which ones do you want to archive?
              </legend>
              {[{ id: 'all', title: `All versions (${rows.length})`, label: `All versions (${rows.length})`, latestBadge: false, archivedBadge: false, sub: othersVersions ? 'Other recruiters uploaded some versions — you can archive only your own' : rows.some((r) => r.is_archived) ? 'Archives every version not archived yet' : 'Archives the whole resume', archived: selectableIds.length === 0 },
                ...rows.map((r, i) => ({
                  id: r.id,
                  title: `Version ${r.version}${isLatest(r, i) ? ' · Latest' : ''}${r.is_archived ? ' · Archived' : ''}`,
                  label: `Version ${r.version}`,
                  latestBadge: isLatest(r, i),
                  archivedBadge: !!r.is_archived,
                  sub: [uploadedOn(r.created_at) ? `Uploaded ${uploadedOn(r.created_at)}` : null, r.uploaded_by_name && othersVersions ? `by ${r.uploaded_by_name}` : null, r.file_name].filter(Boolean).join(' · ')
                    + (!r.can_archive ? ' — only its uploader or an admin can archive it' : '')
                    + (r.can_archive && r.id === newestActiveId && rows.some((o) => o.id !== r.id && !o.is_archived) ? ' — the newest version you keep becomes the latest' : ''),
                  archived: !!r.is_archived || !r.can_archive,
                }))].map((o) => (
                <label
                  key={o.id}
                  className={`flex items-start gap-3 rounded-lg border px-3 py-2 transition-colors ${o.archived
                    ? 'cursor-not-allowed border-gray-200 opacity-60'
                    : isOn(o.id)
                      ? 'cursor-pointer border-brand-orange/40 bg-brand-orange/5'
                      : 'cursor-pointer border-gray-200 hover:bg-gray-50'}`}
                >
                  <input
                    type="checkbox"
                    name="archive-resume-version"
                    value={o.id}
                    checked={isOn(o.id)}
                    disabled={o.archived}
                    onChange={() => toggle(o.id)}
                    className="mt-1 accent-brand-orange"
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
        </div>
        <div className="flex gap-3 p-6 border-t border-gray-200 shrink-0">
          <Button variant="secondary" size="md" onClick={onCancel} className="flex-1">
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => onConfirm(picked ?? undefined)}
            disabled={loadingVersions || nothingPicked}
            icon={<Archive className="w-4 h-4" />}
            className="flex-1"
          >
            {picked ? (picked.length === 1 ? `Archive ${pickedLabel}` : `Archive ${picked.length} Versions`) : 'Archive'}
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}
