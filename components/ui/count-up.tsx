import { useCountUp } from '@/lib/hooks/useCountUp';

/**
 * A number that counts up from 0 the first time it appears and eases to any new
 * value after that. Screen readers get the final value only, never the numbers
 * it passes through. `format` shapes the text (default: plain number).
 */
export function CountUp({ value, format, duration }: { value: number; format?: (n: number) => string; duration?: number }) {
  const shown = useCountUp(value, duration, 0);
  const fmt = format ?? String;
  return (
    <>
      <span aria-hidden="true" suppressHydrationWarning>{fmt(shown)}</span>
      <span className="sr-only">{fmt(value)}</span>
    </>
  );
}
