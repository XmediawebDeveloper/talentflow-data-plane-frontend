'use client';

import { PageHelp } from '@/components/help/PageHelp';
import {
  UserCheck,
  Plus,
  BarChart3,
  TrendingUp,
  History,
  UserMinus,
  UserPlus,
  Download,
  AlertCircle,
  RefreshCw,
  ArrowRightLeft,
  UsersRound,
  Info,
  ChevronDown,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { showErrorToast, statusOf, errorNextStep as errorNextStepText } from '@/lib/utils/errorToast';
import { errorText, isFriendlyErrorText } from '@/lib/utils/friendlyError';
import FeatureGate from '@/components/shared/FeatureGate';
import teamService, { Team, TeamCapacity, TeamStats, TeamUsageSummary } from '@/lib/services/teamService';
import MoveToTeamDialog from '@/components/teams/MoveToTeamDialog';
import { TEAM_NAME_MAX, TEAM_DESCRIPTION_MAX } from '@/components/teams/TeamFormModal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { IconButton } from '@/components/ui/icon-button';
import InactiveMembersBanner, { type InactiveMemberItem } from '@/components/teams/InactiveMembersBanner';
import { TEAM_HELP, TeamNote } from '@/components/teams/teamHelpText';
import TeamsHowItWorks from '@/components/teams/TeamsHowItWorks';
import LastActive from '@/components/teams/LastActive';
import { rememberBillingPeriod, useTeamUnitsPeriod } from '@/components/teams/reportControls';
import type { TeamStatsCardKey } from '@/components/teams/TeamStatsCards';
import { formatTeamUnits, formatTeamDateTime, type TeamUnits } from '@/components/teams/TeamCard';
import { UNIT_KEYS } from '@/lib/constants/unitColors';
import userService, { ApiUser } from '@/lib/services/userService';
import {
  TeamStatsCards,
  TeamCard,
  TeamManagementSkeleton,
  TeamListTable,
  TeamFormModal,
  TeamDetailsModal,
  DeleteConfirmDialog,
  EmptyState,
  TeamFormData,
  TeamAnalyticsDashboard,
  TeamUsageAnalytics,
} from '@/components/teams';
import TeamHistory from '@/components/teams/TeamHistory';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { useAuth } from '@/components/providers/AuthProvider';
import { parseIST, toISODateIST } from '@/lib/utils/dateUtils';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import ListToolbar from '@/components/ui/list-toolbar';
import ListViewToggle, { ListDisplayMode } from '@/components/ui/list-view-toggle';
import ToolbarFilterSelect from '@/components/ui/toolbar-filter-select';
import ListCountBadge from '@/components/ui/list-count-badge';
import ListEmptyState from '@/components/ui/list-empty-state';
import FadeIn from '@/components/ui/fade-in';
import ListPagination from '@/components/ListPagination';
import { Tooltip } from '@/components/ui/tooltip';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, type ExportFileFormat } from '@/lib/utils/exportUtils';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard } from '@/components/ui/mobile-record-card';
import { ClearSortChip, SortableHeader, ariaSort, sortRows, useTableSort, type SortDir } from '@/components/ui/sortable-header';
import type { TeamListSortKey } from '@/components/teams/TeamListTable';
import { IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { clickableRowProps } from '@/lib/a11y/clickableProps';

// Multiples of 6, so every page size fills whole rows in the 2- and 3-column grid.
// Same page sizes as every other list (ListPagination's defaults).
const TEAM_PAGE_SIZES = [5, 10, 20, 40, 100];

/** Every active user — one /users/paged call (legacy 100-per-page walk only on
 *  an older backend), for the member picker and the Unassigned view. */
async function fetchAllActiveUsers(): Promise<ApiUser[]> {
  return userService.listAllActiveUsers();
}

/** Units per team over `range` — the current billing period, see
 *  useTeamUnitsPeriod (all teams for admins, own teams otherwise). */
async function fetchTeamUnits(isAdmin: boolean, range: { from: string; to: string }, isBilling?: boolean): Promise<Record<string, TeamUnits>> {
  const { from, to } = range;
  // 'billing' resolves server-side to the exact billing-period-start instant
  // rather than midnight of `from`'s date, matching Usage History's User-Wise tab.
  const period = isBilling ? 'billing' : undefined;
  const res = isAdmin ? await teamService.getAllTeamsUsage(from, to, period) : await teamService.getMyTeamsUsage(from, to, period);
  const out: Record<string, TeamUnits> = {};
  for (const t of (res.teams ?? []) as TeamUsageSummary[]) {
    const row = { total: 0 } as TeamUnits;
    for (const k of UNIT_KEYS) {
      row[k] = t.by_type?.[k]?.total_consumed ?? 0;
      row.total += row[k];
    }
    out[t.team_id] = row;
  }
  return out;
}

/** Team id → creator's name, from the history's "Team Created" events. The team
 *  API has no created_by field; the history does (scoped by the backend to what the user may see). */
async function fetchTeamCreators(): Promise<Record<string, string>> {
  // One query on the server; the history walk below is the older-backend fallback.
  try {
    return await teamService.getTeamCreators();
  } catch { /* fall back */ }
  const PAGE = 200; // the history API accepts limit ≤ 200
  const out: Record<string, string> = {};
  for (let offset = 0; offset < 2500; offset += PAGE) {
    const res = await teamService.getTeamsHistory(PAGE, offset, 'TEAM_CREATED');
    for (const e of res.items) if (e.actor_name && !out[e.team_id]) out[e.team_id] = e.actor_name;
    if (res.items.length < PAGE || offset + PAGE >= res.total) break;
  }
  return out;
}

// Members / Unassigned lists — plain rows, so the usual list sizes.
const PEOPLE_PAGE_SIZES = [5, 10, 20, 40, 100];

type TeamListView = 'teams-all' | 'members' | 'unassigned';
const TEAM_LIST_VIEWS: TeamListView[] = ['teams-all', 'members', 'unassigned'];
// '' = all teams; the other two are the "needs attention" slices.
type TeamAttention = '' | 'no-lead' | 'empty';

/** `unitsPeriod`: what the Units column covers ("billing period", or "last 30 days" without one). */
const teamsExportHeaders = (unitsPeriod: string) =>
  ['Team', 'Description', 'Team Lead', 'Lead Email', 'Members', 'Member Names', `Units (${unitsPeriod})`, 'Created', 'Created By'];
const MEMBERS_EXPORT_HEADERS = ['Member', 'Email', 'Team', 'Role', 'Team Lead'];
const UNASSIGNED_EXPORT_HEADERS = ['Name', 'Email', 'Role'];

const formatRole = (role?: string) => (role ? role.replace(/_/g, ' ').toLowerCase() : '');
/** The role as the lists show it ("tenant_admin" → "Tenant Admin"), for exports. */
const roleLabel = (role?: string) => formatRole(role).replace(/\b\w/g, (c) => c.toUpperCase());

/** Save errors: 409 (name taken / already in a team) shows the server's words via the
 *  helper; 503 (plan can't be checked) too, when it sent a readable reason. */
const showSaveError = (error: unknown, title: string) => {
  const text = errorText(error);
  showErrorToast(error, title, statusOf(error) === 503 && isFriendlyErrorText(text) ? { description: text } : {});
};

/** The server's reason when it refused the team NAME (409 taken, 400 too long / short) —
 *  shown inline on the name field instead of a toast. null for any other error. */
const nameErrorFrom = (error: unknown): string | null => {
  const status = statusOf(error);
  const text = errorText(error);
  if (status === 409 && /team (named|with this name)/i.test(text)) return text;
  if ((status === 400 || status === 422) && /^team name/i.test(text)) return text;
  return null;
};

type TeamSort = TeamListSortKey;
// Each key's natural direction (what its dropdown option means): names A–Z,
// everything else largest / newest first. `sortDir` holds the true direction.
const naturalTeamSortDir = (key: TeamSort): SortDir => (key === 'name' ? 'asc' : 'desc');
const TEAM_SORTS: { value: TeamSort; label: string }[] = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'newest', label: 'Newest first' },
  { value: 'members', label: 'Most members' },
  // Shown as "Most units (<period>)" — the period comes from useTeamUnitsPeriod.
  { value: 'units', label: 'Most units' },
];


