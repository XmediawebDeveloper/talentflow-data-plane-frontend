'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { userService, type ApiUser } from '@/lib/services/userService';
import rbacService from '@/lib/services/rbacService';
import { showErrorToast } from '@/lib/utils/errorToast';
import type { RoleListItem } from '@/lib/types/rbac';
import { useAuth } from '@/lib/hooks/useAuth';
import RoleUserPicker, { type PickedUser } from './RoleUserPicker';
import NameAvatar from '@/components/ui/name-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { formatIST } from '@/lib/utils/dateUtils';
import FilterSelect from '@/components/ui/filter-select';

const PAGE_SIZE = 20;

/**
 * "People with this role" in the role's View popup: everyone who has it, one
 * per line and numbered (loaded from the server, 20 at a time), plus two ways
 * to add people — give the role to existing people, or invite a new person
 * with this role (opens Invite User with the role already picked).
 */
export default function RoleMembers({ role, roleNames, onChanged, roles, standalone = false }: {
  role: RoleListItem;
  roleNames: Record<string, string>;
  /** People were added or moved: the caller refreshes its role counts. */
  onChanged?: () => void;
  /** Every role: when given, each person gets "Move to another role". */
  roles?: RoleListItem[];
  /** Shown on its own (the card's People popup): no top divider. */
  standalone?: boolean;
}) {
  const router = useRouter();
  const { user, isTenantAdmin, hasPermissionCode, hasPermission } = useAuth();
  const dialog = useGlobalDialog();
  const canAssign = isTenantAdmin || hasPermissionCode('users:assign_role');
  const canInvite = isTenantAdmin || hasPermissionCode('users:create') || hasPermission('canCreateUsers');

  const [people, setPeople] = useState<ApiUser[]>([]);
  const [total, setTotal] = useState(role.user_count);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<PickedUser[]>([]);
  const [saving, setSaving] = useState(false);
  // Bumped after people get the role, so the picker reloads their new roles.
  const [pickerKey, setPickerKey] = useState(0);
  // "Move to another role": the person being moved, the chosen role, busy flag.
  const [moving, setMoving] = useState<ApiUser | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [movingBusy, setMovingBusy] = useState(false);
  const moveTargets = (roles ?? []).filter((r) => r.id !== role.id && r.code.toLowerCase() !== 'tenant_admin').sort((a, b) => a.name.localeCompare(b.name));

  const load = useCallback(async (nextPage: number) => {
    setLoading(true);
    try {
      const res = await userService.listUsersPaged(
        { role: role.code, page: nextPage, page_size: PAGE_SIZE, sort_by: 'name', sort_dir: 'asc' },
        { fresh: true },
      );
      setPeople((cur) => (nextPage === 1 ? res.items || [] : [...cur, ...(res.items || [])]));
      setTotal(res.total ?? 0);
      setPage(nextPage);
    } catch {
      // Fall back to the few names the role list already has.
      if (nextPage === 1) setPeople((role.holders ?? []).map((h) => ({ id: h.id, name: h.name, email: h.email ?? '' }) as ApiUser));
    } finally {
      setLoading(false);
    }
  }, [role.code, role.holders]);

  useEffect(() => { void load(1); }, [load]);

  const giveRole = async () => {
    // Each person has one role — giving this one replaces theirs. Say who moves from what.
    const moves = picked.map((u) => `${u.name} (${u.currentRole || 'no role'} → ${role.name})`);
    const ok = await dialog.confirm({
      title: `Give ${role.name} to ${picked.length === 1 ? picked[0].name : `${picked.length} people`}?`,
      message: `This replaces their current role and changes their access right away: ${moves.slice(0, 5).join(', ')}${moves.length > 5 ? ` and ${moves.length - 5} more` : ''}.`,
      variant: 'warning',
      confirmText: 'Give role',
      cancelText: 'Cancel',
    });
    if (!ok) return;
    setSaving(true);
    const results = await Promise.allSettled(picked.map((u) => rbacService.assignUserRoles(u.id, { role_ids: [role.id] })));
    const failed = picked.filter((_, i) => results[i].status === 'rejected');
    const given = picked.length - failed.length;
    if (failed.length) {
      const first = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
      showErrorToast(first?.reason ?? null, `Couldn't give ${role.name} to ${failed.map((u) => u.name).join(', ')}`);
    }
    if (given) toast.success(`${role.name} given to ${given === 1 ? picked.find((u) => !failed.includes(u))?.name : `${given} people`}`);
    setPicked(failed);
    setSaving(false);
    if (given) {
      setPickerKey((k) => k + 1);
      void load(1);
      onChanged?.();
    }
  };

  const movePerson = async () => {
    const target = moveTargets.find((r) => String(r.id) === moveTo);
    if (!moving || !target) return;
    const who = moving.name || moving.email;
    const isMe = !!user?.id && String(user.id) === String(moving.id);
    const ok = await dialog.confirm({
      title: `Move ${who} to ${target.name}?`,
      message: `${isMe ? 'Your' : 'Their'} access changes right away: ${role.name} → ${target.name}. Each person has one role.`,
      variant: 'warning',
      confirmText: 'Move',
      cancelText: 'Cancel',
    });
    if (!ok) return;
    setMovingBusy(true);
    try {
      await rbacService.assignUserRoles(moving.id, { role_ids: [target.id] });
      toast.success(`${who} moved to ${target.name}`);
      setMoving(null);
      setMoveTo('');
      setPickerKey((k) => k + 1);
      void load(1);
      onChanged?.();
    } catch (error) {
      showErrorToast(error, `Couldn't move ${who} to ${target.name}`);
    } finally {
      setMovingBusy(false);
    }
  };

  const invite = () => router.push(`/organization/user-management?invite=1&role=${role.id}`);

  return (
    <div className={standalone ? '' : 'mt-5 border-t border-gray-100 pt-4 dark:border-slate-800'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">
          People with this role · {total}
        </div>
        <button
          type="button"
          aria-disabled={!canInvite || undefined}
          title={canInvite ? `Invite a new person and give them ${role.name}` : 'You do not have permission to invite users'}
          onClick={() => { if (canInvite) invite(); }}
          className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${canInvite ? 'text-brand-blue hover:underline dark:text-blue-300' : 'cursor-not-allowed text-gray-500 dark:text-slate-500'}`}
        >
          <UserPlus className="h-4 w-4" /> Invite a new person
        </button>
      </div>

      {people.length > 0 ? (
        <ol className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
          {people.map((p, i) => {
            // The account owner never changes role here (the server refuses it too).
            const movable = !!roles && (p.role || '').toLowerCase() !== 'tenant_admin';
            const isMoving = moving?.id === p.id;
            return (
            <li key={p.id} className="px-3.5 py-2">
              <div className="flex items-center gap-3">
              <span className="w-6 shrink-0 text-right text-[13px] tabular-nums text-gray-500 dark:text-slate-500">{i + 1}.</span>
              <NameAvatar name={p.name} fallback={p.email} src={p.avatar_url} userId={p.id} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium text-gray-900 dark:text-slate-100" title={p.name || p.email}>{p.name || p.email}</span>
                  {user?.id && String(user.id) === String(p.id) && (
                    <span className="tf-badge shrink-0 bg-brand-blue/10 text-brand-blue">You</span>
                  )}
                </span>
                {p.email && <span className="block truncate text-xs text-gray-500 dark:text-slate-400" title={p.email}>{p.email}</span>}
              </span>
              <span className="hidden shrink-0 text-xs text-gray-500 dark:text-slate-400 sm:block" title={p.last_login ? formatIST(p.last_login) : undefined}>
                {p.last_login ? `Last sign-in ${formatIST(p.last_login)}` : 'Never signed in'}
              </span>
              {movable && !isMoving && (
                <button
                  type="button"
                  aria-disabled={!canAssign || undefined}
                  title={canAssign ? `Move ${p.name || p.email} to another role` : 'You do not have permission to change user roles'}
                  onClick={() => { if (canAssign) { setMoving(p); setMoveTo(''); } }}
                  className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-medium ${canAssign ? 'text-brand-blue hover:underline dark:text-blue-300' : 'cursor-not-allowed text-gray-500 dark:text-slate-500'}`}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden /> Move
                </button>
              )}
              </div>
              {isMoving && (
                <div className="mt-2 flex flex-col gap-2 pl-9 sm:flex-row sm:items-center">
                  <FilterSelect
                    ariaLabel={`Move ${p.name || p.email} to`}
                    value={moveTo}
                    onChange={setMoveTo}
                    disabled={movingBusy}
                    options={moveTargets.map((r) => ({ value: String(r.id), label: r.name, group: r.is_system ? 'System roles' : 'Custom roles' }))}
                    placeholder="Move to…"
                    className="w-full sm:w-56"
                  />
                  <div className="flex gap-2">
                    <Button variant="primary" size="sm" className="h-9" disabled={!moveTo || movingBusy} loading={movingBusy} onClick={() => void movePerson()}>Move</Button>
                    <Button variant="secondary" size="sm" className="h-9" disabled={movingBusy} onClick={() => setMoving(null)}>Cancel</Button>
                  </div>
                </div>
              )}
            </li>
            );
          })}
        </ol>
      ) : !loading ? (
        <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">Nobody has this role yet.</p>
      ) : null}
      {loading && (
        <div className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-slate-800 dark:border-slate-700" aria-busy="true" aria-label="Loading people">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3.5 py-2">
              <Skeleton className="h-3 w-4 shrink-0 ml-2" />
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-32 max-w-full" />
                <Skeleton className="h-3 w-44 max-w-full" />
              </div>
              <Skeleton className="hidden h-3 w-28 shrink-0 sm:block" />
            </div>
          ))}
        </div>
      )}
      {!loading && people.length < total && (
        <button type="button" onClick={() => void load(page + 1)} className="mt-2 text-[13px] font-medium text-brand-blue hover:underline dark:text-blue-300">
          Show more ({total - people.length} more)
        </button>
      )}

      <div className="mt-4">
        <label className="mb-1.5 block text-[13px] font-medium text-gray-900 dark:text-slate-100">Give this role to more people</label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <RoleUserPicker
              key={pickerKey}
              currentRoleCode={role.code}
              value={picked}
              onChange={setPicked}
              roleNames={roleNames}
              lockedReason={canAssign ? undefined : 'You do not have permission to change user roles'}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            className="h-9 shrink-0"
            disabled={!picked.length || saving || !canAssign}
            loading={saving}
            onClick={() => void giveRole()}
          >
            Give role
          </Button>
        </div>
        <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">Each person has one role, so this replaces their current role.</p>
      </div>
    </div>
  );
}
