'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { PRODUCT_NAME } from '@/lib/constants/brand';

/**
 * Browser tab titles for the signed-in app. Its pages are client components, so
 * they can't export `metadata`; this one component (in the dashboard layout)
 * names the tab from the route, and puts the breadcrumb's last crumb in front
 * when it says more — "Priya S – Resume · Talent72" — so tabs of the same page
 * for different candidates or jobs can be told apart.
 */

/** Longest matching prefix wins; `*` stands for one id segment. */
const TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/chat': 'Team Chat',
  '/help': 'Help Center',
  '/help-desk': 'Help Desk',
  '/notifications': 'Notifications',
  '/support-tickets': 'Support Tickets',
  '/unauthorized': 'No Access',
  '/audits/activity': 'Activity Logs',
  '/audits/trail': 'Audit Trail',
  '/audits/verification': 'Log Verification',
  '/masters/education-levels': 'Education Levels',
  '/masters/experience-levels': 'Experience Levels',
  '/masters/industry-types': 'Industry Types',
  '/organization/company-profile': 'Company Profile',
  '/organization/internal-tickets': 'Internal Tickets',
  '/organization/role-management': 'Role Management',
  '/organization/team-management': 'Teams',
  '/organization/usage': 'Usage',
  '/organization/usage-history': 'Usage History',
  '/organization/user-management': 'User Management',
  '/recruitment/ai-interviews': 'AI Interviews',
  '/recruitment/ai-interviews/*': 'AI Interview',
  '/recruitment/ai-interviews/*/results': 'AI Interview Results',
  '/recruitment/ai-interviews/jd-selection': 'Create AI Interview',
  '/recruitment/ai-talent-match': 'AI Talent Match',
  '/recruitment/assessments': 'AI Assessments',
  '/recruitment/assessments/*': 'AI Assessment',
  '/recruitment/assessments/*/results': 'AI Assessment Results',
  '/recruitment/assessments/all': 'All Assessments',
  '/recruitment/assessments/create': 'Create Assessment',
  '/recruitment/hr-question-bank': 'HR Question Bank',
  '/recruitment/jd-creation': 'Create Job',
  '/recruitment/jd-details': 'Job Details',
  '/recruitment/jd-list': 'Job Descriptions',
  '/recruitment/job-details': 'Job Details',
  '/recruitment/job-openings': 'Jobs',
  '/recruitment/job-openings/config': 'Job Configuration',
  '/recruitment/my-resumes': 'My Resumes',
  '/recruitment/resume-database': 'Resume Database',
  '/recruitment/resume-detail': 'Resume',
  '/recruitment/resume-scoring': 'Resume Scoring',
  '/recruitment/resume-view': 'Resume',
  '/recruitment/scored-resume-detail': 'Scored Resume',
  '/reports/performance-reports': 'Performance Reports',
  '/reports/team-usage': 'Team Usage',
  '/settings/api-management': 'API Management',
  '/settings/branding': 'Branding',
  '/settings/general-settings': 'Profile Settings',
  '/settings/integrations': 'Integrations',
  '/settings/legal': 'Legal & Compliance',
  '/settings/permissions': 'Permissions',
  '/settings/security': 'Security Settings',
  '/subscription/add-on-purchases': 'Add-on Purchases',
  '/subscription/billing-history': 'Billing History',
  '/subscription/current-plan': 'Current Plan',
  '/subscription/dispute-history': 'Payment Disputes',
  '/subscription/invoices': 'Invoice',
  '/subscription/payment-methods': 'Payment Methods',
  '/subscription/refund-history': 'Refund History',
  '/subscription/unit-disputes': 'Unit Disputes',
  '/subscription/usage-quotas': 'Usage & Quotas',
};

function sectionTitle(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  for (let n = parts.length; n > 0; n--) {
    const exact = '/' + parts.slice(0, n).join('/');
    const wild = '/' + parts.slice(0, n).map((p, i) => (i === 2 ? '*' : p)).join('/');
    const found = TITLES[exact] ?? TITLES[wild];
    if (found) return found;
  }
  return '';
}

// The current page's last breadcrumb, published by PageBreadcrumb.
let crumb = '';
const listeners = new Set<() => void>();
const setCrumb = (next: string) => {
  if (next === crumb) return;
  crumb = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

/** Called by PageBreadcrumb with its last crumb. */
export function usePageTitleCrumb(label: string) {
  useEffect(() => {
    setCrumb(label);
    return () => { if (crumb === label) setCrumb(''); };
  }, [label]);
}

export default function PageTitle() {
  const pathname = usePathname() || '';
  const label = useSyncExternalStore(subscribe, () => crumb, () => '');
  const section = sectionTitle(pathname);
  const name = label && label !== section ? (section ? `${label} – ${section}` : label) : section;
  const title = name ? `${name} · ${PRODUCT_NAME}` : '';

  useEffect(() => {
    if (!title) return;
    const apply = () => { if (document.title !== title) document.title = title; };
    apply();
    // Next writes the root layout's title again after a navigation; keep ours.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);

  return null;
}
