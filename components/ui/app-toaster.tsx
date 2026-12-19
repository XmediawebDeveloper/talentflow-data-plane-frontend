'use client';

import { Toaster, toast } from 'sonner';

const DEFAULT_MS = 3000; // keep in step with `duration` below and --tf-toast-ms in globals.css
const RETRY_MS = 5000; // a toast with a Retry button stays a little longer so it can be clicked

/* The timer bar under a toast (see "Toasts" in globals.css) runs for the toast's
   own duration. Sonner doesn't expose that to CSS, so every toast helper is
   wrapped once to pass it along as a custom property; a toast that never closes
   gets a class that hides the bar. All 150 files share this one `toast` object,
   so no call site has to change. */
type Opts = { duration?: number; className?: string; style?: React.CSSProperties; action?: unknown } & Record<string, unknown>;
const hasRetry = (data?: Opts) => {
  const label = (data?.action as { label?: unknown } | undefined)?.label;
  return typeof label === 'string' && /retry/i.test(label);
};
/* Every toast closes within 3s; one with a Retry button gets 5s. A toast that
   never closes (duration: Infinity — it waits for a choice) is left alone. */
const withTimer = (input?: Opts): Opts | undefined => {
  if (input?.duration === Infinity) return { ...input, className: `${input?.className ?? ''} tf-toast-persist`.trim() };
  const data: Opts = { ...input, duration: hasRetry(input) ? RETRY_MS : Math.min(input?.duration ?? DEFAULT_MS, DEFAULT_MS) };
  const d = data.duration;
  if (typeof d === 'number' && d > 0 && d !== DEFAULT_MS) {
    return { ...data, style: { ...data?.style, ['--tf-toast-ms' as string]: `${d}ms` } };
  }
  return data;
};

const PATCHED = '__tfTimerPatched';
const shared = toast as unknown as Record<string, unknown>;
if (!shared[PATCHED]) {
  shared[PATCHED] = true;
  for (const kind of ['success', 'error', 'warning', 'info', 'message'] as const) {
    const original = shared[kind] as ((m: unknown, d?: Opts) => string | number) | undefined;
    if (typeof original === 'function') shared[kind] = (m: unknown, d?: Opts) => original(m, withTimer(d));
  }
}

/** The app's one toaster (mounted in app/layout.tsx). */
export function AppToaster() {
  return (
    <Toaster
      position="top-right"
      // Sonner's own default top offset (16px) sits inside the app header's own
      // space (h-14/h-16/lg:h-[72px], static not fixed, but still occupying the
      // viewport's top edge on initial load) — toasts rendered right after a
      // page mounts collided with the notification bell, avatar, and plan-quota
      // badge. 88px clears the tallest (lg) header plus a margin, on every
      // breakpoint.
      offset={{ top: '88px', right: '16px' }}
      richColors
      closeButton
      expand={false}
      visibleToasts={4}
      toastOptions={{
        classNames: {
          toast: 'group rounded-lg border border-border shadow-lg',
          title: 'text-sm font-semibold',
          description: 'text-xs text-muted-foreground',
          actionButton: 'text-xs font-medium',
        },
        duration: DEFAULT_MS,
      }}
    />
  );
}
