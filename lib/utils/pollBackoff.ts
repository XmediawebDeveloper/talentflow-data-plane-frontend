/** Shared by the scoring batch pollers: back off on errors, give up on a gone batch or a long failure run. */
export const POLL_MAX_FAILURES = 8;
const POLL_MAX_DELAY_MS = 30000;

/** The batch no longer exists (or is not this user's): polling it again cannot help. */
export function isPollGone(error: unknown): boolean {
  return (error as { response?: { status?: number } } | null)?.response?.status === 404;
}

/** Whether to stop polling after this error; `failures` counts consecutive errors including it. */
export function shouldStopPolling(error: unknown, failures: number): boolean {
  return isPollGone(error) || failures >= POLL_MAX_FAILURES;
}

/** Delay before the next try: base doubled per consecutive failure, capped. */
export function pollBackoffDelay(baseMs: number, failures: number): number {
  return Math.min(baseMs * 2 ** Math.max(failures, 0), POLL_MAX_DELAY_MS);
}
