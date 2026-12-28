'use client';

import { formatExperienceRange } from '@/lib/utils/jobExperience';
import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Clock, Loader2, Search, Download, FileArchive, Users, Info } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { useAuth } from '@/lib/hooks/useAuth';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import ResumeTable, { ResumeTableSkeleton } from '@/components/ResumeTable';
import ResumeQuickStats, { type QuickStatsFilters } from '@/components/resumes/ResumeQuickStats';
import ListPagination from '@/components/ListPagination';
import StatsCards from '@/components/StatsCards';
import SearchFilterBarCompact from '@/components/SearchFilterBarCompact';
import ResumeSelectAllMenu, { ResumeBulkActions } from '@/components/resumes/ResumeSelectAllMenu';
import BulkActionsBar from '@/components/BulkActionsBar';
import UploadHistoryPanel from '@/components/UploadHistoryPanel';
import UploadModal from '@/components/UploadModal';
import { FOLDER_NAME_MAX_LENGTH } from '@/components/FolderTree';
import ResumeDetailView from '@/components/ResumeDetailView';
import ResumeTextPreviewModal from '@/components/ResumeTextPreviewModal';
import ApplyToJobModal from '@/components/ApplyToJobModal';
import { useScoringUnitsReturn, type ScoringUnitsRestore } from '@/lib/utils/scoringUnitsHandoff';
import VersionHistoryModal from '@/components/VersionHistoryModal';
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import type { InviteCandidate } from '@/components/talent-match-invite/inviteVersions';
import { useListSearch } from '@/lib/hooks/useListSearch';
import { formatCandidateExperience } from '@/lib/utils/resumeExperience';
import { Resume, Folder, Job } from '@/lib/types/types';
import { resumeService, folderService, ResumeSearchParams } from '@/lib/services/resumeService';
import { Resume as ApiResume, Folder as ApiFolder } from '@/lib/services/resumeService';
import { jdService } from '@/lib/services/jdService';
import { scoringService } from '@/lib/services/scoringService';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { handleQuotaError } from '@/lib/utils/quotaErrorHandler';
import DeleteResumeDialog, { type DeleteResumeVersionTarget, deleteResumeVersions, versionsLabel } from '@/components/resumes/DeleteResumeDialog';
import FeatureGate from '@/components/shared/FeatureGate';
import { Skeleton } from '@/components/ui/skeleton';
import { usePlanFeatures, usePlanLock } from '@/lib/hooks/usePlanFeature';
import { PLAN_LOCKED_MESSAGE } from '@/lib/types/planFeatures';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { RESUME_VIEW_SOURCE_PARAM, resumeDatabaseTabHref } from '@/lib/constants/resumePools';
import { rememberScoringOrigin } from '@/lib/utils/resumeActivityTrail';
import { useInPageScoringProgress } from '@/components/resumes/useInPageScoringProgress';
import ScoringStartSummary, { type ScoringStartRequest } from '@/components/resumes/ScoringStartSummary';
import { fetchAllRows } from '@/lib/utils/fetchAllRows';
import { getResumeFilterChips } from '@/components/SearchFilterBarCompact';
import { type ResumeVersionFilter, keepByVersion, versionFilterChips, ResumeVersionFilterSelect } from '@/components/resumes/resumeVersionFilter';
import { usePagedList } from '@/lib/hooks/usePagedList';
import { useResumeSelection } from '@/components/resumes/ResumeSelectionContext';
import { canDownloadResume, DOWNLOAD_BLOCKED_MESSAGE } from '@/lib/permissions/resumeDownload';
import { NoMatchingResumesState, NoResumesYetState } from '@/components/resumes/ResumeEmptyStates';
import { RESUME_DELETE_OWNER_ONLY_REASON, canDeleteResumes } from '@/lib/permissions/resumeDelete';
import { ModalA11y } from '@/components/ui/modal-a11y';
import KeepHeight from '@/components/ui/keep-height';

interface SearchFilters {
  skills?: string[];
  experienceRange?: { min?: number; max?: number };
  education?: string;
  location?: string;
  currentCompany?: string;
  previousCompany?: string;
  noticePeriod?: string;
  uploadDateRange?: { start?: string; end?: string };
  uploadedBy?: string;
  cid?: string;
  fileType?: string;
  fileCountRange?: { min?: number; max?: number };
  /** Set from the stats strip: 'scored' | 'not_scored'. */
  scored?: string | null;
}

/** GET /resumes params for one page of the Shared Database. */
type InternalDbQuery = ResumeSearchParams & { page: number; page_size: number; [k: string]: unknown };

/** UI sort keys -> server sort_by (GET /resumes). */
const INTERNAL_DB_SORT: Record<string, string> = {
  latest: 'date-desc',
  lastUpdated: 'updated-desc',
  'name-asc': 'name-asc',
  'name-desc': 'name-desc',
  'experience-high': 'experience-desc',
  'experience-low': 'experience-asc',
};

function buildInternalDbQuery(
  filters: SearchFilters,
  searchText: string,
  sortBy: string,
  page: number,
  pageSize: number,
): InternalDbQuery {
  const q: InternalDbQuery = {
    source: 'internal-db',
    page,
    page_size: pageSize,
    sort_by: INTERNAL_DB_SORT[sortBy] || 'date-desc',
  };
  const text = searchText.trim();
  if (text) {
    q.search = text;
    // The old client-side search matched a resume containing ANY keyword.
    q.search_mode = 'any';
  }
  if (filters.skills && filters.skills.length > 0) q.skills = filters.skills.join(',');
  if (filters.experienceRange?.min !== undefined) q.experience_min = filters.experienceRange.min;
  if (filters.experienceRange?.max !== undefined) q.experience_max = filters.experienceRange.max;
  if (filters.location) q.location = filters.location;
  if (filters.education) q.education = filters.education;
  if (filters.currentCompany) q.current_company = filters.currentCompany;
  if (filters.previousCompany) q.previous_company = filters.previousCompany;
  if (filters.noticePeriod) q.notice_period = filters.noticePeriod;
  if (filters.uploadedBy) q.uploaded_by_name = filters.uploadedBy;
  if (filters.uploadDateRange?.start) q.upload_date_from = filters.uploadDateRange.start;
  if (filters.uploadDateRange?.end) q.upload_date_to = filters.uploadDateRange.end;
  if (filters.cid) q.cid = filters.cid;
  if (filters.fileType) q.file_type = filters.fileType;
  if (filters.fileCountRange?.min !== undefined) q.file_count_min = filters.fileCountRange.min;
  if (filters.fileCountRange?.max !== undefined) q.file_count_max = filters.fileCountRange.max;
  if (filters.scored) q.scored = filters.scored === 'scored';
  return q;
}

/** Last whole-pool "including versions" figure seen (see fetchPage). */
let lastTotalIncludingVersions: number | undefined;

