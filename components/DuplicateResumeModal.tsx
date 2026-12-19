'use client';

import { Eye, ShieldX, Info, FileWarning, RotateCw } from 'lucide-react';
import { useState, useEffect, useMemo, ComponentType, type ReactNode } from 'react';
import { resumeService } from '@/lib/services';
import { useAuth } from '@/components/providers/AuthProvider';
import { formatIST, formatISTDate } from '@/lib/utils/dateUtils';
import { describeResumeTextFailure, extractLocalResumeText } from '@/lib/utils/localResumeText';
import ResumeTextPreviewModal from './ResumeTextPreviewModal';
import VersionCompareModal, { type CompareVersion } from './VersionCompareModal';
import { ModalA11y } from '@/components/ui/modal-a11y';
import ResumeUpdatePanel, { type ResumeUpdateAction, type ResumeUpdateItem, type ResumeUpdateResolution } from '@/components/resumes/ResumeUpdatePanel';

const MAX_VERSIONS_PER_RESUME = 5;

export interface ExistingResume {
  id: string;
  candidate_name: string;
  email: string;
  folder_name?: string;
  folder_path?: string;
  upload_date: string;
  file_size: number;
  file_name: string;
  version: number;
  version_count?: number; // Total number of versions for this candidate
}

export interface DuplicateFile {
  /** The refused file, when it is in hand (a single upload). An Upload
   *  History row has none — its file is held on the server — and passes
   *  `fileName` / `uploadedAt` instead; its preview and compare are then off. */
  file?: File;
  fileName?: string;
  /** When the held upload was made (the batch date); default: now. */
  uploadedAt?: string;
  existingResume: ExistingResume;
  contentDifferences: string[];
  isDuplicate: boolean; // true = exact duplicate, false = version (has changes)
  /** False when another recruiter uploaded the existing resume (only they or an admin may overwrite). */
  canOverwrite?: boolean;
}

interface DuplicateResumeModalProps {
  duplicates: DuplicateFile[];
  onClose: () => void;
  onResolve: (resolutions: { fileIndex: number; action: 'discard' | 'overwrite' | 'version' }[]) => void;
  /** Where the refused upload was actually headed — the folder the user picked,
   *  as a display path ("My Resumes / Engineering / 2026"). Without it the
   *  "New Resume (Uploading)" card can only fall back to the existing resume's
   *  location, which is a different folder whenever the two disagree. */
  targetFolderPath?: string;
}

