'use client';

import { useState } from 'react';
import type { IconComponent } from '@/lib/types/icon';
import {
  Check, AlertTriangle, Loader2, ArrowRight,
  TrendingUp, TrendingDown, Minus, Plus, DollarSign,
  Gauge, Zap, Clock, Sparkles,
} from 'lucide-react';
import { usePlanChange } from '@/components/providers/PlanChangeProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import type { PlanChangeSummary, PlanChangeRetentionRow } from '@/lib/types/planChanges';
import { getPlanChangeRetentionRows, formatRetentionDays } from '@/lib/types/planChanges';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { ModalA11y } from '@/components/ui/modal-a11y';

const changeTypeLabels: Record<string, { title: string; icon: IconComponent; color: string }> = {
  price_increase: { title: 'Price Change', icon: DollarSign, color: 'text-amber-600' },
  quota_decrease: { title: 'Quota Adjustment', icon: Gauge, color: 'text-orange-600' },
  feature_removal: { title: 'Feature Changes', icon: Zap, color: 'text-red-600' },
  mixed: { title: 'Plan Changes', icon: AlertTriangle, color: 'text-amber-600' },
};

const REJECT_REASON_MIN = 5;
const REJECT_REASON_MAX = 500;

const urgencyColors = {
  info: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', icon: 'text-blue-500' },
  warning: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', icon: 'text-amber-500' },
  critical: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', icon: 'text-red-500' },
};

const QUOTA_LABELS: Record<string, string> = {
  RU: 'Resume Storage',
  RS: 'Resume Scoring',
  AS: 'Assessments',
  AIU: 'AI Interviews',
  max_seats: 'Team Seats',
  max_jobs: 'Job Postings',
  storage_gb: 'Storage (GB)',
  support_level: 'Support Level',
};

const FEATURE_LABELS: Record<string, string> = {
  resume_upload: 'Resume Upload',
  resume_scoring: 'Resume Scoring',
  api_access_: 'API Access',
  assessments: 'Assessments',
  ai_interviews: 'AI Interviews',
  ai_talent_match: 'AI Talent Match',
  'sso_(single_sign-on)': 'SSO (Single Sign-On)',
  priority_support: 'Priority Support',
  teams: 'Teams',
};

