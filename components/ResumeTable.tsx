'use client'

// `Folder` is already taken by the type imported below, so the icon comes in
// under an alias.
import { RESUME_EMAIL_SHARE_ENABLED } from '@/lib/constants/featureFlags';
import { Eye, Briefcase, Download, MoreVertical, Paperclip, Upload, Zap, FileSearch, Edit3, FolderOpen, Folder as FolderIcon, Trash2, Copy, Share2, Send, Star, Archive, ArchiveRestore, Clock, GripVertical } from 'lucide-react';
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { Resume, Folder } from '@/lib/types/types';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { splitPhoneNumbers } from '@/lib/utils/phoneUtils';
import SkillsList from '@/components/ui/SkillsList';
import { getDisplaySkills } from '@/lib/utils/resumeSkills';
import { ResumeArchivedBadge } from './ui/resume-archived-badge';
import { TeamMemberEmailBadge } from './ui/team-member-badge';
import Pagination from './Pagination';
import ListPagination from './ListPagination';
import { usePagination } from '@/lib/hooks/usePagination';
import ResumeVersionsModal from './ResumeVersionsModal';
import VersionEyeBadge from '@/components/ui/version-eye-badge';
import ShareResumeModal from './ShareResumeModal';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { resumeService, archiveResumeToArchivedFolder } from '@/lib/services/resumeService';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { MobileRecordCard } from '@/components/ui/mobile-record-card';
import { DOWNLOAD_BLOCKED_MESSAGE } from '@/lib/permissions/resumeDownload';
import { NoResumesFoundState } from '@/components/resumes/ResumeEmptyStates';
import { RESUME_DELETE_OWNER_ONLY_REASON } from '@/lib/permissions/resumeDelete';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
/* Loading placeholder that mirrors THIS table's real structure — the same
   columns in the same order (checkbox, Candidate Name, CID, Role, Email, Phone,
   Skills, Experience, Source, Upload Date, Uploaded By, Files, Actions) and the
   same desktop-table / mobile-card split — so the skeleton lines up exactly
   with the rows that replace it instead of being a generic block. */
