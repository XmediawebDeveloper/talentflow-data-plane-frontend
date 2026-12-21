'use client';

import { useState } from 'react';
import { Download, Eye, Info, X } from 'lucide-react';
import FileFormatIcon from '@/components/ui/file-format-icon';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import type { JDDownloadFormat } from '@/lib/utils/jdDownload';
import type { JDLineageVersion } from '@/lib/services/jdService';
import { Button } from '@/components/ui/button';
import FilterSelect from '@/components/ui/filter-select';

const FORMAT_OPTIONS = [
  { format: 'txt', label: 'Text', color: 'var(--raw-6b7280)', accent: 'var(--raw-9ca3af)', iconLabel: 'TXT' },
  { format: 'docx', label: 'DOCX', color: 'var(--raw-2563eb)', accent: 'var(--raw-93c5fd)', iconLabel: 'W' },
  { format: 'pdf', label: 'PDF', color: 'var(--raw-dc2626)', accent: 'var(--raw-f87171)', iconLabel: 'PDF' },
] as const;

/** Bulk download: one selected job (its JD-ID and title) and its versions, oldest first. */
export type JDDownloadGroup = { key: string; label: string; versions: JDLineageVersion[] };

/** Bulk: the version ids the options pick — every version (all), each job's latest (latest), or none. */
const bulkIds = (groups: JDDownloadGroup[], latest: boolean, all: boolean): string[] =>
  all ? groups.flatMap(g => g.versions.map(v => v.id))
    : latest ? groups.map(g => (g.versions.find(v => v.is_latest_version) || g.versions[g.versions.length - 1]).id)
      : [];

/* DOWNLOAD FORMAT - the house dialog (overlay, panel, slate header with tile,
   title and close) around three option rows in the export dialogs' row style.
   Each format keeps the icon colour it already has in the app's export menus:
   Text the neutral file, DOCX brand blue, PDF destructive red. Picking one
   closes and calls onPick; the overlay and X close without downloading.
   Used by JD creation Step 1 and the Job Openings list (one JD or a ZIP).
   With `versions` (a job with more than one version), a version checklist
   sits above a format dropdown and a Download button; only the ticked
   versions are downloaded. */