function PriceChangeCard({ priceChange }: { priceChange: NonNullable<PlanChangeSummary['price_change']> }) {
  const oldPrice = priceChange.old ?? 0;
  const newPrice = priceChange.new ?? 0;
  const increase = priceChange.direction === 'increase' || newPrice > oldPrice;
  const diff = Math.abs(newPrice - oldPrice);
  return (
    <div className="tf-panel p-4">
      <h4 className="tf-row-title mb-3 flex items-center gap-2">
        <DollarSign className="w-4 h-4" />
        Price Change
      </h4>
      <div className="flex items-center gap-4">
        <div className="text-center">
          <p className="tf-meta">Current</p>
          <p className="tf-section-title">
            ₹{oldPrice.toLocaleString()}
          </p>
        </div>
        <ArrowRight className={`w-5 h-5 ${increase ? 'text-red-500' : 'text-green-500'}`} />
        <div className="text-center">
          <p className="tf-meta">New</p>
          <p className={`text-lg font-bold ${increase ? 'text-red-600' : 'text-green-600'}`}>
            ₹{newPrice.toLocaleString()}
          </p>
        </div>
        {diff > 0 && (
          <div className="ml-auto">
            {increase ? (
              <span className="tf-badge bg-red-50 text-red-700">
                <TrendingUp className="w-3 h-3" />
                +₹{diff.toLocaleString()}
              </span>
            ) : (
              <span className="tf-badge bg-green-50 text-green-700">
                <TrendingDown className="w-3 h-3" />
                -₹{diff.toLocaleString()}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function QuotaChangesTable({ changes, retentionRows = [] }: { changes: NonNullable<PlanChangeSummary['quota_changes']>; retentionRows?: PlanChangeRetentionRow[] }) {
  return (
    <div className="tf-panel p-4">
      <h4 className="tf-row-title mb-3 flex items-center gap-2">
        <Gauge className="w-4 h-4" />
        {changes.length > 0 ? 'Quota Changes' : 'Recording Availability'}
      </h4>
      <div className={`overflow-hidden rounded-lg border border-gray-100 tf-table-shell tf-table-shell--compact ${DESKTOP_TABLE_ONLY}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-white">
              <th className="tf-th-cell text-left tf-th">Quota</th>
              <th className="tf-th-cell text-center tf-th">Current</th>
              <th className="tf-th-cell text-center tf-th">New</th>
              <th className="tf-th-cell text-center tf-th">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {changes.map((change, i) => {
              const decrease = change.direction === 'decrease';
              return (
                <tr key={i}>
                  <td className="tf-td text-gray-900">
                    {QUOTA_LABELS[change.key] || change.key}
                  </td>
                  <td className="tf-td text-center text-gray-600">{change.old}</td>
                  <td className={`px-3 py-2 text-center font-medium ${decrease ? 'text-red-600' : 'text-green-600'}`}>
                    {change.new}
                  </td>
                  <td className="tf-td text-center">
                    {decrease ? (
                      <span className="inline-flex items-center gap-0.5 text-red-600 text-xs font-medium">
                        <Minus className="w-3 h-3" />
                        {change.old - change.new}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-green-600 text-xs font-medium">
                        <Plus className="w-3 h-3" />
                        {change.new - change.old}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {/* New plan's recording availability (0 days = module off, hidden) */}
            {retentionRows.map((r) => {
              const delta = r.new - r.old;
              const decrease = delta < 0;
              return (
                <tr key={r.label}>
                  <td className="tf-td text-gray-900">{r.label}</td>
                  <td className="tf-td text-center text-gray-600">{r.old > 0 ? formatRetentionDays(r.old) : '—'}</td>
                  <td className={`px-3 py-2 text-center font-medium ${decrease ? 'text-red-600' : 'text-green-600'}`}>
                    {formatRetentionDays(r.new)}
                  </td>
                  <td className="tf-td text-center">
                    {r.old === 0 || r.new === 0 || delta === 0 ? (
                      <span className="text-gray-400 text-xs">—</span>
                    ) : decrease ? (
                      <span className="inline-flex items-center gap-0.5 text-red-600 text-xs font-medium">
                        <Minus className="w-3 h-3" />
                        {formatRetentionDays(-delta)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-green-600 text-xs font-medium">
                        <Plus className="w-3 h-3" />
                        {formatRetentionDays(delta)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <MobileRecordList>
        {changes.map((change, i) => {
          const decrease = change.direction === 'decrease';
          return (
            <MobileRecordCard
              key={i}
              title={QUOTA_LABELS[change.key] || change.key}
              fields={[
                { label: 'Current', value: change.old },
                { label: 'New', value: <span className={`font-medium ${decrease ? 'text-red-600' : 'text-green-600'}`}>{change.new}</span> },
                {
                  label: 'Change',
                  value: decrease ? (
                    <span className="inline-flex items-center gap-0.5 text-red-600 text-xs font-medium">
                      <Minus className="w-3 h-3" />
                      {change.old - change.new}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-green-600 text-xs font-medium">
                      <Plus className="w-3 h-3" />
                      {change.new - change.old}
                    </span>
                  ),
                },
              ]}
            />
          );
        })}
        {retentionRows.map((r) => {
          const delta = r.new - r.old;
          const decrease = delta < 0;
          return (
            <MobileRecordCard
              key={r.label}
              title={r.label}
              fields={[
                { label: 'Current', value: r.old > 0 ? formatRetentionDays(r.old) : '—' },
                { label: 'New', value: <span className={`font-medium ${decrease ? 'text-red-600' : 'text-green-600'}`}>{formatRetentionDays(r.new)}</span> },
                {
                  label: 'Change',
                  value: r.old === 0 || r.new === 0 || delta === 0 ? (
                    <span className="text-gray-400 text-xs">—</span>
                  ) : decrease ? (
                    <span className="inline-flex items-center gap-0.5 text-red-600 text-xs font-medium">
                      <Minus className="w-3 h-3" />
                      {formatRetentionDays(-delta)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-green-600 text-xs font-medium">
                      <Plus className="w-3 h-3" />
                      {formatRetentionDays(delta)}
                    </span>
                  ),
                },
              ]}
            />
          );
        })}
      </MobileRecordList>
    </div>
  );
}

function FeatureBadges({ features, type }: { features: string[]; type: 'removed' | 'added' }) {
  const isRemoved = type === 'removed';
  return (
    <div className="tf-panel p-4">
      <h4 className="tf-row-title mb-3 flex items-center gap-2">
        <Zap className="w-4 h-4" />
        Features {isRemoved ? 'Removed' : 'Added'}
      </h4>
      <div className="flex flex-wrap gap-2">
        {features.map((feature) => (
          <span
            key={feature}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
              isRemoved
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-green-50 text-green-700 border border-green-200'
            }`}
          >
            {isRemoved ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {FEATURE_LABELS[feature] || feature.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function PlanChangeReviewModal() {
  const {
    showReviewModal,
    closeReviewModal,
    currentChange,
    urgency,
    daysRemaining,
    acceptChange,
    rejectChange,
    isInAcceptancePeriod,
  } = usePlanChange();
  // Accept/Reject is a tenant-wide billing decision: owner or a role with
  // Upgrade Plan — the same rule the API enforces. Everyone else can read only.
  const { isTenantAdmin, hasPermission } = useAuth();
  const canDecide = isTenantAdmin || hasPermission('canUpgradePlan');

  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [showRejectReason, setShowRejectReason] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (!showReviewModal || !currentChange) return null;

  const changeType = changeTypeLabels[currentChange.change_type] || changeTypeLabels.mixed;
  const ChangeIcon = changeType.icon;
  const urgencyColor = urgencyColors[urgency];
  const summary = currentChange.change_summary;
  const retentionRows = getPlanChangeRetentionRows(currentChange);
  // Upgrade only (nothing worse for the tenant): informational, no reject.
  const isUpgrade = summary.is_material === false;
  const effectiveDate = currentChange.deadline ? formatISTDate(currentChange.deadline) : 'your next billing date';

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await acceptChange();
    } finally {
      setAccepting(false);
    }
  };

  const trimmedReason = rejectReason.trim();
  const reasonValid = trimmedReason.length >= REJECT_REASON_MIN;

  const handleReject = async () => {
    if (!reasonValid) return;
    setRejecting(true);
    try {
      const ok = await rejectChange(trimmedReason);
      if (ok) {
        setShowRejectReason(false);
        setRejectReason('');
      }
    } finally {
      setRejecting(false);
    }
  };

  const cancelReject = () => {
    setShowRejectReason(false);
    setRejectReason('');
  };

  const hasChanges = summary.price_change ||
    (summary.quota_changes && summary.quota_changes.length > 0) ||
    (summary.features_removed && summary.features_removed.length > 0) ||
    (summary.features_added && summary.features_added.length > 0) ||
    retentionRows.length > 0;

  return (
    <ModalA11y><div className="fixed inset-0 z-[88] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white rounded-xl shadow-2xl border border-gray-200 w-full max-w-[95vw] sm:max-w-2xl max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        {/* Header */}
        {isUpgrade ? (
          <div className="border-b border-gray-200 bg-white px-6 py-5 flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-brand-blue shadow shadow-brand-blue/25 flex items-center justify-center shrink-0" aria-hidden>
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-2xs font-semibold uppercase tracking-wider text-brand-blue dark:text-brand-cyan">Plan upgrade</p>
              <h2 className="text-lg font-bold text-gray-900">Your plan is getting better</h2>
              <p className="text-sm text-gray-500">Good news! Your plan is being upgraded at <span className="font-semibold text-brand-blue dark:text-brand-cyan">no extra cost</span></p>
            </div>
          </div>
        ) : (
          <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-5 flex items-center shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center shrink-0">
                <ChangeIcon className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">{changeType.title}</h2>
                <p className="text-amber-100 text-sm">Review the upcoming changes to your plan</p>
              </div>
            </div>
          </div>
        )}

        {/* Urgency bar */}
        {isUpgrade ? (
          <div className="bg-white px-6 pt-4 flex items-center gap-2 shrink-0">
            <Clock className="w-4 h-4 text-brand-cyan flex-shrink-0" aria-hidden />
            <p className="text-sm text-gray-600">
              These changes apply from your next billing cycle:{' '}
              <span className="inline-block rounded-full bg-brand-orange/15 px-2 py-0.5 font-semibold text-brand-orange-deep dark:text-brand-orange">{effectiveDate}</span>
            </p>
          </div>
        ) : daysRemaining !== null && (
          <div className={`${urgencyColor.bg} border-b ${urgencyColor.border} px-6 py-3 flex items-center gap-2 shrink-0`}>
            <Clock className={`w-4 h-4 ${urgencyColor.icon} flex-shrink-0`} />
            <p className={`text-sm ${urgencyColor.text}`}>
              <span className="font-semibold">{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</span> remaining to review.
              {' '}The changes apply on {formatISTDate(currentChange.deadline)} unless you reject them.
            </p>
          </div>
        )}

        {/* Notification message */}
        {currentChange.notification_message && (
          <div className="bg-gray-50 border-b border-gray-200 px-6 py-3 shrink-0">
            <p className="tf-body">{currentChange.notification_message}</p>
          </div>
        )}

        {/* Changes summary - scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {!hasChanges && (
            <p className="tf-body-muted text-center py-8">No detailed change information available.</p>
          )}

          {summary.price_change && (
            <PriceChangeCard priceChange={summary.price_change} />
          )}

          {((summary.quota_changes && summary.quota_changes.length > 0) || retentionRows.length > 0) && (
            <QuotaChangesTable changes={summary.quota_changes ?? []} retentionRows={retentionRows} />
          )}

          {summary.features_removed && summary.features_removed.length > 0 && (
            <FeatureBadges features={summary.features_removed} type="removed" />
          )}

          {summary.features_added && summary.features_added.length > 0 && (
            <FeatureBadges features={summary.features_added} type="added" />
          )}

          {/* Impact explanation */}
          {isUpgrade ? (
            <div className="bg-brand-blue/5 border border-brand-blue/15 dark:bg-brand-cyan/10 dark:border-brand-cyan/25 rounded-lg p-4 space-y-2">
              <h4 className="tf-row-title">What happens next?</h4>
              <p className="flex items-start gap-2 tf-meta">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-cyan/15" aria-hidden>
                  <Check className="w-3 h-3 text-brand-cyan" />
                </span>
                <span>Nothing to do. Your current plan continues as it is, and the upgrade applies automatically from <strong>{effectiveDate}</strong>.</span>
              </p>
            </div>
          ) : (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-2">
              <h4 className="tf-row-title">What happens next?</h4>
              <div className="space-y-1.5 tf-meta">
                <p className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-green-500 mt-0.5 flex-shrink-0" />
                  <span><strong>Accept:</strong> Your subscription continues with the updated plan terms from the next billing cycle ({effectiveDate}).</span>
                </p>
                <p className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 mt-0.5 flex-shrink-0" />
                  <span><strong>Reject:</strong> Your current plan continues until {effectiveDate}, then your subscription is cancelled. No further charges will apply.</span>
                </p>
                <p className="flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 text-gray-500 mt-0.5 flex-shrink-0" />
                  <span><strong>No response:</strong> The changes apply automatically from {effectiveDate} and your subscription continues.</span>
                </p>
              </div>
            </div>
          )}

          {showRejectReason && (
            <div className="border border-red-200 bg-red-50/60 rounded-lg p-4 space-y-2">
              <label htmlFor="plan-change-reject-reason" className="tf-row-title text-red-700 block">
                Why are you rejecting these changes? <span className="text-red-600">*</span>
              </label>
              <p className="tf-meta text-red-700">
                Your subscription will be cancelled at the end of the current billing cycle.
              </p>
              <textarea
                id="plan-change-reject-reason"
                autoFocus
                rows={3}
                maxLength={REJECT_REASON_MAX}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                disabled={rejecting}
                placeholder="Enter the reason for rejecting the plan changes"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-300 focus:border-red-400 disabled:opacity-60 resize-none"
              />
              <div className="flex items-center justify-between tf-meta">
                <span className={trimmedReason.length > 0 && !reasonValid ? 'text-red-600' : 'text-gray-500'}>
                  {trimmedReason.length > 0 && !reasonValid
                    ? `Please enter at least ${REJECT_REASON_MIN} characters`
                    : 'A reason is required to reject.'}
                </span>
                <span className="text-gray-400">{rejectReason.length}/{REJECT_REASON_MAX}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!canDecide ? (
        <div className="border-t border-gray-200 px-6 py-4 flex items-center justify-between gap-3 max-sm:flex-col max-sm:items-stretch shrink-0">
          <p className="tf-body-secondary">
            Only the account owner or a Billing Manager can {isUpgrade ? 'acknowledge' : 'accept or reject'} these plan changes.
          </p>
          <button
            onClick={closeReviewModal}
            className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors motion-reduce:transition-none border border-gray-300 shrink-0"
          >
            Close
          </button>
        </div>
        ) : isUpgrade ? (
        <div className="border-t border-gray-200 bg-slate-50/60 dark:bg-slate-950 px-6 py-4 flex items-center justify-end gap-2 max-sm:flex-col-reverse max-sm:items-stretch shrink-0">
          {isInAcceptancePeriod && (
            <button
              onClick={closeReviewModal}
              disabled={accepting}
              className="px-4 py-2 text-sm bg-white text-gray-700 rounded-lg font-medium border border-gray-300 hover:bg-gray-50 transition-colors motion-reduce:transition-none disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleAccept}
            disabled={accepting}
            className="px-4 py-2 text-sm bg-brand-blue text-white rounded-lg font-medium hover:bg-brand-blue/90 transition-colors motion-reduce:transition-none disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
          >
            {accepting ? (<><Loader2 className="w-4 h-4 animate-spin" />Saving...</>) : (<><Check className="w-4 h-4" />OK, got it</>)}
          </button>
        </div>
        ) : (
        <div className="border-t border-gray-200 px-6 py-4 flex items-center gap-3 shrink-0">
          <button
            onClick={handleAccept}
            disabled={accepting || rejecting || showRejectReason}
            className="flex-1 px-5 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg font-medium hover:from-green-700 hover:to-emerald-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {accepting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Accepting...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Accept Changes
              </>
            )}
          </button>

          {showRejectReason ? (
            <>
              <button
                onClick={handleReject}
                disabled={!reasonValid || rejecting || accepting}
                className="px-5 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 dark:hover:bg-red-500/15 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {rejecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Rejecting...
                  </>
                ) : (
                  'Confirm Reject'
                )}
              </button>
              <button
                onClick={cancelReject}
                disabled={rejecting}
                className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors border border-gray-300 disabled:opacity-50"
              >
                Back
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowRejectReason(true)}
              disabled={accepting || rejecting}
              className="px-5 py-2.5 bg-red-50 text-red-700 rounded-lg font-medium hover:bg-red-100 transition-colors border border-red-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              Reject Changes
            </button>
          )}

          {isInAcceptancePeriod && !showRejectReason && (
            <button
              onClick={closeReviewModal}
              className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors border border-gray-300"
            >
              Later
            </button>
          )}
        </div>
        )}
      </div>
    </div></ModalA11y>
  );
}
