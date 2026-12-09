/**
 * Terms & Conditions Types
 */

export interface TermsAndConditions {
  id: string;
  version: string;
  title: string;
  content_html: string;
  content_plain: string;
  published_at: string;
  effective_date: string;
  /** What changed from the previous version (written in the Control Plane when publishing) */
  summary_of_changes?: string | null;
  /** The version this one replaced — for "Compare with previous version" */
  previous_version_id?: string | null;
}

export interface TermsAcceptanceStatus {
  tenant_id: string;
  current_terms_id: string | null;
  current_terms_version: string | null;
  has_accepted_current: boolean;
  acceptance_record: Record<string, any> | null;
  grace_period_end: string | null;
  /** This tenant's own grace end (later than grace_period_end for tenants created after publish) */
  tenant_grace_period_end?: string | null;
  days_remaining: number | null;
  /** Control Plane verdict: not accepted and this tenant's grace has ended (same rule the API gate uses) */
  acceptance_overdue?: boolean;
}

export interface TermsAcceptanceRecord {
  id: string;
  tenant_id: string;
  terms_id: string;
  terms_version: string;
  terms_title?: string;
  accepted_at: string;
  accepted_by: string;
  accepted_by_name?: string;
  accepted_by_email: string;
}

export type TermsUrgency = 'info' | 'warning' | 'critical';