/** API resume -> table row for the Shared Database. */
function toListRow(r: ApiResume): Resume {
  return {
    id: r.id,
    name: r.candidate_name || r.file_name?.replace(/\.[^/.]+$/, '') || 'Unknown',
    email: r.email || 'No email',
    phone: r.phone || 'No phone',
    title: r.current_title || 'N/A',
    experience: formatCandidateExperience(r.experience_months, r.experience_years) || 'N/A',
    education: r.education?.[0]?.degree || 'N/A',
    location: r.location || 'N/A',
    skills: r.skills || [],
    source: (r.source === 'ai_match' ? 'Talent72' : 'Manual') as 'Manual' | 'Talent72',
    folderId: r.folder_id || '',
    uploadDate: r.created_at,
    attachments: r.version_count || 1, // Show version count as file count
    uploadedBy: r.uploaded_by_name || 'System',
    versionCount: r.version_count || 1,
    version: r.version || 1,
    is_archived: r.is_archived || false,
    isArchived: r.is_archived || false,
    is_tenant_user_email: r.is_tenant_user_email || false,
    isTenantUserEmail: r.is_tenant_user_email || false,
    candidate_cid: r.candidate_cid ?? null,
    currentCompany: r.current_company,
    previousCompany: r.previous_company,
    noticePeriod: r.notice_period,
    lastUpdated: r.updated_at,
    professionalSummary: r.professional_summary,
    technicalSkills: r.technical_skills,
    softSkills: r.soft_skills,
    educationDetails: (r.education as any[])?.map((edu: any) => ({
      degree: edu.degree || '',
      school: edu.school || edu.institution || '',
      location: edu.location || '',
      year: edu.year || edu.graduation_year || '',
      gpa: edu.gpa || '',
      honors: edu.honors || '',
    })),
    experienceDetails: (r.experience as any[])?.map((exp: any) => ({
      title: exp.title || exp.position || '',
      company: exp.company || '',
      location: exp.location || '',
      startDate: exp.start_date || '',
      endDate: exp.end_date || 'Present',
      duration: exp.duration || '',
      description: exp.description || '',
      achievements: exp.achievements || exp.responsibilities || [],
    })),
    certifications: r.certifications?.map((cert: any) => ({
      name: cert.name || cert.title || '',
      issuer: cert.issuer || cert.organization || '',
      date: cert.date || cert.issued_date || '',
      credentialId: cert.credential_id || cert.credentialId || '',
    })),
    languages: r.languages?.map((lang: any) => ({
      name: typeof lang === 'string' ? lang : (lang.name || lang.language || ''),
      proficiency: typeof lang === 'string' ? 'Fluent' : (lang.proficiency || lang.level || 'Fluent'),
    })),
  };
}

/**
 * The "Shared Database" tab of the Resume Database page — every resume in the
 * tenant, flat (no folders). Rendered by the tabbed shell at
 * app/(dashboard)/recruitment/resume-database/page.tsx, which owns the
 * breadcrumb and the tab strip and passes them down as `header`.
 */
