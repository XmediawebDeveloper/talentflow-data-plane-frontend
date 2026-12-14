import { Check, Copy } from 'lucide-react';
import { cn } from './utils';

/**
 * The copy icon that turns into a tick when `copied` is true (pair it with
 * `useCopiedFlag`, which flips back after 1.5s). The two icons sit stacked in
 * one grid cell, so the button never changes size; the swap is a quick
 * scale / rotate cross-fade with a small spring on the tick.
 *
 * `className` sizes (and colours) both icons, e.g. "h-3.5 w-3.5"; `checkClassName`
 * adds to the tick only, e.g. "text-emerald-600"; `copyClassName` to the copy icon only.
 */
export function CopyIcon({ copied, className, copyClassName, checkClassName }: { copied: boolean; className?: string; copyClassName?: string; checkClassName?: string }) {
  return (
    <span className="inline-grid shrink-0 place-items-center" aria-hidden="true">
      <Copy
        className={cn(
          '[grid-area:1/1] transition-[opacity,scale,rotate] duration-200 ease-out motion-reduce:transition-none',
          copied ? 'scale-50 -rotate-45 opacity-0' : 'scale-100 rotate-0 opacity-100',
          className,
          copyClassName,
        )}
      />
      <Check
        className={cn(
          '[grid-area:1/1] transition-[opacity,scale,rotate] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none',
          copied ? 'scale-100 rotate-0 opacity-100' : 'scale-50 rotate-45 opacity-0',
          className,
          checkClassName,
        )}
      />
    </span>
  );
}
