/**
 * Links into Activity Logs → Full History with filters already applied.
 * The Full History list reads these params once on open, applies them as its
 * normal filters (shown as chips, removed by Clear) and drops them from the URL.
 */
export interface ActivityLogFilters {
  /** user_id of the person who did the action. */
  user?: string;
  /** Display name for the User chip when that person isn't in the loaded list. */
  userName?: string;
  /** Free-text search (same as the list's search box). */
  search?: string;
  /** Exact action value (same as the Action filter). */
  action?: string;
  /** Exact entity type (same as the Entity filter). */
  entity?: string;
}

const PARAMS: Record<keyof ActivityLogFilters, string> = {
  user: 'user',
  userName: 'user_name',
  search: 'search',
  action: 'action',
  entity: 'entity',
};

/**
 * Role and permission changes. GET /audits has no single filter for them (they
 * are spread over entity types role / ROLE_PERMISSION / user_role_assignment),
 * so this uses the search, which matches "role" in the action, its label and
 * the entity type.
 */
export const ACCESS_CHANGES_FILTER: ActivityLogFilters = { search: 'role' };

export function activityLogsHref(filters: ActivityLogFilters = {}): string {
  const qs = new URLSearchParams();
  (Object.keys(PARAMS) as Array<keyof ActivityLogFilters>).forEach((k) => {
    const v = filters[k]?.trim();
    if (v) qs.set(PARAMS[k], v);
  });
  const s = qs.toString();
  return s ? `/audits/activity?${s}` : '/audits/activity';
}

/** Reads the filters from a query string; null when it carries none. */
export function readActivityLogFilters(search: string): ActivityLogFilters | null {
  const qs = new URLSearchParams(search);
  const out: ActivityLogFilters = {};
  (Object.keys(PARAMS) as Array<keyof ActivityLogFilters>).forEach((k) => {
    const v = qs.get(PARAMS[k])?.trim();
    if (v) out[k] = v;
  });
  return out.user || out.search || out.action || out.entity ? out : null;
}

/** The same query string without the filter params (other params, e.g. ?log=, stay). */
export function stripActivityLogFilters(href: string): string {
  const url = new URL(href);
  Object.values(PARAMS).forEach((p) => url.searchParams.delete(p));
  return url.href;
}
