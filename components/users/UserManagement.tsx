'use client';

import { PageHelp } from '@/components/help/PageHelp';
import { PageHeader } from '@/components/ui/page-header';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft,
  Search,
  Plus,
  Pencil,
  Mail,
  Calendar,
  Clock,
  Loader2,
  UserCog,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  KeyRound,
  Users as UsersIcon,
  UserCheck,
  UserX,
  Send,
  Info,
  ChevronRight,
  Shield,
  X,
  MoreVertical,
  Download,
  Users,
  ChevronDown,
  Activity,
} from 'lucide-react';
import { toast } from 'sonner';
import { friendlyErrorMessage } from '@/lib/utils/friendlyError';
import { showErrorToast } from '@/lib/utils/errorToast';
import { handleUnauthorized, getAccessToken } from '@/lib/services/api';
import rbacService, { formatRoleName } from '@/lib/services/rbacService';
import userService from '@/lib/services/userService';
import { RoleListItem } from '@/lib/types/rbac';
import { useUserLimits } from './UserLimits';
import SeatQuotaCard from './SeatQuotaCard';
import AddSeatsModal from './AddSeatsModal';
const SEATS_BLOCKED_MESSAGE = "Your role can't buy seats or add-ons. Ask the account owner or a Billing Manager.";
import FilterSelect from '@/components/ui/filter-select';
import ListPagination from '@/components/ListPagination';
import { useAuth } from '@/components/providers/AuthProvider';
import { useQuota } from '@/contexts/QuotaContext';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { formatIST } from '@/lib/utils/dateUtils';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { Skeleton } from '@/components/ui/skeleton';
import AppModal from '@/components/ui/app-modal';
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { TABLE_EMPTY_PANEL_CLASS } from '@/lib/constants/tableEmptyPanel';
import { Tooltip } from '@/components/ui/tooltip';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard } from '@/components/ui/mobile-record-card';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { exportRows } from '@/lib/utils/exportUtils';
import { activityLogsHref } from '@/lib/utils/activityLogLinks';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ITEM_SCALE_CLASS, MENU_ITEM_LIGHT_HIGHLIGHT_CLASS, MENU_PANEL_BORDER_CLASS } from '@/lib/constants/menuAnimation';
import { useTableSort, sortRows, ariaSort, SortableHeader, ClearSortChip } from '@/components/ui/sortable-header';
import RoleAccessSummary, { RolePlainSummary } from '@/components/roles/access/RoleAccessSummary';
import { plainSummary, joinList } from '@/lib/permissions/roleInsights';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/components/ui/use-mobile';
import { IllustratedEmptyState, IconTileIllustration } from '@/components/ui/illustrated-empty-state';
import { getPermissionLabel } from '@/lib/constants/permissionCategories';
import RoleEditorModal, { roleCodes } from '@/components/roles/access/RoleEditorModal';
import { AccessByLevel } from '@/components/roles/access/AccessDots';
import { copyBlockedReason } from '@/lib/permissions/moduleLevels';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';

// Access is ROLE-ONLY: a user has exactly one role and everything they can do
// comes from it. There is no per-user permission editing on this page; to give
// someone different access, create (or pick) a role with that access.

/** Max roles per tenant (system roles included) when GET /rbac/roles omits it. */
const DEFAULT_ROLE_LIMIT = 25;

interface ApiUser {
  id: string;
  user_display_id?: string;
  name: string;
  email: string;
  avatar_url?: string | null;
  role: string;  // Role code from RBAC
  role_id?: number | null;
  is_active: boolean;
  last_login?: string;
  created_at?: string;
}
// Default role labels for known roles - RBAC01-07
const defaultRoleLabels: Record<string, string> = {
  tenant_admin: 'Owner',
  admin: 'Admin',
  recruiter: 'Recruiter',
  viewer: 'Viewer',
  billing_manager: 'Billing',
};

// Default badge colors for known roles - RBAC01-07
const defaultRoleBadgeColors: Record<string, string> = {
  tenant_admin: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/25',
  admin: 'bg-brand-blue/[0.06] text-brand-blue ring-brand-blue/15',
  recruiter: 'bg-gray-100 text-gray-700 ring-gray-200 dark:ring-slate-700',
  viewer: 'bg-gray-100 text-gray-700 ring-gray-200 dark:ring-slate-700',
  billing_manager: 'bg-gray-100 text-gray-700 ring-gray-200 dark:ring-slate-700',
};

/** Custom roles: one outlined style, so colour never hints at a status (green = ok, orange = warning). */
const CUSTOM_ROLE_BADGE = 'bg-white text-gray-700 ring-gray-300 dark:bg-transparent dark:text-slate-200 dark:ring-slate-600';

// Get role label - use RBAC name or fallback to defaults
type UserSortKey = 'id' | 'user' | 'role' | 'status' | 'created' | 'lastLogin';

/** "just now" / "5 minutes ago" / "3 days ago" / "2 months ago" / "1 year ago";
 *  null only when unparseable (the caller then shows the full date). */