export default function DuplicateResumeModal({ duplicates, onClose, onResolve, targetFolderPath }: DuplicateResumeModalProps) {
  const { exactDuplicates, versionsWithChanges } = useMemo(() => {
    const exact: { file: DuplicateFile; originalIndex: number }[] = [];
    const versions: { file: DuplicateFile; originalIndex: number }[] = [];

    duplicates.forEach((dup, index) => {
      if (dup.isDuplicate) {
        exact.push({ file: dup, originalIndex: index });
      } else {
        versions.push({ file: dup, originalIndex: index });
      }
    });

    return { exactDuplicates: exact, versionsWithChanges: versions };
  }, [duplicates]);

  // Only show modal for versions with changes (exact duplicates are auto-rejected)
  const hasOnlyExactDuplicates = versionsWithChanges.length === 0;

  /* The action every version-changed file follows (the panel's cards; a file
     can be given its own on its row when there are several). */
  const [selectedAction, setSelectedAction] = useState<ResumeUpdateAction | null>(null);
  /* The side-by-side document diff — same popup the resume detail page's
     version history opens, so "what actually changed" reads identically
     whether it's two versions of one resume or a new upload against the one
     on file. Built from each side's extracted text, fetched on demand since
     the duplicate payload only carries metadata. */
  /* `dup` and `newUnreadable`: the upload whose text the browser could not
     read, and why — the compare shows that reason in the new side's pane
     (with Preview / Try again) instead of an empty pane. */
  const [comparePair, setComparePair] = useState<{
    older: CompareVersion;
    newer: CompareVersion;
    dup: DuplicateFile;
    newUnreadable: { message: string; retry: boolean } | null;
  } | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);
  /* Resolving hits the server (overwrite/version uploads), so the parent keeps
     this modal mounted until that finishes. Rather than a "Processing
     duplicate resolution..." toast floating over the dialog, the Confirm
     All/Continue button itself goes into a loading state — the modal never
     unmounts on its own, so this never needs to be reset back to false. */
  const [isSubmitting, setIsSubmitting] = useState(false);
  /* What the preview popup is currently showing. A stored resume is addressed
     by id and the popup fetches its extracted text; a file that was refused has
     no record yet, so its own bytes go across instead. */
  const [preview, setPreview] = useState<
    | { kind: 'existing'; resumeId: string; title: string; subtitle?: string }
    | { kind: 'new'; file: File; title: string; subtitle?: string; url?: string }
    | null
  >(null);

  /* Who uploaded the resume already on file. The duplicate response doesn't
     carry it, so it is read from the resume record once the dialog opens. */
  const [existingUploaders, setExistingUploaders] = useState<Record<string, string>>({});
  const [uploadersLoaded, setUploadersLoaded] = useState(false);
  /* A placeholder until the lookup lands, not a "-" that then becomes a name. */
  const uploaderValue = (resumeId: string): ReactNode => (uploadersLoaded
    ? existingUploaders[resumeId] || '-'
    : <span role="status" aria-label="Loading" className="inline-block h-4 w-24 rounded bg-gray-200/80 dark:bg-slate-700/50 animate-pulse motion-reduce:animate-none align-middle" />);

  useEffect(() => {
    const allDuplicates = [...exactDuplicates, ...versionsWithChanges];
    if (allDuplicates.length === 0) return;
    let cancelled = false;

    Promise.all(
      allDuplicates.map(async ({ file }) => {
        const detail: any = await resumeService.get(file.existingResume.id).catch(() => null);
        return [file.existingResume.id, detail?.uploaded_by_name || ''] as const;
      }),
    ).then(pairs => {
      if (cancelled) return;
      setExistingUploaders(prev => ({ ...prev, ...Object.fromEntries(pairs.filter(([, name]) => name)) }));
      setUploadersLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [exactDuplicates, versionsWithChanges]);

  const { user } = useAuth();
  const currentUserName =
    (user as any)?.full_name || (user as any)?.name || (user as any)?.email || '-';
  /* Stamped when the dialog opens: the upload happened moments ago, and the
     file's own lastModified is when it was saved, not when it was sent. */
  const [uploadAttemptedAt] = useState(() => formatIST(new Date().toISOString()));

  /* Opens the same reader the rest of the app uses — the stored resume is
     addressed by id and the popup pulls its extracted text, so it reads as a
     document rather than as a printed page in a frame. */
  const handlePreviewExisting = (resumeId: string, candidateName: string, fileName?: string) => {
    setPreview({ kind: 'existing', resumeId, title: candidateName || 'Existing Resume', subtitle: fileName });
  };

  /* The refused file has no record to read text from, so the file itself goes
     to the popup, which reads its text in the browser and renders the same
     formatted page a stored resume gets. The object URL is only a fallback,
     for a scanned PDF that has no text layer to extract. */
  const handlePreviewNew = (file: File, candidateName: string) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    setPreview({
      kind: 'new',
      file,
      title: candidateName || 'New Resume',
      subtitle: file.name,
      // Typed as PDF so the preview iframe can only ever show it as a PDF.
      url: isPdf ? window.URL.createObjectURL(new Blob([file], { type: 'application/pdf' })) : undefined,
    });
  };

  /* Existing side reads from the stored record's extracted_text, same as any
     other version diff. New side has no record yet, so its text is pulled
     out of the file itself in the browser — the same path the preview popup
     uses for a refused upload. When the browser can't read the new file (a
     scanned PDF, an old .doc, the PDF reader failing to load) the reason is
     kept and shown in its pane — it used to come back as '' and the new
     side simply showed nothing, with no word why. */
  const openComparison = async (dup: DuplicateFile) => {
    const file = dup.file;
    if (!file) return; // Held on the server (Upload History): nothing to read.
    setLoadingCompare(true);
    try {
      const [existingText, newRead] = await Promise.all([
        resumeService.get(dup.existingResume.id).then(d => d?.extracted_text || '').catch(() => ''),
        extractLocalResumeText(file).then(
          (text) => ({ text, failure: null }),
          (error: unknown) => ({ text: '', failure: describeResumeTextFailure(file, error) }),
        ),
      ]);
      setComparePair({
        older: { label: 'Existing Resume', name: dup.existingResume.file_name, text: existingText },
        newer: { label: 'New Resume (Uploading)', name: file.name, text: newRead.text },
        dup,
        newUnreadable: newRead.failure,
      });
    } finally {
      setLoadingCompare(false);
    }
  };

  const closePreview = () => {
    if (preview?.kind === 'new' && preview.url) {
      window.URL.revokeObjectURL(preview.url);
    }
    setPreview(null);
  };

  /* Held as a value rather than written inline: this component has two separate
     returns — the blocked exact-duplicate dialog and the version-resolution
     dialog — and both carry a View Resume button. The overlay used to live
     inside the second return only, so in the blocked dialog the button set its
     state and rendered nothing at all. Declared once here, rendered by both. */
  /* z-[80]: the preview is a SIBLING of this component's own overlay, which
     sits at z-[60] (higher than the z-50 most dialogs use). The preview's
     default z-50 therefore lost to it and the resume opened *behind* the
     Duplicate Resume Detected dialog. 80 clears z-[60] and also the z-[70]
     BulkVersionResolutionModal that shares the my-resumes page, while staying
     under the dashboard's blocking overlays (terms z-[95], suspension z-[100]). */
  const previewOverlay = preview ? (
    preview.kind === 'existing' ? (
      <ResumeTextPreviewModal
        resumeId={preview.resumeId}
        title={preview.title}
        subtitle={preview.subtitle}
        zIndexClassName="z-[80]"
        onClose={closePreview}
      />
    ) : (
      <ResumeTextPreviewModal
        title={preview.title}
        subtitle={preview.subtitle}
        localFile={preview.file}
        documentUrl={preview.url}
        zIndexClassName="z-[80]"
        onDownload={() => {
          const url = window.URL.createObjectURL(preview.file);
          const a = document.createElement('a');
          a.href = url;
          a.download = preview.file.name;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
        }}
        onClose={closePreview}
      />
    )
  ) : null;

  const compareOverlay = comparePair ? (
    <VersionCompareModal
      older={comparePair.older}
      newer={comparePair.newUnreadable ? {
        ...comparePair.newer,
        unavailable: (
          <div role="status" className="tf-panel p-5 max-sm:p-3 text-center">
            <FileWarning className="mx-auto mb-3 h-10 w-10 text-amber-500" aria-hidden="true" />
            <p className="tf-row-title">Couldn&apos;t read this file&apos;s text</p>
            <p className="tf-body-secondary mx-auto mt-1 max-w-sm">{comparePair.newUnreadable.message}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-sm:flex-col-reverse max-sm:items-stretch">
              {comparePair.newUnreadable.retry && (
                <button
                  type="button"
                  disabled={loadingCompare}
                  onClick={() => void openComparison(comparePair.dup)}
                  className="tf-btn tf-btn-secondary tf-btn-sm"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${loadingCompare ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
                  {loadingCompare ? 'Trying…' : 'Try again'}
                </button>
              )}
              {comparePair.dup.file && (
                <button
                  type="button"
                  onClick={() => { const f = comparePair.dup.file; if (f) handlePreviewNew(f, comparePair.dup.existingResume.candidate_name); }}
                  className="tf-btn tf-btn-primary tf-btn-sm"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview file
                </button>
              )}
            </div>
          </div>
        ),
      } : comparePair.newer}
      zIndexClassName="z-[80]"
      onClose={() => setComparePair(null)}
    />
  ) : null;

  /* The blocked-upload message stays until it is dismissed. It used to close
     itself after three seconds, which took the reason away mid-read — and this
     is the only place the rejected file and the record it matched are named. */

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return (bytes / Math.pow(k, i)).toFixed(1) + ' ' + sizes[i];
  };
  /* The new side, whether the file is in hand or held on the server. */
  const newFileName = (d: DuplicateFile) => d.file?.name ?? d.fileName ?? '-';
  const newFileSize = (d: DuplicateFile) => (d.file ? formatFileSize(d.file.size) : '-');
  const newUploadedAt = (d: DuplicateFile) => (d.uploadedAt ? formatIST(d.uploadedAt) : uploadAttemptedAt);
  const HELD_FILE_REASON = 'The uploaded file is held on the server until you choose an action, so it cannot be previewed here';

  /* A candidate already at the most versions allowed can't take another. */
  const atVersionLimit = (d: DuplicateFile) =>
    (d.existingResume.version_count || d.existingResume.version || 1) >= MAX_VERSIONS_PER_RESUME;

  /* Each version-changed file as a panel item, keyed by its index in
     `duplicates` so Confirm can hand the parent the same fileIndex it always got. */
  const panelItems: ResumeUpdateItem[] = versionsWithChanges.map(({ file: d, originalIndex }) => {
    const existing = d.existingResume;
    const existingLocation = existing.folder_path || existing.folder_name || 'root';
    return {
      key: String(originalIndex),
      candidateName: existing.candidate_name,
      email: existing.email,
      versionLimitReached: atVersionLimit(d),
      overwriteBlocked: d.canOverwrite === false,
      existing: {
        fileName: existing.file_name,
        fileSize: existing.file_size ? formatFileSize(existing.file_size) : undefined,
        uploadDate: existing.upload_date ? formatISTDate(existing.upload_date) : undefined,
        uploadedBy: uploaderValue(existing.id),
        location: existingLocation,
        version: existing.version,
      },
      incoming: {
        fileName: newFileName(d),
        fileSize: newFileSize(d),
        uploadDate: newUploadedAt(d),
        uploadedBy: currentUserName,
        location: targetFolderPath || existingLocation,
      },
    };
  });
  const dupOf = (item: ResumeUpdateItem) => duplicates[Number(item.key)];

  /* Every file's action — each version-changed file's own (or the overall),
     plus 'discard' for the exact duplicates, which are always blocked. */
  const handlePanelConfirm = (picked: ResumeUpdateResolution[]) => {
    const resolutionArray = [
      ...exactDuplicates.map(({ originalIndex }) => ({ fileIndex: originalIndex, action: 'discard' as const })),
      ...picked.map((r) => ({ fileIndex: Number(r.key), action: r.action })),
    ];
    setIsSubmitting(true);
    onResolve(resolutionArray);
  };

  /* One labelled row inside a resume panel: label, colon, value on a single
     line, with the label at a fixed width so the colons and values line up
     down the card. Flex and stock widths rather than an arbitrary grid
     template — the arbitrary class wasn't generated, which left `grid` with no
     columns and stacked the three parts one per line. */
  const DetailRow = ({
    icon: Icon,
    label,
    value,
  }: {
    icon?: ComponentType<{ className?: string }>;
    label: string;
    value: ReactNode;
  }) => (
    <div className="flex items-start gap-2 py-2.5 text-sm">
      {Icon && <Icon className="w-4 h-4 text-gray-500 flex-shrink-0 mt-0.5" />}
      <span className="w-20 sm:w-28 flex-shrink-0 text-gray-500">{label}</span>
      <span className="flex-shrink-0 text-gray-400">:</span>
      <span className="min-w-0 flex-1 text-gray-900 break-words">{value || '-'}</span>
    </div>
  );

  if (hasOnlyExactDuplicates) {
    const closeAsDiscarded = () => {
      const autoResolutions = exactDuplicates.map(({ originalIndex }) => ({
        fileIndex: originalIndex,
        action: 'discard' as const,
      }));
      onResolve(autoResolutions);
    };

    return (
      <>
      <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-[60] p-4 sm:p-6 max-sm:items-end max-sm:p-0">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-slate-700 max-w-[95vw] sm:max-w-4xl w-full max-h-[calc(100dvh-2rem)] flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
          <div className="flex items-start justify-between gap-4 p-4 sm:p-6 flex-shrink-0">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
                <ShieldX className="w-6 h-6 sm:w-7 sm:h-7 text-red-600" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-slate-50 tracking-tight">
                  Duplicate Resume{exactDuplicates.length > 1 ? 's' : ''} Detected
                </h2>
                <p className="tf-body-secondary sm:text-base mt-1">
                  {exactDuplicates.length === 1
                    ? 'This resume matches an existing candidate in the system and cannot be uploaded.'
                    : 'These resumes match existing candidates in the system and cannot be uploaded.'}
                </p>
              </div>
            </div>
          </div>

          {/* The two records side by side: what is on file, and what was refused. */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-2 space-y-6">
            {exactDuplicates.map(({ file, originalIndex }) => {
              const existing = file.existingResume;
              /* Two different folders, and they were showing the same one. The
                 left card is where the resume already sits; the right card is
                 where this upload was aimed, which is only the same place by
                 coincidence. Falling back to the existing location keeps the
                 row populated for callers that upload with no folder choice. */
              const existingLocation = existing.folder_path || existing.folder_name || 'root';
              const uploadLocation = targetFolderPath || existingLocation;

              return (
                <div key={originalIndex} className="space-y-4">
                  <div className="tf-grid-split">
                    <div className="rounded-xl border border-gray-200 overflow-hidden flex flex-col">
                      <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200">
                        <h3 className="tf-section-title">Existing Resume</h3>
                      </div>
                      <div className="px-5 py-2 flex-1">
                        <DetailRow label="Candidate" value={existing.candidate_name} />
                        <DetailRow label="Email" value={existing.email} />
                        <DetailRow label="Location" value={existingLocation} />
                        <div className="border-t border-gray-100 my-1" />
                        <DetailRow label="Upload Date" value={existing.upload_date ? formatIST(existing.upload_date) : '-'} />
                        <DetailRow label="Upload By" value={uploaderValue(existing.id)} />
                        <div className="border-t border-gray-100 my-1" />
                        <DetailRow
                          label="File Name"
                          value={`${existing.file_name}${existing.file_size ? ` (${formatFileSize(existing.file_size)})` : ''}`}
                        />
                      </div>
                      <button
                        onClick={() => handlePreviewExisting(existing.id, existing.candidate_name, existing.file_name)}
                        className="flex items-center justify-center gap-2 px-5 py-3 bg-gray-50 hover:bg-gray-100 text-brand-blue font-medium text-sm transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        View Resume
                      </button>
                    </div>

                    <div className="rounded-xl border border-brand-blue/30 overflow-hidden flex flex-col">
                      <div className="px-5 py-3.5 bg-brand-blue/5 border-b border-brand-blue/20">
                        <h3 className="text-base font-semibold text-brand-blue">New Resume (Uploading)</h3>
                      </div>
                      <div className="px-5 py-2 flex-1">
                        {/* The refused file was never parsed on the server, so the
                            record it matched is what names the candidate. */}
                        <DetailRow label="Candidate" value={existing.candidate_name} />
                        <DetailRow label="Email" value={existing.email} />
                        <DetailRow label="Location" value={uploadLocation} />
                        <div className="border-t border-gray-100 my-1" />
                        <DetailRow label="Upload Date" value={newUploadedAt(file)} />
                        <DetailRow label="Upload By" value={currentUserName} />
                        <div className="border-t border-gray-100 my-1" />
                        <DetailRow label="File Name" value={file.file ? `${newFileName(file)} (${newFileSize(file)})` : newFileName(file)} />
                      </div>
                      <button
                        onClick={() => { const held = file.file; if (held) handlePreviewNew(held, existing.candidate_name); }}
                        aria-disabled={!file.file || undefined}
                        title={file.file ? undefined : HELD_FILE_REASON}
                        className={`flex items-center justify-center gap-2 px-5 py-3 bg-brand-blue/5 text-brand-blue font-medium text-sm transition-colors ${file.file ? 'hover:bg-brand-blue/10 cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                      >
                        <Eye className="w-4 h-4" />
                        View Resume
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* The same treatment as the Tip on the upload dialog — the brand's
                amber, so it reads as guidance rather than a second warning. The
                wording is kept to one line at this dialog's width; the old
                sentence spilled a few words onto a second row. */}
            <div className="flex items-start gap-2.5 rounded-xl bg-brand-orange/[0.08] border border-brand-orange/20 px-3 py-2.5">
              <Info className="w-4 h-4 text-brand-orange flex-shrink-0 mt-0.5" />
              <p className="tf-body">
                <span className="font-semibold">Note:</span> Exact duplicates are blocked automatically — existing records stay unchanged.
              </p>
            </div>
          </div>

          <div className="flex-shrink-0 flex justify-end gap-3 p-4 sm:p-6 sm:pt-4 border-t border-gray-100 dark:border-slate-700/60">
            <button
              onClick={closeAsDiscarded}
              className="tf-btn tf-btn-primary px-5 py-2.5 bg-brand-blue hover:bg-brand-blue-2 transition-colors whitespace-normal shadow-none gap-0"
            >
              Close
            </button>
          </div>
        </div>
      </div></ModalA11y>
      {compareOverlay}
      {previewOverlay}
      </>
    );
  }

  if (panelItems.length === 0) return null;

  return (
    <>
    <ModalA11y onClose={isSubmitting ? undefined : onClose}><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-[60] p-3 sm:p-6 max-sm:items-end max-sm:p-0 max-sm:[&>*:first-child]:!max-w-full max-sm:[&>*:first-child]:!max-h-[92dvh] max-sm:[&>*:first-child]:!rounded-b-none max-sm:[&>*:first-child]:!rounded-t-2xl max-sm:[&>*:first-child]:!mb-0">
      {/* The one "Resume Update Detected" look, shared with Upload History's
          bulk New version popup (BulkVersionResolutionModal). */}
      <ResumeUpdatePanel
        items={panelItems}
        selectedAction={selectedAction}
        onSelectAction={setSelectedAction}
        onCancel={onClose}
        onConfirm={handlePanelConfirm}
        submitting={isSubmitting}
        maxVersions={MAX_VERSIONS_PER_RESUME}
        onPreviewExisting={(item) => { const d = dupOf(item); if (d) handlePreviewExisting(d.existingResume.id, d.existingResume.candidate_name, d.existingResume.file_name); }}
        onPreviewNew={panelItems.every((item) => dupOf(item)?.file)
          ? (item) => { const d = dupOf(item); if (d?.file) handlePreviewNew(d.file, d.existingResume.candidate_name); }
          : undefined}
        onCompare={panelItems.every((item) => dupOf(item)?.file)
          ? (item) => { const d = dupOf(item); if (d) void openComparison(d); }
          : undefined}
        compareLoading={loadingCompare}
        unavailableReason={HELD_FILE_REASON}
      />
    </div></ModalA11y>

    {compareOverlay}

    {previewOverlay}
    </>
  );
}
