import { useState } from 'react';
import { X, FileText, Download, Calendar, History, Eye, Loader2, Briefcase, CheckCircle2, Lightbulb } from 'lucide-react';
import { resumeService } from '@/lib/services/resumeService';
import { showErrorToast } from '@/lib/utils/errorToast';
import { useAuth } from '@/components/providers/AuthProvider';
import { canDownloadSomeResumes, DOWNLOAD_BLOCKED_MESSAGE } from '@/lib/permissions/resumeDownload';
import { formatISTDate } from '@/lib/utils/dateUtils';
import VersionCompareModal, { type CompareVersion } from './VersionCompareModal';
import ResumeTextPreviewModal from './ResumeTextPreviewModal';
import { Skeleton } from '@/components/ui/skeleton';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

interface ResumeVersion {
  id: string;
  version: number;
  file_name?: string;
  file_size?: number;
  file_size_kb?: number;
  created_at: string;
  uploaded_by_name?: string;
  /** Full document text. Only the version-detail endpoint returns it, so the
   *  diff fetches it on demand when the list didn't carry it. */
  extracted_text?: string;
  skills?: string[];
  technical_skills?: string[];
  experience?: any[];
  education?: any[];
  certifications?: any[];
  current_title?: string;
  current_company?: string;
  location?: string;
  professional_summary?: string;
  /** Archived on its own or with the resume (GET /resumes/{id}/versions). */
  is_archived?: boolean;
  /** The row the lists show for this candidate. */
  is_latest_version?: boolean;
}

interface MatchedCandidate {
  id: string;
  name: string;
  resumeId?: string;
}

interface ResumeVersionsModalProps {
  candidate: MatchedCandidate;
  versions: ResumeVersion[];
  loading?: boolean;
  /** How many versions the resume has, known before they load: sizes the
   *  skeleton so the popup doesn't change height when they land. */
  expectedCount?: number;
  onClose: () => void;
  onSelectVersion?: (version: ResumeVersion) => void;
  selectionMode?: boolean;
  /** Scores a version against a job. Renders the briefcase action when given —
   *  the My Resumes list offers it, AI Talent Match does not. */
  onApplyToJob?: (version: ResumeVersion) => void;
  /** True when Apply to Job applies here but the viewer's permission is off —
   * the button stays visible but disabled with this reason instead of firing. */
  onApplyToJobDisabled?: boolean;
  onApplyToJobDisabledReason?: string;
  /** The version currently in use. With `onSelectVersion` and without
   *  `selectionMode`, each row gains a "Use this version" action and this one
   *  is marked as in use — so the list both reads and chooses. */
  selectedVersionId?: string;
  /** Opt-in: archived versions listed greyed out under the others, for
   *  reference only — preview only, no compare or "Use this version". */
  archivedVersions?: ResumeVersion[];
}

