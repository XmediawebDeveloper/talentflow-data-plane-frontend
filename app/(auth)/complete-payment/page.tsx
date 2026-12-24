'use client';

// MIRROR PAGE: This file and components/auth/SignUp.tsx share the same
// plan display logic (quota rendering, feature list, formatQuotaValue, etc.).
// Any changes made here must also be applied to SignUp.tsx and vice versa.

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CreditCard, AlertCircle, Loader2, CheckCircle, ShieldCheck, ArrowLeft, ArrowRight, Check, Lock,
  Package, Star, BarChart3, FileText, Database, Bot, Briefcase, Users, UserRound, Smartphone, Landmark, Wallet, Clock
} from 'lucide-react';
import type { IconComponent } from '@/lib/types/icon';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import Cookies from 'js-cookie';
import { decodeParam, decodePlanId } from '@/lib/utils/planEncoder';
import { useRazorpay } from '@/lib/hooks/useRazorpay';
import { useTheme } from 'next-themes';
import { Skeleton } from '@/components/ui/skeleton';
// Auto-login support after paid signup payment — see post-payment redirect.
import { setTokens, clearTokens, getAccessToken } from '@/lib/services/api';
import { getLoginUrl } from '@/lib/services/authService';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001/api/v1';

// Icon beside each plan quota (keys as in PlanDetails.quotas).
const QUOTA_ICONS: Record<string, IconComponent> = {
  AS: BarChart3,
  RS: FileText,
  RU: Database,
  AIU: Bot,
  max_jobs: Briefcase,
  max_seats: Users,
};

// Shown for information only: the method is chosen in Razorpay's checkout.
const PAYMENT_METHODS: { label: string; Icon: IconComponent }[] = [
  { label: 'Card', Icon: CreditCard },
  { label: 'UPI', Icon: Smartphone },
  { label: 'Netbanking', Icon: Landmark },
  { label: 'Wallets', Icon: Wallet },
];

interface PlanDetails {
  id: number;
  plan_name: string;
  plan_tier: string;
  description: string;
  base_price: number;
  monthly_price: number;
  currency: string;
  billing_period: string;
  included_seats: number;
  discount_percentage?: number;
  features?: { feature_name: string; is_enabled: boolean }[];
  quotas?: {
    max_seats?: number;
    max_jobs?: number;
    RS?: number;
    RU?: number;
    AS?: number;
    AIU?: number;
    api_rate_limit?: number;
  };
  // Plan recording availability in days (0 / missing = module off, row hidden)
  ai_interview_retention_days?: number;
  assessment_retention_days?: number;
}

function CompletePaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  // Support both encoded (t, p) and legacy (tenant_id, plan_id) params
  const rawT = searchParams.get('t');
  const rawP = searchParams.get('p');
  const legacyTenantId = searchParams.get('tenant_id');
  const legacyPlanId = searchParams.get('plan_id');

  const tenantId = rawT ? decodeParam(rawT) : legacyTenantId;
  const planId = rawP ? decodePlanId(rawP) : legacyPlanId;
  const billingIntervalParam = searchParams.get('billing');

  // Get user info for audit logging (from localStorage if user was previously logged in)
  const getUserInfo = (): { user_id?: string; user_email?: string } => {
    try {
      const stored = localStorage.getItem('talentflow_user');
      if (stored) {
        const user = JSON.parse(stored);
        return { user_id: user.id, user_email: user.email };
      }
    } catch {
    }
    return {};
  };

  const [billingInterval, setBillingInterval] = useState<'MONTHLY' | 'ANNUAL'>(
    billingIntervalParam === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY'
  );
  const [planDetails, setPlanDetails] = useState<PlanDetails | null>(null);
  // Set only when the plan came from the CP pending-payment record (private/CUSTOM
  // plan of an admin-created tenant): amounts are the CP invoice, not base_price + GST.
  const [invoiceAmounts, setInvoiceAmounts] = useState<{ subtotal: number; gst: number; total: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentStep, setPaymentStep] = useState<string>('');
  const { openCheckout, isProcessing: razorpayProcessing } = useRazorpay();

  useEffect(() => {
    const fetchPlanDetails = async () => {
      if (!planId) {
        setError('No plan specified');
        setIsLoading(false);
        return;
      }

      let found = false;
      try {
        const response = await fetch(`${API_URL}/subscription/public/plans`);
        if (response.ok) {
          const result = await response.json();
          const plansArray = result.data?.plans || result.plans || [];

          const parsedPlanId = parseInt(planId);
          for (const groupedPlan of plansArray) {
            const monthly = groupedPlan.billing_options?.monthly;
            const annual = groupedPlan.billing_options?.annual;

            if (monthly?.id === parsedPlanId || annual?.id === parsedPlanId) {
              // Detect billing interval from which variant matches the plan_id
              const isAnnualPlan = annual?.id === parsedPlanId;
              const detectedInterval = isAnnualPlan ? 'ANNUAL' : 'MONTHLY';

              if (detectedInterval !== billingInterval) {
                setBillingInterval(detectedInterval);
              }

              // Use the variant that matches the plan_id directly
              const planVariant = isAnnualPlan ? annual : monthly;
              if (planVariant) {
                setPlanDetails({
                  id: planVariant.id,
                  plan_name: groupedPlan.plan_name,
                  plan_tier: groupedPlan.plan_tier,
                  description: groupedPlan.description,
                  base_price: planVariant.base_price,
                  monthly_price: planVariant.monthly_price,
                  currency: planVariant.currency,
                  billing_period: planVariant.billing_period,
                  included_seats: planVariant.included_seats,
                  discount_percentage: (groupedPlan as any).discount_percentage ?? planVariant.discount_percentage,
                  features: planVariant.features,
                  quotas: planVariant.quotas,
                  ai_interview_retention_days: planVariant.ai_interview_retention_days ?? 0,
                  assessment_retention_days: planVariant.assessment_retention_days ?? 0,
                });
                found = true;
              }
              break;
            }
          }
        }

        // Fallback: plan is not public (e.g. private/CUSTOM plan picked by a CP admin
        // when creating the tenant). Load it from the tenant's pending-payment record.
        if (!found && tenantId) {
          const pendingRes = await fetch(`${API_URL}/signup/pending-payment/${encodeURIComponent(tenantId)}`);
          if (pendingRes.status === 409) {
            toast.info('Payment already completed', { description: 'Please log in to continue.' });
            router.push('/login');
            return;
          }
          if (pendingRes.ok) {
            const pending = await pendingRes.json();
            const plan = pending?.plan;
            if (plan && pending.plan_id === parseInt(planId)) {
              if (pending.billing_interval === 'ANNUAL' || pending.billing_interval === 'MONTHLY') {
                setBillingInterval(pending.billing_interval);
              }
              setPlanDetails({
                id: plan.id,
                plan_name: plan.plan_name,
                plan_tier: plan.plan_tier,
                description: plan.description,
                base_price: plan.base_price,
                monthly_price: plan.monthly_price,
                currency: pending.currency || plan.currency,
                billing_period: plan.billing_period,
                included_seats: plan.included_seats,
                discount_percentage: plan.discount_percentage ?? undefined,
                features: plan.features,
                quotas: plan.quotas,
                ai_interview_retention_days: plan.ai_interview_retention_days ?? 0,
                assessment_retention_days: plan.assessment_retention_days ?? 0,
              });
              if (pending.total_amount != null && pending.amount_due != null) {
                setInvoiceAmounts({
                  subtotal: Number(pending.amount_due),
                  gst: Number(pending.tax_amount ?? 0),
                  total: Number(pending.total_amount),
                });
              }
            }
          }
        }
      } catch (err) {
        console.error('Error fetching plan details:', err);
        setError('Failed to load plan details');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPlanDetails();
  }, [planId]);

  const handlePaymentSubmit = async () => {
    if (!tenantId || !planDetails) {
      setError('Missing tenant or plan information');
      return;
    }

    setPaymentProcessing(true);
    setError('');

    try {
      setPaymentStep('Creating order...');
      const orderResponse = await fetch(`${API_URL}/signup/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          plan_id: planDetails.id,
          billing_interval: billingInterval,
        }),
      });

      const orderData = await orderResponse.json();
      if (!orderResponse.ok) {
        throw new Error(orderData.detail || 'Failed to create payment order');
      }

      setPaymentStep('Opening payment gateway...');
      const userInfo = getUserInfo();
      let razorpayResult: RazorpayResponse;
      try {
        razorpayResult = await openCheckout({
          orderId: orderData.order_id,
          amount: orderData.amount,
          currency: orderData.currency,
          breakdown: orderData.breakdown,
          planName: orderData.plan_name || planDetails.plan_name,
          userName: userInfo.user_email?.split('@')[0],
          userEmail: userInfo.user_email,
        });
      } catch (rzpErr: any) {
        if (rzpErr.message?.includes('cancelled')) {
          toast.info('Payment cancelled', { description: 'You can try again anytime.' });
        } else {
          showErrorToast(rzpErr, "Couldn't complete the payment");
        }
        setPaymentProcessing(false);
        setPaymentStep('');
        return;
      }

      setPaymentStep('Verifying payment...');
      const response = await fetch(`${API_URL}/signup/process-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          plan_id: planDetails.id,
          billing_interval: billingInterval,
          payment_method: 'razorpay',
          razorpay_payment_id: razorpayResult.razorpay_payment_id,
          razorpay_order_id: razorpayResult.razorpay_order_id,
          razorpay_signature: razorpayResult.razorpay_signature,
          ...userInfo,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Payment verification failed');
      }

      toast.success('Payment successful!', { description: 'Your plan is now active.' });

      try {
        const mod = await import('@/lib/services/auditVerificationService');
        mod.auditVerificationService.storePendingVerification({
          action: 'subscription_upgrade',
          entity_type: 'subscription',
          entity_id: String(planDetails.id),
          user_id: userInfo.user_id,
          user_email: userInfo.user_email,
          timestamp: new Date().toISOString(),
        });
      } catch (e) { console.warn('[AuditVerification] Failed to queue:', e); }

      // Auto-login if backend issued tokens for the new tenant admin.
      // This page typically already runs on the tenant subdomain, so we can
      // persist tokens directly and redirect to /dashboard on the same origin.
      // If tokens are missing, fall back to /login.
      const hasTokens = Boolean(data?.access_token && data?.refresh_token);
      setTimeout(() => {
        if (hasTokens) {
          // setTokens replaces any older session (clearing first would race
          // its cookie delete against the new cookie).
          setTokens(data.access_token, data.refresh_token).finally(() => {
            // Hard redirect so providers re-init with the new tokens.
            window.location.href = '/dashboard';
          });
        } else {
          router.push('/login');
        }
      }, 2000);

    } catch (err: any) {
      console.error('Payment error:', err);
      const rawMessage = err.message || '';
      // Strip technical/internal error details — only show user-friendly messages
      const isTechnical = /sqlalchemy|asyncpg|psycopg|traceback|exception|relation|column|syntax|sql:|programming|integrity|undefined|stacktrace/i.test(rawMessage);
      const message = isTechnical || !rawMessage
        ? 'Payment processing failed. Please try again or contact support if the issue persists.'
        : rawMessage;
      setError(message);
      showErrorToast(message, "Couldn't complete the payment");
    } finally {
      setPaymentProcessing(false);
      setPaymentStep('');
    }
  };

  const GST_RATE = 0.18;

  // Format currency with up to 2 decimal places (trims trailing zeros)
  const formatCurrency = (amount: number, currency: string): string => {
    const currencySymbols: Record<string, string> = {
      'USD': '$',
      'INR': '\u20B9',
      'EUR': '\u20AC',
      'GBP': '\u00A3',
    };
    const symbol = currencySymbols[currency] || currency + ' ';
    const formatted = amount % 1 === 0
      ? amount.toLocaleString()
      : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${symbol}${formatted}`;
  };

  const getQuotaLabel = (key: string): string => {
    const labels: Record<string, string> = {
      max_seats: 'Max Users',
      max_jobs: 'Max Jobs',
      RS: 'Resume Scores',
      RU: 'Resume Storage',
      AS: 'Assessments',
      AIU: 'AI Interviews',
      api_rate_limit: 'API Rate Limit',
    };
    return labels[key] || key;
  };

  const formatQuotaValue = (key: string, value: number | string | undefined): string => {
    if (value === undefined || value === null) return 'Unlimited';
    if (value === -1) return 'Unlimited';
    if (typeof value === 'string' && value.toLowerCase() === 'unlimited') return 'Unlimited';
    return Number(value).toLocaleString();
  };

  const containerStyle: React.CSSProperties = {
    minHeight: '100vh',
    background: isDark
      ? 'linear-gradient(135deg, var(--raw-111827) 0%, var(--raw-1f2937) 50%, var(--raw-1e1b4b) 100%)'
      : 'linear-gradient(135deg, var(--raw-f8fafc) 0%, var(--raw-eef2ff) 50%, var(--raw-e0e7ff) 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    position: 'relative',
    overflow: 'hidden',
  };

  const formCardStyle: React.CSSProperties = {
    backgroundColor: isDark ? 'var(--raw-1f2937)' : 'var(--raw-ffffff)',
    borderRadius: '24px',
    boxShadow: '0 25px 50px -12px var(--raw-rgba-0-0-0-0p15)',
    padding: '40px',
    border: `1px solid ${isDark ? 'var(--raw-374151)' : 'var(--raw-f3f4f6)'}`,
  };

  const submitButtonStyle: React.CSSProperties = {
    width: '100%',
    padding: '14px 24px',
    background: 'linear-gradient(to right, var(--raw-2563eb), var(--raw-4338ca))',
    color: 'var(--raw-ffffff)',
    fontSize: '16px',
    fontWeight: 500,
    borderRadius: '12px',
    border: 'none',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    boxShadow: '0 10px 40px var(--raw-rgba-37-99-235-0p3)',
    transition: 'all 0.2s',
  };

  if (isLoading) {
    return (
      <div style={containerStyle}>
        <PlanDetailsSkeleton />
      </div>
    );
  }

  if (!tenantId || !planDetails) {
    return (
      <div style={containerStyle}>
        <div style={formCardStyle}>
          <div style={{ textAlign: 'center' }}>
            <AlertCircle style={{ width: 48, height: 48, color: 'var(--raw-dc2626)', margin: '0 auto 16px' }} />
            <h2 style={{ fontSize: 24, fontWeight: 700, color: isDark ? 'var(--raw-f9fafb)' : 'var(--raw-111827)', marginBottom: 8 }}>
              {error || 'Invalid Payment Link'}
            </h2>
            <p style={{ color: isDark ? 'var(--raw-9ca3af)' : 'var(--raw-6b7280)', marginBottom: 24 }}>
              This payment link is invalid or has expired. Please try signing up again.
            </p>
            <button
              onClick={() => router.push('/signup')}
              style={{
                ...submitButtonStyle,
                background: 'var(--raw-6b7280)',
              }}
            >
              <ArrowLeft style={{ width: 20, height: 20 }} />
              Back to Sign Up
            </button>
          </div>
        </div>
      </div>
    );
  }

  const subtotalAmount = invoiceAmounts ? invoiceAmounts.subtotal : planDetails.base_price;
  const gstAmount = invoiceAmounts ? invoiceAmounts.gst : Math.round(planDetails.base_price * GST_RATE * 100) / 100;
  const totalAmount = invoiceAmounts ? invoiceAmounts.total : Math.round((planDetails.base_price + gstAmount) * 100) / 100;
  const busy = paymentProcessing || razorpayProcessing;
  const quotaEntries = Object.entries(planDetails.quotas ?? {})
    .filter(([key, value]) => !['storage_gb', 'support_level', 'api_rate_limit'].includes(key) && value !== 0 && value !== null && value !== undefined);
  // Plan recording availability, same rule as the Upgrade Plan modal (0 days = module off, hidden)
  const retentionRows = [
    { label: 'AI Interview Recording Availability', days: planDetails.ai_interview_retention_days ?? 0 },
    { label: 'Assessment Recording Availability', days: planDetails.assessment_retention_days ?? 0 },
  ].filter(r => r.days > 0);
  const enabledFeatures = (planDetails.features ?? []).filter(f => f.is_enabled);
  const sectionTitle = 'flex items-center gap-2 text-[0.9375rem] font-semibold text-gray-900 dark:text-gray-100 mb-2.5';
  const panel = 'rounded-2xl border border-gray-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50';

  return (
    <div style={containerStyle}>
      <div style={{ position: 'absolute', top: 80, left: 40, width: 288, height: 288, backgroundColor: 'var(--raw-93c5fd)', borderRadius: '50%', filter: 'blur(60px)', opacity: 0.3 }}></div>
      <div style={{ position: 'absolute', top: 160, right: 40, width: 288, height: 288, backgroundColor: 'var(--raw-c4b5fd)', borderRadius: '50%', filter: 'blur(60px)', opacity: 0.3 }}></div>

      <div className="relative mx-auto w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl shadow-blue-900/10 p-4 sm:p-8">
        <div className="flex items-center gap-3 sm:gap-5 mb-5 sm:mb-6">
          <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-lg shadow-blue-600/30">
            <CreditCard className="w-6 h-6 sm:w-7 sm:h-7 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-50">Complete Your Purchase</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Your account is ready. Complete payment to activate your plan.</p>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-4 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" aria-hidden="true" />
            <span className="text-sm text-red-800 dark:text-red-300">{error}</span>
          </div>
        )}

        <div className="mb-6 rounded-2xl border border-gray-200 dark:border-slate-700 p-2.5 sm:p-3 grid gap-3 sm:gap-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100/70 dark:from-slate-800 dark:to-indigo-950/60 p-4 sm:min-h-[12rem]">
            <span className="inline-block rounded-full bg-blue-100 dark:bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
              {planDetails.plan_tier}
            </span>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-50 break-words">{planDetails.plan_name}</p>
            {planDetails.description && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{planDetails.description}</p>}
            <div aria-hidden="true" className="max-sm:hidden absolute -bottom-6 -right-6 h-24 w-36 rounded-full bg-white/50 dark:bg-white/5" />
            <div aria-hidden="true" className="max-sm:hidden absolute bottom-4 left-1/2 -translate-x-1/2 w-32 rounded-lg bg-white dark:bg-slate-700 shadow-md shadow-blue-900/10 p-2.5 flex items-center gap-2">
              <div className="h-7 w-7 shrink-0 rounded-full bg-blue-600 flex items-center justify-center">
                <UserRound className="h-4 w-4 text-white" />
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="h-1.5 rounded-full bg-gray-200 dark:bg-slate-500" />
                <div className="h-1.5 w-2/3 rounded-full bg-gray-200 dark:bg-slate-500" />
              </div>
              <div className="absolute -bottom-2 -right-2 h-7 w-7 rounded-full bg-blue-600 ring-2 ring-white dark:ring-slate-700 flex items-center justify-center">
                <Check className="h-4 w-4 text-white" />
              </div>
            </div>
          </div>

          <div className="px-1.5 sm:px-0 sm:pr-2 pb-1 sm:py-1 flex flex-col justify-center">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 pb-3 border-b border-gray-200 dark:border-slate-700">
              <div className="text-sm">
                <span className="text-gray-500 dark:text-gray-400">Billing Cycle</span>
                <span className="ml-2 font-semibold text-gray-900 dark:text-gray-100">{billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly'}</span>
              </div>
              <div className="text-right">
                <span className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-50">
                  {formatCurrency(planDetails.base_price, planDetails.currency)}
                </span>
                <span className="ml-1 text-sm text-gray-500 dark:text-gray-400">/{billingInterval === 'ANNUAL' ? 'year' : 'month'}</span>
                {billingInterval === 'ANNUAL' && planDetails.monthly_price && (planDetails.monthly_price * 12) > planDetails.base_price && (
                  <div className="flex items-center justify-end gap-2 mt-1">
                    <span className="text-sm text-gray-500 line-through">
                      {formatCurrency(planDetails.monthly_price * 12, planDetails.currency)}
                    </span>
                    {planDetails.discount_percentage && planDetails.discount_percentage > 0 && (
                      <span className="rounded-full bg-green-100 dark:bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-green-700 dark:text-emerald-300">
                        Save {Math.round(planDetails.discount_percentage)}%
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* GST & Total Breakdown */}
            <dl className="text-sm">
              <div className="flex justify-between py-2 border-b border-gray-100 dark:border-slate-800">
                <dt className="text-gray-600 dark:text-gray-400">Subtotal</dt>
                <dd className="font-semibold text-gray-900 dark:text-gray-100">{formatCurrency(subtotalAmount, planDetails.currency)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-gray-600 dark:text-gray-400">GST (18%)</dt>
                <dd className="font-semibold text-gray-900 dark:text-gray-100">{formatCurrency(gstAmount, planDetails.currency)}</dd>
              </div>
              <div className="mt-1 flex items-center justify-between rounded-xl bg-blue-50 dark:bg-blue-500/10 px-3.5 py-2.5">
                <dt className="text-base font-bold text-gray-900 dark:text-gray-50">Total</dt>
                <dd className="text-lg sm:text-xl font-bold text-blue-600 dark:text-blue-300">{formatCurrency(totalAmount, planDetails.currency)}</dd>
              </div>
            </dl>

            {planDetails.included_seats && (
              <div className="mt-2.5 flex items-center justify-between rounded-xl bg-indigo-50 dark:bg-indigo-500/15 px-3.5 py-2 text-indigo-700 dark:text-indigo-300">
                <span className="text-sm font-medium">Included Team Seats</span>
                <span className="text-base font-bold">{planDetails.included_seats}</span>
              </div>
            )}
          </div>
        </div>

        {(quotaEntries.length > 0 || retentionRows.length > 0) && (
          <div className="mb-6">
            <h4 className={sectionTitle}><Package className="w-5 h-5 text-blue-600" aria-hidden="true" />Plan Quotas</h4>
            <div className={`${panel} p-2.5 grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 gap-2.5`}>
              {quotaEntries.map(([key, value]) => {
                const QuotaIcon = QUOTA_ICONS[key] ?? Package;
                return (
                  <div key={key} className="flex items-center gap-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
                    <span className="h-8 w-8 shrink-0 rounded-lg bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center">
                      <QuotaIcon className="h-4 w-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-gray-600 dark:text-gray-400" title={getQuotaLabel(key)}>{getQuotaLabel(key)}</span>
                    <span className="shrink-0 text-sm font-bold text-gray-900 dark:text-gray-50">{formatQuotaValue(key, value)}</span>
                  </div>
                );
              })}
              {retentionRows.map(r => (
                <div key={r.label} className="flex items-center gap-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
                  <span className="h-8 w-8 shrink-0 rounded-lg bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center">
                    <Clock className="h-4 w-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-600 dark:text-gray-400" title={r.label}>{r.label}</span>
                  <span className="shrink-0 text-sm font-bold text-gray-900 dark:text-gray-50">{r.days} {r.days === 1 ? 'day' : 'days'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {enabledFeatures.length > 0 && (
          <div className="mb-6">
            <h4 className={sectionTitle}><Star className="w-5 h-5 text-blue-600" aria-hidden="true" />Included Features</h4>
            <ul className={`${panel} px-4 py-3 grid grid-cols-1 xs:grid-cols-2 gap-x-6 gap-y-2`}>
              {enabledFeatures.map((feature, index) => (
                <li key={index} className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden="true" />
                  {feature.feature_name}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="relative overflow-hidden mb-5 rounded-2xl border border-green-200 dark:border-emerald-500/30 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-emerald-500/10 dark:to-emerald-500/5 p-4 flex items-start gap-3">
          <CheckCircle className="w-6 h-6 shrink-0 text-white fill-green-600" aria-hidden="true" />
          <div className="min-w-0 sm:pr-16">
            <p className="text-[0.9375rem] font-semibold text-green-700 dark:text-emerald-300">Account Created — Payment Pending</p>
            <p className="mt-1 text-sm text-green-800 dark:text-emerald-200/80">
              Your account has been set up. Complete payment below to activate your plan and start using Talent72.
            </p>
          </div>
          <ShieldCheck aria-hidden="true" className="max-sm:hidden absolute right-4 top-1/2 -translate-y-1/2 h-14 w-14 text-emerald-300/70 dark:text-emerald-400/30" />
        </div>

        <button
          onClick={handlePaymentSubmit}
          disabled={busy}
          className="group relative w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:from-blue-700 hover:to-indigo-800 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
        >
          {busy ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {paymentStep || 'Processing Payment...'}
            </>
          ) : (
            <>
              <CreditCard className="w-5 h-5" aria-hidden="true" />
              Pay {formatCurrency(invoiceAmounts ? invoiceAmounts.total : Math.round((planDetails.base_price * (1 + GST_RATE)) * 100) / 100, planDetails.currency)} - Razorpay
              <ArrowRight className="max-xs:hidden absolute right-5 w-5 h-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
            </>
          )}
        </button>

        {/* Payment Methods Indicator — Razorpay's own checkout picks the method */}
        <div className="mt-4 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
          <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
          Pay with
          <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
        </div>
        <ul className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
          {PAYMENT_METHODS.map(({ label, Icon }) => (
            <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-slate-700 px-3 py-1 text-xs font-medium text-gray-700 dark:text-gray-300">
              <Icon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-300" aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>

        {/* Security Notice */}
        <div className="mt-3 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          <Lock className="w-4 h-4" aria-hidden="true" />
          <span>Secure payment via Razorpay</span>
        </div>

        <div className="mt-5 pt-4 border-t border-gray-200 dark:border-slate-700 text-center">
          <a
            href="/login"
            onClick={async (e) => {
              /* A real sign-out: the session lives in an httpOnly cookie, so
                 only clearing storage left the browser signed in, and /login
                 sent it back to the dashboard behind the inactive popup. */
              e.preventDefault();
              // This workspace's login (a bare /login falls through to the home page).
              const loginUrl = getLoginUrl();
              /* Plain fetch, not the api client: its global 401/402/403 handlers
                 navigate on their own (payment page, session-expired reload)
                 before the session cookie below is dropped. */
              // Cookie first: a background call failing once the server session
              // ends then lands on login, not back here via the dashboard.
              const token = getAccessToken();
              await clearTokens();
              try {
                await fetch(`${API_URL}/auth/logout`, {
                  method: 'POST',
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                  keepalive: true,
                });
              } catch {
                /* session already ended - still sign this browser out */
              }
              localStorage.removeItem('accessToken');
              localStorage.removeItem('refreshToken');
              localStorage.removeItem('token');
              localStorage.removeItem('user');
              localStorage.removeItem('tenant');
              Cookies.remove('accessToken');
              Cookies.remove('refreshToken');
              Cookies.remove('token');
              sessionStorage.clear();
              window.location.href = loginUrl;
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-300"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Logout & Back to Login
          </a>
        </div>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Loading fallback for Suspense
function LoadingFallback() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  return (
    <div style={{
      minHeight: '100vh',
      background: isDark
        ? 'linear-gradient(135deg, var(--raw-111827) 0%, var(--raw-1f2937) 50%, var(--raw-1e1b4b) 100%)'
        : 'linear-gradient(135deg, var(--raw-f8fafc) 0%, var(--raw-eef2ff) 50%, var(--raw-e0e7ff) 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
    }}>
      <PlanDetailsSkeleton />
    </div>
  );
}

// Placeholder shaped like the plan-details card (header, plan summary, quotas,
// payment-pending banner, pay button, payment methods, footer link).
function PlanDetailsSkeleton() {
  return (
    <div
      className="relative mx-auto w-full max-w-3xl rounded-3xl border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl shadow-blue-900/10 p-4 sm:p-8"
      aria-busy="true"
      aria-label="Loading plan details"
    >
      <div className="flex items-center gap-3 sm:gap-5 mb-5 sm:mb-6">
        <Skeleton className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-6 w-56 max-w-full" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="mb-6 rounded-2xl border border-gray-200 dark:border-slate-700 p-2.5 sm:p-3 grid gap-3 sm:gap-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <Skeleton className="h-28 rounded-xl sm:h-auto sm:min-h-[12rem]" />
        <div className="px-1.5 sm:px-0 sm:pr-2 pb-1 sm:py-1 flex flex-col justify-center gap-3">
          <div className="flex items-end justify-between gap-4 pb-3 border-b border-gray-200 dark:border-slate-700">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-28" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-5 w-32 mb-2.5" />
      <div className="mb-6 grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 gap-2.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-12 rounded-xl" />
        ))}
      </div>
      {/* "Account Created — Payment Pending" banner, then the pay button. */}
      <Skeleton className="mb-5 h-20 w-full rounded-2xl" />
      <Skeleton className="h-12 w-full rounded-xl" />
      {/* "Pay with" divider, method pills, secure-payment line and the sign-out link. */}
      <div className="mt-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
        <Skeleton className="h-3 w-14" />
        <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-6 w-20 rounded-full" />
        ))}
      </div>
      <Skeleton className="mx-auto mt-3 h-4 w-48" />
      <div className="mt-5 pt-4 border-t border-gray-200 dark:border-slate-700">
        <Skeleton className="mx-auto h-4 w-40" />
      </div>
    </div>
  );
}

export default function CompletePaymentPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <CompletePaymentContent />
    </Suspense>
  );
}
