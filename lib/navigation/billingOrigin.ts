'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import type { BreadcrumbCrumb } from '@/components/PageBreadcrumb';
import { buildMenuSections } from './menuSections';

/* Upgrade plan / Add units from a module page (AI Assessments, AI Interviews …)
   carries `?origin=<module>`, so Upgrade Plans and Usage & Quotas show
   Dashboard › <module> › <page> instead of a trail that skips where you were. */

const ORIGIN_PARAM = 'origin';

/** Module pages, by menu id (label and href come from the menu). */
const MODULES = buildMenuSections(false)
  .flatMap((s) => s.items)
  .filter((i) => i.href && i.href !== '/dashboard' && !i.href.startsWith('/subscription'));

/** Routes inside a module that are not menu entries themselves. */
const SUB_ROUTES: Record<string, string> = {
  '/recruitment/jd-creation': 'job-openings',
  '/recruitment/jd-details': 'job-openings',
  '/recruitment/jd-list': 'job-openings',
  '/recruitment/job-details': 'job-openings',
  '/recruitment/scored-resume-detail': 'resume-scoring',
  '/recruitment/my-resumes': 'resume-database',
  '/recruitment/resume-detail': 'resume-database',
  '/recruitment/resume-view': 'resume-database',
};

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

export function moduleOf(pathname: string | null | undefined) {
  if (!pathname) return undefined;
  const sub = Object.keys(SUB_ROUTES).find((root) => under(pathname, root));
  if (sub) return MODULES.find((m) => m.id === SUB_ROUTES[sub]);
  return MODULES.find((m) => under(pathname, m.href!));
}

/** `url` with the module `pathname` belongs to (unchanged outside a module). */
export function withBillingOrigin(url: string, pathname: string | null | undefined): string {
  const mod = moduleOf(pathname);
  if (!mod) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${ORIGIN_PARAM}=${encodeURIComponent(mod.id)}`;
}

/** `withBillingOrigin` for the current page. */
export function useBillingHref(): (url: string) => string {
  const pathname = usePathname();
  return (url) => withBillingOrigin(url, pathname);
}

/** The module crumb (`?origin=`) for the billing page, or null. */
export function useBillingOriginCrumb(): BreadcrumbCrumb | null {
  const id = useSearchParams().get(ORIGIN_PARAM);
  const mod = id ? MODULES.find((m) => m.id === id) : undefined;
  return mod ? { label: mod.label, href: mod.href } : null;
}
