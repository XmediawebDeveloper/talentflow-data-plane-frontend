'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { TeamMember } from '@/lib/services/teamService';

export interface InactiveMemberItem {
  teamId: string;
  teamName: string;
  member: TeamMember;
}

interface InactiveMembersBannerProps {
  items: InactiveMemberItem[];
  /** Removes the member from the team (admin only; the page only passes items to admins). */
  onRemove: (teamId: string, memberId: string) => Promise<void> | void;
}

const COLLAPSED_COUNT = 3;

/**
 * Shown at the top of Teams when deactivated users are still members of a team.
 * They keep counting towards the team size / plan limit until an admin removes them.
 */
export default function InactiveMembersBanner({ items, onRemove }: InactiveMembersBannerProps) {
  const [expanded, setExpanded] = useState(false);
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  if (items.length === 0) return null;

  const visible = expanded ? items : items.slice(0, COLLAPSED_COUNT);
  const keyOf = (i: InactiveMemberItem) => `${i.teamId}:${i.member.id}`;

  const remove = async (item: InactiveMemberItem) => {
    const key = keyOf(item);
    setBusyKey(key);
    try {
      await onRemove(item.teamId, item.member.id);
    } finally {
      setBusyKey(null);
      setArmedKey(null);
    }
  };

  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-destructive-line bg-destructive-subtle px-4 py-3 text-sm dark:bg-destructive-subtle/40"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-gray-900 dark:text-slate-50">
            {items.length} deactivated {items.length === 1 ? 'user is' : 'users are'} still in a team
          </p>
          <p className="text-xs text-gray-600 dark:text-slate-400">
            They still count towards the team size. Remove them from the team if they no longer belong.
          </p>
          <ul className="mt-2 divide-y divide-destructive-line/60">
            {visible.map((item) => {
              const key = keyOf(item);
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate text-gray-800 dark:text-slate-200">
                    <span className="font-medium">{item.member.name || item.member.email}</span>
                    <span className="text-gray-500 dark:text-slate-400"> · {item.teamName}</span>
                  </span>
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() => (armedKey === key ? remove(item) : setArmedKey(key))}
                    onBlur={() => setArmedKey((cur) => (cur === key ? null : cur))}
                    className="rounded-full border border-destructive-line bg-white px-2.5 py-0.5 text-xs font-medium text-destructive hover:bg-destructive-subtle disabled:opacity-50 dark:bg-slate-900"
                  >
                    {busyKey === key ? 'Removing…' : armedKey === key ? 'Confirm remove' : 'Remove'}
                  </button>
                </li>
              );
            })}
          </ul>
          {items.length > COLLAPSED_COUNT && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-xs font-medium text-brand-blue hover:underline"
            >
              {expanded ? 'Show less' : `Show all ${items.length}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
