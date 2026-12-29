'use client';

import { useEffect, useState } from 'react';
import { Eye, FileText, Layers } from 'lucide-react';
import { Resume } from '@/lib/types/types';
import { resumeService } from '@/lib/services/resumeService';
import { formatISTDate } from '@/lib/utils/dateUtils';
import ResumeTextPreviewModal from './ResumeTextPreviewModal';
import NameAvatar from '@/components/ui/name-avatar';
import type { VersionChoice } from './SelectedCandidatesPanel';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';

interface ResumeVersionRow {
  id: string;
  version?: number;
  file_name?: string;
  created_at?: string;
  uploaded_by_name?: string;
  is_archived?: boolean;
  is_latest_version?: boolean;
}

interface CandidateVersionPickerProps {
  resume: Resume;
  /** The version going forward; absent until the list loads (then the latest). */
  choice?: VersionChoice;
  onChoose: (choice: VersionChoice) => void;
  /** Opt-in: archived versions listed too, greyed out — preview only. */
  showArchivedVersions?: boolean;
}

/**
 * One candidate with EVERY resume version listed inline as a radio list, the
 * latest picked by default — for a dialog where the job is already fixed and
 * the only decision left is which version of the resume to send.
 * (SelectedCandidatesPanel shows one row per candidate and tucks the versions
 * behind an eye; this is its single-candidate, versions-up-front sibling.)
 */