const relativeTimeFromNow = (iso: string): string | null => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return 'just now';
  const units: [number, string][] = [
    [60, 'minute'],
    [3600, 'hour'],
    [86400, 'day'],
  ];
  if (seconds >= 365 * 86400) {
    const n = Math.floor(seconds / (365 * 86400));
    return `${n} year${n === 1 ? '' : 's'} ago`;
  }
  if (seconds >= 30 * 86400) {
    const n = Math.floor(seconds / (30 * 86400));
    return `${n} month${n === 1 ? '' : 's'} ago`;
  }
  for (let i = units.length - 1; i >= 0; i--) {
    const [size, name] = units[i];
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n === 1 ? '' : 's'} ago`;
    }
  }
  return null;
};

const getRoleLabel =(role: string, availableRoles: RoleListItem[]): string => {
  const rbacRole = availableRoles.find(r => (r.code || '').toLowerCase() === (role || '').toLowerCase());
  // Role names are always shown in CAPITALS (see formatRoleName in rbacService).
  if (rbacRole) return formatRoleName(rbacRole.name);
  return formatRoleName(defaultRoleLabels[(role || '').toLowerCase()] || role || '');
};

// Get role badge color - system roles use default colors, custom roles get distinct colors from palette
const getRoleBadgeColor = (role: string, availableRoles: RoleListItem[]): string => {
  const roleCode = (role || '').toLowerCase();

  // Check if it's a known system role with predefined color
  if (defaultRoleBadgeColors[roleCode]) {
    return defaultRoleBadgeColors[roleCode];
  }

  // Custom roles share one outlined style; other built-in roles stay neutral grey.
  const customRole = availableRoles.find(r => r.code.toLowerCase() === roleCode);
  if (customRole && !customRole.is_system) return CUSTOM_ROLE_BADGE;

  return 'bg-gray-100 text-gray-700 ring-gray-200 dark:ring-slate-700';
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

const INVITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Columns offered in the Users export (CSV / Excel); the user can untick any. */
const USER_EXPORT_HEADERS = ['User ID', 'Name', 'Email', 'Role', 'Role type', 'Status', 'Last active', 'Created'];

/** "Last active" filter, over last_login (the last sign-in). */
type LastActiveFilter = 'any' | 'recent' | 'stale' | 'never';
const LAST_ACTIVE_LABELS: Record<LastActiveFilter, string> = {
  any: 'Any time',
  recent: 'Active in last 30 days',
  stale: 'Not active 30+ days',
  never: 'Never signed in',
};

/* POST /users/sync (seat-count reconcile with the Admin API) used to run on
   every mount of this page. It now runs at most once per USER_SYNC_INTERVAL_MS
   per tab — but any user-list reload after mount (create / edit / activate /
   deactivate / delete / manual refresh all call loadUsers) clears the stamp,
   so the next visit after a change always syncs, as before. */
const USER_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const USER_SYNC_STAMP_KEY = 'tf:usersSync:lastRun';

function userSyncDue(): boolean {
  try {
    const last = Number(sessionStorage.getItem(USER_SYNC_STAMP_KEY));
    return !last || Date.now() - last > USER_SYNC_INTERVAL_MS;
  } catch {
    return true;
  }
}

function markUserSyncRan(): void {
  try { sessionStorage.setItem(USER_SYNC_STAMP_KEY, String(Date.now())); } catch { /* storage unavailable: sync runs every mount */ }
}

function resetUserSyncThrottle(): void {
  try { sessionStorage.removeItem(USER_SYNC_STAMP_KEY); } catch { /* ignore */ }
}

export default function UserManagement() {
  const router = useRouter();
  const { user: currentUser, refreshUser, isLoading: authLoading, canManageUsers: authCanManageUsers, hasPermissionCode, isTenantAdmin: isOwnerForSeats, hasPermission: hasPermissionForSeats } = useAuth();
  // Buying seats needs Subscription & Billing Access (Upgrade Plan), same as the add-on API (2026-11-10).
  const canBuySeats = isOwnerForSeats || hasPermissionForSeats('canUpgradePlan');
  const dialog = useGlobalDialog();

  // Granular action gates. Tenant admins always pass; delegated admins pass when
  // they hold the matching users:* permission. Accept both snake_case (API) and
  // camelCase (AuthProvider) shapes for resilience.
  const _isTenantAdmin = currentUser?.role === 'tenant_admin';
  const _perms: any = currentUser?.permissions || {};
  const canDisableUser = _isTenantAdmin || !!_perms.can_disable_users || !!_perms.canDisableUsers;
  const canUpdateUser = _isTenantAdmin || !!_perms.can_update_users || !!_perms.canUpdateUsers;
  const canCreateUser = _isTenantAdmin || !!_perms.can_create_users || !!_perms.canCreateUsers;
  const canResetPassword = _isTenantAdmin || !!_perms.can_reset_user_password || !!_perms.canResetUserPassword;
  const canForcePwChange = _isTenantAdmin || !!_perms.can_force_password_change || !!_perms.canForcePasswordChange;
  const canAssignRole = _isTenantAdmin || !!_perms.can_assign_roles || !!_perms.canAssignRoles;
  const [users, setUsers] = useState<ApiUser[]>([]);
  // Tenant-wide active/inactive counts from a dedicated fast COUNT query
  // (GET /users/count), used by the Active/Inactive stat cards below instead
  // of `users.filter(...)` — `users` only ever holds the current page of
  // `GET /users` (default page_size=20), so filtering it undercounts any
  // tenant with more users than one page. All three cards (Total too) read
  // only this — `null` until the call resolves, during which they show a
  // placeholder rather than a provisional client tally that then jumps.
  const [userCounts, setUserCounts] = useState<{ active_users: number; inactive_users: number; total_users: number } | null>(null);
  // Total = active + inactive (every account), so the three cards always add up.
  // Active is what counts against the plan's seat limit, so the limit sits on that card.
  const activeUsersCount = userCounts ? userCounts.active_users : users.filter(u => u.is_active).length;
  const inactiveUsersCount = userCounts ? userCounts.inactive_users : users.filter(u => !u.is_active).length;
  const totalUsersCount = activeUsersCount + inactiveUsersCount;
  // The last /users/count call failed — the cards show '—', not a guess.
  const [userCountsFailed, setUserCountsFailed] = useState(false);
  // Bumped per loadUsers, so an older /users/count response can't land last.
  const userCountsSeqRef = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  // The last user-list load failed: show an error + Retry, not "No users found".
  const [loadError, setLoadError] = useState(false);
  // Rows ticked for a bulk action (never the owner or yourself).
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkRoleOpen, setBulkRoleOpen] = useState(false);
  const [bulkRoleId, setBulkRoleId] = useState<number | null>(null);
  // Users whose Active toggle request is in flight — their switch is locked.
  const [togglingUserIds, setTogglingUserIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  // The user whose details row (access, created, last login) is open.
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  // The page always opens on the Total Users list (client request 2026-10-17);
  // clicking a stat card re-filters it. `statusFilter` carries the card that was
  // clicked so the list is pre-filtered.
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  // 'active' = active and has signed in; 'invited' = active, never signed in; 'inactive' = deactivated.
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'invited'>('all');
  const [lastActiveFilter, setLastActiveFilter] = useState<LastActiveFilter>('any');
  // "How User Management works" panel: closed by default.
  const [guideOpen, setGuideOpen] = useState(false);
  const isPhoneSheet = useIsMobile();
  // Role filter (client-side, over the already-loaded users). 'all' or a role code (lowercase).
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [roleTypeFilter, setRoleTypeFilter] = useState<'all' | 'system' | 'custom'>('all');
  const isOverviewCardActive = (filter: typeof statusFilter) => pageView === 'list' && statusFilter === filter;
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  // Click-to-sort table headings. No default sort — the list keeps its server
  // order until a heading is clicked; a sort change jumps back to page 1.
  const userSort = useTableSort<UserSortKey>({ descFirst: ['status', 'created', 'lastLogin'] });
  const userSortWithReset = {
    ...userSort,
    toggleSort: (key: UserSortKey) => {
      userSort.toggleSort(key);
      setCurrentPage(1);
    },
  };
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ApiUser | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Every tenant role with its effective access (permission_codes), loaded once.
  const [availableRoles, setAvailableRoles] = useState<RoleListItem[]>([]);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [roleLimit, setRoleLimit] = useState(DEFAULT_ROLE_LIMIT);
  // Normalised access per role id — computed once per roles load, not per row.
  const roleCodesById = useMemo(
    () => new Map(availableRoles.map((r) => [r.id, roleCodes(r)] as const)),
    [availableRoles],
  );
  const codesOfRole = (role: RoleListItem) => roleCodesById.get(role.id) ?? roleCodes(role);
  // The user's role: by role_id when the API sends it, else by role code.
  const roleOfUser = (u: { role?: string; role_id?: number | null }): RoleListItem | undefined =>
    (u.role_id != null ? availableRoles.find((r) => r.id === u.role_id) : undefined)
    ?? availableRoles.find((r) => (r.code || '').toLowerCase() === (u.role || '').toLowerCase());
  // Add User starts with NO role: the picker is empty until one is chosen.
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [editSelectedRoleId, setEditSelectedRoleId] = useState<number | null>(null);
  const [editOriginalRoleId, setEditOriginalRoleId] = useState<number | null>(null);

  // "Create a role based on <role>" — Role editor (Duplicate) stacked over Add / Edit User.
  const [dupRoleFrom, setDupRoleFrom] = useState<RoleListItem | null>(null);
  const [dupTarget, setDupTarget] = useState<'create' | 'edit'>('create');
  // Same codes the server accepts (rbac.py ROLE_CREATE_ANY); the role editor grants 'Manage'.
  const canCreateRole = hasPermissionCode('roles:create') || hasPermissionCode('settings:permissions_roles');
  const roleLimitReached = availableRoles.length >= roleLimit;


  // RBAC01: User limits hook
  const { limits, isAtLimit, refresh: refreshLimits } = useUserLimits();
  const { quotaData } = useQuota();
  const isTrial = quotaData?.is_trial ?? false;

  // "Invite a new person" from a role's View popup lands here as
  // ?invite=1&role=<id>: open Invite User with that role already picked
  // (same permission / seat checks as the Invite User button). Runs once,
  // after the seat limits load, then clears the query.
  // "N users" on a role card links here as ?roleFilter=<role code>: open the list filtered to that role.
  // Read once, on the first client render (no effect, so no extra render pass).
  const [roleLinkRead, setRoleLinkRead] = useState(false);
  // True when a ?roleFilter= link opened the page, so the saved list state
  // doesn't put back an older role/status/page over the linked one.
  const [roleLinkApplied] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('roleFilter'));
  if (!roleLinkRead && typeof window !== 'undefined') {
    setRoleLinkRead(true);
    const code = new URLSearchParams(window.location.search).get('roleFilter');
    if (code) {
      setRoleFilter(code.toLowerCase());
      setStatusFilter('all');
      setCurrentPage(1);
    }
  }
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('roleFilter')) router.replace('/organization/user-management');
  }, [router]);

  const inviteFromLinkHandled = useRef(false);
  useEffect(() => {
    if (inviteFromLinkHandled.current || !limits || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('invite') !== '1') return;
    inviteFromLinkHandled.current = true;
    const roleId = Number(params.get('role'));
    router.replace('/organization/user-management');
    if (!canCreateUser) {
      toast.error('You do not have permission to invite users');
      return;
    }
    if (isAtLimit) {
      if (isTrial) toast.error('User limit reached. Add-on seat purchases are only available for paid subscriptions. Please upgrade your plan.');
      else if (!canBuySeats) toast.error(`User limit reached. ${SEATS_BLOCKED_MESSAGE}`);
      else setShowAddSeatsModal(true);
      return;
    }
    if (Number.isFinite(roleId) && roleId > 0) setSelectedRoleId(roleId);
    setIsCreateModalOpen(true);
  }, [limits, isAtLimit, isTrial, canCreateUser, router]);

  const [seatQuotaRefreshTrigger, setSeatQuotaRefreshTrigger] = useState(0);
  const [showAddSeatsModal, setShowAddSeatsModal] = useState(false);
  // "All seats in use" notice above the list — focused and flashed when an activation is blocked.
  const seatBannerRef = useRef<HTMLDivElement>(null);
  const [seatBannerFlash, setSeatBannerFlash] = useState(false);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);

  // User details popup (read only): identity, role, status, last login and the role's access.
  const [viewingUser, setViewingUser] = useState<ApiUser | null>(null);

  // Reset Password modal — offers BOTH "email a temp password" and "set directly".
  const [resetPwUser, setResetPwUser] = useState<ApiUser | null>(null);
  const [resetPwMode, setResetPwMode] = useState<'choose' | 'direct'>('choose');
  const [directPw, setDirectPw] = useState('');
  const [directPwConfirm, setDirectPwConfirm] = useState('');
  const [directPwForceChange, setDirectPwForceChange] = useState(true); // default ON — the admin knows this password
  const [directPwShow, setDirectPwShow] = useState(false);
  const [resetPwSubmitting, setResetPwSubmitting] = useState(false);
  const [forcingPwUserId, setForcingPwUserId] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  // The "Email a temporary password" confirm is open — keeps Esc from also closing the Reset popup.
  const [resetPwConfirming, setResetPwConfirming] = useState(false);

  const closeResetPwModal = () => {
    setResetPwUser(null);
    setResetPwMode('choose');
    setDirectPw('');
    setDirectPwConfirm('');
    setDirectPwForceChange(true);
    setDirectPwShow(false);
    setResetPwSubmitting(false);
  };

  const [newUser, setNewUser] = useState({ name: '', email: '' });


  const [emailCheckResult, setEmailCheckResult] = useState<{
    error: string | null;
    available: boolean;
  }>({
    error: null,
    available: true,
  });
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  // The email the last availability check passed for — drives the "✓ Available" line.
  const [emailCheckedFor, setEmailCheckedFor] = useState('');
  const [createErrors, setCreateErrors] = useState<{ name?: string; email?: string }>({});
  const [createDiscardConfirming, setCreateDiscardConfirming] = useState(false);
  const emailCheckTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Current user state (for hiding Edit/Delete buttons on self)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Prevent duplicate fetches in development mode
  const hasFetched = useRef(false);

  // Persist scroll + view state so returning to User Management lands the user
  // where they left off. Re-detect the scroll container when the two-step view
  // flips (cards overview vs. list). The page reset on filter change uses
  // useResetPageOnChange, so the restored page survives the restore.
  const rootRef = useScrollRestoration<HTMLDivElement>('org-user-management', !isLoading, [pageView]);
  const listStateRestored = useListStatePersistence(
    'org-user-management',
    { searchQuery, itemsPerPage, statusFilter, roleFilter, roleTypeFilter, lastActiveFilter, currentPage, pageView, sortKey: userSort.sortKey, sortDir: userSort.sortDir },
    (s) => {
      // The status filter (stat card) is restored too, so coming back lands on
      // the list exactly as left. A ?roleFilter= link wins over the saved filters.
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.itemsPerPage === 'number') setItemsPerPage(s.itemsPerPage);
      if (s.pageView === 'cards' || s.pageView === 'list') setPageView(s.pageView);
      // Column sort (set directly, so it does not jump back to page 1).
      if (s.sortKey === null || (typeof s.sortKey === 'string' && ['id', 'user', 'role', 'status', 'created', 'lastLogin'].includes(s.sortKey))) {
        userSort.setSort?.(s.sortKey, s.sortDir === 'desc' ? 'desc' : 'asc');
      }
      if (roleLinkApplied) return;
      if (s.statusFilter === 'all' || s.statusFilter === 'active' || s.statusFilter === 'inactive' || s.statusFilter === 'invited') setStatusFilter(s.statusFilter);
      // The old "No sign-in 30+ days" tab is now the Last active filter.
      if ((s.statusFilter as string) === 'dormant') setLastActiveFilter('stale');
      if (s.lastActiveFilter === 'any' || s.lastActiveFilter === 'recent' || s.lastActiveFilter === 'stale' || s.lastActiveFilter === 'never') setLastActiveFilter(s.lastActiveFilter);
      if (typeof s.roleFilter === 'string') setRoleFilter(s.roleFilter);
      if (s.roleTypeFilter === 'all' || s.roleTypeFilter === 'system' || s.roleTypeFilter === 'custom') setRoleTypeFilter(s.roleTypeFilter);
      if (typeof s.currentPage === 'number' && s.currentPage >= 1) setCurrentPage(s.currentPage);
    },
  );

  // Permission guard - check if user has access to User Management.
  // Reads the AuthProvider's user (already loaded from /auth/me by the app
  // shell, and refreshed there on permission changes) instead of a second
  // /auth/me round trip. Mirrors the canManageUsers mapping in AuthProvider
  // (which the route guard/menu use): view-only users (can_view_users) may
  // land here too, with reduced capabilities gated further down.
  useEffect(() => {
    // No user once auth settles = signed out; the dashboard layout handles that redirect.
    if (authLoading || !currentUser) return;
    // Store current user ID for hiding Edit/Delete buttons on self
    setCurrentUserId(String(currentUser.id));
    const hasPermission = currentUser.role === 'tenant_admin' || !!authCanManageUsers;
    if (!hasPermission) {
      toast.error('You do not have permission to access User Management');
      router.push('/dashboard');
    }
  }, [authLoading, currentUser?.id, currentUser?.role, authCanManageUsers, router]);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;

    // These don't depend on the Admin API sync below in any way — each
    // fetches straight from this tenant's own DB — so they fire immediately
    // instead of waiting on it. They're what the Users/Active/Inactive count
    // cards actually read; the sync result itself is never rendered anywhere.
    loadUsers({ fromMount: true }); // also refreshes userCounts (see loadUsers)
    loadRoles({ reuseRecent: true });

    // Reconciles this tenant's user count against the external Admin API
    // (two possible remote round trips, each up to 10s) and only ever
    // produces a toast warning on a plan-limit mismatch — it used to be
    // awaited BEFORE the three loads above even started, so the count cards
    // sat on a blank/loading state for as long as that remote call took, for
    // a side effect they don't display. Run concurrently instead.
    const syncWithAdminApi = async () => {
      try {
        const syncResult = await userService.syncUsers();
        // A failed or unconfirmed sync doesn't count: retry on the next visit.
        if (!syncResult.success) resetUserSyncThrottle();
        if (syncResult.synced) {
        } else if (syncResult.error === 'USER_LIMIT_EXCEEDED' && syncResult.upgrade_required) {
          console.warn(`[USER-SYNC] Plan limit exceeded: ${syncResult.message}`);
          toast.warning(
            `User count mismatch: You have ${syncResult.local_count} users but your plan allows ${syncResult.max_seats}. Please upgrade your plan.`,
            { duration: 8000 }
          );
        }
      } catch (error) {
        console.warn('Failed to sync users with Admin API:', error);
        resetUserSyncThrottle();
      }
    };

    if (userSyncDue()) {
      markUserSyncRan();
      syncWithAdminApi();
    }
  }, []);

  // GET /rbac/roles: every role with its effective access (permission_codes),
  // holders and the tenant's role limit. Returns the list so callers can act on
  // the fresh data (e.g. select a role created a moment ago).
  // `reuseRecent` on arrival only; reloads after a role change ask the server.
  const loadRoles = async (opts?: { reuseRecent?: boolean }): Promise<RoleListItem[]> => {
    try {
      const data = await rbacService.getRoles(opts);
      setAvailableRoles(data.roles);
      if (typeof data.role_limit === 'number' && data.role_limit > 0) setRoleLimit(data.role_limit);
      return data.roles;
    } catch (error) {
      // View-only users may lack roles:read; the table then shows roles by name only.
      console.warn('Failed to load roles:', error);
      return [];
    } finally {
      setRolesLoaded(true);
    }
  };

  // A role made from "Create a role based on …": reload roles, pick the new one
  // in the open Add / Edit User popup. Nothing is assigned until Save.
  const handleDupRoleSaved = async (created?: { id: number; name: string }) => {
    setDupRoleFrom(null);
    await loadRoles();
    if (!created) return;
    if (dupTarget === 'edit') setEditSelectedRoleId(created.id);
    else setSelectedRoleId(created.id);
    toast.success(`Role "${formatRoleName(created.name)}" created. Save to assign it.`);
  };
  // Email validation with debounce (500ms)
  const checkEmailAvailability = async (email: string) => {
    if (emailCheckTimeoutRef.current) {
      clearTimeout(emailCheckTimeoutRef.current);
    }

    setEmailCheckResult({ error: null, available: true });
    setEmailCheckedFor('');
    email = email.trim();

    // Skip validation until it looks like a full address
    if (!INVITE_EMAIL_RE.test(email)) {
      setIsCheckingEmail(false);
      return;
    }

    setIsCheckingEmail(true);

    // Debounce - wait 500ms after user stops typing
    emailCheckTimeoutRef.current = setTimeout(async () => {
      try {
        const result = await userService.checkEmailAvailability(email);

        setEmailCheckResult({
          error: result.error,
          available: result.available,
        });
        if (result.available) setEmailCheckedFor(email);
      } catch (error) {
        console.error('Error checking email:', error);
        setEmailCheckResult({
          error: 'Failed to validate email. Please try again.',
          available: false,
        });
      } finally {
        setIsCheckingEmail(false);
      }
    }, 500);
  };

  // `silent`: refetch in the background without swapping the table for the
  // skeleton — for quick in-place edits like the Active toggle.
  const loadUsers = async ({ silent = false, fromMount = false }: { silent?: boolean; fromMount?: boolean } = {}) => {
    if (!silent) setIsLoading(true);
    // Any reload after mount follows a change or a manual refresh: let the next
    // visit run the Admin API user sync again (see USER_SYNC_INTERVAL_MS).
    if (!fromMount) resetUserSyncThrottle();
    // Keep the Active / Inactive / Total count cards in sync on every reload —
    // mount, manual refresh, and after mutations (activate/deactivate/delete/
    // create) that call loadUsers(). Previously userCounts loaded only once on
    // mount, so toggling a user's status left the Inactive/Active cards stale
    // until a manual page refresh. Fired in parallel and independent of the
    // list fetch so it still updates even if the list request fails.
    const countsSeq = ++userCountsSeqRef.current;
    // On arrival, reuse what was read in the last 30 s (e.g. coming back from
    // Usage history); any later reload follows a change and asks the server.
    userService.getUserCounts(fromMount ? { reuseRecent: true } : { fresh: true }).then((counts) => {
      if (countsSeq !== userCountsSeqRef.current) return;
      setUserCounts(counts);
      setUserCountsFailed(false);
    }).catch((error) => {
      if (countsSeq !== userCountsSeqRef.current) return;
      console.warn('Failed to load user counts:', error);
      setUserCountsFailed(true);
    });
    try {
      // One GET /users/paged call through the shared api client (page_size up
      // to 1000, with the matching total) instead of walking GET /users 100 at
      // a time with raw fetch. Search / filters / sort / pagination on this
      // page run client-side over `users` (role-label + permission-pill sorts,
      // excess-seat deactivation and the edit existence check all need every
      // account), so all users are still loaded — seat limits keep this small.
      // Older backend without /users/paged: fall back to the legacy walk.
      const USERS_PAGE_SIZE = 1000;
      const rawUsers: any[] = [];
      try {
        for (let page = 1; page <= 20; page++) {
          const res = await userService.listUsersPaged(
            { page, page_size: USERS_PAGE_SIZE },
            fromMount ? { reuseRecent: true } : { fresh: true },
          );
          const pageUsers: any[] = res.items || [];
          rawUsers.push(...pageUsers);
          if (rawUsers.length >= (res.total ?? 0) || pageUsers.length < USERS_PAGE_SIZE) break;
        }
      } catch (pagedError: any) {
        // Old backend: /users/paged falls into /users/{user_id} -> 422 (not a UUID) or 404.
        if (pagedError?.status !== 404 && pagedError?.status !== 422) throw pagedError;
        rawUsers.length = 0;
        for (let page = 1; page <= 50; page++) {
          const pageUsers: any[] = await userService.listUsers({ page, page_size: 100 });
          rawUsers.push(...pageUsers);
          if (pageUsers.length < 100) break;
        }
      }

      const mappedUsers: ApiUser[] = rawUsers.map((user: any) => ({
        id: user.id.toString(),
        user_display_id: user.user_display_id,
        name: user.name || user.full_name,
        email: user.email,
        avatar_url: user.avatar_url || null,
        role: user.role || 'viewer',
        role_id: typeof user.role_id === 'number' ? user.role_id : null,
        is_active: user.is_active ?? true,
        last_login: user.last_login,
        created_at: user.created_at,
      }));

      setUsers(mappedUsers);
      setLoadError(false);
      // Drop ticks for users that are gone (or became the owner / yourself).
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const keep = new Set(mappedUsers.filter((u) => prev.has(u.id)).map((u) => u.id));
        return keep.size === prev.size ? prev : keep;
      });
    } catch (error: any) {
      console.error('Error loading users:', error);
      showErrorToast(error, "Couldn't load users", { id: 'users-load', retry: () => loadUsers() });
      // Keep the last-loaded rows (if any); the list shows an error + Retry.
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  };

  // "Last active" filter window: 30 days, measured from when the page opened —
  // render stays pure (no Date.now() per render).
  const STALE_MS = 30 * 86400 * 1000;
  const [openedAt] = useState(() => Date.now());
  const matchesLastActive = (u: { last_login?: string | null }, f: LastActiveFilter) => {
    if (f === 'any') return true;
    if (!u.last_login) return f === 'never';
    const age = openedAt - new Date(u.last_login).getTime();
    return f === 'recent' ? age <= STALE_MS : f === 'stale' ? age > STALE_MS : false;
  };
  // Invited, not joined yet: active but has never signed in. (The list API has no
  // invitation status / must_reset_password field, so "never signed in" is the signal.)
  const isInvited = (u: { is_active: boolean; last_login?: string | null }) => u.is_active && !u.last_login;
  const invitedUsersCount = users.filter(isInvited).length;
  // Signed-in active users (Active tab) = all active minus the invited ones.
  const signedInActiveCount = Math.max(0, activeUsersCount - invitedUsersCount);
  // Owner and yourself are never ticked for bulk actions.
  const isSelectable = (u: ApiUser) => (u.role || '').toLowerCase() !== 'tenant_admin' && u.id !== currentUserId;

  const filteredUsers = users.filter(user => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [user.name, user.email, user.user_display_id, getRoleLabel(user.role, availableRoles)]
        .some(v => (v || '').toLowerCase().includes(q));
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && user.is_active && !isInvited(user)) ||
      (statusFilter === 'inactive' && !user.is_active) ||
      (statusFilter === 'invited' && isInvited(user));
    const matchesRole = roleFilter === 'all' || (user.role || '').toLowerCase() === roleFilter;
    const userRole = roleTypeFilter === 'all' ? undefined : roleOfUser(user);
    const matchesRoleType = roleTypeFilter === 'all'
      || (roleTypeFilter === 'system' && !!userRole?.is_system)
      || (roleTypeFilter === 'custom' && !!userRole && !userRole.is_system);
    return matchesSearch && matchesStatus && matchesRole && matchesRoleType && matchesLastActive(user, lastActiveFilter);
  });

  // Role filter options — only roles that some loaded user actually has.
  const roleFilterOptions = Array.from(
    new Map(
      users
        .filter((u) => u.role)
        .map((u) => [(u.role || '').toLowerCase(), getRoleLabel(u.role, availableRoles)] as const),
    ).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  // Anything narrowing the list (search, status pill, role) — drives "N of M" + Clear.
  const isUserListNarrowed = searchQuery.trim() !== '' || statusFilter !== 'all' || roleFilter !== 'all' || roleTypeFilter !== 'all' || lastActiveFilter !== 'any';
  const clearUserFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setRoleFilter('all');
    setRoleTypeFilter('all');
    setLastActiveFilter('any');
    userSort.clearSort?.();
    setCurrentPage(1);
  };
  const hasRoleFilter = roleFilterOptions.length > 1;
  // Role filter dropdown — rendered in two spots (beside search from sm up, on a
  // second line on phones) so the phone search box keeps its full width.
  const renderRoleFilter = (className: string) =>
    hasRoleFilter ? (
      <FilterSelect
        value={roleFilter}
        onChange={(v) => setRoleFilter(v)}
        ariaLabel="Filter by role"
        /* Phones: the list opens centred (JD module menus) but grew to the full screen width
           with a long role name; capped at 16rem so it stays a centred menu and long names
           wrap inside it. `!` beats the centring code's inline max-width. */
        contentClassName="max-sm:!max-w-64"
        options={[
          { value: 'all', label: 'All roles' },
          ...roleFilterOptions.map(([code, label]) => ({ value: code, label: `${label} (${users.filter((u) => (u.role || '').toLowerCase() === code).length})` })),
        ]}
        className={`h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-36 shrink-0 rounded-[6.6px] sm:rounded-[6.6px] px-2 sm:px-2 text-sm transition-colors hover:border-brand-blue/40 sm:w-40 ${
          roleFilter === 'all'
            ? 'border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300'
            : 'border-brand-blue/40 text-brand-blue dark:border-brand-blue/40 dark:text-brand-blue'
        } ${className}`}
      />
    ) : null;

  const renderRoleTypeFilter = (className: string) =>
    hasRoleFilter ? (
      <FilterSelect
        value={roleTypeFilter}
        onChange={(v) => setRoleTypeFilter(v as 'all' | 'system' | 'custom')}
        ariaLabel="Filter by role type"
        options={[
          { value: 'all', label: 'All role types' },
          { value: 'system', label: `System (${users.filter((u) => roleOfUser(u)?.is_system).length})` },
          { value: 'custom', label: `Custom (${users.filter((u) => { const r = roleOfUser(u); return !!r && !r.is_system; }).length})` },
        ]}
        className={`h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-36 shrink-0 rounded-[6.6px] sm:rounded-[6.6px] px-2 sm:px-2 text-sm ${
          roleTypeFilter === 'all'
            ? 'border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300'
            : 'border-brand-blue/40 text-brand-blue dark:border-brand-blue/40 dark:text-brand-blue'
        } ${className}`}
      />
    ) : null;

  // Last active filter (last sign-in), shown beside the role filters.
  const renderLastActiveFilter = (className: string) => (
    <FilterSelect
      value={lastActiveFilter}
      onChange={(v) => setLastActiveFilter(v as LastActiveFilter)}
      ariaLabel="Filter by last active"
      options={(Object.keys(LAST_ACTIVE_LABELS) as LastActiveFilter[]).map((k) => ({
        value: k,
        label: k === 'any' ? 'Last active: any' : `${LAST_ACTIVE_LABELS[k]} (${users.filter((u) => matchesLastActive(u, k)).length})`,
      }))}
      className={`h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-40 shrink-0 rounded-[6.6px] sm:rounded-[6.6px] px-2 sm:px-2 text-sm ${
        lastActiveFilter === 'any'
          ? 'border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300'
          : 'border-brand-blue/40 text-brand-blue dark:border-brand-blue/40 dark:text-brand-blue'
      } ${className}`}
    />
  );

  const sortedUsers = sortRows(filteredUsers, userSort.sortKey, userSort.sortDir, {
    id: (user) => user.user_display_id,
    user: (user) => user.name || user.email,
    role: (user) => getRoleLabel(user.role, availableRoles),
    status: (user) => (user.is_active ? 1 : 0),
    created: (user) => (user.created_at ? new Date(user.created_at).getTime() : null),
    lastLogin: (user) => (user.last_login ? new Date(user.last_login).getTime() : null),
  });

  // Export (CSV / Excel, pick the columns) — the list as filtered and sorted, every page.
  const handleExportUsers = async (format: ExportFileFormat, picked?: string[]) => {
    const all = sortedUsers.map((u) => {
      const r = roleOfUser(u);
      return [
        u.user_display_id || '', u.name || '', u.email || '', getRoleLabel(u.role, availableRoles),
        r ? (r.is_system ? 'System' : 'Custom') : '',
        !u.is_active ? 'Deactivated' : isInvited(u) ? 'Invited' : 'Active',
        u.last_login ? formatIST(u.last_login) : 'Never signed in',
        u.created_at ? formatIST(u.created_at) : '',
      ];
    });
    const keep = USER_EXPORT_HEADERS.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter((i) => i >= 0);
    await exportRows(
      format,
      keep.map((i) => USER_EXPORT_HEADERS[i]),
      all.map((row) => keep.map((i) => row[i])),
      `users-${new Date().toISOString().slice(0, 10)}`,
      { sheetName: 'Users' },
    );
  };

  const paginatedUsers = sortedUsers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Status badge: Active / Inactive / Invited (active, never signed in). Activate
  // and Deactivate live in the row's ⋮ menu.
  const renderUserStatus = (user: (typeof users)[number]) => (
    (user.role || '').toLowerCase() !== 'tenant_admin' && user.id !== currentUserId ? (
      <Badge
        variant={!user.is_active ? 'destructive' : isInvited(user) ? 'info' : 'success'}
        aria-busy={togglingUserIds.has(user.id) || undefined}
        title={isInvited(user) ? 'Invited — has not signed in yet' : undefined}
      >
        {togglingUserIds.has(user.id) && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {!user.is_active ? 'Deactivated' : isInvited(user) ? 'Invited' : 'Active'}
      </Badge>
    ) : (
      <Badge variant={user.is_active ? 'success' : 'destructive'}>
        {user.is_active ? 'Active' : 'Deactivated'}
      </Badge>
    )
  );

  // Row actions — shared by the table (md+) and the phone card list.
  const renderUserActions = (user: (typeof users)[number]) => (
    <div className="flex items-center justify-center gap-1 sm:gap-2">
      {/* User details (read only) — every row, incl. the owner and yourself. */}
      <IconButton
        bare
        label="View details"
        type="button"
        onClick={() => setViewingUser(user)}
        className="p-2 rounded-lg transition-all text-gray-500 dark:text-slate-500 hover:text-brand-blue hover:bg-brand-blue/10 cursor-pointer"
      >
        <Eye className="w-4 h-4" aria-hidden="true" />
      </IconButton>

      {/* Edit / status / invite / passwords in one menu. Not for the owner or yourself. */}
      {(user.role || '').toLowerCase() !== 'tenant_admin' && user.id !== currentUserId && (
        <DropdownMenu>
          <Tooltip content="More actions">
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`More actions for ${user.name || user.email}`}
                className="tf-kebab-btn"
              >
                {forcingPwUserId === user.id || resendingUserId === user.id ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <MoreVertical className="w-4 h-4" />}
              </button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="end" className={`w-64 ${MENU_PANEL_BORDER_CLASS}`} onClick={(e) => e.stopPropagation()}>
            {([
              // Role (and name / email) can be changed while inactive — PUT /users/{id} allows it.
              { key: 'edit', label: 'Edit user', icon: <Pencil className="h-4 w-4 text-brand-blue" />,
                reason: !canUpdateUser ? 'You do not have permission to edit users' : undefined,
                run: () => openEditModal(user) },
              ...(isInvited(user) ? [{ key: 'resend', label: 'Resend invite', icon: <Send className="h-4 w-4 text-brand-blue" />,
                reason: !canUpdateUser ? 'You do not have permission to resend invites' : resendingUserId === user.id ? 'Working…' : undefined,
                run: () => { void handleResendInvite(user); } }] : []),
              { key: 'reset', label: 'Reset password', icon: <KeyRound className="h-4 w-4 text-warning" />,
                reason: !canResetPassword ? 'You do not have permission to reset passwords' : !user.is_active ? 'Activate this user to reset their password' : undefined,
                run: () => { setResetPwMode('choose'); setResetPwUser(user); } },
              { key: 'force', label: 'Force password change', icon: <ShieldAlert className="h-4 w-4 text-brand-orange" />,
                reason: !canForcePwChange ? 'You do not have permission to force a password change' : !user.is_active ? 'Activate this user first' : forcingPwUserId === user.id ? 'Working…' : undefined,
                run: () => { void handleForcePasswordChange(user); } },
              { key: 'status', label: user.is_active ? 'Deactivate user' : 'Activate user',
                icon: user.is_active ? <UserX className="h-4 w-4 text-destructive" /> : <UserCheck className="h-4 w-4 text-success-strong" />,
                reason: !canDisableUser ? 'You do not have permission to activate or deactivate users' : togglingUserIds.has(user.id) ? 'Working…' : undefined,
                note: !user.is_active && isAtLimit ? 'All seats are in use — see the seat notice' : undefined,
                run: () => { void handleToggleActive(user); } },
            ] as { key: string; label: string; icon: React.ReactNode; reason?: string; note?: string; run: () => void }[]).map((a) => (
              <DropdownMenuItem key={a.key} disabled={!!a.reason} onSelect={() => { if (!a.reason) a.run(); }} className={`group items-start ${MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`}>
                <span className="mt-0.5 shrink-0">{a.icon}</span>
                <span className="min-w-0">
                  <span className="block"><span className={MENU_ITEM_SCALE_CLASS}>{a.label}</span></span>
                  {(a.reason || a.note) && <span className="block text-xs text-gray-500 dark:text-slate-400">{a.reason || a.note}</span>}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );

  // Created + Last Login as two lines — icon-only in the xl+ table column
  // (the header names them), labelled under the email / on the phone cards.
  /** Opened under a user (table row or card): what their role can do, when they
   *  were added and when they last signed in. One column on phones, three from sm. */
  const renderUserDetails = (user: (typeof users)[number]) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Access (from role)</div>
        {renderUserAccess(user)}
      </div>
      <div className="min-w-0">
        <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Created</div>
        <div className="flex items-center gap-1.5 text-sm text-gray-700 dark:text-slate-300">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-gray-500 dark:text-slate-500" />
          {formatIST(user.created_at)}
        </div>
      </div>
      {/* The table has a Last sign-in column from lg, so this repeats it only on the cards. */}
      <div className="min-w-0 lg:hidden">
        <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Last Login</div>
        {user.last_login ? (
          <div className="text-sm text-gray-700 dark:text-slate-300">
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-gray-500 dark:text-slate-500" />
              {formatIST(user.last_login)}
            </div>
            <div className="ml-5 text-xs text-gray-500 dark:text-slate-400">{relativeTimeFromNow(user.last_login) ?? ''}</div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-sm italic text-gray-500 dark:text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            Not logged in yet
          </div>
        )}
      </div>
    </div>
  );

  /** Role pill; a system (built-in) role shows a lock — it can't be edited. */
  const renderRoleBadge = (user: (typeof users)[number], sizeClass: string) => {
    const label = getRoleLabel(user.role, availableRoles);
    const role = roleOfUser(user);
    const isSystem = !!role?.is_system;
    // Hover / keyboard focus: a short "Can / Cannot" summary of the role.
    const summary = role ? plainSummary(codesOfRole(role)) : null;
    const tip = (user.role || '').toLowerCase() === 'tenant_admin' ? (
      <span className="block max-w-64 text-left">Account owner: can do everything.</span>
    ) : summary ? (
      <span className="block max-w-64 space-y-1 text-left">
        <span className="block"><b className="font-semibold">Can:</b> {summary.can.length ? joinList(summary.can.slice(0, 4)) + (summary.can.length > 4 ? ` +${summary.can.length - 4} more` : '') : 'only see the dashboard and support'}</span>
        <span className="block"><b className="font-semibold">Cannot:</b> {summary.cannot.length ? joinList(summary.cannot.slice(0, 3)) + (summary.cannot.length > 3 ? ` +${summary.cannot.length - 3} more` : '') : 'nothing is off limits'}</span>
        {isSystem && <span className="block opacity-80">System role (can&apos;t be edited)</span>}
      </span>
    ) : null;
    const badge = (
      <span
        tabIndex={tip ? 0 : undefined}
        aria-label={tip ? `Role: ${label}` : undefined}
        className={`inline-flex max-w-full items-center gap-1 align-middle font-semibold rounded-full ring-1 ring-inset ${sizeClass} ${getRoleBadgeColor(user.role, availableRoles)}`}
      >
        {isSystem && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
        <span className="min-w-0 truncate">{label}</span>
      </span>
    );
    return tip ? <Tooltip content={tip}>{badge}</Tooltip> : badge;
  };

  const toggleUserDetails = (id: string) => setExpandedUserId((cur) => (cur === id ? null : id));
  // A click on the row opens its details, except on its own buttons / toggles / links.
  const isRowControl = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest('button, a, input, select, textarea, label, [role="switch"], [role="checkbox"], [role="menu"], [role="menuitem"]');

  // Empty list: a load error (nothing loaded) gets its own message + Retry,
  // never the "No users found / invite" state.
  const renderUsersEmpty = () =>
    loadError && users.length === 0 ? (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load users"
        description="Something went wrong while loading the user list. Check your connection and try again."
        action={{ label: 'Retry', onClick: () => { void loadUsers(); }, variant: 'secondary' }}
      />
    ) : (
      <EmptyState
        icon={UserCog}
        title="No users found"
        description="Try adjusting your search, or invite a new teammate to get started."
        action={isUserListNarrowed ? { label: 'Clear filters', onClick: clearUserFilters, variant: 'secondary' } : undefined}
      />
    );

  const copyText = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`, { description: text });
    } catch (error) {
      showErrorToast(error, `Couldn't copy ${what.toLowerCase()}`);
    }
  };

  // "You" marker on the signed-in user's own row/card.
  const renderYouTag = (user: (typeof users)[number]) =>
    user.id === currentUserId ? (
      <span className="shrink-0 rounded px-1.5 py-px text-2xs font-semibold bg-gray-100 text-gray-600 ring-1 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
        You
      </span>
    ) : null;

  // Back to page 1 when search / role filters change — but not when the saved
  // ones are put back on return (see the hook).
  useResetPageOnChange([searchQuery, roleFilter, roleTypeFilter, lastActiveFilter], () => setCurrentPage(1), listStateRestored);

  const handleCreateUser = async (addAnother = false) => {
    const name = newUser.name.trim();
    const email = newUser.email.trim();
    const errs: { name?: string; email?: string } = {};
    if (name.length < 2) errs.name = 'Enter the full name (at least 2 characters).';
    if (!INVITE_EMAIL_RE.test(email)) errs.email = 'Enter a valid email address.';
    setCreateErrors(errs);
    if (errs.name || errs.email) return;

    if (!selectedRoleId) {
      toast.error('Please select a role');
      return;
    }

    if (!emailCheckResult.available) {
      toast.error(emailCheckResult.error || 'Email validation failed');
      return;
    }

    const selectedRole = availableRoles.find(r => r.id === selectedRoleId);
    const roleCode = selectedRole?.code || 'viewer';

    setIsSaving(true);
    try {
      const response = await fetch(`${API_URL}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getAccessToken()}`,
        },
        body: JSON.stringify({
          name,
          email,
          // No password — backend generates a temp password and emails the user
          role: roleCode,
          role_id: selectedRoleId,
        }),
      });

      // Handle 401 - logout and redirect
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        if (errorData.detail?.error === 'USER_LIMIT_EXCEEDED') {
          showErrorToast(errorData, "Couldn't create user", {
            description: friendlyErrorMessage(errorData, 'User limit exceeded. Please upgrade your plan.'),
          });
          return;
        }

        if (Array.isArray(errorData.detail)) {
          const validationError = errorData.detail[0];
          if (validationError?.msg) {
            if (validationError.msg.includes('email')) {
              toast.error('Invalid email address. Please check it and try again.');
            } else {
              toast.error(validationError.msg);
            }
          } else {
            toast.error('Validation error. Please check all fields.');
          }
          return;
        }

        showErrorToast({ ...errorData, status: response.status }, "Couldn't create user");
        return;
      }

      // invite_email_sent (newer backends): false = the user was added but the
      // invite email failed. Older backends omit it — then "Invite sent" as before.
      const createdUserData = await response.json().catch(() => ({}));
      if (createdUserData?.invite_email_sent === false) {
        toast.warning(`${name} was added, but the invite email to ${email} didn't send`, {
          description: 'Use "Resend invite" from their row to try again.',
          duration: 10000,
        });
      } else {
        toast.success(`Invite sent to ${email}`, { description: 'They get an email with a sign-in link and a temporary password.' });
      }

      // RBAC02 AC3: surface any dependency the backend force-enabled on top of
      // what was selected (e.g. granting Resume Scoring also enables Resume
      // Upload + Resume Database Access) — see handleUpdateUser for details.
      try {
        if (Array.isArray(createdUserData.dependency_notices)) {
          createdUserData.dependency_notices.forEach((notice: string) => {
            toast.warning(notice);
          });
        }
      } catch {
        // Response body already consumed or not JSON — nothing to surface.
      }

      if (addAnother) {
        // Keep the popup and the role; clear the person for the next invite.
        setNewUser({ name: '', email: '' });
        setCreateErrors({});
        setEmailCheckResult({ error: null, available: true });
        setEmailCheckedFor('');
      } else {
        resetCreateModal();
      }
      refreshLimits(); // Refresh user limits count
      setSeatQuotaRefreshTrigger(prev => prev + 1); // Refresh SeatQuotaCard
      // Small delay to let backend finish RBAC sync before re-fetching
      setTimeout(() => { loadUsers(); refreshUser(); loadRoles(); }, 300);
    } catch (error: any) {
      console.error('Error creating user:', error);
      showErrorToast(error, "Couldn't create user");
    } finally {
      setIsSaving(false);
    }
  };

  const requestCloseCreate = async () => {
    if (createDiscardConfirming) return;
    if (newUser.name.trim() || newUser.email.trim()) {
      setCreateDiscardConfirming(true);
      const discard = await dialog.confirm({
        title: 'Discard this invite?',
        message: 'The name and email you entered will be lost.',
        variant: 'warning',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
      });
      setCreateDiscardConfirming(false);
      if (!discard) return;
    }
    resetCreateModal();
  };

  const resetCreateModal = () => {
    setNewUser({ name: '', email: '' });
    setCreateErrors({});
    setEmailCheckedFor('');
    setSelectedRoleId(null);
    setIsCreateModalOpen(false);
    setEmailCheckResult({ error: null, available: true });
    setIsCheckingEmail(false);
    if (emailCheckTimeoutRef.current) {
      clearTimeout(emailCheckTimeoutRef.current);
    }
  };

  // Edit User shows the user's role and that role's (read-only) access. Nothing
  // to fetch: access comes only from the role, which is already loaded.
  const openEditModal = (user: ApiUser) => {
    setEditingUser(user);
    const roleId = roleOfUser(user)?.id ?? null;
    setEditSelectedRoleId(roleId);
    setEditOriginalRoleId(roleId);
  };

  const [editErrors, setEditErrors] = useState<{ name?: string; email?: string }>({});
  const [editDiscardConfirming, setEditDiscardConfirming] = useState(false);
  const resetEditModal = () => {
    setEditingUser(null);
    setEditSelectedRoleId(null);
    setEditOriginalRoleId(null);
    setEditErrors({});
  };
  // The seats-full notice above the list: scroll to it and flash it, so a blocked
  // activation points somewhere visible (not only a toast).
  const pointToSeatBanner = () => {
    const el = seatBannerRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    setSeatBannerFlash(true);
    window.setTimeout(() => setSeatBannerFlash(false), 2000);
  };

  // POST /users/{id}/resend-welcome — a new invite email with a new temporary password.
  const handleResendInvite = async (user: ApiUser) => {
    if (resendingUserId) return;
    if (!await dialog.confirm({
      title: 'Resend invite',
      message: `Email ${user.email} a new invite? It has a new temporary password — the one in the earlier invite stops working.`,
      variant: 'warning',
      confirmText: 'Resend invite',
      cancelText: 'Cancel',
    })) return;
    setResendingUserId(user.id);
    try {
      const response = await fetch(`${API_URL}/users/${user.id}/resend-welcome`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getAccessToken()}` },
      });
      if (response.status === 401) { handleUnauthorized(); return; }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        showErrorToast({ ...errorData, status: response.status }, "Couldn't resend invite");
        return;
      }
      // email_sent (newer backends): false = the new password was set but the email failed.
      const resent = await response.json().catch(() => ({}));
      if (resent?.email_sent === false) {
        showErrorToast(null, `Couldn't email the invite to ${user.email}`, {
          description: 'The email service failed. Try again in a few minutes.',
        });
      } else {
        toast.success(`Invite re-sent to ${user.email}`);
      }
    } catch (error) {
      console.error('Error resending invite:', error);
      showErrorToast(error, "Couldn't resend invite");
    } finally {
      setResendingUserId(null);
    }
  };

  // Bulk actions: one request per user, in order, with a progress toast and a summary.
  const selectedUsers = users.filter((u) => selectedIds.has(u.id) && isSelectable(u));
  // Checkboxes only when at least one bulk action is allowed.
  const canBulk = canDisableUser || canUpdateUser;
  const toggleSelected = (id: string) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  // Select-all covers the current page's selectable rows.
  const pageSelectable = paginatedUsers.filter(isSelectable);
  const pageAllSelected = pageSelectable.length > 0 && pageSelectable.every((u) => selectedIds.has(u.id));
  const pageSomeSelected = pageSelectable.some((u) => selectedIds.has(u.id));
  const togglePageSelected = () => setSelectedIds((prev) => {
    const next = new Set(prev);
    pageSelectable.forEach((u) => { if (pageAllSelected) next.delete(u.id); else next.add(u.id); });
    return next;
  });
  const renderSelectBox = (user: ApiUser) =>
    isSelectable(user) ? (
      <Checkbox
        checked={selectedIds.has(user.id)}
        onCheckedChange={() => toggleSelected(user.id)}
        disabled={bulkBusy}
        aria-label={`Select ${user.name || user.email}`}
      />
    ) : null;
  const runBulk = async (
    targets: ApiUser[],
    progress: string,
    done: string,
    call: (u: ApiUser) => Promise<Response>,
  ) => {
    if (targets.length === 0) return;
    setBulkBusy(true);
    const toastId = 'users-bulk';
    let ok = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < targets.length; i++) {
        const u = targets[i];
        toast.loading(`${progress} ${i + 1} of ${targets.length}…`, { id: toastId });
        try {
          const res = await call(u);
          if (res.status === 401) { toast.dismiss(toastId); handleUnauthorized(); return; }
          if (res.ok) ok++;
          else failed.push(u.name || u.email);
        } catch {
          failed.push(u.name || u.email);
        }
      }
      toast.dismiss(toastId);
      if (ok > 0) toast.success(`${ok} ${ok === 1 ? 'user' : 'users'} ${done}`);
      if (failed.length > 0) {
        showErrorToast(null, `Couldn't update ${failed.length} ${failed.length === 1 ? 'user' : 'users'}`, {
          description: failed.slice(0, 3).join(', ') + (failed.length > 3 ? ` +${failed.length - 3} more` : ''),
        });
      }
      setSelectedIds(new Set());
      refreshLimits();
      setSeatQuotaRefreshTrigger((prev) => prev + 1);
      loadUsers({ silent: true });
    } finally {
      setBulkBusy(false);
    }
  };
  const postUser = (u: ApiUser, action: 'activate' | 'deactivate' | 'resend-welcome') =>
    fetch(`${API_URL}/users/${u.id}/${action}`, { method: 'POST', headers: { 'Authorization': `Bearer ${getAccessToken()}` } });

  const handleBulkDeactivate = async () => {
    const targets = selectedUsers.filter((u) => u.is_active);
    if (targets.length === 0) { toast.info('The selected users are already inactive'); return; }
    if (!await dialog.confirm({
      title: `Deactivate ${targets.length} ${targets.length === 1 ? 'user' : 'users'}?`,
      message: "They will be signed out and can't sign in until you activate them again. The owner and your own account are never included.",
      variant: 'warning',
      confirmText: 'Deactivate',
      cancelText: 'Cancel',
    })) return;
    await runBulk(targets, 'Deactivating', 'deactivated', (u) => postUser(u, 'deactivate'));
  };

  const handleBulkActivate = async () => {
    const targets = selectedUsers.filter((u) => !u.is_active);
    if (targets.length === 0) { toast.info('The selected users are already active'); return; }
    const free = limits && limits.max_users > 0 ? Math.max(0, limits.max_users - limits.current_users) : Infinity;
    if (isAtLimit || free === 0) {
      pointToSeatBanner();
      toast.error("Can't activate: all seats are in use.");
      return;
    }
    const batch = targets.slice(0, free);
    if (batch.length < targets.length && !await dialog.confirm({
      title: 'Not enough free seats',
      message: `Only ${free} ${free === 1 ? 'seat is' : 'seats are'} free. Activate the first ${batch.length} of the ${targets.length} selected users?`,
      variant: 'warning',
      confirmText: `Activate ${batch.length}`,
      cancelText: 'Cancel',
    })) return;
    await runBulk(batch, 'Activating', 'activated', (u) => postUser(u, 'activate'));
  };

  const handleBulkResend = async () => {
    const targets = selectedUsers.filter(isInvited);
    if (targets.length === 0) { toast.info('None of the selected users is waiting on an invite'); return; }
    if (!await dialog.confirm({
      title: `Resend ${targets.length} ${targets.length === 1 ? 'invite' : 'invites'}?`,
      message: 'Each person gets a new invite with a new temporary password — the one in their earlier invite stops working.',
      variant: 'warning',
      confirmText: 'Resend',
      cancelText: 'Cancel',
    })) return;
    // A 200 whose email failed (email_sent: false) counts as failed in the summary.
    await runBulk(targets, 'Sending invite', 're-invited', async (u) => {
      const res = await postUser(u, 'resend-welcome');
      if (!res.ok) return res;
      const data = await res.clone().json().catch(() => ({}));
      return data?.email_sent === false ? new Response(null, { status: 502 }) : res;
    });
  };

  // PUT /users/{id} with the role only (no name / email, so no verification code).
  const handleBulkChangeRole = async () => {
    const role = availableRoles.find((r) => r.id === bulkRoleId);
    if (!role) return;
    const targets = selectedUsers.filter((u) => roleOfUser(u)?.id !== role.id);
    setBulkRoleOpen(false);
    setBulkRoleId(null);
    if (targets.length === 0) { toast.info(`The selected users already have the ${formatRoleName(role.name)} role`); return; }
    await runBulk(targets, 'Changing role', `moved to ${formatRoleName(role.name)}`, (u) =>
      fetch(`${API_URL}/users/${u.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAccessToken()}` },
        body: JSON.stringify({ role: role.code, role_id: role.id }),
      }),
    );
    loadRoles();
  };

  const handleToggleActive = async (user: ApiUser) => {
    // One request per user at a time — rapid clicks used to fire several.
    if (togglingUserIds.has(user.id)) return;

    // Every toast from this toggle names the user it was about: email · ID underneath.
    const userName = user.name || user.email || 'User';
    const who = { description: [user.email, user.user_display_id || user.id].filter(Boolean).join(' · ') };

    // Deactivating signs the person out of Talent72 — ask first. Activating stays one click.
    if (user.is_active && !await dialog.confirm({
      title: 'Deactivate User',
      message: `Deactivate ${userName}? They will be signed out and can't sign in until you activate them again.`,
      variant: 'warning',
      confirmText: 'Deactivate',
      cancelText: 'Cancel',
    })) return;

    // Pre-check: if activating and already at limit, point at the seat notice too
    if (!user.is_active && isAtLimit) {
      pointToSeatBanner();
      toast.error(`Can't activate ${userName}: user limit exceeded. Please upgrade your plan to activate more users.`, who);
      return;
    }

    // Optimistic: flip the switch now, revert if the server says no.
    const setActive = (isActive: boolean) =>
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, is_active: isActive } : u)));
    const revert = () => setActive(user.is_active);
    setActive(!user.is_active);
    setTogglingUserIds((prev) => new Set(prev).add(user.id));

    try {
      const endpoint = user.is_active ? 'deactivate' : 'activate';
      const response = await fetch(`${API_URL}/users/${user.id}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getAccessToken()}`,
        },
      });

      // Handle 401 - logout and redirect
      if (response.status === 401) {
        revert();
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        revert();
        const errorData = await response.json().catch(() => ({}));
        const title = `Couldn't update ${userName}'s status`;
        if (errorData.detail?.error === 'USER_LIMIT_EXCEEDED') {
          showErrorToast(errorData, title, {
            description: friendlyErrorMessage(errorData, 'User limit exceeded. Please upgrade your plan.'),
          });
        } else if (errorData.detail?.error === 'LAST_ADMIN_DEACTIVATION_BLOCKED') {
          showErrorToast(errorData, title, {
            description: friendlyErrorMessage(errorData, 'You cannot deactivate the last admin user.'),
          });
        } else {
          showErrorToast({ ...errorData, status: response.status }, title);
        }
        return;
      }

      toast.success(`${userName} ${user.is_active ? 'deactivated' : 'activated'}`, who);
      refreshLimits(); // Refresh user limits count
      setSeatQuotaRefreshTrigger(prev => prev + 1); // Refresh SeatQuotaCard
      // Background sync (counts + list) — no skeleton, the switch already moved.
      loadUsers({ silent: true });
    } catch (error: any) {
      revert();
      console.error('Error toggling user status:', error);
      showErrorToast(error, `Couldn't update ${userName}'s status`);
    } finally {
      setTogglingUserIds((prev) => {
        const next = new Set(prev);
        next.delete(user.id);
        return next;
      });
    }
  };

  // Email-a-temp-password flow: rotates a temp password, emails it to the user,
  // and forces a change on next login. No password is ever shown to the admin.
  const handleResetPasswordEmail = async (user: ApiUser) => {
    // Their current password stops working at once — ask before sending.
    setResetPwConfirming(true);
    const ok = await dialog.confirm({
      title: 'Email a temporary password',
      message: `Reset the password for ${user.email} and email them a temporary one? Their current password stops working right away.`,
      variant: 'warning',
      confirmText: 'Send email',
      cancelText: 'Cancel',
    });
    setResetPwConfirming(false);
    if (!ok) return;
    setResetPwSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/users/${user.id}/reset-password`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getAccessToken()}` },
      });
      if (response.status === 401) { handleUnauthorized(); return; }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        showErrorToast({ ...errorData, status: response.status }, "Couldn't reset password");
        return;
      }
      toast.success(`Temporary password emailed to ${user.email}`);
      closeResetPwModal();
    } catch (error: any) {
      console.error('Error resetting password:', error);
      showErrorToast(error, "Couldn't reset password");
    } finally {
      setResetPwSubmitting(false);
    }
  };

  // Direct-set flow: admin types a new password; it applies immediately (no email,
  // no OTP). force-change-on-next-login defaults OFF. Admin hands it over out-of-band.
  const handleSetPasswordDirect = async (user: ApiUser) => {
    if (directPw.length < 8) { toast.error('Password must be at least 8 characters long'); return; }
    if (!/[A-Z]/.test(directPw)) { toast.error('Password must contain an uppercase letter'); return; }
    if (!/[a-z]/.test(directPw)) { toast.error('Password must contain a lowercase letter'); return; }
    if (!/[0-9]/.test(directPw)) { toast.error('Password must contain a number'); return; }
    if (!/[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/.test(directPw)) { toast.error('Password must contain a special character'); return; }
    if (directPw !== directPwConfirm) { toast.error('Passwords do not match'); return; }

    setResetPwSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/users/${user.id}/set-password`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getAccessToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          new_password: directPw,
          require_change_on_next_login: directPwForceChange,
        }),
      });
      if (response.status === 401) { handleUnauthorized(); return; }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        showErrorToast({ ...errorData, status: response.status }, "Couldn't set password");
        return;
      }
      toast.success(`Password updated for ${user.email}`);
      closeResetPwModal();
    } catch (error: any) {
      console.error('Error setting password:', error);
      showErrorToast(error, "Couldn't set password");
    } finally {
      setResetPwSubmitting(false);
    }
  };

  // Force the user to change their password on next login (no rotation, no email).
  const handleForcePasswordChange = async (user: ApiUser) => {
    if (forcingPwUserId) return;
    if (!await dialog.confirm({
      title: 'Force Password Change',
      message: `Require ${user.email} to change their password on next login? Their active sessions will be signed out immediately.`,
      variant: 'warning',
      confirmText: 'Force Change',
      cancelText: 'Cancel',
    })) {
      return;
    }
    setForcingPwUserId(user.id);
    try {
      const response = await fetch(`${API_URL}/users/${user.id}/force-password-change`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getAccessToken()}` },
      });
      if (response.status === 401) { handleUnauthorized(); return; }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        showErrorToast({ ...errorData, status: response.status }, "Couldn't force password change");
        return;
      }
      toast.success(`${user.name || user.email} will be asked to change their password at next sign-in`, { description: user.email });
    } catch (error: any) {
      console.error('Error forcing password change:', error);
      showErrorToast(error, "Couldn't force password change");
    } finally {
      setForcingPwUserId(null);
    }
  };

  const handleDeactivateExcessUsers = async (countToDeactivate: number) => {
    if (!await dialog.confirm({
      title: 'User Limit Exceeded',
      message: `This will deactivate the last created ${countToDeactivate} user(s) to bring your account back within the plan limit.`,
      variant: 'warning',
      confirmText: 'Deactivate Users',
      cancelText: 'Cancel',
    })) return;

    // Exclude owners and the currently logged-in user from auto-deactivation
    const eligible = users.filter(u =>
      u.is_active &&
      u.role !== 'tenant_admin' &&
      u.email !== currentUser?.email
    );

    // Sort descending by numeric part of user_display_id so the most recently created
    // users are deactivated first (e.g. US-004 is newer than US-003).
    const sorted = [...eligible].sort((a, b) => {
      const numA = parseInt(a.user_display_id?.replace(/\D/g, '') || '0', 10);
      const numB = parseInt(b.user_display_id?.replace(/\D/g, '') || '0', 10);
      return numB - numA;
    });

    const toDeactivate = sorted.slice(0, countToDeactivate);

    if (toDeactivate.length === 0) {
      toast.error('No eligible users to deactivate automatically. Please deactivate users manually.');
      return;
    }

    const loadingId = 'deactivate-excess';
    toast.loading(`Deactivating ${toDeactivate.length} user(s)...`, { id: loadingId });

    let succeeded = 0;
    let failed = 0;

    for (const u of toDeactivate) {
      try {
        const res = await fetch(`${API_URL}/users/${u.id}/deactivate`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${getAccessToken()}` },
        });
        if (res.ok) {
          succeeded++;
        } else {
          failed++;
        }
      } catch {
        failed++;
      }
    }

    toast.dismiss(loadingId);
    if (succeeded > 0) toast.success(`${succeeded} user(s) deactivated successfully`);
    if (failed > 0) showErrorToast(null, `Couldn't deactivate ${failed} user(s)`);

    loadUsers();
    refreshLimits();
    setSeatQuotaRefreshTrigger(prev => prev + 1);
  };

  // Name / email / phone edits are confirmed with a code mailed to the user's
  // CURRENT email (backend: app/services/identity_change.py). The first Save
  // returns 202 + requires_otp and applies NOTHING (not even permissions) —
  // this popup collects the code and re-submits the same save with it.
  const [identityOtp, setIdentityOtp] = useState<{ requestId: string; sentTo: string; alreadySent: boolean } | null>(null);
  const [identityOtpCode, setIdentityOtpCode] = useState('');
  const [identityOtpError, setIdentityOtpError] = useState('');
  const [identityOtpBusy, setIdentityOtpBusy] = useState(false);

  // Name / email edits vs the saved user — drives the in-form notice, the
  // Save button label and the "what will change" list in the code popup.
  const editingSavedUser = editingUser ? users.find(u => u.id.toString() === editingUser.id.toString()) : undefined;
  // Invited but never signed in: name / email changes save without a code
  // (the old email is told the invite moved; the new one gets the invite).
  const neverSignedIn = !!editingSavedUser && !editingSavedUser.last_login;
  const identityChanges: { field: string; from: string; to: string }[] = [];
  if (editingUser && editingSavedUser) {
    if ((editingUser.name || '').trim() !== (editingSavedUser.name || '').trim()) {
      identityChanges.push({ field: 'Name', from: editingSavedUser.name || '—', to: editingUser.name || '—' });
    }
    if ((editingUser.email || '').trim().toLowerCase() !== (editingSavedUser.email || '').trim().toLowerCase()) {
      identityChanges.push({ field: 'Email', from: editingSavedUser.email || '—', to: editingUser.email || '—' });
    }
  }
  const hasEditChanges = editSelectedRoleId !== editOriginalRoleId || identityChanges.length > 0;

  // Cancel / Esc with changes asks first; nothing changed closes straight away.
  const requestCloseEdit = async () => {
    if (editDiscardConfirming) return;
    if (hasEditChanges) {
      setEditDiscardConfirming(true);
      const discard = await dialog.confirm({
        title: 'Discard changes?',
        message: 'Your changes to this user will be lost.',
        variant: 'warning',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
      });
      setEditDiscardConfirming(false);
      if (!discard) return;
    }
    resetEditModal();
  };

  const closeIdentityOtp = () => {
    setIdentityOtp(null);
    setIdentityOtpCode('');
    setIdentityOtpError('');
  };

  // Cancel = abandon the change; drop the pending request so it can't block a later save.
  const cancelIdentityOtp = async () => {
    const userId = editingUser?.id;
    closeIdentityOtp();
    if (!userId) return;
    try {
      await fetch(`${API_URL}/users/${userId}/identity-change`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${getAccessToken()}` },
      });
    } catch { /* best effort — a stale request is replaced on the next save anyway */ }
  };

  const resendIdentityOtp = async () => {
    if (!editingUser || !identityOtp) return;
    setIdentityOtpBusy(true);
    setIdentityOtpError('');
    try {
      const res = await fetch(`${API_URL}/users/${editingUser.id}/identity-change/resend`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getAccessToken()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIdentityOtp({ requestId: data.request_id, sentTo: data.sent_to || identityOtp.sentTo, alreadySent: false });
        setIdentityOtpCode('');
        toast.success(`New code sent to ${data.sent_to || identityOtp.sentTo}`);
      } else if (data.detail?.error === 'NO_PENDING') {
        // Expired / used up — start a fresh verification with the same changes.
        await handleUpdateUser();
      } else {
        setIdentityOtpError(data.detail?.message || 'Could not resend the code');
      }
    } finally {
      setIdentityOtpBusy(false);
    }
  };

  const handleUpdateUser = async (otp?: { code: string; requestId: string }, staleRetried = false): Promise<void> => {

    if (!editingUser) {
      toast.error('No user selected for editing. Please try again.');
      return;
    }

    if (!editingUser.id) {
      toast.error('Invalid user data. Please close and reopen the edit dialog.');
      return;
    }

    // Verify the user still exists in the list before attempting update
    // Use toString() comparison to guard against numeric vs string id type mismatch
    const userStillExists = users.some(u => u.id.toString() === editingUser.id.toString());
    if (!userStillExists) {
      toast.error('This user no longer exists or has been removed. Refreshing list...');
      resetEditModal();
      loadUsers();
      return;
    }

    if (!editSelectedRoleId) {
      toast.error('Please select a role');
      return;
    }
    if (!otp) {
      const errs: { name?: string; email?: string } = {};
      const name = (editingUser.name || '').trim();
      const email = (editingUser.email || '').trim();
      if (name.length < 2) errs.name = 'Enter the full name (at least 2 characters).';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email address.';
      setEditErrors(errs);
      if (errs.name || errs.email) return;
    }

    const selectedRole = availableRoles.find(r => r.id === editSelectedRoleId);
    const roleCode = selectedRole?.code || editingUser.role;

    // Access is role-only: the save sends the role, never per-user permissions.
    const selectedRoleIdForSave = editSelectedRoleId;

    const requestBody: any = {
      name: editingUser.name,
      email: editingUser.email,
      role: roleCode,
      role_id: editSelectedRoleId,
    };
    if (otp) {
      requestBody.otp = otp.code;
      requestBody.request_id = otp.requestId;
    }


    setIsSaving(true);
    try {
      const response = await fetch(`${API_URL}/users/${editingUser.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getAccessToken()}`,
        },
        body: JSON.stringify(requestBody),
      });

      // Handle 401 - logout and redirect
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      // Name/email changed: a code was mailed and NOTHING was saved yet.
      if (response.status === 202) {
        const pending = await response.json().catch(() => ({}));
        if (pending.requires_otp) {
          setIdentityOtp({
            requestId: pending.request_id,
            sentTo: pending.sent_to || editingUser.email,
            alreadySent: !!pending.already_sent,
          });
          setIdentityOtpCode('');
          setIdentityOtpError('');
          return;
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        // A leftover unfinished verification (older backends never cleared
        // one, so it blocked every later save): drop it and retry once.
        if (errorData.detail?.error === 'VERIFICATION_PENDING' && !otp && !staleRetried) {
          await fetch(`${API_URL}/users/${editingUser.id}/identity-change`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${getAccessToken()}` },
          }).catch(() => undefined);
          setIsSaving(false);
          return await handleUpdateUser(undefined, true);
        }

        // Wrong / expired code: keep the code popup open and say why.
        const otpErr = errorData.detail?.error;
        if (otp && (otpErr === 'OTP_INVALID' || otpErr === 'OTP_EXPIRED' || otpErr === 'NO_PENDING' || otpErr === 'REQUEST_MISMATCH')) {
          setIdentityOtpError(
            otpErr === 'OTP_INVALID' && errorData.detail?.attempts_left > 0
              ? errorData.detail.message
              : 'This code can no longer be used. Click "Send new code".'
          );
          return;
        }

        console.error('='.repeat(80));
        console.error('[UPDATE USER ERROR] Update failed!');
        console.error('[UPDATE USER ERROR] Status:', response.status);
        console.error('[UPDATE USER ERROR] Status Text:', response.statusText);
        console.error('[UPDATE USER ERROR] Error Data:', JSON.stringify(errorData, null, 2));
        console.error('[UPDATE USER ERROR] User ID that failed:', editingUser.id);
        console.error('='.repeat(80));

        if (errorData.detail?.error === 'LAST_ADMIN_ROLE_CHANGE_BLOCKED') {
          showErrorToast(errorData, "Couldn't update user", {
            description: friendlyErrorMessage(errorData, "You cannot change the last admin user's role."),
          });
        } else {
          showErrorToast({ ...errorData, status: response.status }, "Couldn't update user");
        }
        return;
      }

      // ✅ CRITICAL FIX: Parse response and update user in state immediately
      const updatedUserData = await response.json();

      // Update the user in local state immediately (don't wait for loadUsers)
      setUsers(prevUsers => {
        const updated = prevUsers.map(user =>
          user.id === editingUser.id
            ? {
                ...user,
                ...updatedUserData,
                id: user.id, // ⚠️ PRESERVE string id — API returns numeric id which would cause type mismatch in userStillExists check
                // Keep the old value when the response lacks a field — an
                // undefined role/name/email crashed the list (.toLowerCase()).
                role: updatedUserData.role ?? user.role,
                name: updatedUserData.name ?? user.name,
                email: updatedUserData.email ?? user.email,
                role_id: typeof updatedUserData.role_id === 'number' ? updatedUserData.role_id : (selectedRoleIdForSave ?? user.role_id),
              }
            : user
        );
        return updated;
      });

      closeIdentityOtp();
      const inviteMovedTo = neverSignedIn && editingSavedUser
        && (editingUser.email || '').trim().toLowerCase() !== (editingSavedUser.email || '').trim().toLowerCase()
        ? editingUser.email : null;
      toast.success(inviteMovedTo ? `User updated. Invitation sent to ${inviteMovedTo}.` : 'User updated successfully');

      if (Array.isArray(updatedUserData.dependency_notices)) {
        updatedUserData.dependency_notices.forEach((notice: string) => {
          toast.warning(notice);
        });
      }

      resetEditModal();

      // Refresh current user's session unconditionally — handles WebSocket failures
      // where the permission-updated push never reached the affected user's browser.
      // Small delay lets the backend finish RBAC sync before we re-fetch.
      // Roles reload too: their user counts / holders change with a role move.
      setTimeout(() => {
        Promise.all([refreshUser(), loadUsers(), loadRoles()]);
      }, 300);
    } catch (error: any) {
      console.error('Error updating user:', error);

      // Handle 404 - user not found (deleted or wrong tenant)
      if (error.response?.status === 404) {
        toast.error('User not found. The user may have been deleted or belongs to a different organization. Refreshing list...');
        resetEditModal();
        loadUsers(); // Refresh the list to remove stale data
      } else {
        showErrorToast(error, "Couldn't update user");
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Read-only access by level for a user's role (opened table row + phone cards).
  const renderUserAccess = (user: ApiUser) => {
    const role = roleOfUser(user);
    if (role) return <AccessByLevel codes={codesOfRole(role)} />;
    if ((user.role || '').toLowerCase() === 'tenant_admin') {
      return <span className="text-xs text-gray-500 dark:text-slate-400">Access to everything (account owner)</span>;
    }
    if (!rolesLoaded) return <Skeleton className="h-4 w-32" />;
    return <span className="tf-hint">—</span>;
  };

  /** Role picker options: System roles first, then Custom, each under its heading,
   *  with the role's description as one line under the name. */
  const roleOptions = (roles: RoleListItem[]) =>
    [...roles.filter((r) => r.is_system), ...roles.filter((r) => !r.is_system)].map((r) => ({
      value: String(r.id),
      label: r.name,
      group: r.is_system ? 'System roles' : 'Custom roles',
      description: r.description?.trim() || undefined,
    }));

  /** Add User / Edit User body (prototype `.ux`): details + role on the left,
   *  the chosen role's read-only access on the right. Access is never edited
   *  per person: "Create a role based on …" makes a new role to assign. */
  const renderRoleAccessForm = ({
    fields,
    roleId,
    onRoleChange,
    target,
    personName,
    originalRoleId,
    roleLockedReason,
  }: {
    fields: React.ReactNode;
    roleId: number | null;
    onRoleChange: (id: number) => void;
    target: 'create' | 'edit';
    personName?: string;
    originalRoleId?: number | null;
    /** Set when the viewer may not change the role: picker greyed with this tooltip. */
    roleLockedReason?: string;
  }) => {
    const role = roleId != null ? availableRoles.find((r) => r.id === roleId) ?? null : null;
    const original = originalRoleId != null ? availableRoles.find((r) => r.id === originalRoleId) : undefined;
    const moving = !!(role && original && role.id !== original.id);
    const dupBlockedReason = !canCreateRole
      ? 'You do not have permission to create roles'
      : roleLimitReached
        ? `Role limit reached (${roleLimit}). Delete an unused role first.`
        : !role
          ? 'Choose a role first'
          : copyBlockedReason(role) ?? '';
    return (
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[280px_minmax(0,1fr)] md:gap-7">
        <div className="min-w-0 space-y-4">
          {fields}
          <div>
            <Label className="mb-1.5">
              Role <span className="text-destructive">*</span>
            </Label>
            <div title={roleLockedReason || undefined} className={roleLockedReason ? 'cursor-not-allowed' : ''}>
              <FilterSelect
                value={role ? String(role.id) : ''}
                onChange={(v) => { if (v && !roleLockedReason) onRoleChange(Number(v)); }}
                options={roleOptions(availableRoles)}
                placeholder={rolesLoaded ? 'Choose a role' : 'Loading roles…'}
                ariaLabel="Role"
                disabled={!rolesLoaded || !!roleLockedReason}
                className="w-full sm:w-full data-[size=default]:h-9 sm:data-[size=default]:h-9 py-1 sm:py-1 px-3 sm:px-3 rounded-md sm:rounded-md border-input"
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-500 dark:text-slate-400">
              {moving ? (
                <>
                  <b className="font-semibold text-gray-900 dark:text-slate-100">{personName || 'This user'}</b> moves from {original!.name} to{' '}
                  <b className="font-semibold text-gray-900 dark:text-slate-100">{role!.name}</b> when you save.
                  {(() => {
                    const before = codesOfRole(original!);
                    const after = codesOfRole(role!);
                    const gains = [...after].filter((c) => !before.has(c)).map(getPermissionLabel);
                    const loses = [...before].filter((c) => !after.has(c)).map(getPermissionLabel);
                    const list = (items: string[]) => items.slice(0, 4).join(', ') + (items.length > 4 ? ` +${items.length - 4} more` : '');
                    if (!gains.length && !loses.length) return <span className="mt-1 block">Same access as before.</span>;
                    return (
                      <span className="mt-1.5 block space-y-1">
                        {gains.length > 0 && <span className="block text-success-strong"><b className="font-semibold">Gains:</b> {list(gains)}</span>}
                        {loses.length > 0 && <span className="block text-destructive"><b className="font-semibold">Loses:</b> {list(loses)}</span>}
                      </span>
                    );
                  })()}
                </>
              ) : role ? (
                'To change what this role can do, edit it in Role Management.'
              ) : (
                'What this person can do comes only from their role.'
              )}
            </p>
            {rolesLoaded && availableRoles.length === 0 && (
              <p className="mt-1.5 text-xs text-destructive">No roles available. Create roles in Role Management first.</p>
            )}
          </div>
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-gray-900 dark:text-slate-100">
              <Info className="h-4 w-4 shrink-0 text-brand-blue" />
              Need different access?
            </div>
            <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-slate-400">
              Access is set by roles, not per person. Create a role with the access this person needs, then assign it here.
            </p>
            <button
              type="button"
              aria-disabled={!!dupBlockedReason}
              title={dupBlockedReason || undefined}
              onClick={() => {
                if (dupBlockedReason || !role) return;
                setDupTarget(target);
                setDupRoleFrom(role);
              }}
              className={`mt-2 inline-flex max-w-full items-center gap-1 text-left text-[13px] font-medium ${
                dupBlockedReason
                  ? 'cursor-not-allowed text-gray-500 dark:text-slate-500'
                  : 'text-brand-blue hover:underline dark:text-blue-300'
              }`}
            >
              <span className="min-w-0 truncate">Create a role based on {role ? role.name : 'a role'}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-gray-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40 sm:p-5">
          {role ? (
            <RoleAccessSummary codes={codesOfRole(role)} roleName={role.name} description={role.description} auto={role.auto_enabled_areas} />
          ) : (
            <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-center">
              <Shield className="h-6 w-6 text-muted-foreground dark:text-slate-400" />
              <p className="text-sm font-medium text-gray-700 dark:text-slate-300">Choose a role</p>
              <p className="max-w-xs text-xs text-gray-500 dark:text-slate-400">The role&apos;s access shows here. What a person can do comes only from their role.</p>
            </div>
          )}
        </div>
      </div>
    );
  };
  // Side panel actions: close the panel first (so confirm dialogs aren't stacked
  // under it), then run the same handler as the row's ⋮ menu.
  const runPanelAction = (kind: 'toggle' | 'resend' | 'edit') => {
    const u = viewingUser;
    if (!u) return;
    setViewingUser(null);
    if (kind === 'toggle') void handleToggleActive(u);
    else if (kind === 'resend') void handleResendInvite(u);
    else openEditModal(u);
  };
  // Body of the user details side panel (below).
  const renderUserPanel = (viewingUser: ApiUser) => {
            const role = roleOfUser(viewingUser);
            const isOwner = (viewingUser.role || '').toLowerCase() === 'tenant_admin';
            const isSelf = viewingUser.id === currentUserId;
            const canAct = !isOwner && !isSelf;
            const statusText = !viewingUser.is_active ? 'Deactivated' : isInvited(viewingUser) ? 'Invited' : 'Active';
            return (
              <>
                <div className="border-b border-gray-100 px-5 pb-4 pt-5 pr-12 dark:border-slate-800">
                  <div className="flex min-w-0 items-center gap-3">
                    <NameAvatar name={viewingUser.name} fallback={viewingUser.email} src={viewingUser.avatar_url} userId={viewingUser.id} size="lg" />
                    <div className="min-w-0">
                      <SheetTitle className="truncate text-base font-semibold text-gray-900 dark:text-slate-100" title={viewingUser.name || viewingUser.email}>
                        {viewingUser.name || viewingUser.email}
                      </SheetTitle>
                      <SheetDescription className="truncate text-[13px] text-gray-500 dark:text-slate-400" title={viewingUser.email}>
                        {viewingUser.email}
                      </SheetDescription>
                      {viewingUser.user_display_id && <div className="mt-0.5 font-mono tf-meta">{viewingUser.user_display_id}</div>}
                    </div>
                  </div>
                </div>

                <div className="space-y-5 px-5 py-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="col-span-2 min-w-0">
                      <dt className="tf-meta">Role</dt>
                      <dd className="mt-1">{renderRoleBadge(viewingUser, 'max-w-full px-2.5 py-1 text-xs')}</dd>
                    </div>
                    <div>
                      <dt className="tf-meta">Status</dt>
                      <dd className="mt-1">
                        <Badge variant={!viewingUser.is_active ? 'destructive' : isInvited(viewingUser) && canAct ? 'info' : 'success'}>
                          {canAct ? statusText : (viewingUser.is_active ? 'Active' : 'Deactivated')}
                        </Badge>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="tf-meta">Last sign-in</dt>
                      <dd className="mt-1 text-sm font-medium text-gray-900 dark:text-slate-100" title={viewingUser.last_login ? formatIST(viewingUser.last_login) : undefined}>
                        {viewingUser.last_login
                          ? (relativeTimeFromNow(viewingUser.last_login) ?? formatIST(viewingUser.last_login))
                          : <span className="tf-badge bg-warning-subtle text-warning-strong ring-1 ring-warning-line">Never signed in</span>}
                        {viewingUser.last_login && <span className="block tf-meta font-normal">{formatIST(viewingUser.last_login)}</span>}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="tf-meta">Created</dt>
                      <dd className="mt-1 flex items-center gap-1.5 text-sm text-gray-700 dark:text-slate-300">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
                        {viewingUser.created_at ? formatIST(viewingUser.created_at) : '—'}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <h3 className="mb-1.5 tf-label">What this role can do</h3>
                    {isOwner ? (
                      <p className="text-sm text-gray-600 dark:text-slate-300">The account owner can do everything.</p>
                    ) : role ? (
                      <RolePlainSummary codes={codesOfRole(role)} />
                    ) : !rolesLoaded ? (
                      <Skeleton className="h-16 w-full rounded-xl" aria-busy="true" aria-label="Loading role" />
                    ) : (
                      <p className="text-sm text-gray-500 dark:text-slate-400">This user&apos;s role could not be found.</p>
                    )}
                  </div>

                  {/* Opens Activity Logs → Full History filtered to this person. */}
                  <Link
                    href={activityLogsHref({ user: viewingUser.id, userName: viewingUser.name || viewingUser.email })}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-blue hover:underline"
                  >
                    <Activity className="h-4 w-4" aria-hidden="true" />
                    View activity
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {canAct && (
                  <div className="mt-auto flex flex-wrap gap-2 border-t border-gray-100 px-5 py-4 dark:border-slate-800 max-sm:flex-col-reverse">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={viewingUser.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      aria-disabled={!canDisableUser || togglingUserIds.has(viewingUser.id)}
                      title={!canDisableUser ? 'You do not have permission to activate or deactivate users' : undefined}
                      className={!canDisableUser ? 'opacity-60 cursor-not-allowed' : ''}
                      // eslint-disable-next-line react-hooks/refs -- click handler only; the ref is read in pointToSeatBanner on click, never during render
                      onClick={() => { if (canDisableUser && !togglingUserIds.has(viewingUser.id)) runPanelAction('toggle'); }}
                    >
                      {viewingUser.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                    {isInvited(viewingUser) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Send className="h-4 w-4" />}
                        aria-disabled={!canUpdateUser || !!resendingUserId}
                        title={!canUpdateUser ? 'You do not have permission to resend invites' : undefined}
                        className={!canUpdateUser ? 'opacity-60 cursor-not-allowed' : ''}
                        onClick={() => { if (canUpdateUser && !resendingUserId) runPanelAction('resend'); }}
                      >
                        Resend invite
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Pencil className="h-4 w-4" />}
                      aria-disabled={!canUpdateUser}
                      title={!canUpdateUser ? 'You do not have permission to edit users' : undefined}
                      className={`sm:ml-auto ${!canUpdateUser ? 'opacity-60 cursor-not-allowed' : ''}`}
                      onClick={() => { if (canUpdateUser) runPanelAction('edit'); }}
                    >
                      Edit user
                    </Button>
                  </div>
                )}
              </>
            );
  };
  // Invite User / Buy More Seats — the header button and the phone bottom bar.
  const handleInviteClick = () => {
    if (!canCreateUser) return;
    if (isAtLimit) {
      if (isTrial) {
        toast.error('User limit reached. Add-on seat purchases are only available for paid subscriptions. Please upgrade your plan.');
      } else if (!canBuySeats) {
        toast.error(`User limit reached. ${SEATS_BLOCKED_MESSAGE}`);
      } else {
        setShowAddSeatsModal(true);
      }
      return;
    }
    setIsCreateModalOpen(true);
  };
  return (
    // Card, breadcrumb, organization tabs and the tab panel come from
    // app/(dashboard)/organization/layout.tsx — this renders the panel's content.
    <div ref={rootRef}>
      <PageHelp id="org-users" summary="Add people to your account, give each one a role, and deactivate people who leave." tips={["Click Invite User, enter their email and pick a role. They get an email with a temporary password and set their own on first login.", "How many users you can add depends on your plan.", "Deactivated users can't log in, but their past work stays."]} guideArticle="team-management" />
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title="User Management"
        // Hidden on phones — the title is enough there and the line costs a row.
        description={<span className="hidden sm:inline">Add people and give each one a role. What a person can do comes only from their role.</span>}
        actions={
          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 sm:gap-3">
            {/* RBAC01: Check user limits before showing Add User button — also
                requires users:create (greyed with a hover tooltip, never hidden). */}
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              aria-disabled={!canCreateUser}
              title={!canCreateUser ? 'You do not have permission to invite users' : undefined}
              /* Phones: takes the rest of the row beside the icon button (Job Openings'
                 full-width header buttons). */
              className={`max-lg:hidden max-sm:flex-1 ${!canCreateUser ? 'opacity-60 cursor-not-allowed' : ''}`}
              onClick={handleInviteClick}
            >
              {isAtLimit && !isTrial ? 'Buy More Seats' : 'Invite User'}
            </Button>
            <MobileActionBar>
              <Button
                variant="primary"
                icon={<Plus className="w-4 h-4" />}
                aria-disabled={!canCreateUser}
                title={!canCreateUser ? 'You do not have permission to invite users' : undefined}
                className={!canCreateUser ? 'opacity-60 cursor-not-allowed' : ''}
                onClick={handleInviteClick}
              >
                {isAtLimit && !isTrial ? 'Buy More Seats' : 'Invite User'}
              </Button>
            </MobileActionBar>
          </div>
        }
      />
      {/* Why Invite User is greyed — visible, not only on hover. */}
      {!canCreateUser && (
        <p className="-mt-2 mb-4 flex items-center gap-1.5 text-xs font-medium text-warning-strong">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          You do not have permission to invite users.
        </p>
      )}

      {/* How User Management works: closed by default, a click opens it. */}
      <section className="mb-4 rounded-xl border border-brand-blue/15 bg-brand-blue/[0.04] dark:border-blue-400/20 dark:bg-blue-400/[0.06]">
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          aria-expanded={guideOpen}
          aria-controls="users-guide-body"
          className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-left"
        >
          <Info className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
          <span className="tf-label flex-1">How User Management works</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-brand-blue transition-transform duration-200 motion-reduce:transition-none ${guideOpen ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {guideOpen && (
          <div id="users-guide-body" className="px-4 pb-4">
            <ul className="grid gap-2 text-xs text-gray-600 dark:text-slate-300 sm:grid-cols-2">
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">One role each:</span> every person has one role, and what they can do comes only from that role.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">Seats:</span> how many active people your plan allows. Deactivated people don&apos;t use a seat.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">Invited:</span> added, but hasn&apos;t signed in yet. You can resend their invite.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">Deactivated:</span> can&apos;t sign in, but everything they did stays in your history.</li>
              <li className="sm:col-span-2">
                <span className="font-semibold text-gray-800 dark:text-slate-100">Change what a role can do</span> on the{' '}
                <Link href="/organization/role-management" className="font-semibold text-brand-blue hover:underline">Roles page</Link>.
              </li>
            </ul>
          </div>
        )}
      </section>

      {/* All seats in use: what to do next, right above the list. Activation at the
          limit (row menu or bulk) scrolls here and flashes it. */}
      {isAtLimit && limits && limits.max_users > 0 && (
        <div
          ref={seatBannerRef}
          tabIndex={-1}
          role="status"
          className={`mb-4 flex flex-col gap-2 rounded-xl border border-warning-line bg-warning-subtle px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4 transition-shadow motion-reduce:transition-none ${seatBannerFlash ? 'ring-2 ring-warning-strong ring-offset-2' : ''}`}
        >
          <p className="flex items-start gap-2 text-sm text-warning-strong">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <b className="font-semibold">{limits.current_users} of {limits.max_users} seats used</b>
              {' — deactivate a user to free a seat or buy more seats.'}
              {isTrial && ' Add-on seat purchases are only available for paid subscriptions. Please upgrade your plan.'}
              {!isTrial && !canBuySeats && ` ${SEATS_BLOCKED_MESSAGE}`}
            </span>
          </p>
          {!isTrial && canBuySeats && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              className="shrink-0 self-start sm:self-auto"
              onClick={() => setShowAddSeatsModal(true)}
            >
              Buy More Seats
            </Button>
          )}
        </div>
      )}

      {/* Addon card - only shows when quota exhausted, hidden for trial users */}
      {!isTrial && (
        <div className="mb-5">
          <SeatQuotaCard
            onRefresh={() => { loadUsers(); refreshLimits(); }}
            onDeactivateExcess={handleDeactivateExcessUsers}
            compact
            refreshTrigger={seatQuotaRefreshTrigger}
          />
        </div>
      )}

      {/* One section for the list's controls. Top row: status pills (these were
          the Total / Active / Inactive stat cards — same counts, same filter on
          click) and seat usage. Bottom row: search and the result count. */}
      <div className="tf-card-soft mb-4 sm:mb-5 p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Phones (globals.css, `.tf-jobs-toolbar`): the Job Openings list's underlined
              status tabs; from sm the pills as before. */}
          <div className="tf-jobs-toolbar">
          <div role="tablist" aria-label="Filter users by status" className="tf-jobs-status-tabs -mx-1 flex flex-nowrap items-center gap-2 overflow-x-auto scrollbar-hide tf-hide-native-scrollbar px-1 py-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {([
              // Counts cover every user (the whole list is loaded), not just this page.
              { key: 'all', label: 'All users', Icon: UsersIcon, count: totalUsersCount },
              { key: 'active', label: 'Active', Icon: UserCheck, count: signedInActiveCount },
              { key: 'invited', label: 'Invited', Icon: Send, count: invitedUsersCount },
              { key: 'inactive', label: 'Deactivated', Icon: UserX, count: inactiveUsersCount },
            ] as const).map(({ key, label, Icon, count }) => {
              const active = isOverviewCardActive(key);
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(key);
                    setPageView('list');
                    setCurrentPage(1);
                  }}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium sm:h-9 sm:gap-2 sm:px-3.5 sm:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 ${
                    active
                      ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                      : 'bg-brand-blue/5 text-gray-700 ring-1 ring-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue dark:bg-brand-blue/10 dark:text-slate-300'
                  }`}
                >
                  <Icon className="hidden h-4 w-4 sm:block" />
                  {key === 'all' ? <><span className="sm:hidden">All</span><span className="hidden sm:inline">{label}</span></> : label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-gray-900 ring-1 ring-gray-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700'
                    }`}
                  >
                    {userCountsFailed ? '—' : !userCounts && isLoading ? (
                      <span role="status" aria-label="Loading count" className="inline-block h-3 w-4 rounded-sm bg-current align-middle opacity-30 animate-pulse motion-reduce:animate-none" />
                    ) : count}
                  </span>
                </button>
              );
            })}
          </div>
          </div>

          {limits && limits.max_users === -1 && (
            <span className="tf-row-title whitespace-nowrap tabular-nums">
              {limits.current_users} {limits.current_users === 1 ? 'seat' : 'seats'} used <span className="tf-meta">· Unlimited seats</span>
            </span>
          )}
          {limits && limits.max_users > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              {(() => {
                // "8 of 10 seats used". Never 100% while a seat is free; warning tone when full.
                const used = limits.current_users;
                const max = limits.max_users;
                const full = isAtLimit || used >= max;
                const pct = full ? 100 : Math.min(99, Math.round((used / max) * 100));
                return (
                  <div
                    className="flex items-center gap-2"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={max}
                    aria-valuenow={Math.min(used, max)}
                    aria-label={`${used} of ${max} seats used`}
                  >
                    <span className={`tf-row-title whitespace-nowrap tabular-nums ${full ? '!text-warning-strong' : ''}`}>
                      {used} of {max} seats used
                    </span>
                    <div className="h-1.5 w-24 sm:w-32 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                      <div
                        className={`animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${
                          full
                            ? 'bg-warning'
                            : limits.approaching_limit
                              ? 'bg-brand-orange'
                              : 'bg-brand-blue'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className={`tf-meta tabular-nums ${full ? '!text-warning-strong font-semibold' : ''}`}>{full ? 'Full' : `${pct}%`}</span>
                  </div>
                );
              })()}
              <span className="hidden tf-meta whitespace-nowrap sm:inline">
                Plan{' '}
                <span className="font-semibold text-gray-700 dark:text-slate-300">
                  {(() => {
                    const sl = quotaData?.quotas?.max_seats?.subscription?.limit;
                    return sl === 'unlimited' || sl === -1 ? '∞' : (sl ?? limits.max_users);
                  })()}
                </span>
                {' · '}Add-ons{' '}
                {(quotaData?.quotas?.max_seats?.addon?.total_purchased ?? 0) > 0 ? (
                  <span className="font-semibold text-gray-700 dark:text-slate-300">
                    {quotaData?.quotas?.max_seats?.addon?.total_purchased}
                  </span>
                ) : (
                  <span className="italic text-gray-500 dark:text-slate-500">none</span>
                )}
              </span>
            </div>
          )}
        </div>

        {pageView === 'list' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-slate-700/60 sm:gap-3">
            {/* Search with the role / role type / last active filters on its right, one line
                from md up; on phones the filters wrap under a full-width search. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 max-md:basis-full md:min-w-fit md:flex-nowrap">
              <div className="relative min-w-0 flex-1 max-md:basis-full md:min-w-40 md:max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" />
                <Input
                  type="text"
                  placeholder="Search name, email, ID or role"
                  aria-label="Search users"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 rounded-[6.6px]"
                />
              </div>
              {renderRoleFilter('')}
              {renderRoleTypeFilter('')}
              {renderLastActiveFilter('')}
            </div>
            {/* Right: clear-sort chip (desktop) + count. On phones with a role filter this
                becomes the full-width second line: role filter left, count right. */}
            <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowExport(true)}
                disabled={filteredUsers.length === 0}
                icon={<Download className="h-4 w-4" />}
                aria-label="Export users"
                title="Export the users shown (all pages) as CSV or Excel"
                className="h-8 shrink-0"
              >
                <span className="hidden sm:inline">Export</span>
              </Button>
              {/* Visible only while a column is sorted; restores the server order. Hidden on
                  phones, where the table headings (and so the sort) aren't shown. */}
              <ClearSortChip
                sort={userSort}
                labels={{ id: 'User ID', user: 'User', role: 'Role', status: 'Status', created: 'Created', lastLogin: 'Last active' }}
                onClear={() => { userSort.clearSort?.(); setCurrentPage(1); }}
                className="hidden lg:inline-flex"
              />
              {/* "9 users" — or "3 of 9" with a clear-all ✕ while anything narrows the list */}
              {isUserListNarrowed ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-blue/5 py-1 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10 dark:bg-brand-blue/15 dark:text-blue-200">
                  <span className="tabular-nums">{filteredUsers.length} of {users.length}</span>
                  <IconButton bare label="Clear search and filters"
                    type="button"
                    onClick={clearUserFilters}
                    className="inline-flex h-4 w-4 items-center justify-center rounded text-brand-blue/70 transition-colors hover:bg-brand-blue/15 hover:text-brand-blue"
                  >
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              ) : (
                <span className="shrink-0 rounded-lg bg-brand-blue/5 px-2.5 py-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10 dark:bg-brand-blue/15 dark:text-blue-200">
                  {filteredUsers.length} {filteredUsers.length === 1 ? 'user' : 'users'}
                </span>
              )}
            </div>
          </div>
        )}
        {/* Filters in use, as chips (same look as Usage History) + Clear all. */}
        {pageView === 'list' && isUserListNarrowed && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {([
              statusFilter !== 'all' && { key: 'status', text: `Status: ${({ active: 'Active', invited: 'Invited', inactive: 'Deactivated' } as Record<string, string>)[statusFilter]}`, clear: () => setStatusFilter('all') },
              searchQuery.trim() !== '' && { key: 'search', text: `Search: ${searchQuery.trim()}`, clear: () => setSearchQuery('') },
              roleFilter !== 'all' && { key: 'role', text: `Role: ${roleFilterOptions.find(([c]) => c === roleFilter)?.[1] ?? getRoleLabel(roleFilter, availableRoles)}`, clear: () => setRoleFilter('all') },
              roleTypeFilter !== 'all' && { key: 'roleType', text: `Role type: ${roleTypeFilter === 'system' ? 'System' : 'Custom'}`, clear: () => setRoleTypeFilter('all') },
              lastActiveFilter !== 'any' && { key: 'lastActive', text: `Last active: ${LAST_ACTIVE_LABELS[lastActiveFilter]}`, clear: () => setLastActiveFilter('any') },
            ].filter(Boolean) as { key: string; text: string; clear: () => void }[]).map((chip) => (
              <span key={chip.key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                <span className="min-w-0 truncate" title={chip.text}>{chip.text}</span>
                <IconButton bare label={`Clear ${chip.text.split(':')[0].toLowerCase()} filter`} type="button" onClick={() => { chip.clear(); setCurrentPage(1); }} className="grid h-4 w-4 shrink-0 place-items-center rounded hover:bg-brand-blue/15">
                  <X className="h-3 w-3" />
                </IconButton>
              </span>
            ))}
            <button type="button" onClick={clearUserFilters} className="text-xs font-semibold text-brand-blue hover:underline">
              Clear all
            </button>
          </div>
        )}
      </div>

      {pageView === 'list' && (
      <>
      {/* The last load failed but earlier rows are still shown: say so, offer Retry. */}
      {loadError && !isLoading && users.length > 0 && (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive-line bg-destructive-subtle px-3 py-2 text-sm text-destructive-strong sm:px-4">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Couldn&apos;t refresh the user list — showing the last loaded users.
          </span>
          <Button variant="secondary" size="sm" onClick={() => { void loadUsers(); }}>Retry</Button>
        </div>
      )}

      {/* Bulk bar — appears once a row is ticked. */}
      {canBulk && selectedUsers.length > 0 && (
        <div role="region" aria-label="Bulk actions" className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-blue/20 bg-brand-blue/5 px-3 py-2 sm:px-4">
          <span className="mr-auto text-sm font-semibold text-brand-blue tabular-nums">
            {selectedUsers.length} selected
          </span>
          {canDisableUser && (
            <>
              <Button variant="secondary" size="sm" disabled={bulkBusy} icon={<UserCheck className="h-4 w-4" />} onClick={() => { void handleBulkActivate(); }}>Activate</Button>
              <Button variant="secondary" size="sm" disabled={bulkBusy} icon={<UserX className="h-4 w-4" />} onClick={() => { void handleBulkDeactivate(); }}>Deactivate</Button>
            </>
          )}
          {canUpdateUser && canAssignRole && (
            <Button variant="secondary" size="sm" disabled={bulkBusy || !rolesLoaded} icon={<UserCog className="h-4 w-4" />} onClick={() => { setBulkRoleId(null); setBulkRoleOpen(true); }}>Change role</Button>
          )}
          {canUpdateUser && selectedUsers.some(isInvited) && (
            <Button variant="secondary" size="sm" disabled={bulkBusy} icon={<Send className="h-4 w-4" />} onClick={() => { void handleBulkResend(); }}>Resend invite</Button>
          )}
          <Button variant="ghost" size="sm" disabled={bulkBusy} onClick={() => setSelectedIds(new Set())}>Clear</Button>
        </div>
      )}

      {/* Users Table. Phones: no outer frame — the user cards sit straight on the page. */}
      <div className="tf-card tf-round-edges max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none max-sm:ring-0">
        {isLoading ? (
          /* Neutral skeleton matching the users table columns: User ID, User,
             Role, Status, Actions (access and dates open under a row); below lg, cards. */
          <>
          <div className="tf-grid-2 overflow-hidden rounded-xl p-3 max-sm:px-0 lg:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-slate-700">
                <div className="flex items-start gap-3">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-40 max-w-full" />
                  </div>
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-3 w-44" />
                <div className="flex justify-end gap-1 border-t border-gray-100 pt-2 dark:border-slate-700/60">
                  <Skeleton className="h-10 w-10 rounded-lg" />
                  <Skeleton className="h-10 w-10 rounded-lg" />
                  <Skeleton className="h-10 w-10 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden lg:block tf-table-shell">
            <div className="grid grid-cols-6 xl:grid-cols-7 gap-4 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 px-6 py-4">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-3 w-16 hidden xl:block" />
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="divide-y divide-gray-100 dark:divide-slate-700/60">
              {Array.from({ length: 8 }).map((_, r) => (
                <div key={r} className="grid grid-cols-6 xl:grid-cols-7 items-center gap-4 px-6 py-4">
                  <Skeleton className="h-5 w-16 rounded" />
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full hidden xl:block" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                  <Skeleton className="h-4 w-20" />
                  <div className="flex items-center justify-center gap-1">
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <Skeleton className="h-8 w-8 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          </>
        ) : (
          <>
          {/* Table from lg up — below that the columns get too cramped. */}
          <div className="hidden lg:block tf-table-shell">
            <table className="w-full">
              <thead className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                <tr>
                  {canBulk && (
                    <th className="tf-th-cell w-10 pl-4 pr-0 text-left tf-th">
                      <Checkbox
                        checked={pageAllSelected ? true : pageSomeSelected ? 'indeterminate' : false}
                        onCheckedChange={togglePageSelected}
                        disabled={bulkBusy || pageSelectable.length === 0}
                        aria-label="Select all users on this page"
                      />
                    </th>
                  )}
                  <th className="tf-th-cell text-center tf-th" aria-sort={ariaSort(userSort, 'id')}>
                    <SortableHeader label="User ID" column="id" sort={userSortWithReset} />
                  </th>
                  <th className="tf-th-cell text-left tf-th" aria-sort={ariaSort(userSort, 'user')}>
                    <SortableHeader label="User" column="user" sort={userSortWithReset} className="ml-12" />
                  </th>
                  <th className="tf-th-cell text-left tf-th" aria-sort={ariaSort(userSort, 'role')}>
                    <SortableHeader label="Role" column="role" sort={userSortWithReset} className="ml-3" />
                  </th>
                  <th className="tf-th-cell text-left tf-th hidden xl:table-cell">Role type</th>
                  <th className="tf-th-cell text-center tf-th" aria-sort={ariaSort(userSort, 'status')}>
                    <SortableHeader label="Status" column="status" sort={userSortWithReset} />
                  </th>
                  <th className="tf-th-cell text-left tf-th" aria-sort={ariaSort(userSort, 'lastLogin')}>
                    <SortableHeader label="Last active" column="lastLogin" sort={userSortWithReset} />
                  </th>
                  <th className="tf-th-cell text-center tf-th tf-sticky-col">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {paginatedUsers.map((user) => {
                  const open = expandedUserId === user.id;
                  return (
                  <React.Fragment key={user.id}>
                  <tr {...clickableRowProps}
                    onClick={(e) => { if (!isRowControl(e.target)) setViewingUser(user); }}
                    // Same tints globals.css repaints on the pinned Actions cell
                    // (hover: #fafbfc; open = selected: brand 8%, 12% on hover),
                    // so the whole row reads as one colour.
                    data-row-selected={open || undefined}
                    className={`cursor-pointer transition-colors ${open ? 'bg-brand-blue/[0.08] hover:bg-brand-blue/[0.12]' : 'hover:bg-[var(--raw-fafbfc)] dark:hover:bg-brand-blue/5'}`}
                  >
                    {canBulk && <td className="w-10 py-2.5 pl-4 pr-0 lg:py-3">{renderSelectBox(user)}</td>}
                    <td className="px-3 xl:px-4 2xl:px-5 py-2.5 lg:py-3">
                      <div className="flex items-center gap-2">
                      <IconButton bare label={open ? 'Hide details' : 'Show details'} tooltip={open ? 'Hide details' : 'Show access and created date'}
                        type="button"
                        onClick={() => toggleUserDetails(user.id)}
                        aria-expanded={open}
                        aria-controls={`user-details-${user.id}`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-gray-500 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue"
                      >
                        <ChevronRight className={`h-4 w-4 transition-transform ${open ? 'rotate-90 text-brand-blue' : ''}`} />
                      </IconButton>
                      {user.user_display_id ? (
                        <button
                          type="button"
                          onClick={() => copyText(user.user_display_id!, 'User ID')}
                          title="Copy User ID"
                          className="px-2 py-0.5 text-xs font-mono font-semibold bg-brand-blue/5 text-brand-blue rounded ring-1 ring-brand-blue/15 transition-colors hover:bg-brand-blue/10"
                        >
                          {user.user_display_id}
                        </button>
                      ) : (
                        <span className="tf-hint">—</span>
                      )}
                      </div>
                    </td>
                    <td className="tf-td">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <NameAvatar name={user.name} fallback={user.email} src={user.avatar_url} userId={user.id} size="md" />
                        <div className="min-w-0 max-w-[220px] xl:max-w-[320px] 2xl:max-w-[400px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate tf-row-title" title={user.name || user.email || undefined}>{user.name || user.email || 'Unknown'}</span>
                            {renderYouTag(user)}
                          </div>
                          {user.email && (
                            <button
                              type="button"
                              onClick={() => copyText(user.email, 'Email')}
                              title={`Copy ${user.email}`}
                              className="flex max-w-full items-center gap-1 text-left text-xs text-gray-500 transition-colors hover:text-brand-blue dark:text-slate-500"
                            >
                              <Mail className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{user.email}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 xl:px-4 2xl:px-5 py-2.5 lg:py-3">
                      {renderRoleBadge(user, 'max-w-[140px] lg:max-w-[180px] px-2 sm:px-2.5 py-0.5 sm:py-1 text-[0.675rem]')}
                    </td>
                    {/* From xl only — below that the lock on the Role badge says the same. */}
                    <td className="tf-td whitespace-nowrap hidden xl:table-cell">
                      {(() => {
                        const r = roleOfUser(user);
                        if (!r) return <span className="tf-hint">—</span>;
                        return r.is_system ? (
                          <span className="tf-badge bg-gray-100 text-gray-700 ring-1 ring-gray-200 dark:ring-slate-700" title="Built-in role — can't be edited">
                            <Lock className="h-3 w-3" aria-hidden="true" />System
                          </span>
                        ) : (
                          <span className="tf-badge bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/20 dark:text-sky-300" title="Made by your organization — can be edited in Role Management">
                            Custom
                          </span>
                        );
                      })()}
                    </td>
                    <td className="tf-td">
                      {renderUserStatus(user)}
                    </td>
                    <td className="tf-td whitespace-nowrap">
                      {user.last_login ? (
                        <Tooltip content={`Last signed in ${formatIST(user.last_login)}`}>
                          <span tabIndex={0} className="tf-body-secondary">{relativeTimeFromNow(user.last_login) ?? formatIST(user.last_login)}</span>
                        </Tooltip>
                      ) : (
                        <span className="tf-badge bg-warning-subtle text-warning-strong ring-1 ring-warning-line">Never signed in</span>
                      )}
                    </td>
                    <td className="tf-td tf-sticky-col">
                      {renderUserActions(user)}
                    </td>
                  </tr>
                  {open && (
                    <tr id={`user-details-${user.id}`} className="bg-slate-50/70 dark:bg-slate-800/40">
                      <td colSpan={canBulk ? 8 : 7} className="py-4 pl-10 pr-6 xl:pl-14">
                        <div className="border-l-2 border-brand-blue/25 pl-5">
                          {renderUserDetails(user)}
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                  );
                })}
                {/* Empty result: the message fills the shell's reserved height
                    (TABLE_EMPTY_PANEL_CLASS) instead of sitting below a blank
                    400px box. colSpan covers every column. */}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={canBulk ? 8 : 7} className="p-0">
                      <div className={TABLE_EMPTY_PANEL_CLASS}>
                        {renderUsersEmpty()}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Below lg: one card per user. Phones: a compact divided list (no box
              inside the table box). Tablets: 2 boxed cards per row.
              grid-cols-1 = minmax(0,1fr) — without it the implicit column grew
              to the cards' content and pushed them off the right edge. */}
          {/* Own rounded corners: the hidden desktop table is the wrapper's first
              child, so tf-round-edges never rounds this list and its white rows
              squared off the card's corners. Bottom too unless pagination
              (shown above 5 users) closes the card. */}
          <MobileRecordList className={`p-3 max-sm:px-0 ${filteredUsers.length <= 5 ? 'rounded-b-xl' : ''}`}>
            {paginatedUsers.map((user) => {
              return (
                <MobileRecordCard
                  key={user.id}
                  /* Toggle + four icons would crush the name on the name row. */
                  actionsBelow
                  select={canBulk ? renderSelectBox(user) ?? undefined : undefined}
                  selected={selectedIds.has(user.id)}
                  onClick={(e) => { if (!isRowControl(e.target)) setViewingUser(user); }}
                  fields={[{
                    label: 'Last active',
                    value: user.last_login ? (
                      <span title={`Last signed in ${formatIST(user.last_login)}`}>{relativeTimeFromNow(user.last_login) ?? formatIST(user.last_login)}</span>
                    ) : 'Never signed in',
                  }]}
                  idBadge={
                    user.user_display_id ? (
                      <button
                        type="button"
                        onClick={() => copyText(user.user_display_id!, 'User ID')}
                        title="Copy User ID"
                        className={`shrink-0 px-1.5 py-0.5 text-2xs font-mono font-semibold bg-brand-blue/5 text-brand-blue rounded ring-1 ring-brand-blue/15`}
                      >
                        {user.user_display_id}
                      </button>
                    ) : undefined
                  }
                  title={
                    <span className={`flex min-w-0 items-center gap-2`}>
                      <NameAvatar name={user.name} fallback={user.email} src={user.avatar_url} userId={user.id} size="sm" />
                      {/* Name in full — wraps beside the avatar (no "…"). */}
                      <span className="min-w-0 break-words">{user.name || user.email || 'Unknown'}</span>
                    </span>
                  }
                  badges={
                    <>
                      {renderYouTag(user)}
                      {renderRoleBadge(user, `min-w-0 px-2 py-0.5 text-2xs sm:px-2.5 sm:py-1 sm:text-xs`)}
                    </>
                  }
                  meta={[
                    {
                      label: user.email ? (
                        <button
                          type="button"
                          onClick={() => copyText(user.email, 'Email')}
                          title={`Copy ${user.email}`}
                          className={`flex max-w-full items-center gap-1 text-left transition-colors hover:text-brand-blue`}
                        >
                          <Mail className="w-3.5 h-3.5 flex-shrink-0 text-gray-500" />
                          <span className="min-w-0 break-all">{user.email}</span>
                        </button>
                      ) : null,
                    },
                  ]}
                  actions={
                    /* Bottom row under a divider (as the JD card's footer): the status badge
                       on the left, the icon buttons on the right — before,
                       everything sat at the right end with an empty gap on the left. */
                    <div className="flex w-full items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-slate-700/60">
                      <div className="shrink-0">{renderUserStatus(user)}</div>
                      <div className="shrink-0 [&_button]:p-1.5 sm:[&_button]:p-2.5">{renderUserActions(user)}</div>
                    </div>
                  }
                >
                  {/* Access, created and last login open on demand, same as the table row. */}
                  <button
                    type="button"
                    onClick={() => toggleUserDetails(user.id)}
                    aria-expanded={expandedUserId === user.id}
                    aria-controls={`user-card-details-${user.id}`}
                    className="mt-1.5 inline-flex min-h-7 items-center gap-1 text-[13px] font-medium text-brand-blue hover:underline dark:text-blue-300"
                  >
                    <ChevronRight className={`h-4 w-4 transition-transform ${expandedUserId === user.id ? 'rotate-90' : ''}`} />
                    {expandedUserId === user.id ? 'Hide details' : 'Show details'}
                  </button>
                  {expandedUserId === user.id && (
                    <div id={`user-card-details-${user.id}`} className={`mt-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50`}>
                      {renderUserDetails(user)}
                    </div>
                  )}
                </MobileRecordCard>
              );
            })}
          </MobileRecordList>
          </>
        )}

        {/* Below lg only — from lg up the message renders inside the table body. */}
        {!isLoading && filteredUsers.length === 0 && (
          <div className="lg:hidden">
            {renderUsersEmpty()}
          </div>
        )}

        {/* Pagination — the table card's footer, not a separate card. */}
        {!isLoading && filteredUsers.length > 0 && (
          /* Phones: no table frame to attach to, so the pager gets its own rounded box. */
          <div className="empty:hidden max-sm:mt-1 max-sm:overflow-hidden max-sm:rounded-xl max-sm:border max-sm:border-gray-200 max-sm:[&>*]:rounded-none max-sm:[&>*]:border-t-0 dark:max-sm:border-slate-700">
            <ListPagination
              attached
              minimalOnMobile
              currentPage={currentPage}
              itemsPerPage={itemsPerPage}
              totalItems={filteredUsers.length}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={setItemsPerPage}
              itemLabel="users"
            />
          </div>
        )}
      </div>
      {/* Only the owner so far: invite the first teammate. */}
      {!isLoading && !loadError && !isUserListNarrowed && users.length === 1 && (users[0].role || '').toLowerCase() === 'tenant_admin' && (
        <IllustratedEmptyState
          className="mt-4"
          illustration={<IconTileIllustration icon={UsersIcon} />}
          title="Add your first teammate"
          description="Invite people by email and give each one a role. They get a sign-in link and choose their own password."
          action={{
            label: 'Invite User',
            onClick: handleInviteClick,
            disabledReason: !canCreateUser ? 'You do not have permission to invite users' : undefined,
          }}
        />
      )}
      </>
      )}

      {/* Invite (Add) User Modal — no default role: Invite stays greyed until one is picked. */}
      {isCreateModalOpen && (
        <AppModal
          open
          size="lg"
          mobileSheet
          zIndexClass="z-50"
          onCancel={() => { void requestCloseCreate(); }}
          cancelDisabled={isSaving || createDiscardConfirming}
          icon={<Plus />}
          title="Invite New User"
          subtitle="Invite a teammate by email and choose their role."
          footerStart={limits && limits.max_users > 0 ? (() => {
            const left = Math.max(0, limits.max_users - limits.current_users);
            return (
              <span className={`text-xs font-medium ${left <= 1 ? 'text-warning-strong' : 'text-gray-500 dark:text-slate-400'}`}>
                {left} of {limits.max_users} {limits.max_users === 1 ? 'seat' : 'seats'} left{left === 1 ? ' — this is the last one' : ''}
              </span>
            );
          })() : null}
          actions={[
            {
              label: 'Invite & add another',
              variant: 'secondary',
              onClick: () => { void handleCreateUser(true); },
              locked: !selectedRoleId,
              title: !selectedRoleId ? 'Choose a role' : 'Send this invite and start another with the same role',
              disabled: isSaving || !emailCheckResult.available || isCheckingEmail,
            },
            {
              label: 'Invite User',
              onClick: () => { void handleCreateUser(); },
              locked: !selectedRoleId,
              title: !selectedRoleId ? 'Choose a role' : undefined,
              disabled: isSaving || !emailCheckResult.available || isCheckingEmail,
              icon: isSaving ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <Send className="w-4 h-4" />,
            },
          ]}
        >
          {renderRoleAccessForm({
            target: 'create',
            roleId: selectedRoleId,
            onRoleChange: setSelectedRoleId,
            fields: (
              <>
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <Label htmlFor="invite-user-name">
                      Full Name <span className="text-destructive">*</span>
                    </Label>
                    <span className={`text-xs tabular-nums ${newUser.name.length >= 50 ? 'text-brand-orange' : 'text-gray-500 dark:text-slate-500'}`}>{newUser.name.length}/50</span>
                  </div>
                  <Input
                    id="invite-user-name"
                    type="text"
                    value={newUser.name}
                    maxLength={50}
                    aria-invalid={!!createErrors.name}
                    onKeyDown={(e) => { if (e.key === 'Enter' && selectedRoleId && !isSaving && !isCheckingEmail) { e.preventDefault(); void handleCreateUser(); } }}
                    onChange={(e) => { setNewUser({ ...newUser, name: e.target.value.slice(0, 50) }); if (createErrors.name) setCreateErrors((er) => ({ ...er, name: undefined })); }}
                    placeholder="e.g. Neha Kapoor"
                  />
                  {createErrors.name && <p className="mt-1 text-xs font-medium text-destructive">{createErrors.name}</p>}
                </div>
                <div>
                  <Label htmlFor="invite-user-email" className="mb-1.5">
                    Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="invite-user-email"
                    type="email"
                    value={newUser.email}
                    aria-invalid={!!createErrors.email || !!emailCheckResult.error}
                    onKeyDown={(e) => { if (e.key === 'Enter' && selectedRoleId && !isSaving && !isCheckingEmail) { e.preventDefault(); void handleCreateUser(); } }}
                    onChange={(e) => {
                      const value = e.target.value;
                      setNewUser({ ...newUser, email: value });
                      if (createErrors.email) setCreateErrors((er) => ({ ...er, email: undefined }));
                      checkEmailAvailability(value);
                    }}
                    placeholder="name@company.com"
                  />
                  {createErrors.email && <p className="mt-1 text-xs font-medium text-destructive">{createErrors.email}</p>}
                  {!isCheckingEmail && !emailCheckResult.error && emailCheckedFor && emailCheckedFor === newUser.email.trim() && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-success-strong">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" /> Email is available
                    </p>
                  )}
                  {isCheckingEmail && (
                    <div className="mt-2 flex items-center gap-2 tf-body-muted">
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-brand-blue" />
                      <span>Validating email...</span>
                    </div>
                  )}
                  {emailCheckResult.error && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-destructive-line bg-destructive-subtle p-3 ring-1 ring-destructive-line">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      <p className="text-sm font-medium text-destructive-strong">{emailCheckResult.error}</p>
                    </div>
                  )}
                </div>
                {/* Matches the backend invite email: sign-in (workspace) link + temporary password, new password at first sign-in. */}
                <p className="flex items-start gap-1.5 tf-meta" aria-live="polite">
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    We&apos;ll email{' '}
                    {INVITE_EMAIL_RE.test(newUser.email.trim())
                      ? <b className="font-semibold text-gray-700 dark:text-slate-200">{newUser.email.trim()}</b>
                      : 'them'}{' '}
                    a sign-in link and a temporary password. They choose their own password the first time they sign in.
                  </span>
                </p>
              </>
            ),
          })}
        </AppModal>
      )}

      {/* Edit User Modal — details + role; the role's access is read only. */}
      {editingUser && (
        <AppModal
          open
          size="lg"
          mobileSheet
          zIndexClass="z-50"
          onCancel={() => { void requestCloseEdit(); }}
          cancelDisabled={isSaving || editDiscardConfirming}
          icon={<Pencil />}
          title="Edit User"
          subtitle={editingSavedUser?.email ?? editingUser.email}
          footerStart={
            hasEditChanges ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-orange">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-brand-orange" />
                Unsaved changes
              </span>
            ) : null
          }
          actions={[
            {
              label: identityChanges.length > 0 && !neverSignedIn ? 'Send code & Save' : 'Save Changes',
              onClick: () => handleUpdateUser(),
              locked: !editSelectedRoleId,
              title: !editSelectedRoleId ? 'Choose a role' : !hasEditChanges ? 'No changes to save' : undefined,
              disabled: isSaving || !hasEditChanges,
              icon: isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" /> : undefined,
            },
          ]}
        >
          {renderRoleAccessForm({
            target: 'edit',
            roleId: editSelectedRoleId,
            onRoleChange: setEditSelectedRoleId,
            originalRoleId: editOriginalRoleId,
            roleLockedReason: canAssignRole ? undefined : 'You do not have permission to change roles',
            personName: editingSavedUser?.name || editingUser.name,
            fields: (
              <>
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <Label htmlFor="edit-user-name">Full Name</Label>
                    <span className={`text-xs tabular-nums ${editingUser.name.length >= 50 ? 'text-brand-orange' : 'text-gray-500 dark:text-slate-500'}`}>
                      {editingUser.name.length}/50
                    </span>
                  </div>
                  <Input
                    id="edit-user-name"
                    type="text"
                    value={editingUser.name}
                    maxLength={50}
                    aria-invalid={!!editErrors.name}
                    onChange={(e) => { setEditingUser({ ...editingUser, name: e.target.value.slice(0, 50) }); if (editErrors.name) setEditErrors((er) => ({ ...er, name: undefined })); }}
                  />
                  {editErrors.name && <p className="mt-1 text-xs font-medium text-destructive">{editErrors.name}</p>}
                </div>
                <div>
                  <Label htmlFor="edit-user-email" className="mb-1.5">Email</Label>
                  <Input
                    id="edit-user-email"
                    type="email"
                    value={editingUser.email}
                    aria-invalid={!!editErrors.email}
                    onChange={(e) => { setEditingUser({ ...editingUser, email: e.target.value }); if (editErrors.email) setEditErrors((er) => ({ ...er, email: undefined })); }}
                    placeholder="name@company.com"
                  />
                  {editErrors.email && <p className="mt-1 text-xs font-medium text-destructive">{editErrors.email}</p>}
                  {/* Last sign-in — also why a code is or isn't needed below. */}
                  <p className="mt-1.5 flex items-center gap-1.5 tf-meta">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {editingSavedUser?.last_login
                      ? <>Last sign-in {relativeTimeFromNow(editingSavedUser.last_login) ?? formatIST(editingSavedUser.last_login)}</>
                      : <span className="tf-badge bg-warning-subtle text-warning-strong ring-1 ring-warning-line">Never signed in</span>}
                  </p>
                </div>
                {identityChanges.length > 0 && neverSignedIn ? (
                  <div className="flex gap-2.5 rounded-xl border border-brand-blue/20 bg-brand-blue/[0.05] p-3">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                    <div className="space-y-1 text-xs leading-relaxed text-gray-700 dark:text-slate-300">
                      <p className="font-semibold text-gray-900 dark:text-slate-50">
                        This user hasn&apos;t signed in yet, so no code is needed
                      </p>
                      <p>
                        {identityChanges.some(c => c.field === 'Email') ? (
                          <>
                            When you save, <span className="font-semibold break-all">{editingSavedUser?.email}</span> is told the
                            invitation moved, and a new invitation goes to{' '}
                            <span className="font-semibold break-all">{editingUser.email}</span>. Same user, same role.
                          </>
                        ) : (
                          'The change is saved straight away.'
                        )}
                      </p>
                    </div>
                  </div>
                ) : identityChanges.length > 0 ? (
                  <div className="flex gap-2.5 rounded-xl border border-brand-orange/30 bg-brand-orange/[0.06] p-3">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                    <div className="space-y-1 text-xs leading-relaxed text-gray-700 dark:text-slate-300">
                      <p className="font-semibold text-gray-900 dark:text-slate-50">
                        Changing the {identityChanges.map(c => c.field.toLowerCase()).join(' and ')}{' '}needs the user&apos;s confirmation
                      </p>
                      <p>
                        When you click <span className="font-semibold">Send code &amp; Save</span>, a 6-digit code is emailed to{' '}
                        <span className="font-semibold break-all">{editingSavedUser?.email}</span>. Ask the user for that code and enter it
                        in the next step. Nothing is saved until the code is verified.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="flex items-start gap-1.5 tf-meta">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {neverSignedIn
                      ? 'This user hasn’t signed in yet: you can fix the name or email without a code.'
                      : <>Changing the name or email needs a verification code sent to the user&apos;s current email.</>}
                  </p>
                )}
              </>
            ),
          })}
        </AppModal>
      )}

      {/* Create a role based on … — stacked over Add / Edit User. */}
      <RoleEditorModal
        open={!!dupRoleFrom}
        mode="dup"
        role={dupRoleFrom}
        roles={availableRoles}
        onClose={() => setDupRoleFrom(null)}
        onSaved={(created) => { void handleDupRoleSaved(created); }}
        // Above Add / Edit User (z-50); its own prompts (z-[70]) stay above it.
        zIndexClass="z-[60]"
        quietSuccess
      />
      {/* Reset Password Modal — choose: email a temp password OR set one directly */}
      {resetPwUser && (
        <AppModal
          mobileSheet
          open
          size="sm"
          onCancel={closeResetPwModal}
          cancelDisabled={resetPwSubmitting || resetPwConfirming}
          icon={<KeyRound />}
          title="Reset Password"
          subtitle={resetPwUser.email}
          actions={resetPwMode === 'choose' ? [] : [
            {
              label: 'Back',
              variant: 'secondary',
              onClick: () => setResetPwMode('choose'),
              disabled: resetPwSubmitting,
              icon: <ArrowLeft className="w-4 h-4" />,
            },
            {
              label: 'Set Password',
              onClick: () => handleSetPasswordDirect(resetPwUser),
              disabled: resetPwSubmitting,
              icon: resetPwSubmitting ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : undefined,
            },
          ]}
        >
            <div className="space-y-4">
              {resetPwMode === 'choose' ? (
                <>
                  <button
                    onClick={() => handleResetPasswordEmail(resetPwUser)}
                    disabled={resetPwSubmitting}
                    className="w-full text-left p-4 rounded-xl ring-1 ring-gray-200 dark:ring-slate-600 hover:ring-warning-line hover:bg-warning-subtle/50 dark:hover:bg-slate-700/50 transition-all disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3">
                      {resetPwSubmitting ? <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-warning flex-shrink-0" /> : <Mail className="w-5 h-5 text-warning flex-shrink-0" />}
                      <div>
                        <p className="tf-row-name">{resetPwSubmitting ? 'Sending…' : 'Email a temporary password'}</p>
                        <p className="tf-meta mt-0.5">Sends a temp password to the user and forces a reset on next login. You never see it.</p>
                      </div>
                    </div>
                  </button>

                  <button
                    onClick={() => setResetPwMode('direct')}
                    disabled={resetPwSubmitting}
                    className="w-full text-left p-4 rounded-xl ring-1 ring-gray-200 dark:ring-slate-600 hover:ring-brand-blue/50 hover:bg-brand-blue/5 transition-all disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3">
                      <KeyRound className="w-5 h-5 text-brand-blue flex-shrink-0" />
                      <div>
                        <p className="tf-row-name">Set a password directly</p>
                        <p className="tf-meta mt-0.5">You type a new password and hand it to the user. No email, no OTP.</p>
                      </div>
                    </div>
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="reset-pw-new" className="block tf-label mb-1">New password</label>
                    <div className="relative">
                      <Input
                        id="reset-pw-new"
                        onKeyDown={(e) => { if (e.key === 'Enter' && !resetPwSubmitting) { e.preventDefault(); handleSetPasswordDirect(resetPwUser); } }}
                        type={directPwShow ? 'text' : 'password'}
                        value={directPw}
                        onChange={(e) => setDirectPw(e.target.value)}
                        autoComplete="new-password"
                        className="pr-10"
                        placeholder="Min 8 chars, upper, lower, number, special"
                      />
                      <IconButton bare label={directPwShow ? 'Hide password' : 'Show password'} type="button" onClick={() => setDirectPwShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-600">
                        {directPwShow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </IconButton>
                    </div>
                    <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Password rules">
                      {([
                        ['8+ characters', directPw.length >= 8],
                        ['Uppercase letter', /[A-Z]/.test(directPw)],
                        ['Lowercase letter', /[a-z]/.test(directPw)],
                        ['Number', /[0-9]/.test(directPw)],
                        ['Special character', /[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/.test(directPw)],
                        ['Passwords match', !!directPw && directPw === directPwConfirm],
                      ] as [string, boolean][]).map(([label, met]) => (
                        <li key={label} className={`flex items-center gap-1.5 text-xs ${met ? 'text-success-strong' : 'text-gray-500 dark:text-slate-400'}`}>
                          {met ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          {label}
                          <span className="sr-only">{met ? '(done)' : '(missing)'}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <label htmlFor="reset-pw-confirm" className="block tf-label mb-1">Confirm password</label>
                    <Input
                      id="reset-pw-confirm"
                      onKeyDown={(e) => { if (e.key === 'Enter' && !resetPwSubmitting) { e.preventDefault(); handleSetPasswordDirect(resetPwUser); } }}
                      type={directPwShow ? 'text' : 'password'}
                      value={directPwConfirm}
                      onChange={(e) => setDirectPwConfirm(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                    />
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <Checkbox
                      checked={directPwForceChange}
                      onCheckedChange={(v) => setDirectPwForceChange(!!v)}
                      className="mt-0.5"
                    />
                    <span className="tf-body-secondary">Require the user to change this password on next login</span>
                  </label>
                </>
              )}
            </div>
        </AppModal>
      )}


      <ExportFormatModal
        open={showExport}
        onClose={() => setShowExport(false)}
        title="Export Users"
        recordCount={sortedUsers.length}
        columns={USER_EXPORT_HEADERS}
        columnPrefsKey="usersExportColumns"
        defaultFormat="xlsx"
        onExport={handleExportUsers}
      />

      {/* Bulk Change role — one PUT /users/{id} per selected user (role only). */}
      {bulkRoleOpen && (
        <AppModal
          open
          size="sm"
          mobileSheet
          zIndexClass="z-50"
          onCancel={() => { setBulkRoleOpen(false); setBulkRoleId(null); }}
          icon={<UserCog />}
          title="Change role"
          subtitle={`For ${selectedUsers.length} selected ${selectedUsers.length === 1 ? 'user' : 'users'}. Their access changes to the new role's access.`}
          actions={[
            {
              label: 'Change role',
              onClick: () => { void handleBulkChangeRole(); },
              disabled: !bulkRoleId || bulkBusy,
            },
          ]}
        >
          <Label className="mb-1.5">Role</Label>
          <FilterSelect
            value={bulkRoleId ? String(bulkRoleId) : ''}
            onChange={(v) => { if (v) setBulkRoleId(Number(v)); }}
            // The owner role is never handed out in bulk (one owner per tenant).
            options={roleOptions(availableRoles.filter((r) => (r.code || '').toLowerCase() !== 'tenant_admin'))}
            placeholder="Choose a role"
            ariaLabel="New role"
            className="w-full sm:w-full data-[size=default]:h-9 sm:data-[size=default]:h-9 py-1 sm:py-1 px-3 sm:px-3 rounded-md sm:rounded-md border-input"
          />
        </AppModal>
      )}

      {/* Add Seats Modal - opens when user limit is exhausted */}
      <AddSeatsModal
        isOpen={showAddSeatsModal}
        onClose={() => setShowAddSeatsModal(false)}
        currentSeats={limits?.current_users ?? users.length}
        maxSeats={limits?.max_users ?? 0}
        planName={limits?.plan_name ?? ''}
        onSuccess={() => {
          setShowAddSeatsModal(false);
          setSeatQuotaRefreshTrigger(t => t + 1);
          loadUsers();
          refreshLimits();
        }}
      />

      {/* User details side panel — opens from a row / card click or the eye button.
          Right side from md, a bottom sheet on phones. Actions reuse the row
          menu's handlers and permission gates; the panel closes first so their
          confirm dialogs aren't stacked under it. */}
      <Sheet open={!!viewingUser} onOpenChange={(o) => { if (!o) setViewingUser(null); }}>
        <SheetContent
          side={isPhoneSheet ? 'bottom' : 'right'}
          className={`gap-0 overflow-y-auto p-0 ${isPhoneSheet ? 'max-h-[92dvh] rounded-t-2xl' : 'w-full sm:max-w-md'}`}
        >
          {viewingUser && renderUserPanel(viewingUser)}
        </SheetContent>
      </Sheet>
      <AppModal
        mobileSheet
        open={!!identityOtp}
        onCancel={cancelIdentityOtp}
        size="sm"
        zIndexClass="z-[70]"
        icon={<Mail />}
        title="Enter verification code"
        subtitle="Step 2 of 2 — confirm the change"
        cancelLabel="Cancel change"
        cancelDisabled={isSaving || identityOtpBusy}
        actions={[
          { label: 'Send new code', variant: 'secondary', onClick: resendIdentityOtp, disabled: isSaving || identityOtpBusy },
          {
            label: 'Verify & Save',
            onClick: () => identityOtp && handleUpdateUser({ code: identityOtpCode.trim(), requestId: identityOtp.requestId }),
            disabled: isSaving || identityOtpBusy || identityOtpCode.trim().length < 6,
            icon: isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" /> : undefined,
          },
        ]}
      >
        <div className="space-y-4 tf-body">
          {identityChanges.length > 0 && (
            <div className="rounded-xl border border-gray-200 dark:border-slate-700 p-3">
              <p className="mb-2 tf-eyebrow tracking-wide">What will change</p>
              <div className="space-y-1.5">
                {identityChanges.map(c => (
                  <div key={c.field} className="grid grid-cols-[3.5rem_1fr] gap-2 text-sm">
                    <span className="font-medium text-gray-500 dark:text-slate-400">{c.field}</span>
                    <span className="min-w-0 break-words">
                      <span className="text-gray-500 line-through dark:text-slate-500">{c.from}</span>
                      <span className="mx-1.5 text-gray-500">→</span>
                      <span className="font-semibold text-gray-900 dark:text-slate-50">{c.to}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <ol className="space-y-2">
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-white"><Check className="h-3 w-3" /></span>
              <span>
                {identityOtp?.alreadySent ? 'A code was already sent' : 'A 6-digit code was emailed'} to{' '}
                <span className="font-semibold text-gray-900 dark:text-slate-50 break-all">{identityOtp?.sentTo}</span>
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-blue text-xs font-semibold text-white">2</span>
              <span>Ask the user to check that inbox and share the code with you</span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-blue text-xs font-semibold text-white">3</span>
              <span>Type it below and click <span className="font-semibold">Verify &amp; Save</span></span>
            </li>
          </ol>

          <div>
            <label htmlFor="identity-otp-code" className="mb-1.5 block tf-label">6-digit code</label>
            <Input
              id="identity-otp-code"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={identityOtpCode}
              maxLength={6}
              onChange={(e) => { setIdentityOtpCode(e.target.value.replace(/\D/g, '')); setIdentityOtpError(''); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && identityOtp && identityOtpCode.trim().length === 6 && !isSaving) {
                  handleUpdateUser({ code: identityOtpCode.trim(), requestId: identityOtp.requestId });
                }
              }}
              className="text-center tracking-[0.5em] font-mono text-lg max-sm:text-base"
            />
            {identityOtpError && <p className="mt-1.5 text-xs font-medium text-destructive">{identityOtpError}</p>}
          </div>

          <p className="tf-meta">
            Nothing is saved until the code is verified. The code works for 10 minutes — if it didn&apos;t arrive, ask the
            user to check spam, or click <span className="font-semibold">Send new code</span>. <span className="font-semibold">Cancel change</span> keeps the old {identityChanges.length === 1 ? identityChanges[0].field.toLowerCase() : 'name and email'}.
          </p>
        </div>
      </AppModal>
    </div>
  );
}
