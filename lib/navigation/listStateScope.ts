import { moduleOf } from './billingOrigin';

/* Saved list state (filters, search, sort, page, scroll) lives only while the
   user stays in one module. Job Openings → a job's details → Back keeps the
   filters; Job Openings → Dashboard / another module → Job Openings opens clean.
   Every `listState:` / `listScroll:` entry is removed when the module changes. */

const LAST_MODULE_KEY = 'nav:listModule';

/* Detail pages opened from several modules. They keep the module the user came
   from, so drilling into one and coming back never clears that module's list. */
const SHARED_DETAIL_ROUTES = [
  '/recruitment/job-details',
  '/recruitment/jd-details',
  '/recruitment/jd-creation',
  '/recruitment/scored-resume-detail',
  '/recruitment/resume-detail',
  '/recruitment/resume-view',
];

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** The module `pathname` belongs to: its menu module, else the page itself; null on a shared detail page. */
function listModuleOf(pathname: string): string | null {
  if (SHARED_DETAIL_ROUTES.some((root) => under(pathname, root))) return null;
  return moduleOf(pathname)?.id ?? pathname;
}

/** Record the module of `pathname`; when it differs from the last one, drop all saved list state. */
export function syncListModule(pathname: string | null | undefined): void {
  if (!pathname) return;
  const current = listModuleOf(pathname);
  if (current === null) return;
  try {
    const last = sessionStorage.getItem(LAST_MODULE_KEY);
    if (last && last !== current) {
      const stale: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && (key.startsWith('listState:') || key.startsWith('listScroll:'))) stale.push(key);
      }
      stale.forEach((key) => sessionStorage.removeItem(key));
    }
    sessionStorage.setItem(LAST_MODULE_KEY, current);
  } catch { /* storage unavailable */ }
}