export default function InternalDatabaseView({ header }: { header?: (titleRow: ReactNode) => ReactNode }) {
  // The page places this view's title row between the breadcrumb and the tabs.
  const withHeader = (titleRow: ReactNode) => (header ? header(titleRow) : titleRow);
  const router = useRouter();
  const { user, isTenantAdmin, hasPermission, hasPermissionCode } = useAuth();
  // Viewing isn't downloading (2026-11-10): needs Shared Database access.
  const canDownloadShared = canDownloadResume({ isTenantAdmin, hasPermissionCode, own: false });
  const { hasPlanFeature } = usePlanFeatures();
  // Plan-gated actions stay visible but disabled (hover: PLAN_LOCKED_MESSAGE),
  // never hidden — see usePlanLock.
  const { isPlanLocked } = usePlanLock();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [isDownloadingSelection, setIsDownloadingSelection] = useState(false);
  // ZIP download confirmation modal — shown when more than one resume is selected.
  const [isZipDownloadModalOpen, setIsZipDownloadModalOpen] = useState(false);
  // Search + filters in the shared hook. `appliedQuery` is the settled value
  // (debounced ~300 ms) — it is what the API request and the row highlighting
  // are built from.
  // A filter change (apply, chip remove, Clear) goes back to page 1, as in My Resumes.
  const search = useListSearch<Record<string, unknown>>({ initialFilters: {}, onChange: () => setCurrentPage(1) });
  const searchQuery = search.query;
  const appliedSearchQuery = search.appliedQuery;
  const filters = search.filters as SearchFilters;
  const [sortBy, setSortBy] = useState('latest');
  const [versionFilter, setVersionFilter] = useState<ResumeVersionFilter>('all');
  // Cache the full version-filtered fetch so paging within the same
  // search/filters/sort doesn't re-scan the whole database on every page change.
  const versionsAllCacheRef = useRef<{ key: string; at: number; all: Awaited<ReturnType<typeof resumeService.list>> } | null>(null);
  /* Header badge: the whole Shared Database, never the filtered view. */
  const [libraryTotal, setLibraryTotal] = useState<number | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  /* Server-paged: one GET /resumes page (10 rows) for the current search,
     filters, sort and page. Search/sort/filter all run on the server (it
     searches the same fields the old client-side search did, with the same
     "any keyword" rule via search_mode=any). This used to page through the
     WHOLE database (fetchAllRows) and slice it in the browser. */
  const listQuery = useMemo(
    () => ({
      ...buildInternalDbQuery(filters, appliedSearchQuery, sortBy, currentPage, pageSize),
      /* Client-side keys (stripped before the request): the Versions choice,
         and whether nothing narrows the list (its total = the library's). */
      version_filter: versionFilter,
      unfiltered: !appliedSearchQuery && versionFilter === 'all'
        && Object.values(filters).every((v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)),
    }),
    [filters, appliedSearchQuery, sortBy, currentPage, pageSize, versionFilter],
  );
  const [totalIncludingVersions, setTotalIncludingVersions] = useState<number | undefined>(
    lastTotalIncludingVersions,
  );
  const paged = usePagedList<ApiResume, null, InternalDbQuery>({
    name: 'resumes:internal-db',
    errorToast: "Couldn't load the resume database",
    query: listQuery,
    fetchPage: async (q) => {
      const { version_filter, unfiltered, ...apiQuery } = q as InternalDbQuery & { version_filter: ResumeVersionFilter; unfiltered: boolean };
      // A whole-pool figure (the server ignores search/filters for it), so one
      // value is enough; kept at module level so a remount served from the
      // list cache still has it.
      const noteVersions = (n: unknown) => {
        if (typeof n === 'number') {
          lastTotalIncludingVersions = n;
          setTotalIncludingVersions(n);
        }
      };
      if (version_filter === 'all') {
        const res = await resumeService.list(apiQuery);
        noteVersions(res.total_including_versions);
        if (unfiltered) setLibraryTotal(res.total);
        return { items: res.items, total: res.total };
      }
      /* Versions filter: every matching row, kept on `version_count`, then
         this page sliced out — the total is the filtered set's. */
      const { page, page_size, ...rest } = apiQuery;
      const cacheKey = JSON.stringify(rest);
      const cached = versionsAllCacheRef.current;
      // 30s expiry so an upload/delete/refresh shows fresh rows soon after.
      if (!cached || cached.key !== cacheKey || Date.now() - cached.at > 30_000) {
        versionsAllCacheRef.current = {
          key: cacheKey,
          at: Date.now(),
          all: await fetchAllRows((ps, pg) => resumeService.list({ ...rest, page: pg, page_size: ps })),
        };
      }
      const all = versionsAllCacheRef.current.all as Awaited<ReturnType<typeof resumeService.list>>;
      noteVersions(all.total_including_versions);
      const kept = keepByVersion(all.items || [], version_filter);
      const start = (page - 1) * page_size;
      return { items: kept.slice(start, start + page_size), total: kept.length };
    },
  });
  const resumes: Resume[] = useMemo(() => paged.items.map(toListRow), [paged.items]);
  const totalResumes = paged.total;
  const headerTotal = libraryTotal ?? totalResumes;
  const loading = paged.loading || paged.refreshing;
  const refreshList = paged.refresh;

  /* Selection is shared with the My Resumes tab (see ResumeSelectionContext)
     and survives paging, so bulk actions read the ticked rows from the shared
     row cache, not from the 10 on screen. */
  const { selectedResumes, setSelectedResumes, rowById, selectedRows, rememberRows } = useResumeSelection(resumes);
  // Clear the ticked resumes when the search, filters or Versions filter change,
  // so a bulk action never hits rows hidden by the new search (the selection
  // still survives paging, folders and switching tabs).
  const selectionScopeKey = JSON.stringify([appliedSearchQuery, filters, versionFilter]);
  const selectionScopeRef = useRef(selectionScopeKey);
  useEffect(() => {
    if (selectionScopeRef.current === selectionScopeKey) return;
    selectionScopeRef.current = selectionScopeKey;
    setSelectedResumes([]);
  }, [selectionScopeKey, setSelectedResumes]);
  /* "Select all resumes" — every page of the current list (same search,
     filters, sort and versions). The rows go into the shared row cache so
     the bulk actions can read them; team-member email resumes stay out. */
  const [selectingAllResumes, setSelectingAllResumes] = useState(false);
  const [allMatchingIds, setAllMatchingIds] = useState<string[]>([]);
  const selectAllMatchingResumes = async () => {
    if (selectingAllResumes) return;
    setSelectingAllResumes(true);
    const toastId = toast.loading('Selecting all resumes…');
    try {
      const { version_filter, unfiltered: _unfiltered, page: _page, page_size: _pageSize, ...rest } =
        listQuery as InternalDbQuery & { version_filter: ResumeVersionFilter; unfiltered: boolean };
      void _unfiltered; void _page; void _pageSize;
      const all = await fetchAllRows((ps, pg) => resumeService.list({ ...rest, page: pg, page_size: ps }));
      const rows = keepByVersion(all.items || [], version_filter)
        .map(toListRow)
        .filter(r => !isTenantUserEmailResume(r));
      rememberRows(rows);
      const ids = rows.map(r => r.id);
      setAllMatchingIds(ids);
      setSelectedResumes(prev => Array.from(new Set([...prev, ...ids])));
      toast.success(`${ids.length} resume${ids.length === 1 ? '' : 's'} selected`, { id: toastId });
    } catch (error) {
      toast.dismiss(toastId);
      showErrorToast(error, "Couldn't select all resumes", { retry: selectAllMatchingResumes });
    } finally {
      setSelectingAllResumes(false);
    }
  };

  const initialLoadDone = useRef(false);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [showUploadHistory, setShowUploadHistory] = useState(false);
  const [uploadHistory, setUploadHistory] = useState<any[]>([]);
  const [viewingResume, setViewingResume] = useState<Resume | null>(null);
  const [quickViewResume, setQuickViewResume] = useState<Resume | null>(null);

  const [showApplyToJobModal, setShowApplyToJobModal] = useState(false);
  const [resumesForApply, setResumesForApply] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);


  // Invite Assessment / Invite AI Interview both open the one shared invite
  // popup (VersionInviteDialog); it asks for the assessment / interview itself.
  const { open: openInvite } = useInviteDialog();
  // Score Resume's progress popup, on this page (Minimize keeps the recruiter here).
  const { startScoringProgress, scoringProgressModal } = useInPageScoringProgress('Internal DB');
  /* The picked job, shown back as a summary (scored / skipped / units) before scoring starts. */
  const [scoringRequest, setScoringRequest] = useState<ScoringStartRequest | null>(null);

  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [selectedResumeForVersion, setSelectedResumeForVersion] = useState<Resume | null>(null);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  // Restore/persist the list's view state + scroll position so returning from a
  // resume detail page (route push to /recruitment/resume-view/:id) lands the
  // user exactly where they left off instead of on a reset list at the top.
  const rootRef = useScrollRestoration<HTMLElement>('resume-database', !paged.loading);
  useListStatePersistence(
    'resume-database',
    { searchQuery, appliedSearchQuery, filters, sortBy, currentPage, versionFilter },
    (s) => {
      if (typeof s.searchQuery === 'string') search.setQuery(s.searchQuery);
      if (s.filters && typeof s.filters === 'object') {
        search.setFilters(s.filters as Record<string, unknown>);
      }
      if (typeof s.sortBy === 'string') setSortBy(s.sortBy);
      if (s.versionFilter === 'all' || s.versionFilter === 'with-versions' || s.versionFilter === 'single') setVersionFilter(s.versionFilter);
      if (typeof s.currentPage === 'number') setCurrentPage(s.currentPage);
    },
  );

  /* Folders only feed the upload modal's folder picker — read them when it
     opens rather than on every landing / filter change. */
  useEffect(() => {
    if (!isUploadModalOpen) return;
    let cancelled = false;
    folderService.list()
      .then((folderResponse) => {
        if (cancelled) return;
        const convertApiFolder = (f: ApiFolder): Folder => ({
          id: f.id,
          name: f.name,
          count: f.resume_count || 0,
          parentId: f.parent_id,
          children: f.children?.map(convertApiFolder),
        });
        setFolders((Array.isArray(folderResponse) ? folderResponse : []).map(convertApiFolder));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isUploadModalOpen]);

  // Check usage drift on every open (no throttle); the backend writes nothing
  // when there is none, and the quota widget refreshes when it corrects one.
  useEffect(() => {
    resumeService.reconcileUsage({ force: true });
  }, []);

  // Reset to page 1 when filters or search change
  useEffect(() => {
    if (initialLoadDone.current) {
      setCurrentPage(1);
    }
  }, [appliedSearchQuery, filters, versionFilter]);

  /* The library's own count for the header badge, read once on landing (the
     list may open already filtered); unfiltered list loads keep it current. */
  useEffect(() => {
    resumeService.stats({ source: 'internal-db', include_folders: false }, { reuseRecent: true })
      .then((s) => {
        const n = s.sources?.['internal-db'] ?? s.all_total;
        if (typeof n === 'number') setLibraryTotal((prev) => prev ?? n);
      })
      .catch(() => {});
  }, []);

  // Handle search change from SearchFilterBarCompact (already debounced)
  // The hook holds the typed value and debounces it into `appliedSearchQuery`,
  // which the request is keyed on.
  const handleSearchChange = useCallback((query: string) => {
    search.setQuery(query);
    initialLoadDone.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A resume whose email matches an existing team member is locked out of
  // selection entirely — ResumeTable disables its checkbox, but these guard
  // any other path (e.g. a stale click) from slipping it into the selection.
  const isTenantUserEmailResume = (resume: Resume): boolean =>
    !!(resume.is_tenant_user_email ?? resume.isTenantUserEmail);

  const handleSelectResume = (id: string) => {
    const target = resumes.find(r => r.id === id);
    if (target && isTenantUserEmailResume(target)) return;
    setSelectedResumes(prev =>
      prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (selected: boolean) => {
    // The header checkbox is "Select all resumes on this page": tick/untick
    // the rows on screen, keeping picks made on other pages.
    const pageIds = resumes.filter(r => !isTenantUserEmailResume(r)).map(r => r.id);
    setSelectedResumes(prev =>
      selected
        ? Array.from(new Set([...prev, ...pageIds]))
        : prev.filter(id => !pageIds.includes(id)),
    );
  };

  const [deleteConfirm, setDeleteConfirm] = useState<{ ids: string[]; names: string[] } | null>(null);

  const executeDelete = async (ids: string[], versions?: DeleteResumeVersionTarget[]) => {
    if (versions?.length) {
      try {
        await deleteResumeVersions(versions);
        // Clear the acted-on row from the selection (hides the bulk bar when it
        // was the only pick); the list refreshes via usePagedList's invalidation.
        setSelectedResumes(prev => prev.filter(r => !ids.includes(r)));
        toast.success(`${versionsLabel(versions)} deleted`);
      } catch (error) {
        showErrorToast(error, `Couldn't delete ${versionsLabel(versions).toLowerCase()}`);
      }
      return;
    }
    try {
      await Promise.all(ids.map(id => resumeService.delete(id)));
      setSelectedResumes(prev => prev.filter(r => !ids.includes(r)));
      toast.success(ids.length === 1 ? 'Resume deleted' : `${ids.length} resume(s) deleted`);
    } catch (error) {
      showErrorToast(error, ids.length === 1 ? "Couldn't delete the resume" : `Couldn't delete ${ids.length} resumes`);
    }
  };

  const resumeName = (id: string) => {
    const r = rowById(id);
    return r?.candidate_name || r?.file_name || 'this resume';
  };

  const handleDelete = (id: string) => {
    setDeleteConfirm({ ids: [id], names: [resumeName(id)] });
  };

  const handleDeleteResumes = (ids: string[]) => {
    setDeleteConfirm({ ids, names: ids.map(resumeName) });
  };

  // Returns a result because UploadModal's onUpload contract is
  // Promise<{ success: boolean; ... }> and handleValidateAndUpload reads
  // result.existingResume. This returned void, so that read threw and fell into the
  // modal's catch - meaning a successful upload showed this page's success toast AND
  // the modal's "Upload failed" toast. This page reports its own outcome via toasts
  // and closes the modal itself, so { success: true } keeps the modal silent.
  const handleUploadResumes = async (
    files: File[],
    folderId?: string,
  ): Promise<{ success: boolean; error?: string }> => {
    setIsUploadModalOpen(false);

    if (files.length === 1) {
      try {
        const r = await resumeService.upload(files[0], folderId);
        void r; // the upload POST clears the list cache; the page re-reads itself
        toast.success('Resume uploaded successfully');
      } catch (error) {
        handleQuotaError(error, router, `Failed to upload ${files[0].name}`);
      }
      return { success: true };
    }

    // For multiple files, use bulk upload with async processing
    try {
      const toastId = toast.loading(`Uploading ${files.length} resumes...`);

      const batch = await resumeService.uploadBulk(files, folderId);

      toast.loading(`Processing ${batch.total_files} resumes...`, { id: toastId });

      // Poll for batch status until complete
      const pollInterval = setInterval(async () => {
        try {
          const status = await resumeService.getBatchStatus(batch.id);

          const processed = status.completed + status.errors;
          const total = status.total_files;
          const percentage = Math.round((processed / total) * 100);

          toast.loading(`Processing resumes: ${processed}/${total} (${percentage}%)`, { id: toastId });

          // Don't stop on pending === 0 alone: once a file moves to 'processing',
          // pending drops to 0 while it is still running (same rule as useResumeUploadFlow).
          const stillActive = status.items
            ? status.items.some((item: { status?: string }) => item.status === 'pending' || item.status === 'processing')
            : status.pending > 0;
          if (status.status === 'completed' || !stillActive) {
            clearInterval(pollInterval);

            if (status.errors > 0) {
              toast.warning(
                `Upload complete: ${status.completed} succeeded, ${status.errors} failed`,
                { id: toastId, duration: 5000 }
              );
            } else {
              toast.success(
                `Successfully uploaded ${status.completed} resumes`,
                { id: toastId, duration: 3000 }
              );
            }

            // Refresh the resume list (a status poll is a GET, so nothing
            // invalidated the cache on its own).
            refreshList();
          }
        } catch (pollError) {
          console.error('Error polling batch status:', pollError);
        }
      }, 2000); // Poll every 2 seconds

      // Safety timeout: stop polling after 60 minutes (it stops by itself when done)
      setTimeout(() => {
        clearInterval(pollInterval);
      }, 3600000);

    } catch (error) {
      handleQuotaError(error, router, 'Failed to start bulk upload');
      console.error('Bulk upload error:', error);
    }
  };

  // Helper function to convert API resume to component type
  const convertApiResume = (r: ApiResume): Resume => ({
    id: r.id,
    name: r.candidate_name || r.file_name?.replace(/\.[^/.]+$/, '') || 'Unknown',
    email: r.email || 'No email',
    phone: r.phone || 'No phone',
    title: r.current_title || 'N/A',
    experience: formatCandidateExperience(r.experience_months, r.experience_years) || 'N/A',
    education: r.education?.[0]?.degree || 'N/A',
    location: r.location || 'N/A',
    skills: r.skills || [],
    source: 'Manual',
    folderId: r.folder_id || '',
    uploadDate: r.created_at,
    attachments: r.version_count || 1, // Show version count as file count
    uploadedBy: r.uploaded_by_name || 'System',
    versionCount: r.version_count || 1,
    version: r.version || 1,
    currentCompany: r.current_company,
    previousCompany: r.previous_company,
    noticePeriod: r.notice_period,
    lastUpdated: r.updated_at,
    professionalSummary: r.professional_summary,
    technicalSkills: r.technical_skills,
    softSkills: r.soft_skills,
    educationDetails: (r.education as any[])?.map((edu: any) => ({
      degree: edu.degree || '',
      school: edu.school || edu.institution || '',
      location: edu.location || '',
      year: edu.year || edu.graduation_year || '',
      gpa: edu.gpa || '',
      honors: edu.honors || '',
    })),
    experienceDetails: (r.experience as any[])?.map((exp: any) => ({
      title: exp.title || exp.position || '',
      company: exp.company || '',
      location: exp.location || '',
      startDate: exp.start_date || '',
      endDate: exp.end_date || 'Present',
      duration: exp.duration || '',
      description: exp.description || '',
      achievements: exp.achievements || exp.responsibilities || [],
    })),
    certifications: r.certifications?.map((cert: any) => ({
      name: cert.name || cert.title || '',
      issuer: cert.issuer || cert.organization || '',
      date: cert.date || cert.issued_date || '',
      credentialId: cert.credential_id || cert.credentialId || '',
    })),
    languages: r.languages?.map((lang: any) => ({
      name: typeof lang === 'string' ? lang : (lang.name || lang.language || ''),
      proficiency: typeof lang === 'string' ? 'Fluent' : (lang.proficiency || lang.level || 'Fluent'),
    })),
  });

  const fetchJobs = async () => {
    try {
      const response = await fetchAllRows((page_size, page) => jdService.list({ page_size, page, source: 'my-jds' }));
      const convertedJobs: Job[] = response.items.map((jd: any) => ({
        id: jd.id,
        job_id: jd.job_id,
        title: jd.title || 'Untitled',
        status: mapJobStatus(jd.status),
        location: jd.location || '',
        daysActive: calculateDaysActive(jd.created_at),
        requiredMatch: jd.required_match || 70,
        department: jd.department,
        industry_type: jd.industry_type,
        experience: jd.experience_required || formatExperienceRange(jd.experience_min, jd.experience_max),
        experience_level: jd.job_level || jd.experience_level || undefined,
        applicants: jd.applicants_count || 0,
        description: jd.description,
        skills: jd.skills || [],
        postedDate: jd.published_at || jd.created_at,
        postedBy: jd.created_by_name || jd.created_by,
        employmentType: jd.employment_type,
        workMode: jd.remote_type,
        created_at: jd.created_at,
        updated_at: jd.updated_at,
        creation_stage: jd.creation_stage,
        creation_method: jd.creation_method,
        currentVersion: jd.current_version,
      }));
      setJobs(convertedJobs);
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
      showErrorToast(error, "Couldn't load jobs", { id: 'db-jobs-load', retry: fetchJobs });
    }
  };

  const mapJobStatus = (status: string): 'Published' | 'Draft' | 'Closed' | 'Archived' | 'Disabled' => {
    const statusMap: Record<string, 'Published' | 'Draft' | 'Closed' | 'Archived' | 'Disabled'> = {
      'published': 'Published',
      'active': 'Published',
      'draft': 'Draft',
      'closed': 'Closed',
      'archived': 'Archived',
      'disabled': 'Disabled',
    };
    return statusMap[status?.toLowerCase()] || 'Draft';
  };

  const calculateDaysActive = (createdAt: string): number => {
    if (!createdAt) return 0;
    const created = new Date(createdAt);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - created.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Archived resumes are off-limits for Score / AI Talent Match / Assessment /
  // AI Interview — same rule My Resumes applies (MyResumesView.tsx's own
  // isResumeArchived), just without that view's "Archived Resumes" folder
  // concept, which doesn't exist here.
  const isResumeArchived = (resume: Resume): boolean => !!(resume.is_archived ?? resume.isArchived);

  const handleApplyToJob = (resume: Resume) => {
    if (isResumeArchived(resume)) {
      toast.error('Archived resume cannot be applied to any job. Please select an active resume.');
      return;
    }
    if (isTenantUserEmailResume(resume)) {
      toast.error('This resume belongs to an existing team member and cannot be applied to any job.');
      return;
    }
    setResumesForApply([resume]);
    fetchJobs();
    setShowApplyToJobModal(true);
  };

  const handleBulkApplyToJob = () => {
    const selectedResumesList = selectedRows;
    if (selectedResumesList.length === 0) {
      toast.error('Please select at least one resume');
      return;
    }
    const archivedCount = selectedResumesList.filter(isResumeArchived).length;
    if (archivedCount > 0) {
      toast.error(`Archived resume${archivedCount > 1 ? 's' : ''} cannot be applied to any job. Please select active resumes only.`);
      return;
    }
    const tenantUserCount = selectedResumesList.filter(isTenantUserEmailResume).length;
    if (tenantUserCount > 0) {
      toast.error(`${tenantUserCount} selected resume${tenantUserCount > 1 ? 's belong' : ' belongs'} to an existing team member and cannot be applied to any job.`);
      return;
    }
    setResumesForApply(selectedResumesList);
    fetchJobs();
    setShowApplyToJobModal(true);
  };


  const handleBulkAIInterview = () => {
    if (selectedResumes.length === 0) {
      toast.error('Please select at least one resume');
      return;
    }
    const archivedCount = selectedRows
      .filter(isResumeArchived).length;
    if (archivedCount > 0) {
      toast.error(`Archived resume${archivedCount > 1 ? 's' : ''} cannot be invited to an AI interview. Please select active resumes only.`);
      return;
    }
    const tenantUserCount = selectedRows
      .filter(isTenantUserEmailResume).length;
    if (tenantUserCount > 0) {
      toast.error(`${tenantUserCount} selected resume${tenantUserCount > 1 ? 's belong' : ' belongs'} to an existing team member and cannot be invited to an AI interview.`);
      return;
    }
    openInvite({
      kind: 'interview',
      candidates: selectedInviteCandidates(),
      // "+ Create new" over the list, as the resume page's Create / Send buttons.
      offerCreate: true,
      // Shown ticked in the popup's Resume Database › Shared Database, which opens first.
      pickInto: 'internal-db',
      onSent: () => setSelectedResumes([]),
    });
  };

  /**
   * Bulk download, matching My Resumes: a single selection downloads straight
   * through, several are zipped client-side (there is no server-side archive
   * endpoint) so the recruiter gets one file instead of a burst of prompts.
   */
  const handleBulkDownload = async () => {
    if (selectedResumes.length === 0 || isDownloadingSelection) return;

    // More than one resume selected — confirm before zipping and downloading.
    if (selectedResumes.length > 1) {
      setIsZipDownloadModalOpen(true);
      return;
    }

    const selected = selectedRows;
    // The row may be missing from the row cache; fall back to the selected id
    // instead of crashing on undefined.
    const resume = selected[0] as Resume | undefined;
    const resumeId = resume?.id ?? selectedResumes[0];
    toast.loading('Downloading resume...', { id: 'db-download' });
    try {
      const blob = await resumeService.download(resumeId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = resume?.fileName || `${resume?.name || 'resume'}.pdf`;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download (Firefox/Safari)
      document.body.removeChild(link);
      toast.success('Resume downloaded', { id: 'db-download' });
      setSelectedResumes([]);
    } catch (error) {
      console.error('[TalentFlow] Download failed:', error);
      showErrorToast(error, "Couldn't download the resume", { id: 'db-download', retry: handleBulkDownload });
    }
  };

  // Zips and downloads the current selection — invoked from the ZIP download
  // confirmation modal's Continue button.
  const handleZipDownload = async () => {
    if (selectedResumes.length === 0 || isDownloadingSelection) return;
    const selected = selectedRows;

    // Close the confirm right away; progress lives in the toast so the
    // recruiter can keep working while the ZIP is built.
    setIsDownloadingSelection(true);
    setIsZipDownloadModalOpen(false);
    const progress = (done: number) => toast.loading(`Preparing ${selected.length} resumes… ${done}/${selected.length}`, {
      id: 'db-download',
      description: 'You can keep working — the ZIP downloads when ready.',
    });
    progress(0);
    try {
      const { zipSync } = await import('fflate');
      const files: { [path: string]: Uint8Array } = {};
      let failed = 0;

      for (let i = 0; i < selected.length; i++) {
        const resume = selected[i];
        const fileName = resume.fileName || `${resume.name || `resume_${i + 1}`}_resume`;
        // Prefix the resume id so two candidates who both uploaded e.g.
        // "Resume.pdf" don't overwrite each other inside the zip (which silently
        // dropped files and under-reported the count).
        const zipPath = `resumes/${resume.id || i + 1}_${fileName}`;
        try {
          const blob = await resumeService.download(resume.id);
          files[zipPath] = new Uint8Array(await blob.arrayBuffer());
        } catch (error) {
          // One unreadable file shouldn't cost the recruiter the whole archive.
          console.error(`[TalentFlow] Failed to download ${fileName}:`, error);
          failed++;
        }
        progress(i + 1);
      }

      if (Object.keys(files).length === 0) {
        showErrorToast(null, "Couldn't download any of the selected resumes", { id: 'db-download', retry: handleZipDownload });
        return;
      }

      const zipped = zipSync(files);
      const url = window.URL.createObjectURL(new Blob([zipped as unknown as BlobPart], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `resumes_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download (Firefox/Safari)
      document.body.removeChild(link);

      toast.success(
        failed > 0
          ? `Downloaded ${Object.keys(files).length} resumes — ${failed} could not be read`
          : `Downloaded ${Object.keys(files).length} resumes`,
        { id: 'db-download', description: undefined }
      );
      setSelectedResumes([]);
    } catch (error) {
      console.error('[TalentFlow] ZIP download failed:', error);
      showErrorToast(error, "Couldn't prepare the download", { id: 'db-download', retry: handleZipDownload });
    } finally {
      setIsDownloadingSelection(false);
    }
  };

  const handleBulkResumeScoring = () => {
    const selectedResumesList = selectedRows;
    if (selectedResumesList.length === 0) {
      toast.error('Please select at least one resume');
      return;
    }
    setResumesForApply(selectedResumesList);
    fetchJobs();
    setShowApplyToJobModal(true); // Use the same modal for selecting JD
  };

  /* The ticked resumes as invite-popup candidates. Resumes without an email
     are still passed — the popup lists them as disabled "No email" rows.
     Rows carry "No email" / "No phone" placeholders, stripped back here. */
  const selectedInviteCandidates = (): InviteCandidate[] =>
    selectedRows
      .map((r) => {
        const email = typeof r.email === 'string' && r.email.includes('@') ? r.email.trim() : '';
        const rawPhone = (r as any).phone;
        const phone = typeof rawPhone === 'string' && rawPhone && rawPhone !== 'No phone' ? rawPhone : undefined;
        return {
          id: r.id,
          name: r.name,
          email,
          phone,
          resumeId: r.id,
          inviteSource: 'Internal DB',
        };
      });

  // Bulk Invite Assessment — opens the shared invite popup, which starts with
  // a picker of every published assessment. (It used to pick a job and route
  // to the assessments page with candidates in sessionStorage that nothing
  // read, so no invite was ever sent.)
  const handleBulkAssessment = () => {
    if (selectedResumes.length === 0) {
      toast.error('Please select at least one resume');
      return;
    }
    const archivedCount = selectedRows
      .filter(isResumeArchived).length;
    if (archivedCount > 0) {
      toast.error(`Archived resume${archivedCount > 1 ? 's' : ''} cannot be invited to an assessment. Please select active resumes only.`);
      return;
    }
    const tenantUserCount = selectedRows
      .filter(isTenantUserEmailResume).length;
    if (tenantUserCount > 0) {
      toast.error(`${tenantUserCount} selected resume${tenantUserCount > 1 ? 's belong' : ' belongs'} to an existing team member and cannot be invited to an assessment.`);
      return;
    }
    openInvite({
      kind: 'assessment',
      candidates: selectedInviteCandidates(),
      // "+ Create new" over the list, as the resume page's Create / Send buttons.
      offerCreate: true,
      // Shown ticked in the popup's Resume Database › Shared Database, which opens first.
      pickInto: 'internal-db',
      onSent: () => setSelectedResumes([]),
    });
  };

  // Handle actual apply action from modal - using async Celery scoring
  /* Back from Usage & Quotas (the Resume Scoring popup's Add-ons): reopen the
     popup on the same candidates, as far as it had got. */
  const [scoringRestore, setScoringRestore] = useState<ScoringUnitsRestore | undefined>(undefined);
  useScoringUnitsReturn('internal-db', (h) => {
    rememberRows(h.resumes);
    setResumesForApply(h.resumes);
    setScoringRestore(h.restore);
    fetchJobs();
    setShowApplyToJobModal(true);
  });

  const handleApply = (resumeIds: string[], jobIds: string[], jobRecords?: Job[], sourceResumeIds?: string[], resumeVersions?: (number | undefined)[]) => {
    if (jobIds.length === 0 || resumeIds.length === 0) return;

    setShowApplyToJobModal(false);
    setScoringRestore(undefined);

    /* The dialog reads the job list itself, so take the record it hands back;
       the local list is only a fallback. */
    const jobId = jobIds[0];
    const selectedJob = jobRecords?.[0] || jobs.find(j => j.id === jobId);
    // A picked older version has its own id: name it from the candidate it came from.
    const names: Record<string, string> = {};
    const versions: Record<string, number> = {};
    resumeIds.forEach((id, i) => {
      const resume = rowById(id) || rowById(sourceResumeIds?.[i] ?? '');
      names[id] = resume?.candidateName || resume?.candidate_name || resume?.name || 'Unknown';
      const version = resumeVersions?.[i];
      if (version) versions[id] = version;
    });
    // What will happen (scored / skipped / units) is shown before anything starts.
    setScoringRequest({
      job: { id: jobId, title: selectedJob?.title || 'Job', jobCode: selectedJob?.job_id, version: selectedJob?.versionNumber },
      resumeIds,
      names,
      versions,
    });
  };

  // Start Scoring from the summary: only the resumes it found to score.
  const startScoring = async (jobId: string, resumeIds: string[], names: Record<string, string>) => {
    try {
      const response = await scoringService.startBulkScoringAsync(jobId, resumeIds, undefined, 'shared_database');

      const resumeItems = resumeIds.map(id => ({
        resumeId: id,
        candidateName: names[id] || 'Unknown',
        resumeVersion: scoringRequest?.versions?.[id],
      }));

      // Clear selection and follow the run here: its progress popup opens on
      // this page, and Minimize leaves the recruiter on Resume Database.
      setSelectedResumes([]);
      setResumesForApply([]);
      setScoringRequest(null);
      // Results opened from it keep Resume Database's breadcrumb.
      rememberScoringOrigin(response.jd_id, [
        { label: 'Resume Database', href: resumeDatabaseTabHref('internal-db') },
      ]);
      startScoringProgress({
        batchId: response.batch_id,
        jobId: response.jd_id,
        jobTitle: response.jd_title,
        items: resumeItems,
        jobCode: scoringRequest?.job.jobCode,
        jobVersion: scoringRequest?.job.version,
      });
      toast.success(`Scoring started for ${resumeItems.length} resume${resumeItems.length !== 1 ? 's' : ''}.`);
    } catch (error: any) {
      console.error('Failed to start scoring:', error);
      showErrorToast(error, "Couldn't start scoring");
    }
  };

  const handleCreateFolder = async (name: string, parentId?: string) => {
    try {
      // Same cap as My Resumes. The upload modal's input already stops typing
      // and pasting past it; this is the backstop on the submit path.
      if (name.trim().length > FOLDER_NAME_MAX_LENGTH) {
        toast.error(`Folder name must be ${FOLDER_NAME_MAX_LENGTH} characters or fewer`);
        return;
      }
      const newFolder = await folderService.create(name, parentId);
      const converted: Folder = {
        id: newFolder.id,
        name: newFolder.name,
        count: 0,
        parentId: newFolder.parent_id,
      };
      setFolders(prev => [...prev, converted]);
      toast.success('Folder created');
    } catch (error) {
      showErrorToast(error, "Couldn't create the folder");
    }
  };

  // Search, sort and paging all happen on the server (see listQuery); the
  // table shows the page it returned.
  const paginatedResumes = resumes;
  const calculatedTotalPages = Math.max(1, Math.ceil(totalResumes / pageSize));

  /* A page restored from the last visit (or left behind by a delete) can sit
     past the end of a smaller result: step back to the last page with rows. */
  useEffect(() => {
    if (paged.loading || paged.refreshing) return;
    if (resumes.length === 0 && totalResumes > 0 && currentPage > calculatedTotalPages) {
      setCurrentPage(calculatedTotalPages);
    }
  }, [paged.loading, paged.refreshing, resumes.length, totalResumes, currentPage, calculatedTotalPages]);

  const activeFilterCount = Object.entries(filters).filter(([key, value]) => {
    if (key === 'skills' && Array.isArray(value)) return value.length > 0;
    if (key === 'experienceRange') return value && ((value as any).min !== undefined || (value as any).max !== undefined);
    if (key === 'uploadDateRange') return value && ((value as any).start || (value as any).end);
    return value !== null && value !== undefined && value !== '';
  }).length;

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= calculatedTotalPages) {
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleShowVersionHistory = async (resume: Resume) => {
    setIsLoadingVersions(true);
    try {
      const versions = await resumeService.getVersions(resume.id);
      const resumeWithVersions = {
        ...resume,
        versions: versions && versions.length > 0
          ? versions.map((v: any) => ({
              id: v.id,
              name: v.file_name || v.candidate_name || 'Resume',
              uploadDate: v.created_at,
              version: v.version || 1,
              uploadedBy: v.uploaded_by_name || 'Unknown',
              size: v.file_size ? `${(v.file_size / 1024).toFixed(0)} KB` : undefined,
            }))
          : [{
              id: resume.id,
              name: resume.name || 'Resume',
              uploadDate: resume.uploadDate,
              version: resume.version || 1,
              uploadedBy: resume.uploadedBy || 'Unknown',
            }],
      };
      setSelectedResumeForVersion(resumeWithVersions);
      setShowVersionHistory(true);
    } catch (error) {
      console.error('Failed to fetch versions:', error);
      showErrorToast(error, "Couldn't load version history", { retry: () => handleShowVersionHistory(resume) });
    } finally {
      setIsLoadingVersions(false);
    }
  };

  if (paged.loading && resumes.length === 0) {
    // Exact-match skeleton: the same page chrome (breadcrumb, header, search bar)
    // and a table skeleton that mirrors ResumeTable's real columns — so the
    // placeholder lines up with the content that replaces it, not a generic block.
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet">
            {/* Breadcrumb + tab strip — rendered for real even while the list
                loads, so switching tabs stays possible and nothing shifts. */}
            {withHeader(
              <div className="flex items-start gap-3 mb-5">
                <Skeleton className="hidden sm:block h-9 w-9 rounded-lg shrink-0" />
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-6 w-52" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-80 max-w-full" />
                </div>
              </div>
            )}
            <div className="tf-card tf-round-edges overflow-hidden">
              <div className="p-3 flex gap-2 items-center border-b border-gray-200">
                <Skeleton className="h-9 flex-1 rounded-lg" />
                <Skeleton className="h-9 w-24 rounded-lg" />
                <Skeleton className="h-9 w-20 rounded-lg" />
              </div>
              <ResumeTableSkeleton rows={8} />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <FeatureGate feature="resume_upload">
    <DndProvider backend={HTML5Backend}>
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
      {withHeader(
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-start gap-3 max-sm:justify-center max-sm:text-center">
          <div className="hidden sm:flex w-9 h-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 dark:bg-brand-blue/20 dark:ring-brand-blue/30 items-center justify-center shrink-0">
            <Search className="w-4 h-4 text-brand-blue" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1 max-sm:justify-center">
              <h1 className="tf-page-title">Shared Resume Database</h1>
              <span className="tf-badge bg-brand-blue/10 dark:bg-brand-blue/20 text-brand-blue ring-1 ring-brand-blue/20 dark:ring-brand-blue/30">
                {/* The same rows the table lists (search applied). The
                    versions note is a server total for the whole list, so it
                    only shows while no search is narrowing it. */}
                {/* Standard: the whole Shared Database, never the filtered view —
                    search, filters and Versions narrow the list, not this badge. */}
                {headerTotal.toLocaleString()} Resumes
              </span>
              {/* Older versions in a muted chip of their own, so the main badge reads
                  as one number. */}
              {typeof totalIncludingVersions === 'number' && totalIncludingVersions > headerTotal && (
                <span
                  className="tf-badge bg-gray-100 text-gray-600 ring-1 ring-gray-200"
                  title={`${headerTotal.toLocaleString()} resumes + ${(totalIncludingVersions - headerTotal).toLocaleString()} older versions = ${totalIncludingVersions.toLocaleString()} stored (counted in Resume Storage)`}
                >
                  +{(totalIncludingVersions - headerTotal).toLocaleString()} {totalIncludingVersions - headerTotal === 1 ? 'version' : 'versions'}
                </span>
              )}
            </div>
            <p className="tf-body-secondary">
              Search and filter resumes shared across your organization
            </p>
            <ResumeQuickStats
              source="internal-db"
              className="mt-3"
              filters={filters as QuickStatsFilters}
              onFiltersChange={(next) => search.setFilters(next as Record<string, unknown>)}
            />
          </div>
        </div>
      </div>
      )}


      {/* No frame of its own: this wraps the page's whole list inside the white
          page panel, so a border/ring/shadow here was a card-in-panel double
          frame that pushed the search and cards in from the panel's 16/32px
          content inset. Not overflow-hidden either — SearchFilterBarCompact
          opens its filter panel and sort menu as absolutely positioned
          children, and clipping would cut them off. */}
      <div className="bg-white dark:bg-slate-900">
        {/* Search pinned to the top of the scroll viewport so it stays reachable
            while the list scrolls. Opaque background so rows can't show through,
            and z above the rows below it. The filter panel/sort menu open as
            children, so they ride along with the sticky bar — no
            overflow-hidden, which would clip the open filter panel. Offset by
            --crumb-h (set by the page) so it pins just below the sticky
            breadcrumb instead of under it.
            Nothing in the shared database at all (unfiltered total 0, nothing
            narrowing) → no bar: there is nothing to search. */}
        {!(libraryTotal === 0 && totalResumes === 0 && !loading && !appliedSearchQuery && activeFilterCount === 0 && versionFilter === 'all') && (
        <div className="lg:sticky lg:top-[var(--crumb-h,0px)] z-20 bg-white dark:bg-slate-900">
          <SearchFilterBarCompact
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            filters={filters}
            onFiltersChange={(next: SearchFilters) => search.setFilters(next as Record<string, unknown>)}
            sortBy={sortBy}
            onSortChange={(s: string) => { setSortBy(s); setCurrentPage(1); }}
            /* Select All — what to select (as on Job Openings). */
            beforeSearch={(() => {
              const pageIds = resumes.filter(r => !isTenantUserEmailResume(r)).map(r => r.id);
              return (
                <>
                <ResumeSelectAllMenu
                  selectedCount={selectedResumes.length}
                  pageCount={pageIds.length}
                  pageSelected={pageIds.length > 0 && pageIds.every(id => selectedResumes.includes(id))}
                  onSelectPage={() => handleSelectAll(true)}
                  onDeselectPage={() => handleSelectAll(false)}
                  onClear={() => setSelectedResumes([])}
                  totalCount={totalResumes}
                  onSelectAll={() => { void selectAllMatchingResumes(); }}
                  allSelected={allMatchingIds.length > 0 && allMatchingIds.length === totalResumes && allMatchingIds.every(id => selectedResumes.includes(id))}
                />
                {/* Actions (N) + Clear — beside Select All, before the search
                    (the Select Applicants to Score popup). */}
                <ResumeBulkActions
                  count={selectedResumes.length}
                  archivedCount={selectedRows.filter(isResumeArchived).length}
                  onClear={() => setSelectedResumes([])}
                  renderActions={(close) => (
                      <BulkActionsBar
                        variant="menu"
                        onAction={close}
                        selectedCount={selectedResumes.length}
                        onCancel={() => setSelectedResumes([])}
                        // Same action set as My Resumes, in the same order. `onResumeScoring`
                        // is deliberately not passed: its handler was identical to
                        // `handleBulkApplyToJob` (same modal, same job picker), so the bar
                        // showed "Score Resume" and "Resume Scoring" as two buttons doing
                        // one thing.
                        onApplyToJob={handleBulkApplyToJob}
                        onApplyToJobDisabled={isPlanLocked('resume_scoring') || !(isTenantAdmin || (hasPermission('canRunScoring') && hasPermissionCode('internal_db:score')))}
                        onApplyToJobDisabledReason={!(isTenantAdmin || (hasPermission('canRunScoring') && hasPermissionCode('internal_db:score'))) ? "You do not have permission to score resumes" : PLAN_LOCKED_MESSAGE}
                        onAssessment={handleBulkAssessment}
                        onAssessmentDisabled={isPlanLocked('assessment') || !(isTenantAdmin || (hasPermissionCode('assessments:invite') && hasPermissionCode('internal_db:assessment')))}
                        onAssessmentDisabledReason={!(isTenantAdmin || (hasPermissionCode('assessments:invite') && hasPermissionCode('internal_db:assessment'))) ? "You do not have permission to invite candidates to an assessment" : PLAN_LOCKED_MESSAGE}
                        onAIInterview={handleBulkAIInterview}
                        onAIInterviewDisabled={isPlanLocked('ai_interview') || !(isTenantAdmin || (hasPermission('canInviteAIInterviews') && hasPermissionCode('internal_db:invite_ai_interview')))}
                        onAIInterviewDisabledReason={!(isTenantAdmin || (hasPermission('canInviteAIInterviews') && hasPermissionCode('internal_db:invite_ai_interview'))) ? "You do not have permission to invite candidates to an AI interview" : PLAN_LOCKED_MESSAGE}
                        onDownload={handleBulkDownload}
                        onDownloadDisabled={!canDownloadShared}
                        onDownloadDisabledReason={DOWNLOAD_BLOCKED_MESSAGE}
                        onDelete={() => handleDeleteResumes(selectedResumes)}
                        onDeleteDisabled={!canDeleteResumes(isTenantAdmin)}
                        onDeleteDisabledReason={RESUME_DELETE_OWNER_ONLY_REASON}
                      />
                    )}
                  />
                </>
              );
            })()}
            /* Versions dropdown right after the search box; its choice is a
               filter tag, so the badge counts it and Reset clears it. */
            locationScope={{ source: 'internal-db' }}
            afterSearch={
              <ResumeVersionFilterSelect compact value={versionFilter} onChange={(v) => { setVersionFilter(v); setCurrentPage(1); }} />
            }
            filterChips={[
              ...versionFilterChips(versionFilter, () => { setVersionFilter('all'); setCurrentPage(1); }),
              ...getResumeFilterChips(filters, (next: SearchFilters) => search.setFilters(next as Record<string, unknown>)),
            ]}
          />
        </div>
        )}

        {loading && (
          <div className="flex items-center justify-center py-3 border-b border-gray-100 dark:border-slate-700 bg-brand-blue/5 dark:bg-brand-blue/10">
            <Loader2 className="w-4 h-4 animate-spin text-brand-blue mr-2" />
            <span className="text-sm text-brand-blue">Searching...</span>
          </div>
        )}

        {(appliedSearchQuery || activeFilterCount > 0 || versionFilter !== 'all') && !loading && (
          <div className="py-3 border-b border-gray-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-brand-blue" />
              <span className="tf-body">
                Found <span className="font-semibold">{totalResumes.toLocaleString()}</span> matching resume{totalResumes !== 1 ? 's' : ''}
                {appliedSearchQuery && (
                  <span> for "<span className="font-medium text-brand-blue">{appliedSearchQuery}</span>"</span>
                )}
              </span>
            </div>
            {(appliedSearchQuery || activeFilterCount > 0 || versionFilter !== 'all') && (
              <button
                // One reset for the query, every filter and the Versions choice.
                onClick={() => { search.reset(); setVersionFilter('all'); }}
                className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}

        <KeepHeight settled={!loading} resetKey={`${pageSize}-${totalResumes}`} className={loading ? 'tf-table-refreshing' : undefined} aria-busy={loading || undefined}>
        <ResumeTable
          flushCards
          showTeamMemberBadge
          resumes={paginatedResumes}
          selectedResumes={selectedResumes}
          draggable={false}
          onSelectResume={handleSelectResume}
          onSelectAll={handleSelectAll}
          onQuickView={(resume) => setQuickViewResume(resume)}
          onApplyToJob={handleApplyToJob}
          onApplyToJobDisabled={isPlanLocked('resume_scoring') || !(isTenantAdmin || (hasPermission('canRunScoring') && hasPermissionCode('internal_db:score')))}
          onApplyToJobDisabledReason={!(isTenantAdmin || (hasPermission('canRunScoring') && hasPermissionCode('internal_db:score'))) ? "You do not have permission to score resumes" : PLAN_LOCKED_MESSAGE}
          canShare={isTenantAdmin || hasPermissionCode('internal_db:share')}
          canDownload={canDownloadShared}
          onDelete={(id) => handleDelete(id)}
          onDeleteDisabled={!canDeleteResumes(isTenantAdmin)}
          onDeleteDisabledReason={RESUME_DELETE_OWNER_ONLY_REASON}
          onViewDetails={(resume) => {
            sessionStorage.setItem('resumeNavList', JSON.stringify(paginatedResumes.map((r) => r.id)));
            sessionStorage.setItem('resumeNavSource', 'resume-database');
            router.push(`/recruitment/resume-view/${resume.id}?${RESUME_VIEW_SOURCE_PARAM}=internal-db`);
          }}
          onVersion={handleShowVersionHistory}
          highlightQuery={appliedSearchQuery}
          emptyState={
            paged.error ? (
              <LoadErrorState what="resumes" error={paged.error} onRetry={paged.refresh} />
            ) : appliedSearchQuery || activeFilterCount > 0 || versionFilter !== 'all' ? (
              <NoMatchingResumesState
                description={appliedSearchQuery
                  ? `No resumes match "${appliedSearchQuery}"${activeFilterCount > 0 ? ' with the selected filters' : ''}. Try a different name, skill or keyword.`
                  : 'No resumes match the selected filters. Try choosing different filters.'}
              />
            ) : (
              <NoResumesYetState />
            )
          }
        />
        </KeepHeight>

        {/* The Job Descriptions pager (shared ListPagination), with the same
            sizes as My Resumes. */}
        <ListPagination
          currentPage={currentPage}
          itemsPerPage={pageSize}
          totalItems={totalResumes}
          onPageChange={handlePageChange}
          onItemsPerPageChange={setPageSize}
          itemLabel="resumes"
          pageSizeOptions={[10, 25, 50, 100]}
        />
      </div>

      {isUploadModalOpen && (
        <UploadModal
          folders={folders}
          onClose={() => setIsUploadModalOpen(false)}
          onUpload={handleUploadResumes}
          onCreateFolder={handleCreateFolder}
        />
      )}

      {scoringProgressModal}

      {showUploadHistory && (
        <UploadHistoryPanel
          records={uploadHistory}
          onClose={() => setShowUploadHistory(false)}
          currentSource="internal-db"
        />
      )}

      {viewingResume && (
        <ResumeDetailView
          resume={viewingResume}
          onClose={() => setViewingResume(null)}
          onDelete={(id) => handleDelete(id)}
          onDeleteDisabled={!canDeleteResumes(isTenantAdmin)}
          onDeleteDisabledReason={RESUME_DELETE_OWNER_ONLY_REASON}
        />
      )}

      {/* Same document preview the version lists open, so viewing a resume
          looks the same wherever it is opened from. */}
      {quickViewResume && (
        <ResumeTextPreviewModal
          resumeId={quickViewResume.id}
          title={quickViewResume.name}
          subtitle={quickViewResume.fileName}
          onClose={() => setQuickViewResume(null)}
        />
      )}

      {showApplyToJobModal && (
        <ApplyToJobModal
          resumes={resumesForApply}
          jobs={jobs}
          /* Scores the resumes — so the scoring title, steps and button. */
          mode="scoring"
          /* Score Resume: the All Jobs list - Archived / Disabled shown, not pickable. */
          excludeDraftsOnly
          /* The eye lists every resume version; archived ones greyed out, not pickable. */
          showArchivedVersions
          onClose={() => {
            setShowApplyToJobModal(false);
            setResumesForApply([]);
            setScoringRestore(undefined);
          }}
          onApply={handleApply}
          unitsReturn={{ host: 'internal-db' }}
          restore={scoringRestore}
        />
      )}

      {scoringRequest && (
        <ScoringStartSummary
          request={scoringRequest}
          onBack={() => { setScoringRequest(null); setShowApplyToJobModal(true); }}
          onCancel={() => { setScoringRequest(null); setResumesForApply([]); }}
          onStart={(ids) => startScoring(scoringRequest.job.id, ids, scoringRequest.names)}
        />
      )}


      {showVersionHistory && selectedResumeForVersion && (
        <VersionHistoryModal
          // VersionHistoryModal takes candidateName + versions, not a whole resume.
          // Passing `resume` meant `versions` was undefined and the modal rendered an
          // empty history - even though handleShowVersionHistory had already fetched
          // and attached them.
          candidateName={selectedResumeForVersion.candidateName}
          versions={selectedResumeForVersion.versions}
          onClose={() => {
            setShowVersionHistory(false);
            setSelectedResumeForVersion(null);
          }}
          canDownload={canDownloadShared}
          onDownload={async (versionId: string) => {
            try {
              toast.loading('Downloading resume...', { id: 'download' });
              const blob = await resumeService.download(versionId);
              const url = window.URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              const version = selectedResumeForVersion.versions?.find(v => v.id === versionId);
              a.download = version?.name || `${selectedResumeForVersion.name}_resume.pdf`;
              document.body.appendChild(a);
              a.click();
              setTimeout(() => window.URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download (Firefox/Safari)
              document.body.removeChild(a);
              toast.success('Resume downloaded', { id: 'download' });
            } catch (error) {
              console.error('Download failed:', error);
              showErrorToast(error, "Couldn't download the resume", { id: 'download' });
            }
          }}
        />
      )}
      <DeleteResumeDialog
        open={!!deleteConfirm}
        names={deleteConfirm?.names ?? []}
        resumeId={deleteConfirm?.ids.length === 1 ? deleteConfirm.ids[0] : undefined}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={(versions) => {
          if (deleteConfirm) {
            executeDelete(deleteConfirm.ids, versions);
            setDeleteConfirm(null);
          }
        }}
      />

      {isZipDownloadModalOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-50 animate-in fade-in duration-200"
            onClick={() => !isDownloadingSelection && setIsZipDownloadModalOpen(false)}
          />
          <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[95vw] sm:max-w-md animate-in zoom-in-95 duration-200 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:zoom-in-100 max-sm:slide-in-from-bottom motion-reduce:animate-none">
              <div className="flex items-start justify-between gap-4 p-6 border-b border-gray-200">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-brand-blue/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                    <FileArchive className="w-7 h-7 text-brand-blue" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 tracking-tight">Download as ZIP</h3>
                    <p className="tf-body-muted mt-0.5">Multiple files selected</p>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6 flex items-center gap-4 border-b border-gray-200">
                <div className="w-14 h-14 sm:w-16 sm:h-16 bg-brand-blue/5 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Users className="w-7 h-7 text-brand-blue" />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold text-brand-blue">
                    {selectedResumes.length}
                    <span className="tf-section-title ml-2">candidates selected</span>
                  </p>
                  <p className="tf-body-muted mt-1">
                    All selected resumes will be downloaded and packed in a ZIP file.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-6 py-4">
                <div className="w-7 h-7 bg-brand-blue/10 rounded-full flex items-center justify-center flex-shrink-0">
                  <Info className="w-4 h-4 text-brand-blue" />
                </div>
                <p className="tf-body">
                  Do you want to download all selected resumes as a ZIP file?
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50 rounded-b-2xl border-t border-gray-200">
                <button
                  onClick={() => setIsZipDownloadModalOpen(false)}
                  disabled={isDownloadingSelection}
                  className="tf-btn tf-btn-secondary px-5 py-2.5 text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-brand-blue/30 whitespace-normal gap-0"
                >
                  Cancel
                </button>
                <button
                  onClick={handleZipDownload}
                  disabled={isDownloadingSelection}
                  className="tf-btn tf-btn-primary flex px-5 py-2.5 bg-brand-blue hover:bg-brand-blue-2 shadow-sm shadow-brand-blue/25 ring-1 ring-white/10 whitespace-normal justify-start"
                >
                  {isDownloadingSelection ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Preparing...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Continue
                    </>
                  )}
                </button>
              </div>
            </div>
          </div></ModalA11y>
        </>
      )}
      </div>
      </div>
    </main>
    </DndProvider>
    </FeatureGate>
  );
}
