'use client';

import { Tooltip } from '@/components/ui/tooltip';
import { formatIST, formatISTRelative } from '@/lib/utils/dateUtils';

/** A user's last sign-in (users.last_login): "2 days ago", the exact time on
 *  hover / focus, or "Never signed in". `inline` = one line of small text
 *  ("Last active 2 days ago") for member lists; the default suits a table cell. */
export default function LastActive({ at, inline = false }: { at: string | null; inline?: boolean }) {
  if (!at) {
    return inline ? (
      <span className="text-xs text-gray-500 dark:text-slate-400">Never signed in</span>
    ) : (
      <span className="tf-badge whitespace-nowrap bg-warning-subtle text-warning-strong ring-1 ring-warning-line">Never signed in</span>
    );
  }
  const relative = formatISTRelative(at);
  const label = relative.charAt(0).toUpperCase() + relative.slice(1);
  return (
    <Tooltip content={`Last signed in ${formatIST(at)}`}>
      <span tabIndex={0} className={inline ? 'text-xs text-gray-500 dark:text-slate-400' : 'tf-body-secondary whitespace-nowrap'}>
        {inline ? `Last active ${relative}` : label}
      </span>
    </Tooltip>
  );
}