export default function TeamManagementPage() {
  const router = useRouter();
  const { user: authUser, isLoading: authLoading, isTenantAdmin, hasPermission, hasPermissionCode } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [stats, setStats] = useState<TeamStats>({
    total_teams: 0,
    total_members: 0,
    avg_members_per_team: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  // Bumped by the load-failure toast's Retry to re-run the page load.
  const [reloadKey, setReloadKey] = useState(0);
  const [availableUsers, setAvailableUsers] = useState<ApiUser[]>([]);
  // Units per team over the current billing period (the report tabs' default
  // range). null = not loaded or no access to usage — the Units column / box
  // is then left out entirely.
  const [unitsByTeam, setUnitsByTeam] = useState<Record<string, TeamUnits> | null>(null);
  const unitsPeriod = useTeamUnitsPeriod();
  const unitsRangeKey = `${unitsPeriod.range.from}|${unitsPeriod.range.to}`;
  // Units column — only for users who may see team usage (and the page:
  // View Teams); best effort. Waits for the billing period, and reloads if it
  // changes (a new period starts).
  const canSeeTeamUnits = !authLoading && (isTenantAdmin || (hasPermission('canViewTeams') && hasPermissionCode('teams:view_reports')));
  useEffect(() => {
    if (!canSeeTeamUnits || !unitsPeriod.ready) return;
    let live = true;
    fetchTeamUnits(isTenantAdmin, unitsPeriod.range, unitsPeriod.label === 'billing period')
      .then((u) => { if (live) setUnitsByTeam(u); })
      .catch(() => { /* column stays hidden */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeeTeamUnits, unitsPeriod.ready, unitsRangeKey, isTenantAdmin]);
  // Team id → creator's name (admins only; null = not available → column hidden).
  const [createdBy, setCreatedBy] = useState<Record<string, string> | null>(null);
  // Every active user, for the Unassigned view. null = not loaded / no access to
  // the user list — the Unassigned card and view are then left out.
  const [allUsers, setAllUsers] = useState<ApiUser[] | null>(null);
  // Users for the member picker — popups open first and show this while loading.
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  // The page load failed — an inline error with Retry replaces the list (not "No teams yet").
  const [loadError, setLoadError] = useState<unknown>(null);
  // The plan's team limits (GET /teams/capacity). null = not loaded — nothing is limited.
  const [capacity, setCapacity] = useState<TeamCapacity | null>(null);
  // Members / Unassigned bulk selection, remembered with the view it was made in.
  const [selection, setSelection] = useState<{ view: TeamListView; ids: string[] }>({ view: 'members', ids: [] });
  // "Move to team" / "Add to team" picker: who is moving, and from which team.
  const [moveTarget, setMoveTarget] = useState<{ mode: 'move' | 'add'; userIds: string[]; fromTeamId?: string; subject: string } | null>(null);
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  // One Team popup for view + edit (+ delete): null = closed.
  const [teamModal, setTeamModal] = useState<'view' | 'edit' | null>(null);
  const [isPreparingEdit, setIsPreparingEdit] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [activeTab, setActiveTab] = useState<'teams' | 'usage' | 'analytics' | 'history'>('teams');
  // "How Teams work" panel under the header: closed by default, opened from its header.
  const [guideOpen, setGuideOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTeamLead, setFilterTeamLead] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  // Drill-in pattern: 'cards' shows only the 3 stat tiles; clicking one expands
  // into a focused list view. Each card maps to its own listView so the panel
  // reflects what was clicked. Mirrors /recruitment/job-openings and
  // /organization/role-management.
  // Opens on the first card (Total Teams) already drilled in.
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  const [listView, setListView] = useState<TeamListView>('teams-all');
  const isTeamsView = listView === 'teams-all';
  const [attentionFilter, setAttentionFilter] = useState<TeamAttention>('');
  // Members + Unassigned views: their own team filter and pagination.
  const [memberTeamFilter, setMemberTeamFilter] = useState('');
  const [peoplePageSize, setPeoplePageSize] = useState(10);
  // Members / Unassigned page, remembered with the key it was picked under (see peopleKey below).
  const [peoplePager, setPeoplePager] = useState({ key: '', page: 1 });
  const [showExportModal, setShowExportModal] = useState(false);
  // Team clicked in Analytics — Team Usage opens with it expanded.
  const [usageFocusTeamId, setUsageFocusTeamId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<TeamSort>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  // Dropdown / card drill-in: pick a key in its natural direction.
  const applyTeamSort = (key: TeamSort) => {
    setSortBy(key);
    setSortDir(naturalTeamSortDir(key));
  };
  // List-table header click: the sorted column flips, a new one opens in its natural direction.
  const handleHeaderSort = (key: TeamSort) => {
    if (key === sortBy) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else applyTeamSort(key);
    setCurrentPage(1);
  };
  const [displayMode, setDisplayMode] = useState<ListDisplayMode>('grid');
  const openListView = (card: TeamStatsCardKey) => {
    if (card === 'units') {
      // Same numbers as the card: Team Usage on the current billing period.
      rememberBillingPeriod();
      setActiveTab('usage');
      return;
    }
    setListView(card === 'members' ? 'members' : card === 'unassigned' ? 'unassigned' : 'teams-all');
    if (card === 'total') setAttentionFilter('');
    else if (card === 'no-lead') setAttentionFilter('no-lead');
    setPageView('list');
  };

  // Persist scroll + view state so returning to this page lands where the user
  // left off. Re-detect the scroll container when the tab or two-step view flips
  // (height changes drastically between the cards overview and the list).
  const rootRef = useScrollRestoration<HTMLDivElement>('org-team-management', !isLoading, [pageView, activeTab]);
  const memberSort = useTableSort<'name' | 'team' | 'role' | 'lead' | 'lastActive'>({ descFirst: ['lead', 'lastActive'] });
  // currentPage and the people pager are persisted too; the page reset on
  // filter change uses useResetPageOnChange, so the restore doesn't clobber them.
  const listStateRestored = useListStatePersistence(
    'org-team-management',
    { activeTab, pageView, listView, searchQuery, filterTeamLead, attentionFilter, memberTeamFilter, sortBy, sortDir, displayMode, itemsPerPage, peoplePageSize, currentPage, peoplePager, memberSortKey: memberSort.sortKey, memberSortDir: memberSort.sortDir },
    (s) => {
      // A saved 'guide' (the old How Teams work tab, now a panel) is ignored, so it lands on Teams.
      if (s.activeTab === 'teams' || s.activeTab === 'usage' || s.activeTab === 'analytics' || s.activeTab === 'history') {
        setActiveTab(s.activeTab as typeof activeTab);
      }
      // A 'cards' value saved before the list became the default is ignored.
      if (s.pageView === 'list') setPageView(s.pageView);
      if (TEAM_LIST_VIEWS.includes(s.listView as TeamListView)) setListView(s.listView as TeamListView);
      if (s.attentionFilter === '' || s.attentionFilter === 'no-lead' || s.attentionFilter === 'empty') setAttentionFilter(s.attentionFilter);
      if (typeof s.memberTeamFilter === 'string') setMemberTeamFilter(s.memberTeamFilter);
      if (typeof s.peoplePageSize === 'number' && PEOPLE_PAGE_SIZES.includes(s.peoplePageSize)) setPeoplePageSize(s.peoplePageSize);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.filterTeamLead === 'string') setFilterTeamLead(s.filterTeamLead);
      if (TEAM_SORTS.some((o) => o.value === s.sortBy)) {
        const key = s.sortBy as TeamSort;
        setSortBy(key);
        // Snapshots saved before sortDir existed fall back to the key's natural direction.
        setSortDir(s.sortDir === 'asc' || s.sortDir === 'desc' ? s.sortDir : naturalTeamSortDir(key));
      }
      if (s.displayMode === 'grid' || s.displayMode === 'list') setDisplayMode(s.displayMode);
      if (typeof s.itemsPerPage === 'number' && TEAM_PAGE_SIZES.includes(s.itemsPerPage)) setItemsPerPage(s.itemsPerPage);
      if (typeof s.currentPage === 'number' && s.currentPage >= 1) setCurrentPage(s.currentPage);
      // Members column sort; restored with the pager, whose key includes it, so the page survives.
      if (s.memberSortKey === null || s.memberSortKey === 'name' || s.memberSortKey === 'team' || s.memberSortKey === 'role' || s.memberSortKey === 'lead' || s.memberSortKey === 'lastActive') {
        memberSort.setSort?.(s.memberSortKey, s.memberSortDir === 'desc' ? 'desc' : 'asc');
      }
      const pager = s.peoplePager as { key?: unknown; page?: unknown } | undefined;
      if (pager && typeof pager.key === 'string' && typeof pager.page === 'number' && pager.page >= 1) setPeoplePager({ key: pager.key, page: pager.page });
    },
  );

  useEffect(() => {
    // The signed-in user comes from AuthProvider (already loaded for the app
    // shell) — no second /auth/me call just to read permissions.
    if (authLoading || !authUser) return;
    let isMounted = true;

    const initializePage = async () => {
      // Mirrors routeAccess.ts and the backend (/teams needs the owner or
      // View Teams). No access → Chat, quietly; the Teams tab is greyed out.
      const hasAccess = isTenantAdmin || hasPermission('canViewTeams');

      if (!hasAccess) {
        router.replace('/chat');
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      try {
        const [teamsData, statsData] = await Promise.all([
          teamService.getTeams(),
          teamService.getTeamStats(),
        ]);

        if (!isMounted) return;
        setTeams(teamsData);
        setStats(statsData);
        // Units column: loaded by its own effect below, once the billing
        // period is known.
        // "Created by" — from the team history; anyone who can view teams may read it
        // (the backend scopes it to their teams).
        fetchTeamCreators()
          .then((c) => { if (isMounted) setCreatedBy(c); })
          .catch(() => { /* column stays hidden */ });
        // Plan limits for the header and the Create / member pickers — best effort.
        teamService.getCapacity()
          .then((c) => { if (isMounted) setCapacity(c); })
          .catch(() => { /* no limits shown */ });
        // Unassigned view — optional, so it never blocks or fails the page.
        fetchAllActiveUsers()
          .then((users) => { if (isMounted) setAllUsers(users); })
          .catch(() => { /* no access to the user list: card stays hidden */ });
      } catch (error: unknown) {
        console.error('Error fetching data:', error);
        if (!isMounted) return;
        setLoadError(error);
        setTeams([]);
        setStats({ total_teams: 0, total_members: 0, avg_members_per_team: 0 });
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void initializePage();
    return () => {
      isMounted = false;
    };
    // Keyed on the user's id, so a background permission refresh doesn't reload the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, authUser?.id, router, reloadKey]);

  // A restored filter whose team / lead no longer exists would empty the list while its
  // dropdown (which no longer lists it) shows "All" — such a filter is ignored.
  const activeLeadFilter = filterTeamLead && teams.some((t) => t.team_lead?.id === filterTeamLead) ? filterTeamLead : '';
  const activeMemberTeamFilter = memberTeamFilter && teams.some((t) => t.id === memberTeamFilter) ? memberTeamFilter : '';
  // Search is trimmed and case-insensitive on every view.
  const searchTerm = searchQuery.trim().toLowerCase();

  const filteredTeams = useMemo(() => {
    let result = teams;

    if (searchTerm) {
      // Also matches the lead and any member, so "which team is Priya in?" works.
      const query = searchTerm;
      result = result.filter(
        (team) =>
          team.name.toLowerCase().includes(query) ||
          (team.description && team.description.toLowerCase().includes(query)) ||
          team.team_lead?.name?.toLowerCase().includes(query) ||
          (team.members || []).some(
            (m) => m.name?.toLowerCase().includes(query) || m.email?.toLowerCase().includes(query),
          )
      );
    }

    if (activeLeadFilter) {
      result = result.filter((team) => team.team_lead?.id === activeLeadFilter);
    }

    if (attentionFilter === 'no-lead') result = result.filter((team) => !team.team_lead);
    else if (attentionFilter === 'empty') result = result.filter((team) => (team.member_count || 0) === 0);

    const byName = (a: Team, b: Team) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    const sorters: Record<TeamSort, (a: Team, b: Team) => number> = {
      name: byName,
      // By time, not by string (created_at formats can differ in precision / offset).
      newest: (a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0) || byName(a, b),
      members: (a, b) => (b.member_count || 0) - (a.member_count || 0) || byName(a, b),
      units: (a, b) => (unitsByTeam?.[b.id]?.total ?? -1) - (unitsByTeam?.[a.id]?.total ?? -1) || byName(a, b),
    };
    // sortDir opposite to the key's natural direction reverses the sorter.
    const sign = sortDir === naturalTeamSortDir(sortBy) ? 1 : -1;
    return [...result].sort((a, b) => sign * sorters[sortBy](a, b));
  }, [teams, searchTerm, activeLeadFilter, attentionFilter, sortBy, sortDir, unitsByTeam]);

  // The team list arrives with the stats, and the filters apply to it, so the
  // counts stay derived from it (/teams/stats returns the same numbers).
  const attentionCounts = useMemo(() => ({
    noLead: teams.filter((t) => !t.team_lead).length,
    empty: teams.filter((t) => (t.member_count || 0) === 0).length,
  }), [teams]);
  const units30Total = useMemo(
    () => (unitsByTeam ? Object.values(unitsByTeam).reduce((sum, u) => sum + u.total, 0) : null),
    [unitsByTeam],
  );
  const maxMembers = useMemo(() => teams.reduce((max, t) => Math.max(max, t.member_count || 0), 0), [teams]);
  // Teams that exist now — History only links these (a deleted team can't open).
  const existingTeamIds = useMemo(() => new Set(teams.map((t) => t.id)), [teams]);


  // Deleting the last team on the last page used to leave an empty page — the
  // page shown is clamped to the last one that still has rows.
  const lastTeamPage = Math.max(1, Math.ceil(filteredTeams.length / itemsPerPage));
  const teamPage = Math.min(currentPage, lastTeamPage);

  const paginatedTeams = useMemo(() => {
    const start = (teamPage - 1) * itemsPerPage;
    return filteredTeams.slice(start, start + itemsPerPage);
  }, [filteredTeams, teamPage, itemsPerPage]);

  const teamsPagination = (attached: boolean) => (
    <ListPagination
      attached={attached}
      currentPage={teamPage}
      itemsPerPage={itemsPerPage}
      totalItems={filteredTeams.length}
      onPageChange={setCurrentPage}
      onItemsPerPageChange={(size) => {
        setItemsPerPage(size);
        setCurrentPage(1);
      }}
      pageSizeOptions={TEAM_PAGE_SIZES}
      itemLabel="teams"
    />
  );


  // User id → last sign-in (null = never), from the users list the page already
  // loads. Team member objects carry no last_login; null map = list not loaded →
  // the Last active column is left out. Deactivated members aren't in it ("—").
  const lastLoginById = useMemo(
    () => (allUsers ? new Map(allUsers.map((u) => [u.id, u.last_login ?? null] as const)) : null),
    [allUsers],
  );

  // Team Members view: flatten members across all teams, tag each with their team.
  // Search filters by member name/email or the team they belong to.
  const flattenedMembers = useMemo(() => {
    const rows = teams.flatMap((team) =>
      (team.members || []).map((m) => ({
        id: `${team.id}:${m.id}`,
        memberId: m.id,
        name: m.name,
        email: m.email,
        avatar_url: m.avatar_url,
        role: m.role,
        teamId: team.id,
        teamName: team.name,
        isLead: team.team_lead?.id === m.id,
      })),
    );
    const inTeam = activeMemberTeamFilter ? rows.filter((r) => r.teamId === activeMemberTeamFilter) : rows;
    if (!searchTerm) return inTeam;
    const q = searchTerm;
    return inTeam.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        formatRole(r.role).includes(q),
    );
  }, [teams, searchTerm, activeMemberTeamFilter]);

  const sortedMembers = useMemo(
    () =>
      sortRows(flattenedMembers, memberSort.sortKey, memberSort.sortDir, {
        name: (r) => r.name,
        team: (r) => r.teamName,
        role: (r) => formatRole(r.role),
        lead: (r) => r.isLead,
        lastActive: (r) => {
          const at = lastLoginById?.get(r.memberId);
          return at ? parseIST(at).getTime() : null;
        },
      }),
    [flattenedMembers, memberSort.sortKey, memberSort.sortDir, lastLoginById],
  );

  // Active users who are in no team (one user belongs to at most one team).
  const unassignedUsers = useMemo(() => {
    if (!allUsers) return [];
    const assigned = new Set(teams.flatMap((t) => (t.members || []).map((m) => m.id)));
    return allUsers
      .filter((u) => !assigned.has(u.id))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [allUsers, teams]);
  const filteredUnassigned = useMemo(() => {
    if (!searchTerm) return unassignedUsers;
    const q = searchTerm;
    return unassignedUsers.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || formatRole(u.role).includes(q));
  }, [unassignedUsers, searchTerm]);

  // Members and Unassigned share one pager (only one is on screen at a time).
  const peopleTotal = listView === 'unassigned' ? filteredUnassigned.length : sortedMembers.length;
  const lastPeoplePage = Math.max(1, Math.ceil(peopleTotal / peoplePageSize));
  // The page is remembered with the view/search/filter/sort it was picked under;
  // change any of those and it falls back to page 1. Clamped to the last page.
  const peopleKey = `${listView}|${searchTerm}|${activeMemberTeamFilter}|${memberSort.sortKey}|${memberSort.sortDir}`;
  const peoplePage = Math.min(peoplePager.key === peopleKey ? peoplePager.page : 1, lastPeoplePage);
  const setPeoplePage = (page: number) => setPeoplePager({ key: peopleKey, page });
  const pageSlice = <T,>(rows: T[]) => rows.slice((peoplePage - 1) * peoplePageSize, peoplePage * peoplePageSize);
  const pagedMembers = useMemo(() => pageSlice(sortedMembers), [sortedMembers, peoplePage, peoplePageSize]); // eslint-disable-line react-hooks/exhaustive-deps
  const pagedUnassigned = useMemo(() => pageSlice(filteredUnassigned), [filteredUnassigned, peoplePage, peoplePageSize]); // eslint-disable-line react-hooks/exhaustive-deps
  const peoplePagination = (noun: string) => (
    <ListPagination
      attached
      currentPage={peoplePage}
      itemsPerPage={peoplePageSize}
      totalItems={peopleTotal}
      onPageChange={setPeoplePage}
      onItemsPerPageChange={(size) => {
        setPeoplePageSize(size);
        setPeoplePage(1);
      }}
      pageSizeOptions={PEOPLE_PAGE_SIZES}
      itemLabel={noun}
    />
  );

  // Switching between the Teams / Members / Unassigned views starts on page 1 too.
  // Not when the saved ones are put back on return (see the hook).
  useResetPageOnChange([searchTerm, activeLeadFilter, attentionFilter, sortBy, sortDir, listView], () => setCurrentPage(1), listStateRestored);

  // Two teams with the same name are indistinguishable in every picker and
  // report, so names must be unique (case-insensitive).
  const isDuplicateTeamName = (name: string, excludeId?: string) => {
    const normalized = name.trim().toLowerCase();
    return teams.some((team) => team.id !== excludeId && team.name.trim().toLowerCase() === normalized);
  };

  // Create and Edit share these rules (Edit used to demand a member and skip
  // the length check; Create skipped the member check). A team may be empty —
  // members can be added later from the card's "Add members".
  const validateTeamForm = (data: TeamFormData, excludeId?: string): string | null => {
    const name = data.name.trim();
    // Length limits only for a changed value (an older, longer name / description still saves).
    const before = excludeId ? teams.find((t) => t.id === excludeId) : undefined;
    if (!name) return 'Please enter a team name';
    if (name.length < 2) return 'Team name must be at least 2 characters';
    if (name.length > TEAM_NAME_MAX && name !== (before?.name ?? '').trim()) return `Team name must be ${TEAM_NAME_MAX} characters or fewer`;
    const description = data.description.trim();
    if (description.length > TEAM_DESCRIPTION_MAX && description !== (before?.description ?? '').trim()) {
      return `Description must be ${TEAM_DESCRIPTION_MAX} characters or fewer`;
    }
    if (isDuplicateTeamName(name, excludeId)) return `A team named "${name}" already exists`;
    if (data.teamLeadId && !data.memberIds.includes(data.teamLeadId)) {
      return isTenantAdmin
        ? 'Team lead must be a member of the team'
        : 'The team lead must stay in the team. Only an admin can change the team lead.';
    }
    return null;
  };

  const teamLeads = useMemo(() => {
    return teams
      .filter((team) => team.team_lead)
      .map((team) => team.team_lead!)
      .filter((lead, index, self) => self.findIndex((item) => item.id === lead.id) === index);
  }, [teams]);

  const fetchAvailableUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const users = await fetchAllActiveUsers();
      setAvailableUsers(users);
      setAllUsers(users);
    } catch (error: unknown) {
      console.error('Error fetching users:', error);
      showErrorToast(error, "Couldn't load available users", { id: 'teams-available-users', retry: fetchAvailableUsers });
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const refreshData = async (): Promise<boolean> => {
    try {
      const [teamsData, statsData] = await Promise.all([
        teamService.getTeams(),
        teamService.getTeamStats(),
      ]);
      setTeams(teamsData);
      setStats(statsData);
      if (capacity !== null) {
        teamService.getCapacity().then(setCapacity).catch(() => { /* keep the last numbers */ });
      }
      // Keep the Units column in step (members moving changes what a team used).
      if (createdBy !== null) {
        fetchTeamCreators().then(setCreatedBy).catch(() => { /* keep the last names */ });
      }
      if (unitsByTeam !== null) {
        fetchTeamUnits(isTenantAdmin, unitsPeriod.range, unitsPeriod.label === 'billing period').then(setUnitsByTeam).catch(() => { /* keep the last numbers */ });
      }
      return true;
    } catch (error) {
      console.error('Error refreshing data:', error);
      // The save itself worked — say the list may be out of date and offer a retry.
      showErrorToast(error, "Couldn't refresh the team list", { id: 'teams-load', retry: refreshData });
      return false;
    }
  };

  // Deactivated users who are still in a team (admin only: removing a member is an admin action).
  const inactiveMembers: InactiveMemberItem[] = isTenantAdmin
    ? teams.flatMap((t) =>
        (t.members ?? []).filter((m) => m.is_active === false).map((m) => ({ teamId: t.id, teamName: t.name, member: m })),
      )
    : [];

  const removeInactiveMember = async (teamId: string, memberId: string) => {
    try {
      await teamService.removeTeamMember(teamId, memberId);
      toast.success('Member removed from the team');
      await refreshData();
      if (selectedTeam?.id === teamId) {
        try {
          setSelectedTeam(await teamService.getTeam(teamId));
        } catch {
          /* keep the popup's last data */
        }
      }
    } catch (err) {
      showErrorToast(err, "Couldn't remove the member");
    }
  };

  // Admin only: clears a deactivated lead from the Team popup.
  const handleClearLead = async (teamId: string) => {
    try {
      await teamService.updateTeam(teamId, { team_lead_id: null });
      toast.success('Team lead cleared');
      await refreshData();
      if (selectedTeam?.id === teamId) {
        try {
          setSelectedTeam(await teamService.getTeam(teamId));
        } catch {
          /* keep the popup's last data */
        }
      }
    } catch (err) {
      showErrorToast(err, "Couldn't clear the team lead");
    }
  };

  const canCreateTeams = isTenantAdmin || hasPermission('canCreateTeams');
  // Plan limits: Create Team is blocked (with the reason) when the plan has no Teams or is at its team limit.
  const capacityBlock = !capacity
    ? ''
    : !capacity.teams_enabled
      ? "Teams aren't included in your current plan"
      : capacity.max_teams != null && capacity.current_teams >= capacity.max_teams
        ? `Your plan allows up to ${capacity.max_teams} ${capacity.max_teams === 1 ? 'team' : 'teams'}. Delete a team or upgrade to add more.`
        : '';
  const createDisabledReason = !canCreateTeams ? 'You do not have permission to create teams' : capacityBlock;
  // Only a tenant admin can set or change a team lead (the backend returns 403 otherwise).
  const canSetLead = isTenantAdmin;
  const canEditTeams = isTenantAdmin || hasPermission('canUpdateTeams');
  const canDeleteTeams = isTenantAdmin || hasPermission('canDeleteTeams');
  const canViewUsageTab = isTenantAdmin || hasPermissionCode('teams:view_reports');
  const canViewAnalyticsTab = isTenantAdmin || hasPermissionCode('teams:view_reports');

  // ── Members / Unassigned: move, bulk add / remove (same gate as editing a team) ──
  const selectedIds = selection.view === listView ? selection.ids : [];
  const pageRowIds = listView === 'members' ? pagedMembers.map((r) => r.id) : listView === 'unassigned' ? pagedUnassigned.map((u) => u.id) : [];
  const allPageSelected = pageRowIds.length > 0 && pageRowIds.every((id) => selectedIds.includes(id));
  const somePageSelected = pageRowIds.some((id) => selectedIds.includes(id));
  // Selected rows that are still listed (a refresh or a search can hide some).
  const selectedMemberRows = listView === 'members' ? sortedMembers.filter((r) => selectedIds.includes(r.id)) : [];
  const selectedUnassigned = listView === 'unassigned' ? filteredUnassigned.filter((u) => selectedIds.includes(u.id)) : [];
  const selectedCount = listView === 'members' ? selectedMemberRows.length : selectedUnassigned.length;
  const clearSelection = () => setSelection({ view: listView, ids: [] });
  const toggleSelected = (id: string) =>
    setSelection({ view: listView, ids: selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id] });
  const togglePageSelected = () =>
    setSelection({
      view: listView,
      ids: allPageSelected ? selectedIds.filter((id) => !pageRowIds.includes(id)) : Array.from(new Set([...selectedIds, ...pageRowIds])),
    });

  const handleMoveConfirm = async (toTeamId: string) => {
    if (!moveTarget) return;
    const toName = teams.find((t) => t.id === toTeamId)?.name ?? 'the team';
    try {
      if (moveTarget.mode === 'add') {
        await teamService.addTeamMembers(toTeamId, moveTarget.userIds);
        toast.success(`${moveTarget.subject} added to ${toName}`);
      } else {
        const res = await teamService.moveMembers(moveTarget.userIds, toTeamId);
        const moved = res?.moved ?? moveTarget.userIds.length;
        toast.success(`${moved === 1 && moveTarget.userIds.length === 1 ? moveTarget.subject : `${moved} ${moved === 1 ? 'member' : 'members'}`} moved to ${toName}`);
      }
      setMoveTarget(null);
      clearSelection();
      await refreshData();
    } catch (error) {
      showSaveError(error, moveTarget.mode === 'add' ? "Couldn't add to the team" : "Couldn't move to the team");
    }
  };

  const handleBulkRemove = async () => {
    // One call per team the selected members are in.
    const byTeam = new Map<string, string[]>();
    for (const r of selectedMemberRows) byTeam.set(r.teamId, [...(byTeam.get(r.teamId) ?? []), r.memberId]);
    const results = await Promise.allSettled([...byTeam].map(([teamId, ids]) => teamService.removeTeamMembers(teamId, ids)));
    const failed = results.find((x): x is PromiseRejectedResult => x.status === 'rejected');
    setConfirmBulkRemove(false);
    clearSelection();
    if (failed) showSaveError(failed.reason, results.length > 1 ? "Some members couldn't be removed" : "Couldn't remove the members");
    else toast.success(`${selectedMemberRows.length} ${selectedMemberRows.length === 1 ? 'member' : 'members'} removed from ${byTeam.size === 1 ? 'the team' : 'their teams'}`);
    await refreshData();
  };

  /** Select-all + count + bulk buttons, above the Members / Unassigned list. */
  const selectionBar = canEditTeams && pageRowIds.length > 0 && (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-100 px-3 py-2.5 dark:border-slate-700/60 sm:px-6 max-lg:rounded-xl max-lg:border max-lg:bg-white max-lg:dark:bg-slate-900">
      <label className="inline-flex cursor-pointer items-center gap-2 tf-meta">
        <input
          type="checkbox"
          className="tf-checkbox"
          checked={allPageSelected}
          ref={(el) => { if (el) el.indeterminate = somePageSelected && !allPageSelected; }}
          onChange={togglePageSelected}
        />
        Select all on this page
      </label>
      {selectedCount > 0 && (
        <>
          <span className="tf-meta font-medium tabular-nums" aria-live="polite">{selectedCount} selected</span>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {listView === 'unassigned' ? (
              <Button
                size="sm"
                icon={<UserPlus className="h-4 w-4" />}
                onClick={() => setMoveTarget({
                  mode: 'add',
                  userIds: selectedUnassigned.map((u) => u.id),
                  subject: selectedUnassigned.length === 1 ? selectedUnassigned[0].name : `${selectedUnassigned.length} users`,
                })}
              >
                Add to team…
              </Button>
            ) : (
              <Button size="sm" variant="destructive" icon={<UserMinus className="h-4 w-4" />} onClick={() => setConfirmBulkRemove(true)}>
                Remove from team
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={clearSelection}>
              Clear selection
            </Button>
          </div>
        </>
      )}
    </div>
  );
  const rowCheckbox = (id: string, name: string) => (
    <input
      type="checkbox"
      className="tf-checkbox"
      checked={selectedIds.includes(id)}
      onChange={() => toggleSelected(id)}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Select ${name}`}
    />
  );

  // Inner view tabs — single source of truth so the mobile slider and the
  // desktop underline row stay identical (labels, icons, permission gating).
  type InnerTabKey = 'teams' | 'usage' | 'analytics' | 'history';
  const innerTabs: { key: InnerTabKey; label: string; short: string; icon: typeof UsersRound; enabled: boolean; denyMsg?: string }[] = [
    { key: 'teams', label: 'Teams', short: 'Teams', icon: UsersRound, enabled: true },
    { key: 'usage', label: 'Team Usage', short: 'Usage', icon: BarChart3, enabled: canViewUsageTab, denyMsg: 'You do not have permission to view team usage' },
    { key: 'analytics', label: 'Analytics', short: 'Analytics', icon: TrendingUp, enabled: canViewAnalyticsTab, denyMsg: 'You do not have permission to view team analytics' },
    // Anyone who can view teams; the backend scopes the history to their teams.
    ...(isTenantAdmin || hasPermission('canViewTeams') ? [{ key: 'history' as const, label: 'Teams History', short: 'History', icon: History, enabled: true }] : []),
  ];
  const shownTab: InnerTabKey = innerTabs.some((t) => t.key === activeTab && t.enabled) ? activeTab : 'teams';
  const selectInnerTab = (t: { key: InnerTabKey; enabled: boolean; denyMsg?: string }) => {
    // Locked tab: greyed with a hover tooltip; click is a no-op.
    if (!t.enabled) return;
    setActiveTab(t.key);
  };

  // Exports what the current list shows (its search and filters applied).
  const exportTitle = listView === 'members' ? 'Export Team Members' : listView === 'unassigned' ? 'Export Unassigned Users' : 'Export Teams';
  const exportHeaders = listView === 'members' ? MEMBERS_EXPORT_HEADERS : listView === 'unassigned' ? UNASSIGNED_EXPORT_HEADERS : teamsExportHeaders(unitsPeriod.label);
  const exportCount = listView === 'members' ? sortedMembers.length : listView === 'unassigned' ? filteredUnassigned.length : filteredTeams.length;
  const runExport = async (format: ExportFileFormat) => {
    const date = toISODateIST(new Date());
    if (listView === 'members') {
      const rows = sortedMembers.map((r) => [r.name, r.email, r.teamName, roleLabel(r.role), r.isLead ? 'Yes' : 'No']);
      await exportRows(format, MEMBERS_EXPORT_HEADERS, rows, `team-members-${date}`, { sheetName: 'Team Members' });
    } else if (listView === 'unassigned') {
      const rows = filteredUnassigned.map((u) => [u.name, u.email, roleLabel(u.role)]);
      await exportRows(format, UNASSIGNED_EXPORT_HEADERS, rows, `unassigned-users-${date}`, { sheetName: 'Unassigned Users' });
    } else {
      const rows = filteredTeams.map((t) => [
        t.name,
        t.description || '',
        t.team_lead?.name || '',
        t.team_lead?.email || '',
        t.member_count || 0,
        (t.members || []).map((m) => m.name).join('; '),
        unitsByTeam?.[t.id] ? formatTeamUnits(unitsByTeam[t.id].total) : '',
        formatTeamDateTime(t.created_at),
        createdBy?.[t.id] ?? '',
      ]);
      await exportRows(format, teamsExportHeaders(unitsPeriod.label), rows, `teams-${date}`, { sheetName: 'Teams' });
    }
    setShowExportModal(false);
  };

  const handleOpenCreateModal = async () => {
    // Locked: the button is greyed with a hover tooltip; click is a no-op.
    if (createDisabledReason) return;

    setShowCreateModal(true);
    void fetchAvailableUsers();
  };

  const handleCreateTeam = async (data: TeamFormData) => {
    const problem = validateTeamForm(data);
    if (problem) {
      toast.error(problem);
      return;
    }

    setIsCreating(true);
    try {
      const created = await teamService.createTeam({
        name: data.name,
        description: data.description || undefined,
        member_ids: data.memberIds,
        team_lead_id: canSetLead ? data.teamLeadId || undefined : undefined,
      });

      // "View team" opens the new team straight away.
      toast.success('Team created successfully', created?.id
        ? { action: { label: 'View team', onClick: () => { void handleViewDetails(created.id); } } }
        : undefined);
      setShowCreateModal(false);
      await refreshData();
    } catch (error: unknown) {
      console.error('Error creating team:', error);
      const nameError = nameErrorFrom(error);
      if (nameError) return { nameError };
      showSaveError(error, "Couldn't create team");
    } finally {
      setIsCreating(false);
    }
  };

  /* Opens the Team popup straight away from the row's data, then swaps in the
     fresh copy from the API (the click used to do nothing until that returned).
     A team not in the list (rare) still waits for the fetch. */
  const openTeamPopup = async (teamId: string, mode: 'view' | 'edit') => {
    const listed = teams.find((t) => t.id === teamId);
    if (listed) {
      setSelectedTeam(listed);
      setTeamModal(mode);
    }
    try {
      const team = await teamService.getTeam(teamId);
      if (listed) setSelectedTeam((prev) => (prev?.id === teamId ? team : prev));
      else {
        setSelectedTeam(team);
        setTeamModal(mode);
      }
    } catch (error) {
      if (!listed) {
        showErrorToast(error, mode === 'view' ? "Couldn't load team details" : "Couldn't load team data", {
          id: 'team-popup-load',
          retry: () => openTeamPopup(teamId, mode),
        });
      }
    }
  };

  const handleViewDetails = (teamId: string) => openTeamPopup(teamId, 'view');

  // "Add members" on a card: open the popup straight in edit mode.
  const handleManageTeam = (teamId: string) => {
    if (!canEditTeams) return;
    void fetchAvailableUsers();
    return openTeamPopup(teamId, 'edit');
  };

  // Edit button inside the popup: load the user list, then flip to the form.
  const handleStartEdit = async () => {
    if (!canEditTeams) return;
    setIsPreparingEdit(true);
    try {
      await fetchAvailableUsers();
      setTeamModal('edit');
    } finally {
      setIsPreparingEdit(false);
    }
  };

  const closeTeamModal = () => {
    setTeamModal(null);
    setSelectedTeam(null);
  };

  const handleUpdateTeam = async (data: TeamFormData) => {
    if (!selectedTeam) return;

    const problem = validateTeamForm(data, selectedTeam.id);
    if (problem) {
      toast.error(problem);
      return;
    }

    setIsUpdating(true);
    try {
      await teamService.updateTeam(selectedTeam.id, {
        name: data.name,
        // Sent even when emptied / removed — "undefined" left the old value in place.
        description: data.description,
        member_ids: data.memberIds,
        // Left out for non-admins: the lead stays as it is (only an admin can change it).
        ...(canSetLead ? { team_lead_id: data.teamLeadId || null } : {}),
      });

      toast.success('Team updated successfully');
      // Back to the details view, showing the saved team. A failed reload must
      // not read as a failed save (it used to say "Failed to update team").
      try {
        const [updatedTeam] = await Promise.all([teamService.getTeam(selectedTeam.id), refreshData()]);
        setSelectedTeam(updatedTeam);
        setTeamModal('view');
      } catch {
        closeTeamModal();
      }
    } catch (error: unknown) {
      console.error('Error updating team:', error);
      const nameError = nameErrorFrom(error);
      if (nameError) return { nameError };
      showSaveError(error, "Couldn't update team");
    } finally {
      setIsUpdating(false);
    }
  };

  // The Team popup stays in state (just hidden) while the confirm is up, so
  // cancelling the delete lands back where the user was.
  const handleOpenDeleteDialog = () => {
    if (!canDeleteTeams) return;
    setShowDeleteDialog(true);
  };

  const teamActionProps = {
    onViewDetails: handleViewDetails,
    onManageTeam: handleManageTeam,
    canManage: canEditTeams,
    maxMembers,
    unitsByTeam,
    unitsPeriod: unitsPeriod.label,
    createdBy,
    // Units click → Team Usage on the current billing period, that team expanded (same numbers).
    onOpenUsage: canViewUsageTab
      ? (teamId: string) => {
          rememberBillingPeriod();
          setUsageFocusTeamId(teamId);
          setActiveTab('usage');
        }
      : undefined,
  };

  const handleDeleteTeam = async () => {
    if (!selectedTeam) return;

    setIsDeleting(true);
    try {
      await teamService.deleteTeam(selectedTeam.id);
      toast.success('Team deleted successfully');
      setShowDeleteDialog(false);
      closeTeamModal();
      await refreshData();
    } catch (error: unknown) {
      console.error('Error deleting team:', error);
      showErrorToast(error, "Couldn't delete team");
    } finally {
      setIsDeleting(false);
    }
  };

  // Member pickers: a user can be in one team, so others' members are left out.
  const inOtherTeam = (userId: string, exceptTeamId?: string) =>
    teams.some((team) => team.id !== exceptTeamId && team.members?.some((member) => member.id === userId));
  const createPickerUsers = availableUsers.filter((user) => !inOtherTeam(user.id));
  const editPickerUsers = availableUsers.filter((user) => !inOtherTeam(user.id, selectedTeam?.id));
  // Users already in another team — the picker lists them greyed with that team's name.
  const unavailableFor = (exceptTeamId?: string) =>
    availableUsers.flatMap((user) => {
      const team = teams.find((t) => t.id !== exceptTeamId && t.members?.some((m) => m.id === user.id));
      return team ? [{ user, teamName: team.name }] : [];
    });

  if (isLoading) {
    return <TeamManagementSkeleton />;
  }

  return (
    <FeatureGate feature="teams">
      {/* Card, breadcrumb, organization tabs and the tab panel come from
          app/(dashboard)/organization/layout.tsx — this renders the panel's content. */}
      <div ref={rootRef}>
            <PageHelp id="org-teams" summary="Group users into teams, choose a team lead, and see each team's hiring activity." tips={["A user can be in one team at a time.", "Units are counted for the team a user was in when they used them.", "How many teams you can create depends on your plan."]} guideArticle="team-management" />
            <PageHeader
              icon={<UsersRound className="h-5 w-5" />}
              title="Teams"
              description="Group users into teams, assign leads, and track each team's hiring activity."
              actions={
                <>
                  {capacity && capacity.teams_enabled && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end" aria-label="Plan team limits">
                      <Tooltip
                        position="bottom"
                        content={capacity.max_teams != null
                          ? `Your subscription plan allows up to ${capacity.max_teams} ${capacity.max_teams === 1 ? 'team' : 'teams'}. To add more, delete a team or upgrade on the Upgrade Plan page.`
                          : 'Unlimited: your subscription plan has no limit on the number of teams.'}
                      >
                        <span tabIndex={0} className="tf-badge bg-brand-blue/5 tabular-nums text-gray-700 ring-1 ring-brand-blue/10 dark:text-slate-300">
                          Teams {capacity.max_teams != null ? `${capacity.current_teams} / ${capacity.max_teams}` : '· Unlimited'}
                        </span>
                      </Tooltip>
                      <Tooltip
                        position="bottom"
                        content={capacity.max_team_size != null
                          ? `Your subscription plan allows up to ${capacity.max_team_size} members in each team, inactive members included.`
                          : 'Unlimited: your subscription plan has no limit on members per team.'}
                      >
                        <span tabIndex={0} className="tf-badge bg-brand-blue/5 tabular-nums text-gray-700 ring-1 ring-brand-blue/10 dark:text-slate-300">
                          {capacity.max_team_size != null ? `Max team size ${capacity.max_team_size}` : 'Team size · Unlimited'}
                        </span>
                      </Tooltip>
                    </div>
                  )}
                  <Button
                    variant="primary"
                    onClick={() => {
                      if (createDisabledReason) return;
                      handleOpenCreateModal();
                    }}
                    aria-disabled={!!createDisabledReason}
                    title={createDisabledReason}
                    className={`max-lg:hidden ${(createDisabledReason ? 'opacity-60 cursor-not-allowed' : '')} disabled:opacity-50`}
                    icon={<Plus className="h-4 w-4" />}
                  >
                    Create Team
                  </Button>
                  <MobileActionBar>
                    <Button
                      variant="primary"
                      onClick={() => {
                        if (createDisabledReason) return;
                        handleOpenCreateModal();
                      }}
                      aria-disabled={!!createDisabledReason}
                      title={createDisabledReason}
                      className={`${(createDisabledReason ? 'opacity-60 cursor-not-allowed' : '')} disabled:opacity-50`}
                      icon={<Plus className="h-4 w-4" />}
                    >
                      Create Team
                    </Button>
                  </MobileActionBar>
                </>
              }
            />

            {/* ── How Teams work: closed by default, a click opens it ── */}
            <section className="mb-5 rounded-xl border border-brand-blue/15 bg-brand-blue/[0.04] dark:border-blue-400/20 dark:bg-blue-400/[0.06]">
              <button
                type="button"
                onClick={() => setGuideOpen((o) => !o)}
                aria-expanded={guideOpen}
                aria-controls="teams-guide-body"
                className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-left"
              >
                <Info className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
                <span className="tf-label flex-1">How Teams work</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-brand-blue transition-transform duration-200 motion-reduce:transition-none ${guideOpen ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {guideOpen && (
                <div id="teams-guide-body" className="px-4 pb-4">
                  <TeamsHowItWorks />
                </div>
              )}
            </section>

            {/* Phones / tablets: no outer frame — the tabs and the tab's cards sit on the page. */}
            <div className="tf-card-soft mb-6 overflow-hidden max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:dark:bg-transparent max-lg:shadow-none max-lg:ring-0 max-lg:overflow-visible">
              {/* Mobile / tablet (<lg): one segmented control — the sliding
                  white-tile toggle used across the app (same as the organization
                  tabs above). Equal cells on a fixed grid, so it never scrolls;
                  short labels on phones, icons from sm up. */}
              <div className="border-b border-gray-200 dark:border-slate-700 bg-gray-50/60 dark:bg-slate-800/40 px-3 py-2.5 lg:hidden max-lg:border-0 max-lg:bg-transparent max-lg:dark:bg-transparent max-lg:px-0 max-lg:pt-0">
                {(() => {
                  const activeIndex = innerTabs.findIndex((t) => t.key === shownTab);
                  return (
                    /* No role="tablist"/"tab" here, like the Teams / Chat slider in
                       OrganizationTabs: the phone pill-tab CSS in globals.css restyles every
                       [role=tab], which turned this slider into pills. */
                    <div
                      role="group"
                      aria-label="Team management views"
                      className="relative grid h-9 rounded-lg bg-brand-blue/5 p-1 ring-1 ring-brand-blue/10"
                      style={{ gridTemplateColumns: `repeat(${innerTabs.length}, minmax(0, 1fr))` }}
                    >
                      {activeIndex >= 0 && (
                        <span
                          aria-hidden
                          style={{
                            width: `calc((100% - 0.5rem) / ${innerTabs.length})`,
                            transform: `translateX(${activeIndex * 100}%)`,
                          }}
                          className="absolute bottom-1 left-1 top-1 rounded-md bg-white shadow-sm shadow-brand-blue/15 ring-1 ring-brand-blue/10 transition-transform duration-300 ease-out motion-reduce:transition-none dark:bg-slate-800"
                        />
                      )}
                      {innerTabs.map((t) => {
                        const Icon = t.icon;
                        const active = shownTab === t.key;
                        return (
                          <button
                            key={t.key}
                            type="button"
                            aria-pressed={active}
                            aria-disabled={!t.enabled}
                            title={!t.enabled ? t.denyMsg : t.label}
                            onClick={() => selectInnerTab(t)}
                            className={`relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-md px-1 text-xs font-medium transition-colors duration-300 sm:text-sm ${
                              !t.enabled
                                ? 'cursor-not-allowed text-gray-300 opacity-60 dark:text-slate-600'
                                : active
                                  ? 'text-brand-blue'
                                  : 'text-gray-600 hover:text-brand-blue dark:text-slate-400'
                            }`}
                          >
                            <Icon className="hidden h-4 w-4 shrink-0 sm:block" />
                            <span className="truncate sm:hidden">{t.short}</span>
                            <span className="hidden truncate sm:inline">{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Desktop (lg+): underline tabs. `max-lg:!hidden` because the phone pill-tab
                  CSS in globals.css forces every [role=tablist] to display:flex, which
                  showed this row under the slider as a second tab bar. */}
              <div
                role="tablist"
                aria-label="Team management views"
                className="hidden max-lg:!hidden overflow-x-auto scrollbar-hide tf-hide-native-scrollbar border-b border-gray-200 dark:border-slate-700 bg-gray-50/60 dark:bg-slate-800/40 px-2 sm:px-3 lg:flex"
              >
                {innerTabs.map((t) => {
                  const Icon = t.icon;
                  const active = shownTab === t.key;
                  return (
                    <button
                      key={t.key}
                      role="tab"
                      aria-selected={active}
                      aria-disabled={!t.enabled}
                      title={!t.enabled ? t.denyMsg : ''}
                      onClick={() => selectInnerTab(t)}
                      className={`tf-tab-line justify-center ${
                        !t.enabled
                          ? 'tf-tab-line-disabled'
                          : active
                            ? 'tf-tab-line-active'
                            : ''
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 sm:p-5 max-lg:!px-0 max-lg:!pt-1 max-lg:!pb-0">
            {shownTab === 'usage' ? (
              <>
                <TeamNote text={TEAM_HELP.usageAttribution} />
                <TeamUsageAnalytics focusTeamId={usageFocusTeamId} onFocusHandled={() => setUsageFocusTeamId(null)} noTeams={teams.length === 0 && !loadError} />
              </>
            ) : shownTab === 'analytics' ? (
              <>
                <TeamNote text={TEAM_HELP.usageAttribution} />
                <TeamAnalyticsDashboard
                  userRole={authUser?.role || 'viewer'}
                  noTeams={teams.length === 0 && !loadError}
                  onOpenTeam={canViewUsageTab ? (teamId) => { setUsageFocusTeamId(teamId); setActiveTab('usage'); } : undefined}
                />
              </>
            ) : shownTab === 'history' ? (
              <TeamHistory onOpenTeam={handleViewDetails} openableTeamIds={existingTeamIds} />
            ) : loadError ? (
              /* Load failure — not the "No teams yet / Create" empty state. */
              <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-4 ring-1 ring-destructive-line sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
                    <AlertCircle className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-medium text-destructive">
                    Couldn&apos;t load teams. {errorNextStepText(loadError)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="tf-btn tf-btn-secondary shrink-0 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue whitespace-normal"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry
                </button>
              </div>
            ) : (
              <>
                <TeamStatsCards
                  stats={stats}
                  unassignedUsers={allUsers ? unassignedUsers.length : (stats?.unassigned_users ?? null)}
                  noLeadTeams={attentionCounts.noLead}
                  units30={units30Total}
                  unitsPeriod={unitsPeriod.label}
                  onCardClick={openListView}
                  nonClickable={canViewUsageTab ? [] : ['units']}
                  activeCard={
                    pageView === 'list'
                      ? listView === 'teams-all'
                        ? attentionFilter === 'no-lead' ? 'no-lead' : 'total'
                        : listView === 'members'
                          ? 'members'
                          : 'unassigned'
                      : null
                  }
                />

                {pageView === 'list' && (
                <>

                {!isTenantAdmin && teams.length > 0 && <TeamNote text={TEAM_HELP.nonAdminScope} />}
                <InactiveMembersBanner items={inactiveMembers} onRemove={removeInactiveMember} />

                {/* People in no team — admins only (unassigned_users is null for others),
                    and only once the user list is loaded, so the Unassigned view can list them. */}
                {isTeamsView && stats?.unassigned_users != null && allUsers && unassignedUsers.length > 0 && (
                  <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-brand-blue/15 bg-brand-blue/[0.04] px-4 py-2.5 dark:border-blue-400/20 dark:bg-blue-400/[0.06]">
                    <UserMinus className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
                    <p className="min-w-0 flex-1 tf-body-secondary">
                      <span className="font-semibold tabular-nums text-gray-900 dark:text-slate-50">{unassignedUsers.length}</span>{' '}
                      {unassignedUsers.length === 1 ? "person isn't" : "people aren't"} in any team.
                    </p>
                    <Button size="sm" variant="secondary" className="shrink-0" onClick={() => openListView('unassigned')}>
                      {canEditTeams ? 'View and add to teams' : 'View unassigned'}
                    </Button>
                  </div>
                )}

                {/* One toolbar row: search, filters, sort, count, export, grid/list.
                    Only when the open view has something to search: no teams /
                    no members / nobody unassigned (and no search or filter on)
                    leaves the empty state on its own. */}
                {(listView === 'unassigned'
                  ? unassignedUsers.length > 0 || !!searchQuery
                  : listView === 'members'
                    ? teams.some((t) => (t.members?.length || 0) > 0) || !!searchQuery || !!memberTeamFilter
                    : teams.length > 0) && (
                  <ListToolbar
                    className="mb-4"
                    // Lay out by the toolbar's own width: from the viewport's sm
                    // the one-row layout squeezed the search to an icon box that
                    // sat over Sort at 768. Stacked until the toolbar is 64rem.
                    fitToContainer
                    // rounded-lg (8px) +10%
                    searchInputClassName="rounded-[8.8px]"
                    searchValue={searchQuery}
                    onSearchChange={setSearchQuery}
                    searchPlaceholder={
                      listView === 'members'
                        ? 'Search members by name, email, or team...'
                        : listView === 'unassigned'
                          ? 'Search users by name or email...'
                          : 'Search teams, leads or members...'
                    }
                    filtersApplied={(isTeamsView && (!!activeLeadFilter || !!attentionFilter)) || (listView === 'members' && !!activeMemberTeamFilter)}
                    onClearFilters={() => {
                      setSearchQuery('');
                      setFilterTeamLead('');
                      setAttentionFilter('');
                      setMemberTeamFilter('');
                    }}
                    countBadge={
                      listView === 'members' ? (
                        <ListCountBadge filtered={flattenedMembers.length} total={teams.reduce((n, t) => n + (t.members?.length || 0), 0)} noun="member" />
                      ) : listView === 'unassigned' ? (
                        <ListCountBadge filtered={filteredUnassigned.length} total={unassignedUsers.length} noun="user" />
                      ) : (
                        <ListCountBadge filtered={filteredTeams.length} total={teams.length} noun="team" />
                      )
                    }
                    trailing={
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="sm:h-9"
                          onClick={() => setShowExportModal(true)}
                          disabled={exportCount === 0}
                          icon={<Download className="h-4 w-4" />}
                          title={exportCount === 0 ? 'Nothing to export' : exportTitle}
                        >
                          <span className="hidden sm:inline">Export</span>
                        </Button>
                        {isTeamsView && <ListViewToggle value={displayMode} onChange={setDisplayMode} className="sm:h-9" />}
                      </div>
                    }
                  >
                    {isTeamsView && teamLeads.length > 0 && (
                      <ToolbarFilterSelect value={activeLeadFilter} onChange={setFilterTeamLead} ariaLabel="Filter by team lead">
                        <option value="">All team leads</option>
                        {teamLeads.map((lead) => (
                          <option key={lead.id} value={lead.id}>
                            {lead.name}
                          </option>
                        ))}
                      </ToolbarFilterSelect>
                    )}
                    {/* Needs attention: teams with no lead, or no members. */}
                    {isTeamsView && (attentionCounts.noLead > 0 || attentionCounts.empty > 0 || !!attentionFilter) && (
                      <ToolbarFilterSelect value={attentionFilter} onChange={(v) => setAttentionFilter(v as TeamAttention)} ariaLabel="Filter teams needing attention">
                        <option value="">All teams</option>
                        <option value="no-lead">No lead ({attentionCounts.noLead})</option>
                        <option value="empty">No members ({attentionCounts.empty})</option>
                      </ToolbarFilterSelect>
                    )}
                    {listView === 'members' && teams.length > 1 && (
                      <ToolbarFilterSelect value={activeMemberTeamFilter} onChange={setMemberTeamFilter} ariaLabel="Filter members by team">
                        <option value="">All teams</option>
                        {[...teams]
                          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
                          .map((team) => (
                            <option key={team.id} value={team.id}>
                              {team.name}
                            </option>
                          ))}
                      </ToolbarFilterSelect>
                    )}
                    {isTeamsView && (
                      <ToolbarFilterSelect value={sortBy} onChange={(v) => applyTeamSort(v as TeamSort)} ariaLabel="Sort teams">
                        {TEAM_SORTS.filter((o) => o.value !== 'units' || unitsByTeam || sortBy === 'units').map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.value === 'units' ? `Most units (${unitsPeriod.label})` : option.label}
                          </option>
                        ))}
                      </ToolbarFilterSelect>
                    )}
                    {/* Clear sort. Teams: only when a header click reversed the order — the Sort
                        dropdown already names the column. Members: when sorted (no dropdown). */}
                    {isTeamsView ? (
                      <ClearSortChip
                        sort={{ sortKey: sortBy, sortDir }}
                        labels={{ name: 'Team', newest: 'Created', members: 'Members', units: 'Units' }}
                        isDefault={sortDir === naturalTeamSortDir(sortBy)}
                        onClear={() => { applyTeamSort('name'); setCurrentPage(1); }}
                      />
                    ) : listView === 'members' ? (
                      <ClearSortChip
                        sort={memberSort}
                        labels={{ name: 'Member', team: 'Team', role: 'Role', lead: 'Lead', lastActive: 'Last active' }}
                        onClear={() => memberSort.clearSort?.()}
                      />
                    ) : null}
                  </ListToolbar>
                )}

                {isTeamsView && (
                  teams.length === 0 ? (
                    <EmptyState
                      isTenantAdmin={isTenantAdmin}
                      canCreateTeams={canCreateTeams}
                      onCreateTeam={handleOpenCreateModal}
                      blockedReason={capacityBlock}
                    />
                  ) : filteredTeams.length === 0 ? (
                    <div className="tf-panel">
                      <ListEmptyState icon={UsersRound} isNarrowed query={searchQuery} entityLabel="team" emptyTitle="No teams yet" />
                    </div>
                  ) : displayMode === 'list' ? (
                    <FadeIn key={`list-${teamPage}`} duration={0.35} distance={8}>
                      {/* Pagination is the table card's footer, as on the Users page. */}
                      <TeamListTable
                        teams={paginatedTeams}
                        {...teamActionProps}
                        footer={teamsPagination(true)}
                        sortKey={sortBy}
                        sortDir={sortDir}
                        onSort={handleHeaderSort}
                      />
                    </FadeIn>
                  ) : (
                    <>
                      <div className="tf-grid-3">
                        {paginatedTeams.map((team, index) => (
                          // Short stagger on first paint / page change; capped so a full page settles fast.
                          <FadeIn key={team.id} delay={Math.min(index, 8) * 0.04} duration={0.4} distance={10} className="h-full">
                            <TeamCard team={team} {...teamActionProps} />
                          </FadeIn>
                        ))}
                      </div>
                      {/* No table card to attach to in the grid — standalone bar. */}
                      {teamsPagination(false)}
                    </>
                  )
                )}

                {/* Team Members view — every assigned member across all teams.
                    Clicking a member opens their team. */}
                {listView === 'members' && (
                  <section className="overflow-hidden tf-card max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:dark:bg-transparent max-lg:shadow-none max-lg:ring-0 max-lg:overflow-visible">
                    {flattenedMembers.length === 0 ? (
                      <IllustratedEmptyState
                        bordered={false}
                        illustration={<IconTileIllustration icon={UserCheck} />}
                        title={searchTerm || activeMemberTeamFilter ? 'No members match' : 'No team members yet'}
                        description={searchTerm || activeMemberTeamFilter
                          ? 'Nobody matches this search or team filter.'
                          : 'Members show up here once they are added to a team. Open a team to add people.'}
                        action={searchTerm || activeMemberTeamFilter
                          ? { label: 'Clear filters', variant: 'link', onClick: () => { setSearchQuery(''); setMemberTeamFilter(''); } }
                          : { label: 'View teams', onClick: () => setListView('teams-all') }}
                      />
                    ) : (
                      <>
                      {selectionBar}
                      <MobileRecordList className="p-3 max-lg:p-0 max-lg:mt-3">
                        {pagedMembers.map((row) => (
                          <MobileRecordCard
                            key={row.id}
                            onClick={() => handleViewDetails(row.teamId)}
                            selected={canEditTeams && selectedIds.includes(row.id)}
                            select={canEditTeams ? rowCheckbox(row.id, row.name) : undefined}
                            actions={canEditTeams ? (
                              <IconButton
                                variant="ghost"
                                size="sm"
                                label={`Move ${row.name} to another team`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMoveTarget({ mode: 'move', userIds: [row.memberId], fromTeamId: row.teamId, subject: row.name });
                                }}
                              >
                                <ArrowRightLeft className="h-4 w-4" />
                              </IconButton>
                            ) : undefined}
                            title={
                              <span className="flex min-w-0 items-center gap-2">
                                <NameAvatar name={row.name} fallback={row.email} src={row.avatar_url} userId={row.memberId} size="sm" />
                                <span className="min-w-0 truncate">{row.name}</span>
                              </span>
                            }
                            badges={
                              row.isLead ? (
                                <span className="tf-badge shrink-0 bg-brand-orange/10 text-2xs text-brand-orange-deep ring-1 ring-brand-orange/15">
                                  Lead
                                </span>
                              ) : undefined
                            }
                            meta={[
                              { label: row.email },
                              { icon: <UsersRound className="h-4 w-4" />, label: row.teamName },
                            ]}
                            fields={[
                              { label: 'Role', value: row.role ? <span className="capitalize">{formatRole(row.role)}</span> : null },
                              { label: 'Last active', value: lastLoginById?.has(row.memberId) ? <LastActive at={lastLoginById.get(row.memberId) ?? null} /> : null },
                            ]}
                          />
                        ))}
                      </MobileRecordList>
                      <div className="hidden overflow-x-auto tf-table-shell lg:block">
                        <table className="w-full min-w-[720px]">
                          <thead className="bg-white dark:bg-slate-900">
                            <tr className="text-left">
                              {canEditTeams && <th className="tf-th-cell w-10"><span className="sr-only">Select</span></th>}
                              <th className="tf-th-cell tf-th" aria-sort={ariaSort(memberSort, 'name')}>
                                <SortableHeader label="Member" column="name" sort={memberSort} />
                              </th>
                              <th className="tf-th-cell tf-th" aria-sort={ariaSort(memberSort, 'team')}>
                                <SortableHeader label="Team" column="team" sort={memberSort} />
                              </th>
                              <th className="tf-th-cell tf-th" aria-sort={ariaSort(memberSort, 'role')}>
                                <SortableHeader label="Role" column="role" sort={memberSort} />
                              </th>
                              {lastLoginById && (
                                <th className="tf-th-cell tf-th" aria-sort={ariaSort(memberSort, 'lastActive')}>
                                  <SortableHeader label="Last active" column="lastActive" sort={memberSort} />
                                </th>
                              )}
                              <th className="tf-th-cell tf-th text-right" aria-sort={ariaSort(memberSort, 'lead')}>
                                <SortableHeader label="Lead" column="lead" sort={memberSort} align="right" />
                              </th>
                              {canEditTeams && <th className="tf-th-cell tf-th w-16 text-right"><span className="sr-only">Actions</span></th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                            {pagedMembers.map((row) => (
                              <tr key={row.id} {...clickableRowProps}
                                onClick={() => handleViewDetails(row.teamId)}
                                title={`Open ${row.teamName}`}
                                className={`cursor-pointer transition-colors motion-reduce:transition-none hover:bg-brand-blue/[0.04] ${canEditTeams && selectedIds.includes(row.id) ? 'bg-brand-blue/[0.05]' : ''}`}
                              >
                                {canEditTeams && <td className="tf-td w-10" onClick={(e) => e.stopPropagation()}>{rowCheckbox(row.id, row.name)}</td>}
                                <td className="tf-td">
                                  <div className="flex items-center gap-3">
                                    <NameAvatar name={row.name} fallback={row.email} src={row.avatar_url} userId={row.memberId} size="md" />
                                    <div className="min-w-0">
                                      <p className="tf-row-title truncate">{row.name}</p>
                                      <p className="tf-meta truncate">{row.email}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="tf-td tf-body">{row.teamName}</td>
                                <td className="tf-td tf-body-secondary">
                                  {row.role ? (
                                    <span className="capitalize">{formatRole(row.role)}</span>
                                  ) : (
                                    <span className="text-gray-500 dark:text-slate-500">—</span>
                                  )}
                                </td>
                                {lastLoginById && (
                                  <td className="tf-td" onClick={(e) => e.stopPropagation()}>
                                    {lastLoginById.has(row.memberId)
                                      ? <LastActive at={lastLoginById.get(row.memberId) ?? null} />
                                      : <span className="tf-hint">—</span>}
                                  </td>
                                )}
                                <td className="tf-td text-right">
                                  {row.isLead ? (
                                    <span className="tf-badge bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/15">
                                      Team Lead
                                    </span>
                                  ) : (
                                    <span className="tf-hint">—</span>
                                  )}
                                </td>
                                {canEditTeams && (
                                  <td className="tf-td text-right">
                                    <IconButton
                                      variant="ghost"
                                      size="sm"
                                      label={`Move ${row.name} to another team`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMoveTarget({ mode: 'move', userIds: [row.memberId], fromTeamId: row.teamId, subject: row.name });
                                      }}
                                    >
                                      <ArrowRightLeft className="h-4 w-4" />
                                    </IconButton>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="empty:hidden max-lg:mt-3 max-lg:overflow-hidden max-lg:rounded-xl max-lg:border max-lg:border-gray-200 max-lg:bg-white max-lg:[&>*]:rounded-none max-lg:[&>*]:border-t-0 dark:max-lg:border-slate-700 dark:max-lg:bg-slate-900">{peoplePagination('members')}</div>
                      </>
                    )}
                  </section>
                )}

                {/* Unassigned users — active users who belong to no team. */}
                {listView === 'unassigned' && (
                  <section className="overflow-hidden tf-card">
                    {filteredUnassigned.length === 0 ? (
                      <IllustratedEmptyState
                        bordered={false}
                        illustration={<IconTileIllustration icon={UserMinus} />}
                        title={searchTerm ? 'No users match' : 'Everyone is in a team'}
                        description={searchTerm ? 'Nobody matches this search.' : 'Every active user already belongs to a team.'}
                        action={searchTerm ? { label: 'Clear filters', variant: 'link', onClick: () => setSearchQuery('') } : undefined}
                      />
                    ) : (
                      <>
                        {selectionBar}
                        <ul className="divide-y divide-gray-100 dark:divide-slate-700/60">
                          {pagedUnassigned.map((u) => (
                            <li key={u.id} className={`flex items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3.5 ${canEditTeams && selectedIds.includes(u.id) ? 'bg-brand-blue/[0.05]' : ''}`}>
                              {canEditTeams && rowCheckbox(u.id, u.name)}
                              <NameAvatar name={u.name} fallback={u.email} src={u.avatar_url} userId={u.id} size="md" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate tf-row-title">{u.name}</p>
                                <p className="truncate tf-meta">{u.email}</p>
                              </div>
                              {u.role && (
                                <span className="tf-badge hidden shrink-0 bg-gray-100 capitalize text-gray-700 dark:bg-slate-800 dark:text-slate-300 sm:inline">
                                  {formatRole(u.role)}
                                </span>
                              )}
                              {canEditTeams && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="shrink-0"
                                  icon={<UserPlus className="h-4 w-4" />}
                                  aria-label={`Add ${u.name} to a team`}
                                  onClick={() => setMoveTarget({ mode: 'add', userIds: [u.id], subject: u.name })}
                                >
                                  Add to team
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                        {peoplePagination('users')}
                      </>
                    )}
                  </section>
                )}

                </>
                )}
              </>
            )}
              </div>
            </div>

        <TeamFormModal
          key={`create-${showCreateModal ? 'open' : 'closed'}`}
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateTeam}
          mode="create"
          availableUsers={createPickerUsers}
          unavailableUsers={unavailableFor()}
          isNameTaken={(name) => isDuplicateTeamName(name)}
          isLoadingUsers={isLoadingUsers}
          isSubmitting={isCreating}
          canSetLead={canSetLead}
          maxTeamSize={capacity?.max_team_size ?? null}
        />

        {/* The Team popup — details and edit form are two faces of one popup
            (same size), swapped in place. Hidden while the delete confirm is up. */}
        <TeamDetailsModal
          isOpen={teamModal === 'view' && !showDeleteDialog}
          onClose={closeTeamModal}
          team={selectedTeam}
          userRole={authUser?.role}
          onEdit={handleStartEdit}
          canEdit={canEditTeams}
          isPreparingEdit={isPreparingEdit}
          onDelete={handleOpenDeleteDialog}
          canDelete={canDeleteTeams}
          showUnits={!!unitsByTeam}
          units={selectedTeam ? unitsByTeam?.[selectedTeam.id] : undefined}
          unitsPeriod={unitsPeriod.label}
          createdByName={selectedTeam ? createdBy?.[selectedTeam.id] : undefined}
          lastLoginById={lastLoginById}
          onRemoveMember={isTenantAdmin && selectedTeam ? (memberId) => removeInactiveMember(selectedTeam.id, memberId) : undefined}
          onClearLead={isTenantAdmin && selectedTeam ? () => handleClearLead(selectedTeam.id) : undefined}
        />

        <TeamFormModal
          key={`edit-${selectedTeam?.id || 'none'}-${teamModal === 'edit' ? 'open' : 'closed'}`}
          isOpen={teamModal === 'edit' && !showDeleteDialog}
          // Back returns to the details view rather than closing the popup.
          onClose={() => setTeamModal('view')}
          cancelLabel="Back"
          onSubmit={handleUpdateTeam}
          mode="edit"
          initialData={
            selectedTeam
              ? {
                  name: selectedTeam.name,
                  description: selectedTeam.description || '',
                  memberIds: selectedTeam.members?.map((member) => member.id) || [],
                  teamLeadId: selectedTeam.team_lead?.id || '',
                }
              : undefined
          }
          availableUsers={editPickerUsers}
          unavailableUsers={unavailableFor(selectedTeam?.id)}
          isNameTaken={(name) => isDuplicateTeamName(name, selectedTeam?.id)}
          isLoadingUsers={isLoadingUsers}
          isSubmitting={isUpdating}
          onDelete={handleOpenDeleteDialog}
          canDelete={canDeleteTeams}
          isDeleting={isDeleting}
          canSetLead={canSetLead}
          maxTeamSize={capacity?.max_team_size ?? null}
        />

        <MoveToTeamDialog
          key={moveTarget ? moveTarget.userIds.join(',') : 'closed'}
          open={!!moveTarget}
          onClose={() => setMoveTarget(null)}
          mode={moveTarget?.mode ?? 'move'}
          subject={moveTarget?.subject ?? ''}
          count={moveTarget?.userIds.length ?? 0}
          teams={teams}
          fromTeamId={moveTarget?.fromTeamId}
          maxTeamSize={capacity?.max_team_size ?? null}
          onConfirm={handleMoveConfirm}
        />

        <ConfirmationDialog
          isOpen={confirmBulkRemove}
          onClose={() => setConfirmBulkRemove(false)}
          onConfirm={() => { void handleBulkRemove(); }}
          title="Remove from team?"
          description={`${selectedMemberRows.length} ${selectedMemberRows.length === 1 ? 'member' : 'members'} will be removed from ${new Set(selectedMemberRows.map((r) => r.teamId)).size === 1 ? 'their team' : 'their teams'} and become unassigned. Their past usage stays with the team.`}
          confirmText="Remove"
          cancelText="Cancel"
          variant="danger"
        />

        <DeleteConfirmDialog
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
          teamName={selectedTeam?.name || ''}
          memberCount={selectedTeam?.member_count || 0}
          onConfirm={handleDeleteTeam}
          isDeleting={isDeleting}
        />

        <ExportFormatModal
          tone="plain"
          open={showExportModal}
          onClose={() => setShowExportModal(false)}
          title={exportTitle}
          recordCount={exportCount}
          columns={exportHeaders}
          onExport={runExport}
        />
      </div>
    </FeatureGate>
  );
}
