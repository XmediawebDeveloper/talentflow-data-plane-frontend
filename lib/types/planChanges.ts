export interface PlanChangeDetail {
  field: string;
  label: string;
  old_value: string | number;
  new_value: string | number;
  impact: 'increase' | 'decrease' | 'removed' | 'added';
}

export interface PlanChangeSummary {
  price_change?: { old: number | null; new: number | null; direction?: string };
  quota_changes?: Array<{ key: string; old: number; new: number; direction: string }>;
  features_removed?: string[];
  features_added?: string[];
  /** false = only better for the tenant (upgrade): "OK, got it", no reject. */
  is_material?: boolean;
}

// Subset of the CP Plan.to_dict() snapshot stored on the notification; only the
// recording availability days are read (0 / missing = module off, row hidden).
export interface PlanChangePlanSnapshot {
  ai_interview_retention_days?: number;
  assessment_retention_days?: number;
  [key: string]: unknown;
}

export interface PlanChangeRetentionRow {
  label: string;
  old: number;
  new: number;
}

/** Recording availability rows that actually changed (increase or decrease, incl. turned off = 0). */
export function getPlanChangeRetentionRows(change: Pick<PlanChangeNotification, 'old_plan_snapshot' | 'new_plan_snapshot'>): PlanChangeRetentionRow[] {
  const oldSnap = change.old_plan_snapshot ?? {};
  const newSnap = change.new_plan_snapshot ?? {};
  const days = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0);
  return [
    { label: 'AI Interview Recording Availability', old: days(oldSnap.ai_interview_retention_days), new: days(newSnap.ai_interview_retention_days) },
    { label: 'Assessment Recording Availability', old: days(oldSnap.assessment_retention_days), new: days(newSnap.assessment_retention_days) },
  ].filter(r => r.new !== r.old);
}

export const formatRetentionDays = (d: number) => (d <= 0 ? 'Not available' : `${d} ${d === 1 ? 'day' : 'days'}`);

export interface PlanChangeNotification {
  id: string;
  tenant_id: string;
  change_type: 'price_increase' | 'quota_decrease' | 'feature_removal' | 'mixed';
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  change_summary: PlanChangeSummary;
  old_plan_snapshot?: PlanChangePlanSnapshot;
  new_plan_snapshot?: PlanChangePlanSnapshot;
  deadline: string;
  days_remaining: number;
  created_at: string;
  notification_message?: string;
}

export interface PlanChangeAcceptResponse {
  status: 'accepted';
  new_price: number;
  new_billing_cycle_start: string | null;
  new_billing_cycle_end: string | null;
  /** 'next_billing_cycle' when accepted mid-cycle (applied at renewal). */
  applies?: 'next_billing_cycle';
  effective_from?: string | null;
}

export interface PlanChangeRejectResponse {
  status: 'rejected';
  subscription_end_date: string;
}

export type PlanChangeUrgency = 'info' | 'warning' | 'critical';
