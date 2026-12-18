'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Columns2, Copy, Download, History, Info, Lock, MoreVertical, Pencil, Plus, Search, Shield, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/ui/page-header';
import AppModal from '@/components/ui/app-modal';
import { formatIST, formatISTDate } from '@/lib/utils/dateUtils';
import { showErrorToast } from '@/lib/utils/errorToast';
import authService from '@/lib/services/authService';
import rbacService from '@/lib/services/rbacService';
import { userService } from '@/lib/services/userService';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { Tooltip } from '@/components/ui/tooltip';
import { accessCounts, copyBlockedReason, describeModule, SHOWN_MODULES } from '@/lib/permissions/moduleLevels';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { exportRows } from '@/lib/utils/exportUtils';
import type { AuditLogEntry, RoleListItem } from '@/lib/types/rbac';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useAuth } from '@/lib/hooks/useAuth';
import RoleEditorModal, { roleCodes, type RoleEditorMode } from './access/RoleEditorModal';
import { AccessDot, AccessInline, AccessLegend } from './access/AccessDots';
import RoleAccessSummary from './access/RoleAccessSummary';
import FilterSelect from '@/components/ui/filter-select';
import ListPagination from '@/components/ListPagination';
import Link from 'next/link';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ITEM_SCALE_CLASS, MENU_ITEM_LIGHT_HIGHLIGHT_CLASS, MENU_ITEM_DESTRUCTIVE_HIGHLIGHT_CLASS, MENU_PANEL_BORDER_CLASS } from '@/lib/constants/menuAnimation';
import { getPermissionLabel } from '@/lib/constants/permissionCategories';

type TabType = 'roles' | 'audit';

/** Fallback when an older backend does not send role_limit (system roles count). */
const DEFAULT_ROLE_LIMIT = 25;

const NO_MANAGE_PERMISSION = 'You do not have permission to manage roles';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** First-visit explainer (system vs custom roles): hidden once dismissed. */
const INTRO_DISMISSED_KEY = 'tf:role-management:intro-dismissed';
const noopSubscribe = () => () => {};
const readIntroDismissed = () => {
  try { return localStorage.getItem(INTRO_DISMISSED_KEY) === '1'; } catch { return false; }
};

type RoleFilter = 'all' | 'system' | 'custom' | 'unused';
type RoleSort = 'name' | 'users-desc' | 'users-asc';

/** Roles export: the role, then one column per area (Access / Partial / No access). */
const ROLE_BASE_COLUMNS = ['Role', 'Type', 'Default', 'Users', 'Description'];
const DETAILED_COLUMN = 'Every permission (detailed)';
const ROLE_EXPORT_COLUMNS = [...ROLE_BASE_COLUMNS, ...SHOWN_MODULES.map((m) => m.name), DETAILED_COLUMN];
const LEVEL_TEXT = { full: 'Access', view: 'Partial', none: 'No access' } as const;
const AUDIT_EXPORT_COLUMNS = ['Action', 'Role / entity', 'Entity type', 'Performed by', 'Date', 'Changes'];

/** Added / removed entries between two permission lists from the audit log. */
const diffList = (from: unknown, to: unknown) => {
  const a = Array.isArray(from) ? from : [];
  const b = Array.isArray(to) ? to : [];
  const key = (v: unknown) => JSON.stringify(v);
  const aKeys = new Set(a.map(key));
  const bKeys = new Set(b.map(key));
  return { added: b.filter((v) => !aKeys.has(key(v))), removed: a.filter((v) => !bKeys.has(key(v))), fromCount: a.length, toCount: b.length };
};
const permName = (v: unknown) => (typeof v === 'string' ? getPermissionLabel(v) : null);
const shortList = (items: string[]) => items.slice(0, 4).join(', ') + (items.length > 4 ? ` +${items.length - 4} more` : '');

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
};

const getActionBadgeClass = (action: string) => {
  if (action.includes('create')) {
    return 'bg-brand-teal/15 text-brand-teal border border-brand-teal/20';
  }
  if (action.includes('delete')) {
    return 'bg-brand-orange/15 text-brand-orange-deep border border-brand-orange/20';
  }
  return 'bg-brand-blue/10 text-brand-blue border border-brand-blue/15';
};