export default function CandidateVersionPicker({ resume, choice, onChoose, showArchivedVersions = false }: CandidateVersionPickerProps) {
  const [versions, setVersions] = useState<ResumeVersionRow[] | null>(null);
  const [archived, setArchived] = useState<ResumeVersionRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<ResumeVersionRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    resumeService.getVersions(resume.id)
      .then((raw: unknown) => {
        if (cancelled) return;
        const all = (Array.isArray(raw) ? raw : (raw as { versions?: ResumeVersionRow[] })?.versions || []) as ResumeVersionRow[];
        /* Archived versions (on their own, or with the whole resume — its
           latest row is) can't be scored, so they aren't offered. */
        const wholeArchived = all.some(v => v.is_latest_version && v.is_archived);
        const active = all.filter(v => !v.is_archived && !wholeArchived);
        const list = active.length ? active : all;
        // Newest first; a record without a number keeps its API order.
        const sorted = [...list].sort((a, b) => (b.version ?? 0) - (a.version ?? 0));
        const rows = sorted.length ? sorted : [{ id: resume.id, version: 1 }];
        const archivedRows = showArchivedVersions
          ? all.filter(v => !list.includes(v)).sort((a, b) => (b.version ?? 0) - (a.version ?? 0))
          : [];
        setVersions(rows);
        setArchived(archivedRows);
        // The latest goes forward unless the user picks another.
        if (!choice) onChoose({ id: rows[0].id, number: rows[0].version ?? rows.length, total: rows.length + archivedRows.length });
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setVersions([{ id: resume.id, version: 1 }]);
      });
    return () => { cancelled = true; };
    // Loaded once per candidate; `choice`/`onChoose` only seed the default.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume.id]);

  const name = resume.name || 'Candidate';
  const activeCount = versions?.length ?? 0;
  const total = activeCount + archived.length;

  return (
    <div className="mb-4 sm:mb-5">
      <div className="flex items-center gap-2 mb-2">
        <Layers className="w-4 h-4 text-brand-blue" />
        <h3 className="tf-row-title">Candidate &amp; Resume Version</h3>
      </div>

      <div className="tf-panel">
        <div className="flex items-center gap-3 p-3 border-b border-gray-100 dark:border-slate-800">
          <NameAvatar name={resume.name} fallback={resume.email || resume.candidate_email} size="md" />
          <div className="min-w-0 flex-1">
            <p className="tf-row-name truncate">{name}</p>
            <p className="tf-meta">
              {versions ? `${total} resume version${total === 1 ? '' : 's'}${archived.length ? ` (${archived.length} archived)` : ''} · latest selected by default` : 'Loading versions…'}
            </p>
          </div>
        </div>

        {!versions ? (
          <div aria-busy="true" aria-label="Loading resume versions" className="divide-y divide-gray-100 dark:divide-slate-800">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <Skeleton className="h-4 w-4 rounded-full flex-shrink-0" />
                <Skeleton className="h-5 w-8 rounded-md flex-shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-7 w-7 rounded-lg flex-shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          <div role="radiogroup" aria-label={`${name}'s resume versions`} className="max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
            {versions.map((version, index) => {
              const number = version.version ?? activeCount - index;
              const isLatest = index === 0;
              const checked = (choice?.id ?? versions[0].id) === version.id;
              return (
                <label
                  key={version.id}
                  className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors ${checked ? 'bg-brand-blue/[0.05] dark:bg-brand-blue/10' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
                >
                  <input
                    type="radio"
                    name={`resume-version-${resume.id}`}
                    checked={checked}
                    onChange={() => onChoose({ id: version.id, number, total })}
                    className="tf-radio focus:ring-brand-blue/40"
                  />
                  <span className="inline-flex items-center rounded-md bg-brand-blue/10 px-2 py-0.5 text-xs font-semibold text-brand-blue ring-1 ring-brand-blue/15 tabular-nums flex-shrink-0">
                    v{number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                      <span className="tf-body truncate">{version.file_name || `Version ${number}`}</span>
                      {isLatest && (
                        <span className="tf-badge bg-success-subtle text-2xs text-success ring-1 ring-success-line flex-shrink-0">
                          Latest
                        </span>
                      )}
                    </div>
                    {(version.created_at || version.uploaded_by_name) && (
                      <p className="tf-micro-hint mt-0.5 truncate">
                        {version.created_at && `Uploaded ${formatISTDate(version.created_at)}`}
                        {version.uploaded_by_name && ` · by ${version.uploaded_by_name}`}
                      </p>
                    )}
                  </div>
                  <IconButton bare label={`Preview version ${number}`}
                    type="button"
                    onClick={(e) => { e.preventDefault(); setPreview(version); }}
                    className="flex-shrink-0 p-1.5 rounded-lg text-gray-500 dark:text-slate-500 hover:text-brand-blue hover:bg-brand-blue/10 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                  </IconButton>
                </label>
              );
            })}
            {archived.map((version) => {
              const label = version.version ? `Version ${version.version}` : 'Archived version';
              return (
                <div
                  key={version.id}
                  title="This version is archived — unarchive it first to use it"
                  className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 dark:bg-slate-800 cursor-not-allowed"
                >
                  <div aria-disabled="true" className="flex items-center gap-3 min-w-0 flex-1 opacity-60">
                    <input
                      type="radio"
                      checked={false}
                      disabled
                      readOnly
                      className="tf-radio cursor-not-allowed"
                      aria-label={`${label} (archived)`}
                    />
                    {version.version && (
                      <span className="inline-flex items-center rounded-md bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-600 tabular-nums flex-shrink-0">
                        v{version.version}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                        <span className="tf-body truncate">{version.file_name || label}</span>
                        <span className="tf-badge bg-gray-200 text-2xs text-gray-600 flex-shrink-0">Archived</span>
                      </div>
                      {(version.created_at || version.uploaded_by_name) && (
                        <p className="tf-micro-hint mt-0.5 truncate">
                          {version.created_at && `Uploaded ${formatISTDate(version.created_at)}`}
                          {version.uploaded_by_name && ` · by ${version.uploaded_by_name}`}
                        </p>
                      )}
                    </div>
                  </div>
                  {/* Reading an archived version is fine; using it isn't. */}
                  <IconButton bare label={`Preview ${label.toLowerCase()}`}
                    type="button"
                    onClick={() => setPreview(version)}
                    className="flex-shrink-0 p-1.5 rounded-lg text-gray-500 dark:text-slate-500 hover:text-brand-blue hover:bg-brand-blue/10 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        )}
        {failed && (
          <p className="px-3 py-2 text-2xs text-brand-orange-deep border-t border-gray-100 dark:border-slate-800">
            Couldn&apos;t load the version list — the current resume will be scored.
          </p>
        )}
      </div>

      {preview && (
        <ResumeTextPreviewModal
          resumeId={preview.id}
          title={name}
          subtitle={preview.file_name}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