export default function ResumeVersionsModal({
  candidate,
  versions = [],
  loading = false,
  expectedCount,
  onClose,
  onSelectVersion,
  selectionMode = false,
  onApplyToJob,
  onApplyToJobDisabled,
  onApplyToJobDisabledReason,
  selectedVersionId,
  archivedVersions = [],
}: ResumeVersionsModalProps) {
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  /* "All versions" archives the resume by flagging only its latest row; the
     older versions ride along unflagged. So an archived latest row means
     every version is archived: tagged as such, and not applied to a job. */
  const wholeResumeArchived = versions.some((v) => v.is_latest_version && v.is_archived);
  const isArchivedVersion = (v: ResumeVersion) => !!v.is_archived || wholeResumeArchived;
  // Viewing isn't downloading (2026-11-10).
  const canDownload = canDownloadSomeResumes({ isTenantAdmin, hasPermissionCode });
  /* Choosing is offered whenever a handler exists and the whole dialog isn't
     already a picker. Falls back to the newest version, so "in use" is marked
     from the moment the list opens rather than only after a click. */
  const canChoose = !selectionMode && !!onSelectVersion;
  // An archived version is never the one in use — the newest active one is.
  const effectiveSelectedId = (selectedVersionId && versions.some((v) => v.id === selectedVersionId && !isArchivedVersion(v)))
    ? selectedVersionId
    : (versions.find((v) => !isArchivedVersion(v)) || versions[0])?.id;
  /* Compare state. Two versions, either ticked by hand or implied by "View
     Changes" (this one against the one before it). The diff runs on each
     version's extracted text, which the versions list doesn't carry — it is
     fetched per version when a comparison is actually asked for. */
  const [compareChecked, setCompareChecked] = useState<string[]>([]);
  const [comparePair, setComparePair] = useState<{ older: CompareVersion; newer: CompareVersion } | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);
  /** Version being read in the preview popup. */
  const [previewVersion, setPreviewVersion] = useState<ResumeVersion | null>(null);

  const formatFileSize = (version: ResumeVersion) => {
    // API returns file_size_kb (in KB)
    if (version.file_size_kb) {
      if (version.file_size_kb >= 1024) {
        return `${(version.file_size_kb / 1024).toFixed(1)} MB`;
      }
      return `${version.file_size_kb.toFixed(1)} KB`;
    }
    // Fallback for file_size in bytes
    if (version.file_size) {
      if (version.file_size < 1024) return `${version.file_size} B`;
      if (version.file_size < 1024 * 1024) return `${(version.file_size / 1024).toFixed(1)} KB`;
      return `${(version.file_size / (1024 * 1024)).toFixed(1)} MB`;
    }
    return 'N/A';
  };

  const handleDownload = async (version: ResumeVersion) => {
    if (!canDownload) return;
    try {
      const blob = candidate.resumeId
        ? await resumeService.downloadVersion(candidate.resumeId, version.id)
        : await resumeService.download(version.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = version.file_name || `${candidate.name}_v${version.version}.pdf`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download (Firefox/Safari)
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download failed:', error);
      showErrorToast(error, "Couldn't download the resume", { retry: () => handleDownload(version) });
    }
  };

  /* Opens in place rather than in a new tab: this dialog is usually stacked on
     top of a flow (apply-to-job, scoring) whose state would be stranded. */
  const handlePreview = (version: ResumeVersion) => {
    setPreviewVersion(version);
  };

  const toggleCompareCheck = (versionId: string) => {
    setCompareChecked((prev) => {
      if (prev.includes(versionId)) return prev.filter((id) => id !== versionId);
      // A third tick replaces the older of the two already held.
      return prev.length >= 2 ? [prev[1], versionId] : [...prev, versionId];
    });
  };

  /** Extracted text lives on the version-detail endpoint, not the list one. */
  const textFor = async (version: ResumeVersion): Promise<string> => {
    if (version.extracted_text) return version.extracted_text;
    // Only reached from a user-initiated Compare click, so this counts as
    // the user viewing that version's content. A failure is left to
    // openComparison, which shows the error toast with a Retry.
    const detail = await resumeService.get(version.id, true);
    return detail?.extracted_text || '';
  };

  const openComparison = async (a: ResumeVersion, b: ResumeVersion) => {
    // Lower version number is the older side, whichever order they were picked.
    const [older, newer] = (a.version || 0) <= (b.version || 0) ? [a, b] : [b, a];
    setLoadingCompare(true);
    try {
      const [olderText, newerText] = await Promise.all([textFor(older), textFor(newer)]);
      setComparePair({
        older: { version: older.version, name: older.file_name, text: olderText },
        newer: { version: newer.version, name: newer.file_name, text: newerText },
      });
    } catch (error) {
      showErrorToast(error, "Couldn't load those versions to compare", { retry: () => openComparison(a, b) });
    } finally {
      setLoadingCompare(false);
    }
  };

  const compareSelected = () => {
    if (compareChecked.length !== 2) return;
    const a = versions.find((v) => v.id === compareChecked[0]);
    const b = versions.find((v) => v.id === compareChecked[1]);
    if (a && b) openComparison(a, b);
  };

  /* While loading, the count the opening row already shows. */
  const versionCount = loading ? Math.max(1, expectedCount ?? 1) : versions.length;
  /* What the title and footer say: every row listed, archived ones included. */
  const listedCount = versionCount + (loading ? 0 : archivedVersions.length);

  /* Says what the highlighted row means before anyone has to work it out from
     the "In use" pill. */
  const chooseTip = canChoose && (
    <div className="flex items-start gap-2 rounded-lg bg-brand-orange/[0.08] border border-brand-orange/20 px-3 py-2">
      <Lightbulb className="w-4 h-4 text-brand-orange flex-shrink-0 mt-0.5" />
      <p className="tf-body">
        <span className="font-semibold">Tip:</span> The latest version is selected by default. Choose
        another version if needed.
      </p>
    </div>
  );

  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6 max-sm:items-end max-sm:p-0" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] max-w-[95vw] sm:max-w-4xl w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none" onClick={(e) => e.stopPropagation()}>
        <div className="flex-shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 dark:border-slate-700/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex-shrink-0">
              <History className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="tf-section-title sm:text-lg tracking-tight">
                  {selectionMode ? 'Select Resume Version' : 'Version History'}
                </h2>
                {!selectionMode && versionCount > 0 && (
                  <span className="tf-badge bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15">
                    {listedCount} version{listedCount !== 1 ? 's' : ''}{!loading && archivedVersions.length > 0 ? ` (${archivedVersions.length} archived)` : ''}
                  </span>
                )}
              </div>
              <p className="tf-body-secondary truncate">{candidate.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Reads as an instruction until two are ticked, then as the action. */}
            {!selectionMode && versionCount > 1 && (
              <button
                onClick={compareSelected}
                disabled={compareChecked.length !== 2 || loadingCompare}
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  compareChecked.length === 2 && !loadingCompare
                    ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25 ring-1 ring-white/10 hover:bg-brand-blue-2'
                    : 'bg-slate-100 text-gray-400 cursor-not-allowed'
                }`}
              >
                {loadingCompare && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {compareChecked.length === 2 ? 'Compare selected' : 'Select 2 versions to compare'}
              </button>
            )}
            <IconButton bare label="Close"
              onClick={onClose}
              className="p-1.5 text-gray-500 dark:text-slate-500 hover:text-brand-blue hover:bg-brand-blue/5 rounded-md transition-colors"
            >
              <X className="w-5 h-5" />
            </IconButton>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            /* One row per version the resume has, each built like the loaded
               row, so the popup opens at the size it keeps. */
            <div aria-busy="true" aria-label="Loading versions" className="space-y-3">
              {chooseTip}
              {Array.from({ length: versionCount }).map((_, i) => (
                <div key={i} className="border rounded-lg p-4 bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0 w-full sm:w-auto">
                      {!selectionMode && versionCount > 1 && <Skeleton className="h-4 w-4 shrink-0 rounded" />}
                      <Skeleton className="w-10 h-10 shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <div className="h-6 flex items-center"><Skeleton className="h-4 w-24" /></div>
                        <div className="h-5 flex items-center"><Skeleton className="h-3.5 w-44" /></div>
                        <div className="mt-1 h-5 flex items-center"><Skeleton className="h-3 w-36" /></div>
                      </div>
                    </div>
                    {selectionMode ? (
                      <Skeleton className="h-9 w-full sm:w-20 rounded-lg" />
                    ) : (
                      <div className="flex items-center justify-end gap-2 flex-shrink-0 border-t border-gray-100 dark:border-slate-800 pt-3 sm:border-0 sm:pt-0">
                        <Skeleton className="h-7 w-24 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : versions.length > 0 ? (
            <div className="space-y-3">
              {chooseTip}
              {versions.map((version, index) => (
                <div key={version.id} {...clickableProps}
                  onClick={() => selectionMode && onSelectVersion?.(version)}
                  /* The row in use is the one that stands out — not simply the
                     newest, since a recruiter may have chosen an older one. */
                  className={`border rounded-lg p-4 transition-all ${
                    selectionMode
                      ? 'bg-white dark:bg-slate-900 cursor-pointer hover:border-gray-400 hover:shadow-md border-gray-200 dark:border-slate-700'
                      : canChoose && version.id === effectiveSelectedId
                        ? 'bg-brand-blue/[0.06] border-brand-blue/40 ring-1 ring-brand-blue/15'
                        : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700'
                  }`}
                >
                  {/* Phones stack the details over the actions — side by side,
                      the buttons squeezed the name and date into a sliver. */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0 w-full sm:w-auto">
                      {!selectionMode && versions.length > 1 && (
                        <input
                          type="checkbox"
                          checked={compareChecked.includes(version.id)}
                          onChange={() => toggleCompareCheck(version.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="tf-checkbox focus:ring-brand-blue/40"
                          aria-label={`Select version ${version.version} to compare`}
                        />
                      )}
                      <div className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center ${
                        index === 0
                          ? 'bg-brand-blue/10 ring-1 ring-brand-blue/15'
                          : 'bg-gray-100 dark:bg-slate-800 ring-1 ring-gray-200/60'
                      }`}>
                        <FileText className={`w-5 h-5 ${index === 0 ? 'text-brand-blue' : 'text-gray-500 dark:text-slate-400'}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-brand-blue">
                            Version {version.version}
                          </span>
                          {index === 0 && (
                            <span className="px-2 py-0.5 bg-brand-blue text-white rounded text-xs font-medium">
                              Latest
                            </span>
                          )}
                          {isArchivedVersion(version) && (
                            <span className="px-2 py-0.5 bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/30 rounded text-xs font-medium dark:text-orange-300">
                              Archived
                            </span>
                          )}
                        </div>
                        {version.file_name && (
                          <p className="tf-body-secondary truncate">{version.file_name}</p>
                        )}
                        <div className="flex items-center gap-x-3 gap-y-1 tf-body-secondary mt-1 flex-wrap">
                          <span className="flex items-center gap-1 whitespace-nowrap">
                            <Calendar className="w-3.5 h-3.5" />
                            {formatISTDate(version.created_at)}
                          </span>
                          <span>{formatFileSize(version)}</span>
                          {version.uploaded_by_name && (
                            <span>by {version.uploaded_by_name}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {selectionMode ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectVersion?.(version);
                        }}
                        className="tf-btn tf-btn-primary w-full sm:w-auto px-4 py-2 bg-brand-blue hover:bg-brand-blue-2 shadow-md shadow-brand-blue/25 ring-1 ring-white/10 transition-colors text-sm whitespace-normal gap-0"
                      >
                        Select
                      </button>
                    ) : (
                      <div className="flex items-center justify-end gap-2 flex-shrink-0 flex-wrap border-t border-gray-100 dark:border-slate-800 pt-3 sm:border-0 sm:pt-0">
                        {/* Straight to the diff against the version before it —
                            the common case, without ticking anything. The first
                            version has nothing behind it to compare against.
                            Hidden while choosing: that list is about which
                            version goes forward, and per-row diffing and
                            downloading crowd the decision. Two ticks and the
                            header's Compare still cover comparison there. */}
                        {canChoose ? null : index < versions.length - 1 ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openComparison(versions[index + 1], version);
                            }}
                            disabled={loadingCompare}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-slate-200 hover:border-brand-blue/40 hover:bg-brand-blue/5 hover:text-brand-blue transition-colors disabled:opacity-50"
                            title="Compare with the previous version"
                          >
                            {loadingCompare ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <History className="w-3.5 h-3.5" />}
                            View Changes
                          </button>
                        ) : (
                          <span className="hidden sm:inline tf-hint italic">First version</span>
                        )}
                        <IconButton bare label="Preview"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePreview(version);
                          }}
                          className="p-2 text-gray-600 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </IconButton>
                        {/* Read it, then act on it — the eye leads. Not for an
                            archived version: unarchive it first. */}
                        {onApplyToJob && !isArchivedVersion(version) && (
                          <IconButton bare label="Apply to Job" tooltip={onApplyToJobDisabled ? (onApplyToJobDisabledReason || 'You do not have permission to score resumes') : 'Apply to Job'}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onApplyToJobDisabled) return;
                              onApplyToJob(version);
                            }}
                            aria-disabled={!!onApplyToJobDisabled}
                            className={`p-2 rounded-lg transition-colors ${
                              onApplyToJobDisabled
                                ? 'text-gray-400 dark:text-slate-600 cursor-not-allowed opacity-60'
                                : 'text-gray-600 dark:text-slate-400 hover:bg-brand-blue/10 hover:text-brand-blue'
                            }`}
                          >
                            <Briefcase className="w-4 h-4" />
                          </IconButton>
                        )}
                        {/* Which version goes forward. The one in use says so;
                            the others offer to take its place. */}
                        {canChoose && !isArchivedVersion(version) && (
                          version.id === effectiveSelectedId ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              In use
                            </span>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectVersion?.(version);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-blue/40 px-3 py-1.5 text-xs font-medium text-brand-blue transition-colors hover:bg-brand-blue/10"
                              title={`Use version ${version.version} instead`}
                            >
                              Use this version
                            </button>
                          )
                        )}
                        {/* Also hidden while choosing — the preview popup
                            carries its own Download for anyone who wants the
                            file. */}
                        {!canChoose && (
                          <IconButton bare label="Download" tooltip={canDownload ? 'Download' : DOWNLOAD_BLOCKED_MESSAGE}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownload(version);
                            }}
                            aria-disabled={!canDownload}
                            className={`p-2 text-gray-600 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors ${!canDownload ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            <Download className="w-4 h-4" />
                          </IconButton>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {archivedVersions.map((version) => (
                <div
                  key={`archived-${version.id}`}
                  title="This version is archived — unarchive it first to use it"
                  className="border rounded-lg p-4 bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 flex items-center justify-between gap-3 cursor-not-allowed"
                >
                  <div aria-disabled="true" className="flex items-start sm:items-center gap-3 min-w-0 opacity-60">
                    <input
                      type="checkbox"
                      checked={false}
                      disabled
                      readOnly
                      className="tf-checkbox cursor-not-allowed"
                      aria-label={`Version ${version.version} (archived)`}
                    />
                    <div className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center bg-gray-100 dark:bg-slate-800 ring-1 ring-gray-200/60">
                      <FileText className="w-5 h-5 text-gray-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-500 dark:text-slate-400">Version {version.version}</span>
                        <span className="px-2 py-0.5 bg-gray-200 text-gray-600 rounded text-xs font-medium">Archived</span>
                      </div>
                      {version.file_name && (
                        <p className="tf-body-secondary truncate">{version.file_name}</p>
                      )}
                      <div className="flex items-center gap-x-3 gap-y-1 tf-body-secondary mt-1 flex-wrap">
                        <span className="flex items-center gap-1 whitespace-nowrap">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatISTDate(version.created_at)}
                        </span>
                        <span>{formatFileSize(version)}</span>
                        {version.uploaded_by_name && (
                          <span>by {version.uploaded_by_name}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  {/* Reading an archived version is fine; using it isn't. */}
                  <IconButton bare label="Preview"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePreview(version);
                    }}
                    className="flex-shrink-0 p-2 text-gray-600 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-16 h-16 bg-gray-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                <FileText className="w-8 h-8 text-gray-500 dark:text-slate-500" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-slate-50 mb-2">No Versions Found</h3>
              <p className="tf-body-muted text-center">
                No version history available for this resume.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 dark:border-slate-700 px-4 sm:px-6 py-3 sm:py-4 bg-gray-50 dark:bg-slate-800/50">
          <div className="flex justify-between items-center gap-3">
            <p className="tf-body-secondary">
              {!selectionMode && versions.length > 1 && compareChecked.length > 0
                ? `${compareChecked.length} of 2 selected to compare`
                : `${listedCount} version${listedCount !== 1 ? 's' : ''}`}
            </p>
            <div className="flex items-center gap-2">
              {/* The header's compare button is desktop-only, so the footer
                  carries it where the header runs out of room. */}
              {!selectionMode && versionCount > 1 && (
                <button
                  onClick={compareSelected}
                  disabled={compareChecked.length !== 2 || loadingCompare}
                  className="tf-btn tf-btn-primary sm:hidden gap-1.5 px-4 py-2 text-sm bg-brand-blue disabled:bg-slate-200 disabled:text-gray-400 whitespace-normal shadow-none justify-start hover:bg-brand-blue"
                >
                  {loadingCompare && <Loader2 className="w-4 h-4 animate-spin" />}
                  Compare
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {previewVersion && (
        <div onClick={(e) => e.stopPropagation()}>
          <ResumeTextPreviewModal
            resumeId={previewVersion.id}
            title={`Version ${previewVersion.version}`}
            subtitle={previewVersion.file_name}
            onClose={() => setPreviewVersion(null)}
          />
        </div>
      )}

      {/* The diff itself — same popup the resume detail page opens. */}
      {comparePair && (
        <div onClick={(e) => e.stopPropagation()}>
          <VersionCompareModal
            older={comparePair.older}
            newer={comparePair.newer}
            onClose={() => {
              setComparePair(null);
              setCompareChecked([]);
            }}
          />
        </div>
      )}
    </div></ModalA11y>
  );
}