export function ResumeTableSkeleton({ rows = 8 }: { rows?: number }) {
  const headers = ['Candidate Name', 'CID', 'Role', 'Email', 'Phone', 'Skills', 'Experience', 'Source', 'Upload Date', 'Uploaded By', 'Files', 'Actions'];
  const cellWidths = ['w-28', 'w-16', 'w-24', 'w-40', 'w-28', 'skills', 'w-14', 'chip', 'w-24', 'w-20', 'w-10', 'action'];
  return (
    <div>
      <div className="hidden lg:block overflow-hidden">
        <table className="w-full min-w-[1280px] table-auto">
          <thead className="[&_th]:bg-white dark:[&_th]:bg-[var(--surface)] [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-[var(--border)]">
            <tr>
              <th className="tf-th-cell w-10"><Skeleton className="h-4 w-4 rounded" /></th>
              {headers.map((h) => (
                <th key={h} className="tf-th-cell text-left tf-th"><Skeleton className="h-3 w-20" /></th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r}>
                <td className="tf-td"><Skeleton className="h-4 w-4 rounded" /></td>
                {cellWidths.map((w, c) => (
                  <td key={c} className="tf-td">
                    {w === 'skills' ? (
                      <div className="flex gap-1">
                        <Skeleton className="h-5 w-12 rounded-full" />
                        <Skeleton className="h-5 w-12 rounded-full" />
                        <Skeleton className="h-5 w-10 rounded-full" />
                      </div>
                    ) : w === 'chip' ? (
                      <Skeleton className="h-5 w-16 rounded-full" />
                    ) : w === 'action' ? (
                      <Skeleton className="h-7 w-7 rounded-md" />
                    ) : (
                      <Skeleton className={`h-4 ${w}`} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lg:hidden space-y-3 py-3">
        {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
          <div key={i} className="tf-panel p-4 space-y-2">
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-4 rounded" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <div className="flex gap-1 pt-1">
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Action menu item styling — copied verbatim from the Job Openings page's
   three-dot menu (JobsListing.tsx) so both menus read as one component:
   gray-700 text, hover:bg-gray-50, px-3/py-2 rows, sharp corners, and a
   scale-on-hover label. Orange/red variants mirror that same menu's
   Disable Job / Delete Job treatment for Archive and Delete here. */
const resumeActionMenuItemClass = 'group w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700';
const resumeActionMenuItemRedClass = 'group w-full flex items-center gap-2 px-3 py-2 text-sm text-destructive';
const RESUME_DRAG_TYPE = 'RESUME';

/* Geometry for the portalled ⋮ menu — mirrors FolderTree's folder-actions
   menu. Right-aligned to its trigger, w-52 (208px). */
const ACTION_MENU_WIDTH = 208; // w-52
const ACTION_MENU_GAP = 4; // matches the old mt-1/mb-1 spacing
const ACTION_MENU_EDGE = 8; // smallest gap left to any viewport edge
/* Never shrink below this, even in a sliver of space: the "Actions" heading
   plus one scrollable option still has to be readable. */
const ACTION_MENU_MIN_HEIGHT = 120;

/* True while the ⋮ button is still painted — inside every scrolling ancestor's
   box and inside the viewport. Checked against the trigger's midpoint, so a
   row half-slid under `.tf-table-shell`'s sticky header still counts as its
   own row; once it is past that, there is nothing left to anchor to and the
   menu is dismissed rather than left pointing at empty space. */
function isActionTriggerVisible(trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const midY = rect.top + rect.height / 2;
  const midX = rect.left + rect.width / 2;
  if (midY < 0 || midY > window.innerHeight || midX < 0 || midX > window.innerWidth) return false;
  for (let node = trigger.parentElement; node; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (!/(auto|scroll|hidden|clip|overlay)/.test(`${style.overflowY} ${style.overflowX}`)) continue;
    const box = node.getBoundingClientRect();
    // A zero-sized ancestor (a display-contents wrapper, say) clips nothing.
    if (box.width === 0 && box.height === 0) continue;
    if (midY < box.top || midY > box.bottom || midX < box.left || midX > box.right) return false;
  }
  return true;
}

interface DragItem {
  id: string;
  ids: string[];
}

interface DraggableResumeRowProps {
  resume: Resume;
  selectedResumes: string[];
  children: React.ReactNode;
  className?: string;
  onViewDetails?: (resume: Resume) => void;
  draggable?: boolean;
  /** Given, the row accepts a dropped row and reports where it landed. */
  onReorder?: (item: DragItem, targetId: string) => void;
  /** True for a resume locked out of every action (e.g. its email matches an
   *  existing team member) — drag-to-move is an action too, so it is pulled
   *  out of the drag source entirely rather than just losing its handle. */
  dragDisabled?: boolean;
}

function DraggableResumeRow({ resume, selectedResumes, children, className, onViewDetails, draggable = true, onReorder, dragDisabled = false }: DraggableResumeRowProps) {
  const [{ isDragging }, drag, preview] = useDrag<DragItem, void, { isDragging: boolean }>({
    type: RESUME_DRAG_TYPE,
    canDrag: !dragDisabled,
    item: () => ({
      id: resume.id,
      // If current resume is selected, drag all selected resumes; otherwise just this one
      ids: selectedResumes.includes(resume.id) ? selectedResumes : [resume.id],
    }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  /* The row is a drop target as well as a drag source, so the same grip both
     moves a resume into a folder (the folder tree takes the drop) and reorders
     it here (a row takes the drop). Dropping a row onto itself does nothing. */
  const [{ isOver }, drop] = useDrop<DragItem, void, { isOver: boolean }>({
    accept: RESUME_DRAG_TYPE,
    canDrop: (item) => !!onReorder && !item.ids.includes(resume.id),
    drop: (item) => onReorder?.(item, resume.id),
    collect: (monitor) => ({
      isOver: monitor.isOver() && monitor.canDrop(),
    }),
  });

  const rowRef = (node: HTMLTableRowElement | null) => {
    if (draggable) preview(node);
    if (onReorder) drop(node);
  };

  return (
    <tr {...((onViewDetails) ? clickableRowProps : {})}
      ref={rowRef}
      className={`${className} ${isDragging ? 'opacity-50' : ''} ${
        isOver ? 'ring-2 ring-inset ring-brand-blue/60' : ''
      } ${onViewDetails ? 'cursor-pointer' : ''}`}
      data-row-selected={selectedResumes.includes(resume.id)}
      /* `detail > 1`: the second click of a double-click. Archive/Unarchive
         close their menu or confirm on the first click, so the second one
         lands on whatever row was underneath and opened that resume. */
      onClick={onViewDetails ? (e) => { if (e.detail > 1) return; onViewDetails(resume); } : undefined}
    >
      {/* Drag handle — pinned with the tick column, same solid background.
          Its width is pinned to exactly 40px (and the tick column starts at
          left-10 to match): the grip needs 40px to render, so a narrower
          declared width let the ticks overlap the grip and eat the drag. */}
      {draggable && (
        <td
          className={`sticky left-0 z-0 w-10 min-w-[40px] max-w-[40px] px-2 py-3 ${
            selectedResumes.includes(resume.id) ? 'bg-[var(--raw-e7ecf5)] dark:bg-transparent' : 'bg-white group-hover:bg-[var(--raw-f3f5fa)]'
          }`}
        >
          <div ref={drag as unknown as React.Ref<HTMLDivElement>} className="cursor-grab hover:bg-gray-100 rounded p-1 flex items-center justify-center">
            <GripVertical className="w-4 h-4 text-gray-500" />
          </div>
        </td>
      )}
      {children}
    </tr>
  );
}

interface ResumeTableProps {
  resumes: Resume[];
  selectedResumes: string[];
  onSelectResume: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onQuickView: (resume: Resume) => void;
  onApplyToJob?: (resume: Resume) => void;
  /** True when Apply to Job applies here but the viewer's permission is off —
   * the menu item stays visible but disabled with this reason instead of firing. */
  onApplyToJobDisabled?: boolean;
  onApplyToJobDisabledReason?: string;
  onDelete?: (id: string) => void;
  onDeleteDisabled?: boolean;
  onDeleteDisabledReason?: string;
  onMoveToFolder?: (resumeIds: string[], folderId: string) => void;
  folders?: Folder[];
  selectionMode?: boolean;
  onApplySelected?: () => void;
  onViewDetails?: (resume: Resume) => void;
  hideCheckboxes?: boolean;
  showTeamMemberBadge?: boolean;
  onVersion?: (resume: Resume) => void;
  highlightQuery?: string;
  onArchive?: (resumeId: string) => void;
  /** True when Archive applies here but the viewer's permission is off — the
   * menu item stays visible but disabled with this reason instead of firing. */
  onArchiveDisabled?: boolean;
  onArchiveDisabledReason?: string;
  /** Row-menu Unarchive — shown INSTEAD of Archive in the Archived Resumes
   *  folder or on an archived row. Without it the menu offered "Archive
   *  Resume" on resumes that were already archived. */
  onUnarchive?: (resumeId: string) => void;
  onUnarchiveDisabled?: boolean;
  onUnarchiveDisabledReason?: string;
  disablePagination?: boolean;
  /** 'list': the Job Openings pager (Show N per page · Showing x to y of z ·
   *  Go to · ‹ n / m ›, 5/10/20/40/100) instead of the default Pagination.
   *  Opt-in — the My Resumes / Resume Database pages keep theirs. */
  paginationStyle?: 'default' | 'list';
  isArchivedFolder?: boolean;
  archivedFolderId?: string;
  canShare?: boolean;
  canDownload?: boolean;
  draggable?: boolean;
  /** Lets rows be dragged into a custom order. Needs `draggable`. */
  enableRowReorder?: boolean;
  /** What the custom order belongs to — a folder id, usually. The order is
   *  remembered per scope in this browser; omit it and the order lasts only
   *  as long as the list is mounted. */
  reorderScopeKey?: string;
  /** Resolves a resume's folder id to the folder's display name. Passing it
   *  adds a "Folder" column badging each row with the folder the resume
   *  actually lives in — what an aggregated view (All Resumes) needs to stay
   *  readable, and noise in a view that is already one folder. */
  getFolderName?: (folderId?: string) => string | undefined;
  /** Replaces the built-in "No resumes found" block. Pages whose whole body is
   *  the empty state (My Resumes) pass their own illustrated version; every
   *  other caller keeps the default. */
  emptyState?: React.ReactNode;
  /** Extra classes for the outer wrapper. A dialog hands the table its own
   *  flex row and needs `flex-1 min-h-0 flex flex-col` here so the scroll
   *  shell below can fill exactly that space. Defaults to the page layout. */
  containerClassName?: string;
  /** Extra classes for the scrolling table shell. Pair
   *  `tf-table-shell--fill flex-1 min-h-0` with `containerClassName` inside a
   *  dialog: `.tf-table-shell`'s own `min-height: 400px` would otherwise push
   *  the shell past the dialog body and float its scrollbar over the footer. */
  tableShellClassName?: string;
  /** Phone card list without side padding, for a list that sits straight on
   *  a page panel (Resume Database) so the cards line up with the panel's
   *  content inset. Default keeps the 8px gutter dialogs rely on. */
  flushCards?: boolean;
  /** Width the table takes over from the phone cards: 'lg' (1024px, default)
   *  or 'md' (768px) — the Select Applicants popup shows the table on tablets
   *  too, the same layout as desktop. */
  tableFrom?: 'md' | 'lg';
  /** Drops the header's select-all checkbox (the column stays for the row
   *  ticks) — for callers that put the Job Openings "Select All ▾" menu in
   *  their own toolbar instead. */
  hideHeaderSelectAll?: boolean;
  /** Reports the ids of the rows on the current page, so a toolbar
   *  "Select all on this page" can act on exactly what is shown. */
  onPageItemsChange?: (ids: string[]) => void;
  /** Page / page size to start on (a list kept across a round trip). Defaults
   *  to page 1 and the style's default size. */
  initialPage?: number;
  initialItemsPerPage?: number;
  /** Reports the page and page size whenever either changes (and on mount),
   *  so a caller can save them. */
  onPaginationChange?: (page: number, itemsPerPage: number) => void;
}

const highlightText = (text: string, query: string): React.ReactNode => {
  if (!query || !text) return text;

  // Split query into words for multi-keyword matching (handle both commas and spaces)
  const keywords = query.toLowerCase().replace(/,/g, ' ').split(/\s+/).filter(k => k.length > 0);
  if (keywords.length === 0) return text;

  const escapedKeywords = keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escapedKeywords.join('|')})`, 'gi');

  const parts = text.split(pattern);

  return parts.map((part, index) => {
    const isMatch = keywords.some(k => part.toLowerCase() === k);
    return isMatch ? (
      <mark key={index} className="bg-warning-subtle text-gray-900 px-0.5 rounded">
        {part}
      </mark>
    ) : (
      part
    );
  });
};

export default function ResumeTable({
  resumes,
  selectedResumes,
  onSelectResume,
  onSelectAll,
  onQuickView,
  onApplyToJob,
  onApplyToJobDisabled,
  onApplyToJobDisabledReason,
  onDelete,
  onDeleteDisabled,
  onDeleteDisabledReason,
  onMoveToFolder,
  folders,
  selectionMode = false,
  onApplySelected,
  onViewDetails,
  hideCheckboxes = false,
  showTeamMemberBadge = false,
  onVersion,
  highlightQuery,
  onArchive,
  onArchiveDisabled,
  onArchiveDisabledReason,
  onUnarchive,
  onUnarchiveDisabled,
  onUnarchiveDisabledReason,
  disablePagination = false,
  paginationStyle = 'default',
  isArchivedFolder = false,
  archivedFolderId,
  canShare = false,
  canDownload = true,
  draggable = true,
  enableRowReorder = false,
  reorderScopeKey,
  getFolderName,
  emptyState,
  containerClassName = 'flex-1',
  tableShellClassName = '',
  flushCards = false,
  tableFrom = 'lg',
  hideHeaderSelectAll = false,
  onPageItemsChange,
  initialPage,
  initialItemsPerPage,
  onPaginationChange,
}: ResumeTableProps) {
  const router = useRouter();
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  /* The ⋮ menu used to be absolutely positioned inside `.tf-table-shell`,
     which is `overflow-auto` — clipping the menu on the last few rows
     regardless of z-index, since overflow clipping isn't something z-index
     can escape. It is portalled to the body now (same fix as FolderTree's
     folder-actions menu) and placed against the viewport from the trigger's
     own coordinates.

     The trigger is held as the element, not as the DOMRect it had when it was
     clicked. A rect captured once goes stale the moment anything scrolls under
     it, which is exactly the case this menu is opened in — scroll the table,
     then hit the ⋮ of a row near its top — and left the panel stranded beside
     the wrong row, overlapping the sticky header. Keeping the element lets
     every reposition re-read `getBoundingClientRect()`, so the menu tracks its
     own row for as long as that row is on screen. */
  const actionTriggerRef = useRef<HTMLElement | null>(null);
  const [actionMenuPosition, setActionMenuPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);
  /* The scrolling option list, separate from the panel: the "Actions" heading
     sits outside it so it can never scroll out of view, and its `scrollHeight`
     is what gives the panel's natural height back once a `maxHeight` has been
     applied. */
  const actionMenuListRef = useRef<HTMLDivElement | null>(null);
  const [versionHistoryResume, setVersionHistoryResume] = useState<Resume | null>(null);
  /** Set while the version history is being fetched for the Files column. */
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showMoveToFolderModal, setShowMoveToFolderModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [selectedResumeForAction, setSelectedResumeForAction] = useState<Resume | null>(null);

  const closeActionMenu = useCallback(() => {
    actionTriggerRef.current = null;
    setOpenActionMenu(null);
    setActionMenuPosition(null);
  }, []);

  // Same outside-click close behavior as the Job Openings three-dot menu.
  useEffect(() => {
    const handleClickOutside = () => {
      if (openActionMenu) {
        closeActionMenu();
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [openActionMenu, closeActionMenu]);

  // Esc closes the menu the same way an outside click does.
  useEffect(() => {
    if (!openActionMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeActionMenu();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [openActionMenu, closeActionMenu]);

  /* Right-aligned to the trigger, dropping below it when there's room and
     flipping above when there isn't, clamped away from every viewport edge.

     Height comes from the option list's `scrollHeight`, not the panel's
     `offsetHeight`: once a `maxHeight` has been applied, `offsetHeight` *is*
     that cap, so measuring it again would ratchet the menu smaller on every
     reposition until it collapsed. */
  const positionActionMenu = useCallback(() => {
    const trigger = actionTriggerRef.current;
    const menu = actionMenuRef.current;
    if (!trigger || !menu) return;

    const anchor = trigger.getBoundingClientRect();
    const list = actionMenuListRef.current;
    const naturalHeight = list
      ? menu.offsetHeight - list.clientHeight + list.scrollHeight
      : menu.offsetHeight;

    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const spaceBelow = viewportH - anchor.bottom - ACTION_MENU_GAP - ACTION_MENU_EDGE;
    const spaceAbove = anchor.top - ACTION_MENU_GAP - ACTION_MENU_EDGE;
    const flipUp = naturalHeight > spaceBelow && spaceAbove > spaceBelow;
    const maxHeight = Math.max(ACTION_MENU_MIN_HEIGHT, flipUp ? spaceAbove : spaceBelow);
    const clampedHeight = Math.min(naturalHeight, maxHeight);

    const top = flipUp
      ? Math.max(ACTION_MENU_EDGE, anchor.top - ACTION_MENU_GAP - clampedHeight)
      : Math.min(anchor.bottom + ACTION_MENU_GAP, viewportH - ACTION_MENU_EDGE - clampedHeight);
    const left = Math.min(
      Math.max(ACTION_MENU_EDGE, anchor.right - ACTION_MENU_WIDTH),
      viewportW - ACTION_MENU_EDGE - ACTION_MENU_WIDTH,
    );

    setActionMenuPosition(prev =>
      prev && prev.top === top && prev.left === left && prev.maxHeight === maxHeight
        ? prev
        : { top, left, maxHeight },
    );
  }, []);

  // Measured in a layout effect so the corrected position lands before paint —
  // the panel renders `visibility: hidden` until it has one, so it never
  // flashes at the unmeasured spot.
  useLayoutEffect(() => {
    if (!openActionMenu) return;
    positionActionMenu();
  }, [openActionMenu, positionActionMenu]);

  /* Fixed coordinates go stale the moment anything scrolls under them. The
     menu follows its row instead of being dismissed — that row's ⋮ is what was
     clicked, and dropping the menu on the first stray wheel tick is its own
     annoyance — and only closes once the row has scrolled out of the table's
     visible box, where there is no longer a row to point at. Capture phase, to
     catch `.tf-table-shell`'s own scrolling as well as the page's; coalesced
     into one frame so a fast scroll doesn't re-measure per event. */
  useEffect(() => {
    if (!openActionMenu) return;
    let frame = 0;
    const track = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const trigger = actionTriggerRef.current;
        if (!trigger) return;
        if (!isActionTriggerVisible(trigger)) {
          closeActionMenu();
          return;
        }
        positionActionMenu();
      });
    };
    window.addEventListener('scroll', track, true);
    window.addEventListener('resize', track);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', track, true);
      window.removeEventListener('resize', track);
    };
  }, [openActionMenu, positionActionMenu, closeActionMenu]);

  /* Custom row order. Only ids are kept — the rows themselves come from the
     parent on every fetch — and ids the saved order doesn't mention keep their
     natural position at the end, so newly uploaded resumes still appear. */
  const rowOrderEnabled = draggable && enableRowReorder;
  const orderStorageKey = reorderScopeKey ? `resumeTableOrder:${reorderScopeKey}` : null;
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);

  // A different folder is a different order; read its own on arrival.
  useEffect(() => {
    if (!rowOrderEnabled) return;
    if (!orderStorageKey) {
      setCustomOrder(null);
      return;
    }
    try {
      const saved = localStorage.getItem(orderStorageKey);
      setCustomOrder(saved ? JSON.parse(saved) : null);
    } catch {
      setCustomOrder(null);
    }
  }, [orderStorageKey, rowOrderEnabled]);

  const orderedResumes = useMemo(() => {
    if (!rowOrderEnabled || !customOrder?.length) return resumes;
    const rank = new Map(customOrder.map((id, index) => [id, index]));
    // Stable: anything unranked keeps the order the parent sent it in, after
    // the ranked rows.
    return [...resumes].sort((a, b) => {
      const ra = rank.has(a.id) ? (rank.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(b.id) ? (rank.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }, [resumes, customOrder, rowOrderEnabled]);

  /* A row was dropped on another row: the dragged rows move to where the
     target sits — before it when they came from below, after it when they came
     from above, which is what "drag it there" looks like either way. */
  const handleRowReorder = (item: DragItem, targetId: string) => {
    const base = orderedResumes.map(r => r.id);
    const draggedIds = item.ids.filter(id => base.includes(id));
    if (draggedIds.length === 0 || draggedIds.includes(targetId)) return;

    const targetIndex = base.indexOf(targetId);
    const firstDraggedIndex = Math.min(...draggedIds.map(id => base.indexOf(id)));
    const rest = base.filter(id => !draggedIds.includes(id));
    const restTargetIndex = rest.indexOf(targetId);
    const insertAt = firstDraggedIndex > targetIndex ? restTargetIndex : restTargetIndex + 1;
    const next = [...rest.slice(0, insertAt), ...draggedIds, ...rest.slice(insertAt)];

    setCustomOrder(next);
    if (orderStorageKey) {
      try {
        localStorage.setItem(orderStorageKey, JSON.stringify(next));
      } catch {
        // A full or blocked store just costs the order on the next visit.
      }
    }
  };

  const {
    paginatedItems: paginatedItemsFromHook,
    currentPage,
    totalPages,
    itemsPerPage,
    goToPage,
    changeItemsPerPage,
    totalItems,
    startIndex,
    endIndex,
  } = usePagination({
    items: orderedResumes,
    initialItemsPerPage: initialItemsPerPage ?? (paginationStyle === 'list' ? 20 : 25),
    initialPage,
  });
  // A restored start page is held until rows exist, so an empty first render
  // (rows still loading) does not clamp it back to page 1.
  const holdInitialPageRef = useRef((initialPage ?? 1) > 1);

  /* Keep the current page inside the row set. `usePagination` holds the page
     number on its own and never re-clamps it when `items` shrinks, so
     narrowing the list from underneath it — picking a smaller folder, typing
     a search — would leave the page pointing past the end and render an empty
     table with no way back except the pager. No effect when the parent
     paginates server-side. */
  useEffect(() => {
    if (holdInitialPageRef.current && totalPages === 0) return;
    holdInitialPageRef.current = false;
    if (!disablePagination && currentPage > 1 && currentPage > totalPages) {
      goToPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disablePagination, currentPage, totalPages]);

  useEffect(() => {
    onPaginationChange?.(currentPage, itemsPerPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage]);

  // When pagination is disabled (server-side pagination), render all passed items
  const paginatedItems = disablePagination ? orderedResumes : paginatedItemsFromHook;

  // Current page's ids, for a caller's toolbar "Select all on this page".
  const pageIdsKey = paginatedItems.map(r => r.id).join('|');
  useEffect(() => {
    onPageItemsChange?.(pageIdsKey ? pageIdsKey.split('|') : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIdsKey]);

  // A resume whose candidate_email matches an existing team member's login
  // (stored before the upload-time restriction existed) is shown greyed out
  // and locked out of selection and every row action. Gated on
  // showTeamMemberBadge so only the callers that opted in (Resume Database's
  // My Resumes / Internal DB views) apply it.
  const isBlockedResume = (r: Resume): boolean =>
    showTeamMemberBadge && !!(r.is_tenant_user_email ?? r.isTenantUserEmail);

  // Header checkbox state must reflect the VISIBLE rows only — selections in
  // other folders/pages should not flip the header to "indeterminate" or
  // change its onSelectAll behaviour. Blocked rows are never selectable, so
  // they are excluded from both the "every" and "some" counts — otherwise a
  // single blocked row on the page would make "select all" permanently
  // un-checkable.
  const selectableResumes = resumes.filter(r => !isBlockedResume(r));
  const allSelected = selectableResumes.length > 0 && selectableResumes.every(r => selectedResumes.includes(r.id));
  const someSelected = !allSelected && selectableResumes.some(r => selectedResumes.includes(r.id));


  /* Always re-fetch, and keep the payload whole. The version comparison reads
     the parsed content of each version — skills, certifications, summary,
     title/company/location — and the row's own `versions` (plus the flattened
     shape this used to build) carry only file metadata, which left the compare
     view with nothing to diff. */
  const handleShowVersionHistory = async (resume: Resume) => {
    setIsLoadingVersions(true);
    // Open the dialog at once; it shows skeleton rows until the versions land.
    setVersionHistoryResume(resume);
    try {
      const versions = await resumeService.getVersions(resume.id);
      // Closed while loading: don't reopen it.
      setVersionHistoryResume((prev) => (prev?.id === resume.id ? { ...resume, versions } : prev));
    } catch (error) {
      setVersionHistoryResume((prev) => (prev?.id === resume.id ? null : prev));
      console.error('Failed to fetch versions:', error);
      showErrorToast(error, "Couldn't load version history", { retry: () => handleShowVersionHistory(resume) });
    } finally {
      setIsLoadingVersions(false);
    }
  };

  /* The dialog writes its own subject and body from the resume it is given,
     so opening it is just naming the resume. */
  const openShareModal = (resume: Resume) => {
    setSelectedResumeForAction(resume);
    setShowShareModal(true);
  };

  const closeShareModal = () => {
    setShowShareModal(false);
    setSelectedResumeForAction(null);
  };

  if (resumes.length === 0) {
    if (emptyState) return <>{emptyState}</>;
    return (
      <NoResumesFoundState />
    );
  }

  return (
    <div className={containerClassName}>
      {/* FIX-008: Desktop Table View - hidden on mobile */}
      {/* The header only sticks against a container that actually scrolls
          vertically. This div was `overflow-x-auto` with no height cap, so it
          grew to fit every row and never scrolled — `sticky top-0` had nothing
          to stick to, and the header scrolled away with the page. Capping the
          height makes the rows scroll inside it and pins the header. */}
      <div className={`hidden ${tableFrom === 'md' ? 'md:block' : 'lg:block'} overflow-auto max-h-[calc(100dvh-24rem)] tf-table-shell ${tableShellClassName}`}>
        <table className="w-full min-w-[1280px] table-auto">
        {/* Background goes on the cells, not just <thead>: with separate cell
            backgrounds the rows would otherwise show through as they pass under. */}
        {/* Above the pinned column, whose cells sit at z-0: a pinned cell only
            has to beat the ordinary columns sliding under it sideways, and a
            positioned cell already paints above those at the same z. Anything
            higher there raced this header on the way past and won, hiding the
            select-all box behind the first row's checkbox. */}
        <thead className="sticky top-0 z-30 [&_th]:bg-white dark:[&_th]:bg-[var(--surface)] [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-[var(--border)]">
          <tr>
            {/* Drag handle column — pinned too, so it stays beside the ticks.
                Same hard 40px as the body cell. */}
            {draggable && (
              <th className="tf-th-cell sticky left-0 z-20 w-10 min-w-[40px] max-w-[40px] tf-th">
                <span className="sr-only">Drag</span>
              </th>
            )}
            {!hideCheckboxes && (
              /* The box, half-ticked when only some rows on the page are in,
                 with the running count beside it — the number is read where
                 the selecting happens. The count sits in a fixed-width slot
                 and `tabular-nums`, so the column doesn't shift as it grows a
                 digit. Pinned, so the ticks stay in view when the table is
                 scrolled sideways. */
              <th className={`sticky text-xs font-semibold text-gray-600 dark:text-slate-300 ${draggable ? 'left-10' : 'left-0'} z-20 w-px whitespace-nowrap px-4 py-3 align-middle border-r border-gray-200`}>
                {hideHeaderSelectAll ? (
                  <span className="sr-only">Select</span>
                ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={input => {
                      if (input) input.indeterminate = someSelected;
                    }}
                    onChange={(e) => onSelectAll(e.target.checked)}
                    className="rounded border-gray-300 text-brand-blue focus:ring-brand-blue/40"
                    aria-label={allSelected ? 'Unselect all resumes on this page' : 'Select all resumes on this page'}
                    title={allSelected ? 'Unselect all resumes on this page' : 'Select all resumes on this page'}
                  />
                  <span
                    className="inline-block w-8 tf-caption tabular-nums"
                    title={`${selectedResumes.length} resume${selectedResumes.length !== 1 ? 's' : ''} selected`}
                  >
                    {selectedResumes.length > 0 ? `(${selectedResumes.length})` : ''}
                  </span>
                </div>
                )}
              </th>
            )}
            <th className="tf-th-cell text-left tf-th">
              Candidate Name
            </th>
            <th className="tf-th-cell text-left tf-th">
              CID
            </th>
            <th className="tf-th-cell text-left tf-th">
              Role
            </th>
            <th className="tf-th-cell text-left tf-th">
              Email
            </th>
            <th className="tf-th-cell text-left tf-th">
              Phone
            </th>
            <th className="tf-th-cell text-left tf-th">
              Skills
            </th>
            <th className="tf-th-cell text-left tf-th">
              Experience
            </th>
            {getFolderName && (
              <th className="tf-th-cell text-left tf-th">
                Folder
              </th>
            )}
            <th className="tf-th-cell text-left tf-th">
              Source
            </th>
            <th className="tf-th-cell text-left tf-th">
              Upload Date
            </th>
            <th className="tf-th-cell text-left tf-th">
              Uploaded By
            </th>
            <th className="tf-th-cell text-left tf-th">
              Files
            </th>
            <th className="tf-th-cell w-[76px] min-w-[76px] max-w-[76px] text-right tf-th tf-sticky-col">
              Actions
            </th>
          </tr>
        </thead>
        {/* `divide-y` rules between rows only, which left the last row's lower
            edge open against the shell's reserved height. The last-child rule
            closes the table off. */}
        <tbody className="bg-white divide-y divide-gray-200 [&>tr:last-child>td]:border-b [&>tr:last-child>td]:border-gray-200 dark:[&>tr:last-child>td]:border-[var(--border)]">
          {paginatedItems.map((resume) => {
            const isBlocked = isBlockedResume(resume);
            return (
            <DraggableResumeRow
              key={resume.id}
              resume={resume}
              selectedResumes={selectedResumes}
              draggable={draggable}
              onReorder={rowOrderEnabled ? handleRowReorder : undefined}
              dragDisabled={isBlocked}
              /* `group` so the pinned cells can follow the row's hover. */
              className={`group transition-colors ${
                isBlocked
                  ? 'opacity-60 bg-gray-50 grayscale-[0.4]'
                  : `hover:bg-brand-blue/5 ${selectedResumes.includes(resume.id) ? 'bg-brand-blue/10 ring-1 ring-inset ring-brand-blue/20' : ''}`
              }`}
              onViewDetails={isBlocked ? undefined : onViewDetails}
            >
              {!hideCheckboxes && (
                /* Pinned, so it needs a solid background of its own: the row's
                   translucent tint would let the columns underneath show
                   through as they scroll past. The two hexes are that tint
                   flattened onto white. */
                <td
                  className={`sticky ${draggable ? 'left-10' : 'left-0'} z-0 px-4 py-3 align-middle border-r border-gray-200 ${
                    selectedResumes.includes(resume.id)
                      ? 'bg-[var(--raw-e7ecf5)] dark:bg-transparent'
                      : 'bg-white group-hover:bg-[var(--raw-f3f5fa)]'
                  }`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    checked={!isBlocked && selectedResumes.includes(resume.id)}
                    disabled={isBlocked}
                    onChange={() => onSelectResume(resume.id)}
                    title={isBlocked ? 'This email belongs to an existing team member — it cannot be selected.' : undefined}
                    className="rounded border-gray-300 text-brand-blue focus:ring-brand-blue/40 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </td>
              )}
              <td className="tf-td whitespace-nowrap">
                <div className="flex items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      {onViewDetails && !isBlocked ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); if (e.detail > 1) return; onViewDetails(resume); }}
                          className="text-sm font-medium text-brand-blue hover:text-brand-blue-2 hover:underline text-left transition-colors"
                        >
                          {highlightQuery ? highlightText(resume.name, highlightQuery) : resume.name}
                        </button>
                      ) : (
                        <div className="tf-body">
                          {highlightQuery ? highlightText(resume.name, highlightQuery) : resume.name}
                        </div>
                      )}
                      {resume.isArchived && !isArchivedFolder && (
                        <ResumeArchivedBadge label="Archived" />
                      )}
                      {isBlocked && <TeamMemberEmailBadge />}
                    </div>
                  </div>
                </div>
              </td>
              <td className="tf-td whitespace-nowrap tf-body font-mono tabular-nums">
                {resume.candidate_cid
                  ? (highlightQuery ? highlightText(resume.candidate_cid, highlightQuery) : resume.candidate_cid)
                  : <span className="text-gray-500">-</span>
                }
              </td>
              <td className="tf-td whitespace-nowrap tf-body">
                {resume.title
                  ? (highlightQuery ? highlightText(resume.title, highlightQuery) : resume.title)
                  : <span className="text-gray-500">-</span>
                }
              </td>
              <td className="tf-td whitespace-nowrap tf-body">
                {resume.email && resume.email !== 'No email'
                  ? (highlightQuery ? highlightText(resume.email, highlightQuery) : resume.email)
                  : <span className="text-gray-500">-</span>
                }
              </td>
              <td className="tf-td whitespace-nowrap tf-body">
                {(() => {
                  // Show each number on its own line; cap at two when a resume
                  // carries multiple numbers in a single field.
                  const numbers = splitPhoneNumbers(resume.phone, 2);
                  if (numbers.length === 0) {
                    return <span className="text-gray-500">-</span>;
                  }
                  return (
                    <div className="flex flex-col gap-0.5">
                      {numbers.map((num, i) => (
                        <span key={i}>
                          {highlightQuery ? highlightText(num, highlightQuery) : num}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </td>
              <td className="tf-td min-w-[220px] max-w-[260px]">
                {/* `flex-wrap` let a row with longer skill names (or, before
                    SkillsList's own cap, more of them) wrap onto a second
                    line, growing that one row taller than the rest of the
                    table. Capped to one line — SkillsList already limits the
                    visible count, so what's left just needs to not wrap.
                    Chips shrink (and truncate) to make room rather than
                    relying on `overflow-hidden` to cut content off, which
                    clipped whichever element came last — usually the "+N
                    more" badge itself, the one thing that always has to
                    stay on screen. */}
                <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                  {/* Same set the Resume Details "Skills" section shows. Just
                      one chip shown in full — the rest collapse into "+N
                      more" — so a long skill name never competes with a
                      second chip for the row's fixed width. */}
                  <SkillsList
                    skills={getDisplaySkills(resume)}
                    max={1}
                    chipClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20 min-w-0 shrink truncate max-w-[160px]"
                    moreClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs text-brand-blue font-medium hover:bg-brand-blue/10 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    highlight={(s) => (highlightQuery ? highlightText(s, highlightQuery) : s)}
                  />
                </div>
              </td>
              <td className="tf-td whitespace-nowrap tf-body">{resume.experience}</td>
              {getFolderName && (
                <td className="tf-td whitespace-nowrap">
                  {(() => {
                    // The folder the resume actually belongs to — one folder per
                    // resume, so the badge names its single home rather than the
                    // aggregated view it is being listed in.
                    const name = getFolderName(resume.folderId);
                    if (!name) return <span className="tf-body-muted">-</span>;
                    return (
                      <span
                        className="inline-flex max-w-[160px] items-center gap-1 px-2.5 py-1 rounded text-xs bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                        title={name}
                      >
                        <FolderIcon className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{name}</span>
                      </span>
                    );
                  })()}
                </td>
              )}
              <td className="tf-td whitespace-nowrap">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs ring-1 ${
                    resume.source === 'Manual'
                      ? 'bg-brand-cyan/10 text-brand-cyan ring-brand-cyan/20'
                      : 'bg-brand-blue/10 text-brand-blue-2 ring-brand-blue/20'
                  }`}
                >
                  {resume.source === 'Manual' ? (
                    <Upload className="w-3 h-3" />
                  ) : (
                    <Zap className="w-3 h-3" />
                  )}
                  {resume.source}
                </span>
              </td>
              <td className="tf-td whitespace-nowrap tf-body">
                {formatISTDate(resume.uploadDate)}
              </td>
              <td className="tf-td whitespace-nowrap">
                <span className="tf-body">{resume.uploadedBy}</span>
              </td>
              <td className="tf-td whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleShowVersionHistory(resume)}
                    disabled={isLoadingVersions}
                    title="Version history"
                    className="flex items-center gap-1 text-sm text-gray-700 hover:text-brand-blue transition-colors disabled:opacity-50"
                  >
                    <Paperclip className="w-4 h-4" />
                    <span>{resume.attachments}</span>
                  </button>
                  {/* The version (opens its history) with Preview Resume
                      joined to it as an eye — the candidate page's badge. */}
                  <VersionEyeBadge
                    label={`v${resume.version || 1}`}
                    onLabelClick={isLoadingVersions ? undefined : () => handleShowVersionHistory(resume)}
                    labelTitle="Version history"
                    onView={() => onQuickView(resume)}
                    viewLabel="Preview Resume"
                  />
                </div>
              </td>
              <td
                /* No z-index lift while the menu is open: the menu is
                   portalled to <body>, so the cell has nothing to rise above —
                   and raising it past the sticky header's z-11 only made this
                   one white cell paint over the ACTIONS heading. */
                className="w-[76px] min-w-[76px] max-w-[76px] px-3 py-2.5 align-middle whitespace-nowrap tf-sticky-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-end gap-1">
                  {isBlocked ? (
                    <span
                      className="h-7 w-7 flex items-center justify-center text-gray-300 cursor-not-allowed"
                      title="This email belongs to an existing team member — no actions are available."
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </span>
                  ) : selectionMode ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onSelectResume(resume.id);
                        if (onApplySelected) {
                          onApplySelected();
                        }
                      }}
                      icon={<Briefcase className="w-4 h-4" />}
                    >
                      Apply to Job
                    </Button>
                  ) : (
                    <>
                      <div className="relative">
                        <IconButton bare label="More actions"
                          onClick={(e) => {
                            e.stopPropagation();
                            const willOpen = openActionMenu !== resume.id;
                            if (willOpen) {
                              actionTriggerRef.current = e.currentTarget as HTMLElement;
                              setActionMenuPosition(null);
                              setOpenActionMenu(resume.id);
                            } else {
                              closeActionMenu();
                            }
                          }}
                          className="h-7 w-7 flex items-center justify-center bg-white border border-gray-300 rounded-md hover:bg-gray-50 hover:border-gray-400 transition-all"
                        >
                          <MoreVertical className="w-3.5 h-3.5 text-gray-600" />
                        </IconButton>
                        {openActionMenu === resume.id && typeof document !== 'undefined' && createPortal(
                          <div
                            ref={actionMenuRef}
                            /* Tells TableScrollbars a popover is open so it
                               hides the table's custom bars. Without it, the
                               bar's occlusion probe hits this menu, reads its
                               top as the table's visible bottom, and drags the
                               horizontal bar + trough up over the rows. */
                            data-tf-popover
                            /* `fixed` + portal: outside `.tf-table-shell`'s
                               `overflow-auto` box, so the menu is never clipped
                               regardless of z-index — overflow clipping isn't
                               something z-index can escape.

                               A flex column, not one scrolling box: the heading
                               is the non-shrinking first child and only the
                               option list below it scrolls, so "Actions" stays
                               readable at the top of the overlay however little
                               room the menu was given. */
                            className="fixed w-52 flex flex-col bg-white rounded-lg shadow-lg border border-gray-200 z-[9999] overflow-hidden"
                            style={{
                              // Measured before paint by the layout effect;
                              // until then the panel sits at the origin with
                              // `visibility: hidden`, so it is laid out (and so
                              // measurable) without ever being seen there.
                              top: actionMenuPosition?.top ?? 0,
                              left: actionMenuPosition?.left ?? 0,
                              maxHeight: actionMenuPosition?.maxHeight,
                              visibility: actionMenuPosition ? 'visible' : 'hidden',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Same small-caps section label the rest of the
                                app uses (VersionHistoryModal's field headings),
                                so the menu names itself without competing with
                                its own options. */}
                            <div className="flex-none px-3 py-2 border-b border-gray-100 tf-micro-hint uppercase tracking-wider">
                              Actions
                            </div>
                            <div
                              ref={actionMenuListRef}
                              className="flex-1 min-h-0 py-1 overflow-y-auto overscroll-contain"
                            >
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onQuickView(resume);
                                closeActionMenu();
                              }}
                              className={resumeActionMenuItemClass}
                            >
                              <Eye className="w-4 h-4 text-menu-icon-view" />
                              <span className={MENU_ITEM_SCALE_CLASS}>Preview Resume</span>
                            </button>
                            {/* Apply to Job is deliberately absent from this
                                menu. The action still exists on the mobile
                                card and in the bulk actions bar; it was
                                dropped from the ⋮ list only. */}
                            <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (!canDownload) return;
                                  closeActionMenu();
                                  try {
                                    toast.loading('Downloading resume...', { id: 'download' });
                                    const blob = await resumeService.download(resume.id);
                                    const url = window.URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    // Use original filename to preserve file extension (pdf, doc, docx, rtf, txt, etc.)
                                    a.download = resume.fileName || `${resume.name || 'resume'}.${resume.fileType || 'pdf'}`;
                                    document.body.appendChild(a);
                                    a.click();
                                    window.URL.revokeObjectURL(url);
                                    document.body.removeChild(a);
                                    toast.success('Resume downloaded', { id: 'download' });
                                  } catch (error) {
                                    console.error('Download failed:', error);
                                    showErrorToast(error, "Couldn't download the resume", { id: 'download' });
                                  }
                                }}
                                aria-disabled={!canDownload}
                                title={!canDownload ? DOWNLOAD_BLOCKED_MESSAGE : ''}
                                className={!canDownload ? `${resumeActionMenuItemClass} !text-gray-400 cursor-not-allowed opacity-60` : resumeActionMenuItemClass}
                              >
                                <Download className="w-4 h-4 text-menu-icon-download" />
                                <span className={MENU_ITEM_SCALE_CLASS}>Download Resume</span>
                              </button>
                            {/* Share Resume — hidden for now (RESUME_EMAIL_SHARE_ENABLED). */}
                            {RESUME_EMAIL_SHARE_ENABLED && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!canShare) return;
                                openShareModal(resume);
                                closeActionMenu();
                              }}
                              aria-disabled={!canShare}
                              title={!canShare ? 'You do not have permission to share resumes' : ''}
                              className={!canShare ? `${resumeActionMenuItemClass} !text-gray-400 cursor-not-allowed opacity-60` : resumeActionMenuItemClass}
                            >
                              <Share2 className="w-4 h-4 text-menu-icon-share" />
                              <span className={MENU_ITEM_SCALE_CLASS}>Share Resume</span>
                            </button>
                            )}
                            {(isArchivedFolder || resume.isArchived) ? (onUnarchive && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onUnarchiveDisabled) return;
                                  onUnarchive(resume.id);
                                  closeActionMenu();
                                }}
                                aria-disabled={!!onUnarchiveDisabled}
                                title={onUnarchiveDisabled ? (onUnarchiveDisabledReason || 'You do not have permission to unarchive resumes') : ''}
                                className={onUnarchiveDisabled ? `${resumeActionMenuItemClass} !text-gray-400 cursor-not-allowed opacity-60` : resumeActionMenuItemClass}
                              >
                                <ArchiveRestore className="w-4 h-4 text-menu-icon-archive" />
                                <span className={MENU_ITEM_SCALE_CLASS}>Unarchive Resume</span>
                              </button>
                            )) : onArchive && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onArchiveDisabled) return;
                                  setSelectedResumeForAction(resume);
                                  setShowArchiveModal(true);
                                  closeActionMenu();
                                }}
                                aria-disabled={!!onArchiveDisabled}
                                title={onArchiveDisabled ? (onArchiveDisabledReason || 'You do not have permission to archive resumes') : ''}
                                className={onArchiveDisabled ? `${resumeActionMenuItemClass} !text-gray-400 cursor-not-allowed opacity-60` : resumeActionMenuItemClass}
                              >
                                <Archive className="w-4 h-4 text-menu-icon-archive" />
                                <span className={MENU_ITEM_SCALE_CLASS}>Archive Resume</span>
                              </button>
                            )}
                            {onDelete && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onDeleteDisabled) return;
                                  onDelete?.(resume.id);
                                  closeActionMenu();
                                }}
                                aria-disabled={!!onDeleteDisabled}
                                title={onDeleteDisabled ? (onDeleteDisabledReason || RESUME_DELETE_OWNER_ONLY_REASON) : ''}
                                className={onDeleteDisabled ? `${resumeActionMenuItemRedClass} !text-gray-400 cursor-not-allowed opacity-60` : resumeActionMenuItemRedClass}
                              >
                                <Trash2 className="w-4 h-4" />
                                <span className={MENU_ITEM_SCALE_CLASS}>Delete Resume</span>
                              </button>
                            )}
                            </div>
                          </div>,
                          document.body,
                        )}
                      </div>
                    </>
                  )}
                </div>
              </td>
            </DraggableResumeRow>
            );
          })}
        </tbody>
        </table>
      </div>

      {/* FIX-008: Mobile Card View - visible only on mobile */}
      {/* Phones: candidate names a step smaller (~13px semibold) than the job-card title size. */}
      <div className={`${tableFrom === 'md' ? 'md:hidden' : 'lg:hidden'} space-y-3 max-sm:[&_:is(.tf-jdv-title,.tf-jdv-title-wrap,.tf-record-title)]:!text-[0.9375rem] max-sm:[&_:is(.tf-jdv-title,.tf-jdv-title-wrap,.tf-record-title)]:!font-semibold ${flushCards ? 'py-3' : 'px-2'}`}>
        {paginatedItems.map((resume) => {
          const isBlocked = isBlockedResume(resume);
          return (
          <MobileRecordCard
            key={resume.id}
            /* A team member's email: greyed out, not selectable, no actions. */
            className={isBlocked ? '!bg-gray-50 dark:!bg-[var(--surface)] !border-gray-200 dark:!border-[var(--border)] opacity-60 grayscale-[0.4]' : undefined}
            selected={!isBlocked && selectedResumes.includes(resume.id)}
            select={!hideCheckboxes ? (
              <input
                type="checkbox"
                checked={!isBlocked && selectedResumes.includes(resume.id)}
                disabled={isBlocked}
                onChange={() => onSelectResume(resume.id)}
                title={isBlocked ? 'This email belongs to an existing team member — it cannot be selected.' : undefined}
                className="rounded border-gray-300 text-brand-blue focus:ring-brand-blue/40 disabled:cursor-not-allowed disabled:opacity-50"
              />
            ) : undefined}
            title={resume.name}
            badges={(resume.isArchived && !isArchivedFolder) || isBlocked ? (
              <>
                {resume.isArchived && !isArchivedFolder && <ResumeArchivedBadge iconOnly />}
                {isBlocked && <TeamMemberEmailBadge />}
              </>
            ) : undefined}
            /* The role with a briefcase icon (as the AI Interview cards show
               the role), then labelled lines as on the AI Interview Results
               card ("Email: name@…"). Empty values are dropped by the card. */
            meta={[
              { icon: <Briefcase className="w-3.5 h-3.5 flex-shrink-0" />, label: resume.title || null },
            ]}
            fields={[
              { label: 'CID', value: resume.candidate_cid || null },
              { label: 'Email', value: resume.email && resume.email !== 'No email' ? <span className="[overflow-wrap:anywhere]">{resume.email}</span> : null },
              /* Already formatted with its units ("6 years 3 months", "N/A")
                 — shown as-is, as in the table cell. */
              { label: 'Experience', value: resume.experience || null },
            ]}
            actions={
              /* Apply to Job was dropped here too, to match the desktop ⋮
                 menu — the action lives in the bulk actions bar. */
              isBlocked ? (
                <span
                  className="text-xs text-gray-500"
                  title="This email belongs to an existing team member — no actions are available."
                >
                  No actions available
                </span>
              ) : (
                /* The version (opens its history) with the view eye joined to
                   it, as in the table's Files column. */
                <VersionEyeBadge
                  label={`v${resume.version || 1}`}
                  onLabelClick={() => handleShowVersionHistory(resume)}
                  labelTitle="Version history"
                  onView={() => onQuickView(resume)}
                  viewLabel="Preview Resume"
                  size="md"
                />
              )
            }
          >
            {/* One skill pill, then "+N more" in the same pill style (its
                popover lists every skill). One line: a long skill ends in "…"
                rather than wrapping the pill onto two lines. */}
            {getDisplaySkills(resume).length > 0 && (
              <div className="flex items-center gap-1.5 mt-2 min-w-0">
                <SkillsList
                  skills={getDisplaySkills(resume)}
                  max={1}
                  chipClassName="min-w-0 truncate px-2 py-0.5 bg-brand-blue/5 text-brand-blue rounded-full text-xs ring-1 ring-brand-blue/20"
                  moreClassName="shrink-0 whitespace-nowrap px-2 py-0.5 bg-brand-blue/5 text-brand-blue rounded-full text-xs font-medium ring-1 ring-brand-blue/20 hover:bg-brand-blue/10 transition-colors cursor-pointer"
                />
              </div>
            )}
          </MobileRecordCard>
          );
        })}
      </div>

      {!disablePagination && paginationStyle === 'list' && totalItems > 5 && (
        <div className="mt-2 flex-shrink-0">
          {/* compact: 'list' is only used inside the Select Applicants to Score
              popup, where the full-size bar took too much of the dialog. */}
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={totalItems}
            onPageChange={goToPage}
            onItemsPerPageChange={changeItemsPerPage}
            itemLabel="resumes"
            alwaysShow
            compact
          />
        </div>
      )}
      {!disablePagination && paginationStyle !== 'list' && totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={goToPage}
          onItemsPerPageChange={changeItemsPerPage}
        />
      )}
      
      {/* Version history — the same modal AI Talent Match uses, so a candidate's
          versions compare identically wherever they are opened from: per-version
          preview, download, and a diff of one version against the one before it. */}
      {versionHistoryResume && (
        <ResumeVersionsModal
          candidate={{
            id: versionHistoryResume.id,
            name: versionHistoryResume.name,
            resumeId: versionHistoryResume.id,
          }}
          versions={(versionHistoryResume.versions as any[]) || []}
          loading={isLoadingVersions}
          onClose={() => setVersionHistoryResume(null)}
          onApplyToJob={onApplyToJob ? () => {
            if (onApplyToJobDisabled) return;
            setVersionHistoryResume(null);
            onApplyToJob(versionHistoryResume);
          } : undefined}
          onApplyToJobDisabled={onApplyToJobDisabled}
          onApplyToJobDisabledReason={onApplyToJobDisabledReason}
        />
      )}

      {showEditModal && selectedResumeForAction && (
        <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white rounded-xl shadow-2xl max-w-[95vw] sm:max-w-2xl w-full max-h-[90dvh] flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="p-6 border-b border-gray-200 shrink-0 flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-brand-blue rounded-xl flex items-center justify-center shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
                    <Edit3 className="w-5 h-5 text-white" />
                  </div>
                  <h2 className="text-gray-900">Edit Candidate Details</h2>
                </div>
                <p className="tf-body-secondary">
                  Update information for {selectedResumeForAction.name}
                </p>
              </div>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <div className="tf-grid-2">
                <div>
                  <label className="block tf-body mb-2">Full Name</label>
                  <input
                    type="text"
                    defaultValue={selectedResumeForAction.name}
                    className="tf-input"
                  />
                </div>
                <div>
                  <label className="block tf-body mb-2">Job Title</label>
                  <input
                    type="text"
                    defaultValue={selectedResumeForAction.title}
                    className="tf-input"
                  />
                </div>
                <div>
                  <label className="block tf-body mb-2">Email</label>
                  <input
                    type="email"
                    defaultValue={selectedResumeForAction.email}
                    className="tf-input"
                  />
                </div>
                <div>
                  <label className="block tf-body mb-2">Phone</label>
                  <input
                    type="tel"
                    defaultValue={selectedResumeForAction.phone}
                    className="tf-input"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <label className="block tf-body mb-2">Skills (comma separated)</label>
                  <input
                    type="text"
                    defaultValue={selectedResumeForAction.skills.join(', ')}
                    className="tf-input"
                  />
                </div>
                <div>
                  <label className="block tf-body mb-2">Experience</label>
                  <input
                    type="text"
                    defaultValue={selectedResumeForAction.experience}
                    className="tf-input"
                  />
                </div>
                <div>
                  <label className="block tf-body mb-2">Location</label>
                  <input
                    type="text"
                    defaultValue={selectedResumeForAction.location}
                    className="tf-input"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t border-gray-200 shrink-0">
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedResumeForAction(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  toast.success('Candidate details updated successfully');
                  setShowEditModal(false);
                  setSelectedResumeForAction(null);
                }}
                className="flex-1"
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div></ModalA11y>
      )}

      {/* Share Resume — the shared dialog, so the table, the cards and the
          resume page all send a resume the same way. */}
      {showShareModal && selectedResumeForAction && (
        <ShareResumeModal resume={selectedResumeForAction} onClose={closeShareModal} />
      )}


      {showArchiveModal && selectedResumeForAction && (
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
                  Archive {selectedResumeForAction.name}'s resume?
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
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setShowArchiveModal(false);
                  setSelectedResumeForAction(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={async () => {
                  if (onArchive) {
                    onArchive(selectedResumeForAction.id);
                  } else {
                    // Fallback: call API directly
                    try {
                      await archiveResumeToArchivedFolder(selectedResumeForAction.id, selectedResumeForAction.folderId);
                      toast.success('Resume archived successfully');
                    } catch (error) {
                      showErrorToast(error, "Couldn't archive the resume");
                    }
                  }
                  setShowArchiveModal(false);
                  setSelectedResumeForAction(null);
                }}
                icon={<Archive className="w-4 h-4" />}
                className="flex-1"
              >
                Archive
              </Button>
            </div>
          </div>
        </div></ModalA11y>
      )}

    </div>
  );
}
