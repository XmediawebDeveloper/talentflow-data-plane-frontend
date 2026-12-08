'use client';

import { useId, useState } from 'react';
import FilterSelect from '@/components/ui/filter-select';
import { GitBranch, Lock } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export interface JobVersionOption {
  id: string;
  versionNumber: number;
  /** Shown beside the number (Published, Draft, Disabled…). */
  status?: string;
  /** Why this version can't be picked here, or null when it can. */
  disabledReason?: string | null;
}

/**
 * The job version a Configure step is built against, switchable in place —
 * so a recruiter on v3's Configure can move to v2 without going back to
 * Select Job. Used by the Assessment and AI Interview Configure steps (page
 * and popups). The app's own dropdown (FilterSelect — the one the list
 * pagination's "Show: 10 ▾" uses); versions that can't be picked stay
 * listed, disabled, with their reason beside the number and on hover.
 *
 * `confirmReset`: the form has changes that switching will reset — ask first.
 * `lockedReason`: editing an existing record, whose version can't change —
 * the version is shown read-only with the reason.
 */
export default function JobVersionSwitcher({
  versions,
  value,
  onChange,
  confirmReset = false,
  lockedReason,
  className = '',
}: {
  versions: JobVersionOption[];
  value: string;
  onChange: (versionId: string) => void;
  confirmReset?: boolean;
  lockedReason?: string;
  className?: string;
}) {
  const id = useId();
  const [pending, setPending] = useState<JobVersionOption | null>(null);
  const current = versions.find((v) => v.id === value);
  const sorted = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
  /* Published is the norm, so it's just "v3"; any other status is named
     ("v5 · Draft"). Keeps the closed dropdown narrow. */
  const label = (v: JobVersionOption) =>
    `v${v.versionNumber}${v.status && v.status.toLowerCase() !== 'published' ? ` · ${v.status.charAt(0).toUpperCase()}${v.status.slice(1).toLowerCase()}` : ''}`;

  if (lockedReason || versions.length < 2) {
    if (!current) return null;
    return (
      <div className={`inline-flex items-center gap-2 min-w-0 ${className}`} title={lockedReason}>
        <span className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-slate-400 whitespace-nowrap">
          <GitBranch className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          Version
        </span>
        {/* Same box as the dropdown (and View JD beside it), without the
            chevron: a lock says it can't be changed here. */}
        <span className="inline-flex items-center gap-1.5 pl-2.5 sm:pl-3 pr-2 sm:pr-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-sm text-gray-900 dark:text-slate-50 whitespace-nowrap">
          {label(current)}
          {lockedReason && <Lock className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" aria-hidden="true" />}
        </span>
        {lockedReason && <span className="sr-only">. {lockedReason}</span>}
      </div>
    );
  }

  const pick = (versionId: string) => {
    const next = versions.find((v) => v.id === versionId);
    if (!next || next.id === value || next.disabledReason) return;
    if (confirmReset) setPending(next);
    else onChange(next.id);
  };

  return (
    <div className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      <label htmlFor={id} className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-slate-400 whitespace-nowrap">
        <GitBranch className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
        Version
      </label>
      <FilterSelect
        id={id}
        value={value}
        onChange={pick}
        ariaLabel="Job version"
        options={sorted.map((v) => {
          const blocked = !!v.disabledReason && v.id !== value;
          return {
            value: v.id,
            label: blocked ? `${label(v)} — ${v.disabledReason}` : label(v),
            disabled: blocked,
            title: blocked ? `${label(v)}: ${v.disabledReason}` : label(v),
          };
        })}
        className="!w-auto !py-1.5 !rounded-lg border-gray-200 bg-white text-gray-900"
        contentClassName="min-w-[15rem]"
      />

      <AlertDialog open={!!pending} onOpenChange={(open) => { if (!open) setPending(null); }}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Switch to v{pending?.versionNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              The settings you changed here will be reset to match v{pending?.versionNumber}&apos;s job description.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep v{current?.versionNumber}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const p = pending; setPending(null); if (p) onChange(p.id); }}>
              Switch version
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
