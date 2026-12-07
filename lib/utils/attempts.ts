/** True when a candidate has been re-shared, i.e. has more than one attempt.
 *  The single check behind every Attempt tag, card and banner. */
export const hasReshares = (n?: number | null): boolean => (n ?? 0) > 0;