export default function RoleManagement() {
  const router = useRouter();
  const { hasPermission, hasPermissionCode, isTenantAdmin } = useAuth();
  // The activity log API (GET /rbac/audit-logs) is owner-only: others get the
  // tab greyed with the reason instead of an empty "no activity" list.
  const canViewActivity = isTenantAdmin;
  // Route access only requires view rights (canViewRoles); mutating actions
  // (create/edit/duplicate/delete) additionally require the manage permission.
  // Without it they stay visible but greyed (RBAC: grey out, never hide).
  const canManageRoles = hasPermission('canManagePermissionsRoles');
  // Moving people off a role before deleting it uses PUT /rbac/users/{id}/roles,
  // which needs users:assign_role (same rule as RoleMembers).
  const canAssignRoles = isTenantAdmin || hasPermissionCode('users:assign_role');
  const [activeTab, setActiveTab] = useState<TabType>('roles');
  const [roles, setRoles] = useState<RoleListItem[]>([]);
  const [roleLimit, setRoleLimit] = useState(DEFAULT_ROLE_LIMIT);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  // The activity log loads on the first visit to its tab — skeleton until then, not "No audit logs".
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // The roles list failed to load: an error with Retry, not "No roles yet".
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [roleSort, setRoleSort] = useState<RoleSort>('name');
  const [compareOpen, setCompareOpen] = useState(false);
  const [exportKind, setExportKind] = useState<'roles' | 'audit' | null>(null);
  const [compareIds, setCompareIds] = useState<[number | null, number | null]>([null, null]);
  // Activity log: server pages; the search narrows the loaded page.
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(25);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditSearch, setAuditSearch] = useState('');

  // One popup for View / Edit / Duplicate / Create (components/roles/access).
  const [editor, setEditor] = useState<{ mode: RoleEditorMode; role: RoleListItem | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Delete a role that people still have: move them to this role first.
  const [moveToId, setMoveToId] = useState('');
  const [moveProgress, setMoveProgress] = useState<{ done: number; total: number } | null>(null);

  const introDismissedStored = useSyncExternalStore(noopSubscribe, readIntroDismissed, () => true);
  const [introDismissed, setIntroDismissed] = useState(false);
  const showIntro = !introDismissedStored && !introDismissed;
  const dismissIntro = () => {
    setIntroDismissed(true);
    try { localStorage.setItem(INTRO_DISMISSED_KEY, '1'); } catch { /* storage blocked */ }
  };

  const rootRef = useScrollRestoration<HTMLDivElement>('org-role-management', !isLoading, [activeTab]);
  useListStatePersistence(
    'org-role-management',
    { activeTab, searchQuery, roleFilter, roleSort, auditPage, auditPageSize, auditSearch },
    (s) => {
      if (s.roleFilter === 'all' || s.roleFilter === 'system' || s.roleFilter === 'custom' || s.roleFilter === 'unused') setRoleFilter(s.roleFilter);
      if (s.roleSort === 'name' || s.roleSort === 'users-desc' || s.roleSort === 'users-asc') setRoleSort(s.roleSort);
      // A saved "Activity Log" tab never reopens it for non-owners.
      if (s.activeTab === 'roles' || (s.activeTab === 'audit' && canViewActivity)) setActiveTab(s.activeTab as TabType);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.auditPage === 'number' && s.auditPage >= 1) setAuditPage(s.auditPage);
      if (typeof s.auditPageSize === 'number' && s.auditPageSize >= 1) setAuditPageSize(s.auditPageSize);
      if (typeof s.auditSearch === 'string') setAuditSearch(s.auditSearch);
    },
  );

  useEffect(() => {
    const checkPermission = async () => {
      try {
        const currentUser = await authService.getCurrentUser();
        // Same rule as lib/navigation/routeAccess.ts: Permissions & Roles View or
        // Manage, or User Management (it assigns roles). Editing needs Manage.
        const p = currentUser.permissions as Record<string, boolean | undefined> | undefined;
        const hasPermission = currentUser.role === 'tenant_admin'
          || !!(p?.can_view_roles || p?.can_manage_permissions_roles || p?.can_manage_users);

        if (!hasPermission) {
          toast.error('You do not have permission to access Role Management');
          router.push('/dashboard');
        }
      } catch (error) {
        console.error('Permission check failed:', error);
        router.push('/dashboard');
      }
    };

    checkPermission();
  }, [router]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await rbacService.getRoles();
      setRoles(data.roles);
      setLoadError(false);
      if (typeof data.role_limit === 'number' && data.role_limit > 0) setRoleLimit(data.role_limit);
    } catch (error) {
      console.error('Failed to load roles:', error);
      showErrorToast(error, "Couldn't load roles", { id: 'roles-load', retry: loadData });
      setRoles([]);
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadAuditLogs = async () => {
    try {
      const data = await rbacService.getAuditLogs({ page: auditPage, page_size: auditPageSize });
      setAuditLogs(data.logs);
      setAuditTotal(typeof data.total === 'number' ? data.total : data.logs.length);
    } catch (error) {
      console.warn('Failed to load audit logs:', error);
      setAuditLogs([]);
    } finally {
      setAuditLoaded(true);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit' && canViewActivity) {
      loadAuditLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadAuditLogs reads the page values listed here
  }, [activeTab, auditPage, auditPageSize, canViewActivity]);

  const atLimit = roles.length >= roleLimit;
  const limitReason = `Role limit reached (${roleLimit}). Delete an unused role first.`;

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = roles.filter((role) =>
      (!q || `${role.name} ${role.description ?? ''}`.toLowerCase().includes(q))
      && (roleFilter === 'all'
        || (roleFilter === 'system' && role.is_system)
        || (roleFilter === 'custom' && !role.is_system)
        || (roleFilter === 'unused' && !role.user_count)));
    return [...list].sort((a, b) =>
      roleSort === 'users-desc' ? (b.user_count || 0) - (a.user_count || 0) || a.name.localeCompare(b.name)
        : roleSort === 'users-asc' ? (a.user_count || 0) - (b.user_count || 0) || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name));
  }, [roles, searchQuery, roleFilter, roleSort]);

  const roleCounts = useMemo(() => ({
    all: roles.length,
    system: roles.filter((r) => r.is_system).length,
    custom: roles.filter((r) => !r.is_system).length,
    unused: roles.filter((r) => !r.user_count).length,
  }), [roles]);

  const visibleAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((log) =>
      [log.entity_name, log.entity_id, log.performed_by_name, log.performed_by, log.action].some((v) => (v || '').toLowerCase().includes(q)));
  }, [auditLogs, auditSearch]);

  // Roles export (CSV / Excel): area columns; "Every permission (detailed)" adds one Yes column per permission.
  const handleRolesExport = async (format: ExportFileFormat, picked?: string[]) => {
    const want = (c: string) => !picked || picked.includes(c);
    const base = ROLE_BASE_COLUMNS.filter(want);
    const areas = SHOWN_MODULES.filter((m) => want(m.name));
    const detailed = !!picked && picked.includes(DETAILED_COLUMN);
    const codes = detailed ? Array.from(new Set(roles.flatMap((r) => Array.from(roleCodes(r))))).sort() : [];
    const headers = [...base, ...areas.map((m) => m.name), ...codes.map(getPermissionLabel)];
    const rows = roles.map((r) => {
      const has = roleCodes(r);
      const baseVal: Record<string, unknown> = {
        Role: r.name, Type: r.is_system ? 'System' : 'Custom', Default: r.is_default ? 'Yes' : '', Users: r.user_count || 0, Description: r.description || '',
      };
      return [
        ...base.map((c) => baseVal[c]),
        ...areas.map((m) => LEVEL_TEXT[describeModule(has, m).base]),
        ...codes.map((c) => (has.has(c) ? 'Yes' : '')),
      ];
    });
    await exportRows(format, headers, rows, `roles-permissions-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Roles' });
  };

  // Activity log export: every event (up to 1,000), changes as readable text.
  const auditChangesText = (action: string, changes: Record<string, unknown> | undefined): string => {
    if (!changes) return '';
    if (action === 'user_role_change' || action === 'user_roles_updated') {
      return `From: ${((changes.old_roles as string[]) ?? []).join(', ') || 'None'} → To: ${((changes.new_roles as string[]) ?? []).join(', ') || 'None'}`;
    }
    const inner = changes.changes as Record<string, { from: unknown; to: unknown }> | undefined;
    if (!inner) return changes.role_name ? `Role: ${String(changes.role_name)}` : '';
    return Object.entries(inner).map(([field, ch]) => {
      if (field === 'permissions') {
        const d = diffList(ch.from, ch.to);
        const names = (arr: unknown[]) => arr.map(permName).filter((x): x is string => !!x).join(', ');
        return `Permissions ${d.fromCount} → ${d.toCount}${d.added.length ? `; added: ${names(d.added) || d.added.length}` : ''}${d.removed.length ? `; removed: ${names(d.removed) || d.removed.length}` : ''}`;
      }
      return `${field.replace(/_/g, ' ')}: ${String(ch.from ?? '-')} → ${String(ch.to ?? '-')}`;
    }).join(' | ');
  };
  const handleAuditExport = async (format: ExportFileFormat, picked?: string[]) => {
    const data = await rbacService.getAuditLogs({ page: 1, page_size: Math.min(Math.max(auditTotal, 1), 1000) });
    const all = data.logs.map((log) => [
      getAuditActionLabel(log.action), log.entity_name || log.entity_id || '', log.entity_type || '',
      log.performed_by_name || log.performed_by || '', log.performed_at ? formatIST(log.performed_at) : '', auditChangesText(log.action, log.changes),
    ]);
    const keep = AUDIT_EXPORT_COLUMNS.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter((i) => i >= 0);
    await exportRows(format, keep.map((i) => AUDIT_EXPORT_COLUMNS[i]), all.map((r) => keep.map((i) => r[i])), `roles-activity-log-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Activity Log' });
  };


  const openCompare = () => {
    const sorted = [...roles].sort((a, b) => a.name.localeCompare(b.name));
    setCompareIds([sorted[0]?.id ?? null, sorted[1]?.id ?? null]);
    setCompareOpen(true);
  };
  const compareRoles = compareIds.map((id) => roles.find((r) => r.id === id) ?? null) as [RoleListItem | null, RoleListItem | null];

  // Disabled reasons (undefined = allowed). Permission first, then the role rule.
  const createReason = !canManageRoles ? 'You do not have permission to create roles' : atLimit ? limitReason : undefined;
  const editReason = (role: RoleListItem) =>
    !canManageRoles
      ? 'You do not have permission to edit roles'
      : role.is_system
        ? 'System role: cannot be edited. Duplicate it to make a copy you can change.'
        : undefined;
  const duplicateReason = () =>
    !canManageRoles ? 'You do not have permission to duplicate roles' : atLimit ? limitReason : undefined;
  const deleteReason = (role: RoleListItem) =>
    !canManageRoles
      ? 'You do not have permission to delete roles'
      : role.is_system
        ? 'System roles cannot be deleted'
        // With users:assign_role the delete popup moves them to another role first.
        : role.user_count > 0 && !canAssignRoles
          ? `${plural(role.user_count, 'user')} still ${role.user_count === 1 ? 'has' : 'have'} this role. Move them to another role first.`
          : undefined;

  const openDelete = (role: RoleListItem) => {
    setMoveToId('');
    setMoveProgress(null);
    setDeleteTarget(role);
  };

  /** Gives everyone who has `from` the role `toId`, one at a time. Returns the names that failed. */
  const movePeople = async (from: RoleListItem, toId: number) => {
    const people: { id: string; name: string; role?: string }[] = [];
    for (let page = 1; page <= 50; page++) {
      const res = await userService.listUsersPaged({ role: from.code, page, page_size: 200 }, { fresh: true });
      people.push(...(res.items || []));
      if ((res.items || []).length < 200 || people.length >= (res.total ?? 0)) break;
    }
    // The account owner is never on a custom role (the server refuses it too).
    const movable = people.filter((u) => (u.role || '').toLowerCase() !== 'tenant_admin');
    const failed: string[] = [];
    let firstError: unknown = null;
    setMoveProgress({ done: 0, total: movable.length });
    for (const [i, u] of movable.entries()) {
      try {
        await rbacService.assignUserRoles(u.id, { role_ids: [toId] });
      } catch (error) {
        failed.push(u.name || u.id);
        firstError ??= error;
      }
      setMoveProgress({ done: i + 1, total: movable.length });
    }
    return { failed, firstError, moved: movable.length - failed.length };
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const hasPeople = deleteTarget.user_count > 0;
    const moveTo = roles.find((r) => String(r.id) === moveToId);
    if (hasPeople && !moveTo) return;
    setDeleting(true);
    try {
      if (hasPeople && moveTo) {
        const { failed, firstError, moved } = await movePeople(deleteTarget, moveTo.id);
        if (failed.length) {
          showErrorToast(firstError, `Moved ${moved} of ${moved + failed.length} people to ${moveTo.name}. Couldn't move ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? ` and ${failed.length - 3} more` : ''}, so "${deleteTarget.name}" was not deleted.`);
          setDeleteTarget(null);
          loadData();
          return;
        }
      }
      await rbacService.deleteRole(deleteTarget.id);
      toast.success(`Role "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      loadData();
    } catch (error) {
      console.error('Failed to delete role:', error);
      showErrorToast(error, `Couldn't delete role "${deleteTarget.name}"`);
      // People may have moved already: refresh the counts.
      if (deleteTarget.user_count > 0) loadData();
    } finally {
      setDeleting(false);
      setMoveProgress(null);
    }
  };

  const getAuditActionLabel = (action: string) => {
    const labels: Record<string, string> = {
      role_create: 'Role Created',
      role_created: 'Role Created',
      role_update: 'Role Updated',
      role_updated: 'Role Updated',
      role_delete: 'Role Deleted',
      role_deleted: 'Role Deleted',
      user_role_change: 'User Roles Changed',
      user_roles_updated: 'User Roles Changed',
      permission_update: 'Permission Updated',
    };
    return labels[action] || action.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  };

  const formatAuditChanges = (action: string, changes: Record<string, unknown> | undefined) => {
    if (!changes) return null;

    if (action === 'role_create' || action === 'role_created') {
      const roleName = changes.role_name as string;
      const permCount = (changes.permissions as number[])?.length || 0;
      return (
        <div className="space-y-1">
          <div className="tf-body">
            <span className="font-medium text-gray-900 dark:text-slate-50">Role:</span> {roleName}
          </div>
          {permCount > 0 && (
            <div className="tf-meta">
              {permCount} permission{permCount !== 1 ? 's' : ''} assigned
            </div>
          )}
        </div>
      );
    }

    if (action === 'role_delete' || action === 'role_deleted') {
      const roleName = changes.role_name as string;
      const roleCode = changes.role_code as string;
      return (
        <div className="space-y-1">
          <div className="tf-body">
            <span className="font-medium text-gray-900 dark:text-slate-50">Deleted:</span> {roleName}
          </div>
          {roleCode && (
            <div className="tf-meta">Code: {roleCode}</div>
          )}
        </div>
      );
    }

    if (action === 'role_update' || action === 'role_updated') {
      const changesData = changes.changes as Record<string, { from: unknown; to: unknown }> | undefined;
      if (!changesData) {
        return <span className="tf-body-muted">Settings updated</span>;
      }

      return (
        <div className="space-y-1">
          {Object.entries(changesData).map(([field, change]) => {
            if (field === 'permissions') {
              const d = diffList(change.from, change.to);
              const addedNames = d.added.map(permName).filter((x): x is string => !!x);
              const removedNames = d.removed.map(permName).filter((x): x is string => !!x);
              return (
                <div key={field} className="space-y-0.5 tf-meta">
                  <div><span className="font-medium text-gray-900 dark:text-slate-50">Permissions:</span> {d.fromCount} to {d.toCount}</div>
                  {d.added.length > 0 && (
                    <div className="text-success-strong">+ {addedNames.length === d.added.length ? shortList(addedNames) : `${d.added.length} added`}</div>
                  )}
                  {d.removed.length > 0 && (
                    <div className="text-destructive">− {removedNames.length === d.removed.length ? shortList(removedNames) : `${d.removed.length} removed`}</div>
                  )}
                </div>
              );
            }

            return (
              <div key={field} className="tf-meta">
                <span className="font-medium capitalize text-gray-900 dark:text-slate-50">{field.replace(/_/g, ' ')}:</span>{' '}
                <span className="text-gray-500 dark:text-slate-500">{String(change.from || '-')}</span>
                <span className="mx-1 text-gray-500 dark:text-slate-500">to</span>
                <span className="text-gray-700 dark:text-slate-300">{String(change.to || '-')}</span>
              </div>
            );
          })}
        </div>
      );
    }

    if (action === 'user_role_change' || action === 'user_roles_updated') {
      const oldRoles = changes.old_roles as string[] | undefined;
      const newRoles = changes.new_roles as string[] | undefined;
      return (
        <div className="space-y-1">
          {oldRoles && oldRoles.length > 0 && (
            <div className="tf-meta">
              <span className="font-medium text-gray-900 dark:text-slate-50">From:</span> {oldRoles.join(', ') || 'None'}
            </div>
          )}
          {newRoles && (
            <div className="tf-meta">
              <span className="font-medium text-gray-900 dark:text-slate-50">To:</span> {newRoles.join(', ') || 'None'}
            </div>
          )}
        </div>
      );
    }

    return (
      <span className="tf-meta">
        {Object.keys(changes).length} field{Object.keys(changes).length !== 1 ? 's' : ''} modified
      </span>
    );
  };

  return (
    // Card, breadcrumb, organization tabs and the tab panel come from
    // app/(dashboard)/organization/layout.tsx — this renders the panel's content.
    <div ref={rootRef}>
        <PageHeader
          icon={<Shield className="h-5 w-5" />}
          title="Role Management"
          description="A role decides what people can do. Changing a role changes it for everyone who has that role."
          actions={
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Roles / Activity Log — the sliding white-tile toggle from
                  Resume Scoring's "View by" (same track, tile, size). Shorter
                  on phones so it shares one row with Create Role. */}
              <div
                role="radiogroup"
                aria-label="Role management view"
                className="relative grid grid-cols-2 h-9 sm:h-9 p-1 rounded-lg bg-brand-blue/5 ring-1 ring-brand-blue/10"
              >
                <span
                  aria-hidden
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-white dark:bg-slate-800 shadow-sm shadow-brand-blue/15 ring-1 ring-brand-blue/10 transition-transform duration-300 ease-out motion-reduce:transition-none ${
                    activeTab === 'audit' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                {([
                  { id: 'roles', label: 'Roles', short: 'Roles', icon: Shield },
                  { id: 'audit', label: 'Activity Log', short: 'Activity', icon: History },
                ] as const).map((tab) => {
                  const isActive = activeTab === tab.id;
                  // Locked (not owner): stays focusable so the shared Tooltip
                  // shows the reason on hover and on keyboard focus.
                  const locked = tab.id === 'audit' && !canViewActivity;
                  return (
                    <Tooltip key={tab.id} content={locked ? 'Only the account owner can view the activity log' : ''} position="bottom">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        aria-disabled={locked || undefined}
                        aria-label={locked ? `${tab.label} (only the account owner can view it)` : undefined}
                        onClick={() => { if (!locked) setActiveTab(tab.id); }}
                        className={`relative z-10 inline-flex h-full w-full items-center justify-center gap-1.5 px-3 sm:px-4 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-300 motion-reduce:transition-none ${
                          isActive ? 'text-brand-blue' : 'text-gray-600 dark:text-slate-400'
                        } ${locked ? 'opacity-50 cursor-not-allowed' : isActive ? '' : 'hover:text-brand-blue'}`}
                      >
                        <tab.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span className="sm:hidden">{tab.short}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  if (createReason) return;
                  setEditor({ mode: 'new', role: null });
                }}
                aria-disabled={!!createReason || undefined}
                title={createReason ?? ''}
                icon={<Plus className="h-4 w-4" />}
                className={`max-lg:hidden max-sm:h-9 max-sm:px-3 max-sm:text-xs ${createReason ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                <span className="sm:hidden">Create</span>
                <span className="hidden sm:inline">Create Role</span>
              </Button>
              <MobileActionBar>
                <Button
                  variant="primary"
                  onClick={() => {
                    if (createReason) return;
                    setEditor({ mode: 'new', role: null });
                  }}
                  aria-disabled={!!createReason || undefined}
                  title={createReason ?? ''}
                  icon={<Plus className="h-4 w-4" />}
                  className={createReason ? 'cursor-not-allowed opacity-60' : ''}
                >
                  Create Role
                </Button>
              </MobileActionBar>
            </div>
          }
        />

        {activeTab === 'roles' && (
          <>
            {/* First-visit explainer; dismissal is remembered in this browser. */}
            {showIntro && (
              <div className="mb-4 flex items-start gap-3 rounded-xl bg-brand-blue/5 px-3.5 py-3 ring-1 ring-brand-blue/10 sm:px-4">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="m-0 tf-body-secondary">
                    <b className="font-semibold text-gray-900 dark:text-slate-100">System roles</b> are built in and can&apos;t be changed;{' '}
                    <b className="font-semibold text-gray-900 dark:text-slate-100">custom roles</b> are yours to edit. Duplicate a system role to customise it.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className={`mt-2 ${createReason ? 'cursor-not-allowed opacity-60' : ''}`}
                    aria-disabled={!!createReason || undefined}
                    title={createReason ?? ''}
                    icon={<Copy className="h-4 w-4" />}
                    onClick={() => { if (!createReason) setEditor({ mode: 'new', role: null }); }}
                  >
                    Start from a system role
                  </Button>
                </div>
                <IconButton bare label="Dismiss" onClick={dismissIntro} className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-gray-500 hover:bg-brand-blue/10 hover:text-gray-900 dark:hover:text-slate-100">
                  <X className="h-4 w-4" />
                </IconButton>
              </div>
            )}

            {/* Toolbar: search, how many of the role limit are used, dot legend.
                No roles at all (loaded) → no toolbar: nothing to search or filter. */}
            {(isLoading || roles.length > 0) && (
            <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" />
                <input
                  aria-label="Search roles"
                  type="text"
                  placeholder="Search roles"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="tf-input pl-10 pr-4 focus-visible:!outline-none"
                />
              </div>
              <span className={`text-xs ${atLimit ? 'font-medium text-warning-strong' : 'text-gray-500 dark:text-slate-400'}`}>
                {isLoading ? '…' : roles.length} of {roleLimit} roles used
              </span>
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <Button variant="secondary" size="sm" onClick={openCompare} disabled={isLoading || roles.length < 2} icon={<Columns2 className="h-4 w-4" />}>
                  Compare
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setExportKind('roles')} disabled={isLoading || roles.length === 0} icon={<Download className="h-4 w-4" />}>
                  Export
                </Button>
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter roles">
                {([
                  ['all', 'All'],
                  ['system', 'System'],
                  ['custom', 'Custom'],
                  ['unused', 'Unused'],
                ] as [RoleFilter, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={roleFilter === key}
                    onClick={() => setRoleFilter(key)}
                    title={key === 'unused' ? 'Roles nobody has — safe to delete when you near the limit' : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${roleFilter === key ? 'border-brand-blue bg-brand-blue text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-brand-blue/30 hover:text-brand-blue dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}
                  >
                    {label}
                    <span className="tabular-nums opacity-80">{isLoading ? '…' : roleCounts[key]}</span>
                  </button>
                ))}
              </div>
              <FilterSelect
                ariaLabel="Sort roles"
                value={roleSort}
                onChange={(v) => setRoleSort(v as RoleSort)}
                options={[
                  { value: 'name', label: 'Name A–Z' },
                  { value: 'users-desc', label: 'Most users' },
                  { value: 'users-asc', label: 'Fewest users' },
                ]}
              />
              <AccessLegend className="sm:ml-auto" />
            </div>
            </>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:[grid-template-columns:repeat(auto-fill,minmax(330px,1fr))]" aria-busy="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-slate-700/70 sm:p-[18px]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-2">
                        <Skeleton className="h-5 w-36" />
                        <Skeleton className="h-4 w-16 rounded-full" />
                      </div>
                      <Skeleton className="h-8 w-28 rounded-lg" />
                    </div>
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-6 w-full rounded-md" />
                    <div className="flex items-center gap-2"><Skeleton className="h-6 w-6 rounded-full" /><Skeleton className="h-3.5 w-16" /></div>
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className="tf-card-soft" role="alert">
                <EmptyState
                  icon={AlertTriangle}
                  title="Couldn't load roles"
                  description="Something went wrong while loading the roles. Check your connection and try again."
                  action={{ label: 'Retry', onClick: () => { void loadData(); } }}
                />
              </div>
            ) : filteredRoles.length === 0 ? (
              <div className="tf-card-soft">
                <EmptyState
                  icon={Shield}
                  title={roles.length === 0 ? 'No roles yet' : 'No roles match'}
                  description={roles.length === 0 ? 'Roles you create will appear here.' : 'Try a different search or filter.'}
                  action={searchQuery || roleFilter !== 'all' ? { label: 'Clear filters', onClick: () => { setSearchQuery(''); setRoleFilter('all'); }, variant: 'secondary' } : undefined}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:[grid-template-columns:repeat(auto-fill,minmax(330px,1fr))]">
                {filteredRoles.map((role) => {
                  const codes = roleCodes(role);
                  const counts = accessCounts(codes);
                  const holders = role.holders ?? [];
                  const n = role.user_count || 0;
                  return (
                    <article
                      key={role.id}
                      onClick={() => setEditor({ mode: 'view', role })}
                      {...clickableProps}
                      aria-label={`View ${role.name}`}
                      className="group flex min-w-0 cursor-pointer flex-col gap-2.5 rounded-xl border border-gray-200 bg-white px-4 pb-3.5 pt-4 transition-[box-shadow,border-color] hover:border-brand-blue/30 hover:shadow-md dark:border-slate-700/70 dark:bg-slate-900 dark:hover:border-slate-600 sm:px-[18px] sm:pt-[18px]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {/* Wraps instead of "…": copies share a prefix, so the cut part was the only thing telling them apart. */}
                          <h3 className="break-words text-base font-semibold tracking-tight text-gray-900 transition-colors group-hover:text-brand-blue dark:text-slate-50">
                            {role.name}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {role.is_system ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-300">
                                <Lock className="h-3 w-3" aria-hidden />
                                System
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-brand-blue/[0.06] px-2 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15 dark:text-sky-300">
                                Custom
                              </span>
                            )}
                            {role.is_default && (
                              <span className="inline-flex items-center rounded-full bg-brand-teal/10 px-2 py-0.5 text-xs font-medium text-brand-teal">
                                Default for new users
                              </span>
                            )}
                            {!n && (
                              <span className="inline-flex items-center rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-500 dark:border-slate-600 dark:text-slate-400" title="Nobody has this role">
                                Unused
                              </span>
                            )}
                          </div>
                        </div>
                        {/* Edit / Duplicate / Delete in one menu; the card itself opens View. */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <IconButton
                              bare
                              type="button"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              label={`Role actions for ${role.name}`}
                              tooltip="Role actions"
                              className="tf-kebab-btn"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className={`w-64 ${MENU_PANEL_BORDER_CLASS}`} onClick={(e) => e.stopPropagation()}>
                            {([
                              { key: 'edit', label: 'Edit role', icon: <Pencil className="h-4 w-4 text-brand-blue" />, reason: editReason(role), run: () => setEditor({ mode: 'edit', role }) },
                              { key: 'dup', label: 'Duplicate', icon: <Copy className="h-4 w-4 text-brand-teal" />, reason: duplicateReason() || copyBlockedReason(role), run: () => setEditor({ mode: 'dup', role }) },
                              { key: 'del', label: 'Delete role', icon: <Trash2 className="h-4 w-4 text-destructive" />, reason: deleteReason(role), run: () => openDelete(role), danger: true },
                            ] as { key: string; label: string; icon: React.ReactNode; reason?: string; run: () => void; danger?: boolean }[]).map((a, i) => (
                              <React.Fragment key={a.key}>
                                {a.danger && i > 0 && <DropdownMenuSeparator />}
                                <DropdownMenuItem
                                  disabled={!!a.reason}
                                  onSelect={() => { if (!a.reason) a.run(); }}
                                  className={`group items-start ${a.danger ? MENU_ITEM_DESTRUCTIVE_HIGHLIGHT_CLASS : MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`}
                                >
                                  <span className="mt-0.5 shrink-0">{a.icon}</span>
                                  <span className="min-w-0">
                                    <span className="block"><span className={MENU_ITEM_SCALE_CLASS}>{a.label}</span></span>
                                    {a.reason && <span className="block text-xs text-gray-500 dark:text-slate-400">{a.reason}</span>}
                                  </span>
                                </DropdownMenuItem>
                              </React.Fragment>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      {role.description ? (
                        <p className="m-0 line-clamp-2 break-words text-[13px] text-gray-500 dark:text-slate-400" title={role.description}>
                          {role.description}
                        </p>
                      ) : null}

                      <div className="min-w-0 border-y border-gray-100 py-2.5 dark:border-slate-700/60">
                        <AccessInline codes={codes} max={4} />
                      </div>

                      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-gray-500 dark:text-slate-400">
                        {n > 0 && holders.length > 0 && (
                          <div className="flex shrink-0" aria-hidden="true">
                            {holders.slice(0, 4).map((h, i) => (
                              <span
                                key={h.id}
                                title={h.name}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-blue/10 text-[10px] font-semibold text-brand-blue ring-2 ring-white dark:bg-slate-700 dark:text-slate-100 dark:ring-slate-900 ${i ? '-ml-1.5' : ''}`}
                              >
                                {initials(h.name)}
                              </span>
                            ))}
                          </div>
                        )}
                        {n > 0 ? (
                          <Link
                            href={`/organization/user-management?roleFilter=${encodeURIComponent(role.code)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="truncate font-medium text-brand-blue hover:underline dark:text-blue-300"
                            title={`See the ${plural(n, 'person').replace(/persons$/, 'people')} with ${role.name}`}
                          >
                            {plural(n, 'user')}
                          </Link>
                        ) : <span>No users yet</span>}
                        <span className="ml-auto inline-flex shrink-0 items-center gap-2.5">
                          <span className="inline-flex items-center gap-1.5" title="Areas with full access"><AccessDot tone="full" />{counts.full} full</span>
                          {counts.view > 0 && <span className="inline-flex items-center gap-1.5" title="Areas with partial access"><AccessDot tone="view" />{counts.view} partial</span>}
                        </span>
                      </div>
                      {role.updated_at && (
                        <p className="m-0 tf-micro-hint">Edited {formatISTDate(role.updated_at)}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === 'audit' && canViewActivity && (
          <section className="tf-card-soft overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-3 py-3 sm:px-6 sm:py-4">
              <div>
                <h2 className="tf-section-title max-sm:text-sm">Access Activity Log</h2>
                <p className="hidden tf-body-muted sm:block">Track role lifecycle changes and permission updates for audit readiness.</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
              <span className="hidden rounded-full bg-gray-50 dark:bg-slate-800/50 px-3 py-1.5 tf-meta ring-1 ring-gray-200 dark:ring-slate-700 sm:inline-flex">
                {auditLoaded ? auditTotal.toLocaleString() : '…'} events
              </span>
              <Button variant="secondary" size="sm" onClick={() => setExportKind('audit')} disabled={!auditLoaded || auditTotal === 0} icon={<Download className="h-4 w-4" />}>
                <span className="max-sm:sr-only">Export</span>
              </Button>
              </div>
            </div>

            {/* No audit events at all → no search: nothing to search. */}
            {!(auditLoaded && auditTotal === 0 && auditLogs.length === 0) && (
            <div className="border-b border-gray-100 px-3 py-3 dark:border-slate-700/60 sm:px-6">
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" />
                <input
                  aria-label="Search this page of the activity log"
                  type="text"
                  placeholder="Search this page: role, person, action"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="tf-input pl-10 pr-4"
                />
              </div>
            </div>
            )}
            {!auditLoaded ? (
              <div className="divide-y divide-gray-100 dark:divide-slate-700/60" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 px-3 py-4 sm:px-6">
                    <Skeleton className="h-6 w-24 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-40 max-w-full" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                    <Skeleton className="hidden h-4 w-28 sm:block" />
                    <Skeleton className="hidden h-4 w-32 lg:block" />
                  </div>
                ))}
              </div>
            ) : auditLogs.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-cyan/10 ring-1 ring-brand-cyan/15">
                  <History className="h-6 w-6 text-brand-cyan" />
                </div>
                <h3 className="tf-section-title max-sm:text-sm">No audit logs found</h3>
                <p className="mt-1 tf-body-muted">Recent role changes will appear here once activity is recorded.</p>
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto tf-table-shell">
                  <table className="w-full min-w-[980px]">
                    <thead className="bg-white dark:bg-slate-900">
                      <tr className="text-left">
                        <th className="tf-th-cell tf-th">Action</th>
                        <th className="tf-th-cell tf-th">Entity</th>
                        <th className="tf-th-cell tf-th">Performed By</th>
                        <th className="tf-th-cell tf-th">Date</th>
                        <th className="tf-th-cell tf-th">Changes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                      {visibleAuditLogs.map((log) => (
                        <tr key={log.id} className="transition-colors hover:bg-brand-blue/[0.02]">
                          <td className="tf-td">
                            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${getActionBadgeClass(log.action)}`}>
                              {getAuditActionLabel(log.action)}
                            </span>
                          </td>
                          <td className="tf-td">
                            <div className="tf-row-title">{log.entity_name || log.entity_id}</div>
                            <div className="mt-1 tf-hint uppercase tracking-[0.14em]">{log.entity_type}</div>
                          </td>
                          <td className="tf-td tf-body-secondary">
                            {log.performed_by_name || log.performed_by}
                          </td>
                          <td className="tf-td tf-body-secondary">
                            {formatIST(log.performed_at)}
                          </td>
                          <td className="tf-td">
                            {formatAuditChanges(log.action, log.changes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="tf-grid-2 p-3 sm:p-6 lg:hidden">
                  {visibleAuditLogs.map((log) => (
                    <article
                      key={log.id}
                      className="rounded-2xl border border-gray-100 dark:border-slate-700/60 bg-gradient-to-br from-white to-brand-blue/[0.02] dark:from-slate-900 dark:to-slate-900 p-3 sm:p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium sm:px-3 sm:py-1 ${getActionBadgeClass(log.action)}`}>
                          {getAuditActionLabel(log.action)}
                        </span>
                        <span className="tf-hint">{formatIST(log.performed_at)}</span>
                      </div>
                      <div className="mt-3 sm:mt-4">
                        <h3 className="tf-row-title">{log.entity_name || log.entity_id}</h3>
                        <p className="mt-1 tf-hint uppercase tracking-[0.16em]">{log.entity_type}</p>
                      </div>
                      <p className="mt-2 tf-meta sm:mt-4 sm:text-sm">By {log.performed_by_name || log.performed_by}</p>
                      <div className="mt-3 rounded-xl bg-gray-50 dark:bg-slate-800/50 p-2.5 ring-1 sm:mt-4 sm:p-3 ring-gray-100 dark:ring-slate-700/60">
                        {formatAuditChanges(log.action, log.changes)}
                      </div>
                    </article>
                  ))}
                </div>
                {visibleAuditLogs.length === 0 && (
                  <p className="px-6 py-10 text-center tf-body-muted">No events on this page match “{auditSearch}”.</p>
                )}
                <ListPagination
                  attached
                  minimalOnMobile
                  currentPage={auditPage}
                  itemsPerPage={auditPageSize}
                  totalItems={auditTotal}
                  onPageChange={(pg) => { setAuditPage(pg); setAuditLoaded(false); }}
                  onItemsPerPageChange={(size) => { setAuditPageSize(size); setAuditPage(1); setAuditLoaded(false); }}
                  pageSizeOptions={[10, 25, 50, 100]}
                  itemLabel="events"
                />
              </>
            )}
          </section>
        )}

      {/* View / Edit / Duplicate / Create — one popup (components/roles/access). */}
      <RoleEditorModal
        open={!!editor}
        mode={editor?.mode ?? 'new'}
        role={editor?.role ?? null}
        roles={roles}
        canEdit={canManageRoles}
        onClose={() => setEditor(null)}
        onEdit={() => setEditor((cur) => (cur?.role && !cur.role.is_system ? { mode: 'edit', role: cur.role } : cur))}
        onDuplicate={() => setEditor((cur) => (cur?.role ? { mode: 'dup', role: cur.role } : cur))}
        duplicateDisabledReason={duplicateReason()}
        onSaved={() => {
          setEditor(null);
          loadData();
        }}
        onPeopleChanged={() => loadData()}
      />

      <ExportFormatModal
        open={!!exportKind}
        onClose={() => setExportKind(null)}
        title={exportKind === 'audit' ? 'Export Access Activity Log' : 'Export Roles & Permissions'}
        recordCount={exportKind === 'audit' ? Math.min(auditTotal, 1000) : roles.length}
        columns={exportKind === 'audit' ? AUDIT_EXPORT_COLUMNS : ROLE_EXPORT_COLUMNS}
        columnPrefsKey={exportKind === 'audit' ? 'rolesActivityExportColumns' : 'rolesExportColumns'}
        defaultOffColumns={exportKind === 'audit' ? undefined : [DETAILED_COLUMN]}
        defaultFormat="xlsx"
        onExport={exportKind === 'audit' ? handleAuditExport : handleRolesExport}
      />

      <AppModal
        mobileSheet
        open={compareOpen}
        onCancel={() => setCompareOpen(false)}
        size="xl"
        closeButton
        icon={<Columns2 />}
        title="Compare roles"
        subtitle="Side by side: what each role can do."
      >
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[0, 1].map((side) => (
            <FilterSelect
              key={side}
              ariaLabel={side === 0 ? 'First role' : 'Second role'}
              value={compareIds[side] != null ? String(compareIds[side]) : ''}
              onChange={(v) => setCompareIds((cur) => (side === 0 ? [Number(v), cur[1]] : [cur[0], Number(v)]))}
              options={[...roles].sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ value: String(r.id), label: r.name }))}
              placeholder="Choose a role"
              className="w-full sm:w-full"
            />
          ))}
        </div>
        {compareRoles[0] && compareRoles[1] && (() => {
          const a = roleCodes(compareRoles[0]);
          const b = roleCodes(compareRoles[1]);
          const onlyA = Array.from(a).filter((c) => !b.has(c)).map(getPermissionLabel);
          const onlyB = Array.from(b).filter((c) => !a.has(c)).map(getPermissionLabel);
          return (
            <p className="mb-4 rounded-lg bg-gray-50 p-3 tf-meta dark:bg-slate-800/50">
              {!onlyA.length && !onlyB.length ? 'These two roles have the same access.' : (
                <>
                  {onlyA.length > 0 && <span className="block"><b className="font-semibold text-gray-900 dark:text-slate-100">Only {compareRoles[0].name}:</b> {shortList(onlyA)}</span>}
                  {onlyB.length > 0 && <span className="block"><b className="font-semibold text-gray-900 dark:text-slate-100">Only {compareRoles[1].name}:</b> {shortList(onlyB)}</span>}
                </>
              )}
            </p>
          );
        })()}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {compareRoles.map((r, i) => (
            <div key={i} className="min-w-0 rounded-2xl border border-gray-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              {r ? (
                <RoleAccessSummary codes={roleCodes(r)} roleName={r.name} description={r.description} auto={r.auto_enabled_areas} />
              ) : <p className="tf-body-muted">Choose a role.</p>}
            </div>
          ))}
        </div>
      </AppModal>

      <AppModal
        mobileSheet
        open={!!deleteTarget}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        cancelDisabled={deleting}
        size="sm"
        tone="warning"
        icon={<Trash2 className="h-5 w-5" />}
        title="Delete role?"
        actions={[{
          label: deleteTarget && deleteTarget.user_count > 0 ? 'Move & Delete Role' : 'Delete Role',
          variant: 'destructive',
          onClick: () => void confirmDelete(),
          loading: deleting,
          disabled: deleting || (!!deleteTarget && deleteTarget.user_count > 0 && !moveToId),
        }]}
      >
        <p className="text-sm text-gray-600 dark:text-slate-300">
          <b className="text-gray-900 dark:text-slate-100">{deleteTarget?.name}</b> will be removed. This cannot be undone.
        </p>
        {deleteTarget && deleteTarget.user_count > 0 && (
          <div className="mt-4 space-y-1.5">
            <label htmlFor="delete-role-move-to" className="block text-[13px] font-medium text-gray-900 dark:text-slate-100">
              Move {plural(deleteTarget.user_count, 'person').replace(/persons$/, 'people')} to
            </label>
            <FilterSelect
              id="delete-role-move-to"
              ariaLabel={`Move ${plural(deleteTarget.user_count, 'person').replace(/persons$/, 'people')} to`}
              value={moveToId}
              onChange={setMoveToId}
              disabled={deleting}
              options={roles.filter((r) => r.id !== deleteTarget.id).sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ value: String(r.id), label: r.name }))}
              placeholder="Choose a role"
              className="w-full sm:w-full"
            />
            <p className="m-0 tf-hint">
              {moveProgress
                ? `Moving ${moveProgress.done} of ${moveProgress.total}…`
                : 'They get the chosen role right away, then this role is deleted.'}
            </p>
          </div>
        )}
      </AppModal>
    </div>
  );
}
