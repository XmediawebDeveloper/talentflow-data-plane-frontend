'use client';

import * as React from 'react';

import { useMenuPresence } from '@/lib/hooks/useMenuPresence';
import { cn } from './utils';

/**
 * Height + fade expand / collapse for inline sections (the "Show more" kind):
 *
 *   <Collapse open={open}><div>…</div></Collapse>
 *
 * in place of `{open && (<div>…</div>)}`. As before, the content is mounted
 * only while open — and for the close animation (150ms), when it is `inert`.
 * It opens from zero height one frame after mounting, so the growth shows.
 * The wrapper is a grid that takes the place of the block in its parent: give
 * it the block's own placement classes (`col-span-full`, …) through className.
 * Tailwind only; no transition under reduced motion. Not for table rows
 * (height can't animate on <tr>).
 */
function Collapse({
  open,
  className,
  children,
  ...props
}: { open: boolean } & Omit<React.ComponentProps<'div'>, 'children'> & { children: React.ReactNode }) {
  const { mounted } = useMenuPresence(open);
  // Starts open when mounted open (no animation on first paint); after that it
  // opens a frame late, so the browser has drawn it at zero height first.
  const [raised, setRaised] = React.useState(open);
  if (!open && raised) setRaised(false);
  React.useEffect(() => {
    if (!open || raised) return;
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setRaised(true)); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [open, raised]);

  if (!mounted) return null;
  const shown = open && raised;
  return (
    <div
      data-slot="collapse"
      data-state={shown ? 'open' : 'closed'}
      inert={!open}
      className={cn(
        'grid ease-[cubic-bezier(.22,1,.36,1)] transition-[grid-template-rows,opacity] motion-reduce:transition-none',
        shown ? 'grid-rows-[1fr] opacity-100 duration-200' : 'grid-rows-[0fr] opacity-0 duration-150',
        className,
      )}
      {...props}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

export { Collapse };