export default function JDDownloadFormatDialog({
  open,
  onClose,
  onPick,
  title = 'Download Job Description',
  subtitle = 'Choose a file format',
  versions,
  defaultVersionId,
  onViewVersion,
  groups,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (format: JDDownloadFormat, versionIds?: string[]) => void;
  title?: string;
  subtitle?: string;
  versions?: JDLineageVersion[] | null;
  defaultVersionId?: string;
  /** Eye button on each version row: opens that version. */
  onViewVersion?: (versionId: string) => void;
  /** Bulk: one entry per selected job with its versions; nothing starts ticked. */
  groups?: JDDownloadGroup[] | null;
}) {
  // Ticks the version that was clicked (else the newest) each time a new list arrives;
  // in bulk, each job's latest version ("Latest version" starts ticked).
  const initialPick = () => (groups?.length ? bulkIds(groups, true, false) : versions?.length ? [versions.some(v => v.id === defaultVersionId) ? defaultVersionId! : versions[versions.length - 1].id] : []);
  const [picked, setPicked] = useState<string[]>(initialPick);
  const [format, setFormat] = useState<JDDownloadFormat>('pdf');
  const [pickedFor, setPickedFor] = useState(versions);
  const [pickedForGroups, setPickedForGroups] = useState(groups);
  // Bulk options: "Latest version" (each job's latest; on at first) and
  // "Select All" (ticks every option: all versions, Latest version included).
  const [bulkLatest, setBulkLatest] = useState(true);
  const [bulkAll, setBulkAll] = useState(false);
  if (pickedFor !== versions || pickedForGroups !== groups) {
    setPickedFor(versions);
    setPickedForGroups(groups);
    setPicked(initialPick());
    setBulkLatest(true);
    setBulkAll(false);
  }
  if (!open) return null;
  const pickGroups = !!groups && groups.length > 0;
  const pickVersions = !pickGroups && !!versions && versions.length > 1;
  const showPicker = pickVersions || pickGroups;
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const setBulk = (latest: boolean, all: boolean) => {
    setBulkLatest(latest);
    setBulkAll(all);
    setPicked(groups ? bulkIds(groups, latest, all) : []);
  };
  // One or the other. Select All on: every version, Latest version unticks. Off: back to Latest version.
  const toggleBulkAll = () => setBulk(bulkAll, !bulkAll);
  // Latest version on unticks Select All; off leaves nothing ticked.
  const toggleBulkLatest = () => setBulk(!bulkLatest, false);
  return (
    <ModalA11y innerDialog><div
      className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 max-sm:items-end max-sm:p-0"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="jd-download-format-title"
        className={`bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-full ${pickGroups ? 'max-w-md' : 'max-w-sm'} overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none`}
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
          {/* Which JDs a download can hold, before anything else (bulk and the single-JD version picker). */}
          {showPicker && (
            <p className="tf-hint flex items-start gap-1.5 rounded-lg border border-brand-blue/15 bg-brand-blue/[0.06] px-3 py-2">
              <Info className="w-3.5 h-3.5 mt-px shrink-0 text-brand-blue" aria-hidden="true" />
              <span>Draft JDs cannot be downloaded. Published, Archived, Disabled and Republished JDs can be downloaded.</span>
            </p>
          )}
          {/* File format first, then the versions. */}
          {showPicker && (
            <div className="space-y-2">
              <label htmlFor="jd-download-format" className="tf-row-name block">File format</label>
              {/* The JD form's dropdown (FilterSelect), plain labels. */}
              <FilterSelect
                id="jd-download-format"
                value={format}
                onChange={v => setFormat(v as JDDownloadFormat)}
                options={FORMAT_OPTIONS.map(option => ({ value: option.format, label: option.label }))}
                className="w-full sm:w-full"
                contentClassName="w-[var(--radix-select-trigger-width)]"
              />
            </div>
          )}
          {pickVersions && (
            <fieldset className="pb-1">
              <legend className="tf-row-name mb-2">Versions to download</legend>
              <div className="border border-gray-200 dark:border-slate-700 rounded-none overflow-hidden">
                <label className="flex items-center gap-2.5 px-3 py-2 bg-gray-50 dark:bg-slate-800/60 border-b border-gray-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    className="tf-checkbox"
                    checked={picked.length === versions!.length}
                    ref={el => { if (el) el.indeterminate = picked.length > 0 && picked.length < versions!.length; }}
                    onChange={() => setPicked(picked.length === versions!.length ? [] : versions!.map(v => v.id))}
                  />
                  <span className="tf-row-name">Select all</span>
                </label>
                <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                  {versions!.map(v => (
                    <div key={v.id} className="flex items-center gap-2 pr-1.5 hover:bg-gray-50 dark:hover:bg-slate-800">
                      <label className="flex flex-1 min-w-0 items-center gap-2.5 px-1.5 py-1.5 cursor-pointer">
                        <input type="checkbox" className="tf-checkbox" checked={picked.includes(v.id)} onChange={() => toggle(v.id)} />
                        <span className="tf-row-name">V{v.version_number}</span>
                        {v.is_latest_version && <span className="tf-meta">(Latest)</span>}
                      </label>
                      {onViewVersion && (
                        // The list's View button (secondary, eye), outside the label so it never ticks the box.
                        <IconButton label={`View V${v.version_number}`} tooltip="View"
                          variant="secondary"
                          type="button"
                          onClick={() => onViewVersion(v.id)}
                          className="!h-7 !w-7 !p-0 rounded-md flex-shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {/* Always one line, so ticking a version never changes the dialog's height (it is centred, so it jumped). */}
              <p className="tf-hint mt-2">
                {picked.length === 0 ? 'Select at least one version.' : picked.length === 1 ? '1 version — saved as one file.' : `${picked.length} versions — saved as ${picked.length} separate files.`}
              </p>
            </fieldset>
          )}
          {pickGroups && (
            <fieldset className="pb-1 min-w-0">
              <legend className="tf-row-name mb-2">Versions to download</legend>
              {/* Latest version (on at first): each JD's latest. Select All: every version
                  of every JD, and Latest version unticks. Draft versions never reach here. */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-3 py-2.5 border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" className="tf-checkbox" checked={bulkLatest} onChange={toggleBulkLatest} />
                  <span className="tf-row-name">Latest version</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" className="tf-checkbox" checked={bulkAll} onChange={toggleBulkAll} />
                  <span className="tf-row-name">Select All</span>
                </label>
              </div>
              {/* Always one line, so the dialog's height never changes while ticking. */}
              <p className="tf-hint mt-2">
                {picked.length === 0 ? 'Select at least one option.' : `${picked.length} version${picked.length === 1 ? '' : 's'} — saved as one ZIP file.`}
              </p>
            </fieldset>
          )}
          {!showPicker && (
            /* The upload modal's folded-corner format icon (FileFormatIcon),
               as it is - DOCX its Word chip in blue, PDF in its own red,
               Text in the neutral gray the app's plain-text exports use. */
            FORMAT_OPTIONS.map(option => (
              <button
                key={option.format}
                type="button"
                onClick={() => {
                  onClose();
                  onPick(option.format);
                }}
                className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-300 transition-all text-left"
              >
                <FileFormatIcon color={option.color} accent={option.accent} label={option.iconLabel} className="h-7 w-7" />
                <span className="tf-row-name">{option.label}</span>
              </button>
            ))
          )}
        </div>
        {showPicker && (
          <div className="px-4 sm:px-5 pb-4 sm:pb-5 flex justify-end gap-2 max-sm:flex-col-reverse">
            <Button variant="secondary" type="button" onClick={onClose} className="max-sm:w-full">Cancel</Button>
            <Button
              type="button"
              disabled={picked.length === 0}
              icon={<Download className="w-4 h-4" />}
              onClick={() => {
                onClose();
                onPick(format, picked);
              }}
              className="max-sm:w-full"
            >
              Download
            </Button>
          </div>
        )}
      </div>
    </div></ModalA11y>
  );
}
