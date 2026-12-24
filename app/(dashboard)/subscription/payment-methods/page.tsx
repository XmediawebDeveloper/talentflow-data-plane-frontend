'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Wallet, Plus, CreditCard, Trash2, Building2, X, Loader2, Sparkles, ArrowUpRight, ShieldCheck, Wifi } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { useState, useEffect } from 'react';
import { handleUnauthorized } from '@/lib/services/api';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { useAuth } from '@/lib/hooks/useAuth';
import { Skeleton } from '@/components/ui/skeleton';
import { useScrollRestoration } from '@/lib/hooks/useListViewPersistence';
import FilterSelect from '@/components/ui/filter-select';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

interface PaymentMethod {
  id: string;
  card_type: string;
  cardholder_name: string;
  card_last_four: string;
  expiry_month: number;
  expiry_year: number;
  is_default: boolean;
  billing_address?: string;
  billing_city?: string;
  billing_zip?: string;
  billing_country?: string;
  created_at?: string;
}

interface CardFormData {
  cardholderName: string;
  cardNumber: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
  billingAddress: string;
  billingCity: string;
  billingZip: string;
  billingCountry: string;
  setAsDefault: boolean;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

/* Cards added from this page are kept in localStorage. Only what the list
   shows is stored (type, last four, expiry, billing address) — never the
   full card number or the CVV. Ids are prefixed `local-` so default/delete
   know to update storage rather than call the API. */
const LOCAL_PM_KEY = 'tf-payment-methods';

/* Card face colours per network — dark enough that white text reads in both
   themes. Applied as an inline background-image: gradient utility classes get
   restyled by the app's theme layer, which left the face white. */
const cardTheme = (type: string): string => {
  switch (type) {
    case 'Visa': return 'linear-gradient(135deg, #0f2a6e 0%, #1a46a8 55%, #2563c9 100%)';
    case 'Mastercard': return 'linear-gradient(135deg, #111827 0%, #1f2937 55%, #374151 100%)';
    case 'Amex': return 'linear-gradient(135deg, #0b4a4e 0%, #0f6a6f 55%, #14858b 100%)';
    case 'Discover': return 'linear-gradient(135deg, #6b2210 0%, #a8380c 55%, #d0631a 100%)';
    default: return 'linear-gradient(135deg, #272466 0%, #3b33b0 55%, #5458e0 100%)';
  }
};

/* Network mark in the card's bottom-right corner. */
function CardNetworkMark({ type }: { type: string }) {
  if (type === 'Mastercard') {
    return (
      <span className="flex shrink-0 items-center" aria-label="Mastercard">
        <span className="h-7 w-7 rounded-full bg-[#eb001b]/90" />
        <span className="-ml-3 h-7 w-7 rounded-full bg-[#f79e1b]/90 mix-blend-screen" />
      </span>
    );
  }
  return (
    <span className="shrink-0 text-lg font-extrabold italic tracking-wide text-white/95">
      {type === 'Card' ? <CreditCard className="h-7 w-7" aria-label="Card" /> : type.toUpperCase()}
    </span>
  );
}
const isLocalMethod = (id: string) => id.startsWith('local-');

const readLocalMethods = (): PaymentMethod[] => {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_PM_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalMethods = (methods: PaymentMethod[]) => {
  try {
    localStorage.setItem(LOCAL_PM_KEY, JSON.stringify(methods.filter((m) => isLocalMethod(m.id))));
  } catch {
    /* storage blocked or full — the list still updates for this session */
  }
};

export default function PaymentMethodsPage() {
  const dialog = useGlobalDialog();
  const { hasPermission } = useAuth();
  const canAdd = hasPermission('canAddPaymentMethod');
  const canEdit = hasPermission('canEditPaymentMethod');
  const canDelete = hasPermission('canDeletePaymentMethod');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState<CardFormData>({
    cardholderName: '',
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvv: '',
    billingAddress: '',
    billingCity: '',
    billingZip: '',
    billingCountry: '',
    setAsDefault: false,
  });

  // Scroll-only persistence: no list filters/pagination to restore here.
  const rootRef = useScrollRestoration<HTMLElement>('sub-payment-methods', !loading);

  const getAuthToken = () => {
    if (typeof window !== 'undefined') {
      const authData = localStorage.getItem('auth');
      if (authData) {
        const parsed = JSON.parse(authData);
        return parsed?.tokens?.access_token || parsed?.access_token;
      }
    }
    return null;
  };

  useEffect(() => {
    fetchPaymentMethods();
  }, []);

  /* Saved cards first, then whatever the API returns — so a card added here
     shows even when the backend has none (or is unreachable). */
  const fetchPaymentMethods = async () => {
    const localMethods = readLocalMethods();
    setPaymentMethods(localMethods);
    try {
      const token = getAuthToken();
      if (!token) {
        setLoading(false);
        return;
      }

      const response = await fetch(`${API_URL}/api/v1/settings/payment-methods`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.ok) {
        const data = await response.json();
        const apiMethods: PaymentMethod[] = Array.isArray(data) ? data : [];
        setPaymentMethods([...localMethods, ...apiMethods]);
        setLoadError(null);
      } else {
        // Read as a failed load below, not as "No payment methods".
        throw Object.assign(new Error(''), { status: response.status });
      }
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      setLoadError(error);
      /* Saved cards are already on screen; only nag when there's nothing. */
      if (localMethods.length === 0) {
        showErrorToast(error, "Couldn't load payment methods", { id: 'payment-methods-load', retry: fetchPaymentMethods });
      }
    } finally {
      setLoading(false);
    }
  };

  const detectCardType = (number: string): string => {
    const cleaned = number.replace(/\s/g, '');
    if (/^4/.test(cleaned)) return 'Visa';
    if (/^5[1-5]/.test(cleaned)) return 'Mastercard';
    if (/^3[47]/.test(cleaned)) return 'Amex';
    if (/^6(?:011|5)/.test(cleaned)) return 'Discover';
    return 'Card';
  };

  const formatCardNumber = (value: string): string => {
    const cleaned = value.replace(/\D/g, '');
    const groups = cleaned.match(/.{1,4}/g);
    return groups ? groups.join(' ') : cleaned;
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.cardholderName.trim()) {
      errors.cardholderName = 'Cardholder name is required';
    }

    const cardNumberClean = formData.cardNumber.replace(/\s/g, '');
    if (!cardNumberClean || cardNumberClean.length < 13 || cardNumberClean.length > 19) {
      errors.cardNumber = 'Valid card number is required';
    }

    const month = parseInt(formData.expiryMonth);
    if (!month || month < 1 || month > 12) {
      errors.expiryMonth = 'Valid month (1-12) required';
    }

    const year = parseInt(formData.expiryYear);
    const currentYear = new Date().getFullYear();
    if (!year || year < currentYear || year > currentYear + 20) {
      errors.expiryYear = 'Valid year required';
    }

    if (!formData.cvv || formData.cvv.length < 3 || formData.cvv.length > 4) {
      errors.cvv = 'Valid CVV required';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const cardNumberClean = formData.cardNumber.replace(/\s/g, '');
      const cardType = detectCardType(cardNumberClean);
      const last4 = cardNumberClean.slice(-4);

      /* The first card saved becomes the default even if the box wasn't ticked. */
      const makeDefault = formData.setAsDefault || paymentMethods.length === 0;
      const newMethod: PaymentMethod = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        card_type: cardType,
        cardholder_name: formData.cardholderName.trim(),
        card_last_four: last4,
        expiry_month: parseInt(formData.expiryMonth),
        expiry_year: parseInt(formData.expiryYear),
        is_default: makeDefault,
        billing_address: formData.billingAddress.trim() || undefined,
        billing_city: formData.billingCity.trim() || undefined,
        billing_zip: formData.billingZip.trim() || undefined,
        billing_country: formData.billingCountry || undefined,
        created_at: new Date().toISOString(),
      };

      const next = [
        newMethod,
        ...paymentMethods.map((pm) => (makeDefault ? { ...pm, is_default: false } : pm)),
      ];
      setPaymentMethods(next);
      writeLocalMethods(next);
      toast.success(`${cardType} •••• ${last4} added`);
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error('Error adding payment method:', error);
      showErrorToast(error, "Couldn't add payment method");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      cardholderName: '',
      cardNumber: '',
      expiryMonth: '',
      expiryYear: '',
      cvv: '',
      billingAddress: '',
      billingCity: '',
      billingZip: '',
      billingCountry: '',
      setAsDefault: false,
    });
    setFormErrors({});
  };

  const setAsDefault = async (id: string) => {
    if (isLocalMethod(id)) {
      const next = paymentMethods.map(pm => ({ ...pm, is_default: pm.id === id }));
      setPaymentMethods(next);
      writeLocalMethods(next);
      return;
    }
    try {
      const token = getAuthToken();
      if (!token) return;

      const response = await fetch(`${API_URL}/api/v1/settings/payment-methods/${id}/default`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.ok) {
        setPaymentMethods(prev =>
          prev.map(pm => ({ ...pm, is_default: pm.id === id }))
        );
      }
    } catch (error) {
      console.error('Error setting default:', error);
      showErrorToast(error, "Couldn't set the default payment method");
    }
  };

  const deleteMethod = async (id: string) => {
    const method = paymentMethods.find(pm => pm.id === id);
    if (!await dialog.confirm({
      title: 'Delete Payment Method',
      message: 'Are you sure you want to delete this payment method?\nThis action cannot be undone.',
      variant: 'delete',
      confirmText: 'Delete Payment Method',
      item: method ? { label: 'PAYMENT METHOD', name: `${method.card_type} •••• ${method.card_last_four}` } : undefined,
      warningNote: 'Deleting this payment method will permanently remove it from your account.',
    })) return;

    if (isLocalMethod(id)) {
      const next = paymentMethods.filter(pm => pm.id !== id);
      setPaymentMethods(next);
      writeLocalMethods(next);
      return;
    }

    setDeleting(id);
    try {
      const token = getAuthToken();
      if (!token) return;

      const response = await fetch(`${API_URL}/api/v1/settings/payment-methods/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.ok) {
        setPaymentMethods(prev => prev.filter(pm => pm.id !== id));
      }
    } catch (error) {
      console.error('Error deleting payment method:', error);
      showErrorToast(error, "Couldn't delete the payment method");
    } finally {
      setDeleting(null);
    }
  };

  const getCardIcon = (_cardType: string) => {
    return <CreditCard className="h-6 w-6 text-brand-blue" />;
  };

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Current Plan', href: '/subscription/current-plan' }, { label: 'Payment Methods' }]} />
        <PageHelp id="subscription-payment-methods" summary="The cards and other payment methods saved for your account." tips={["Cards saved here stay in this browser only (type, last 4 digits, expiry) — never the full number or CVV.", "Plan and add-on payments are made in the secure Razorpay checkout."]} guideArticle="subscription-billing" />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="tf-page-title">Payment Methods</h1>
            <p className="mt-1 tf-body-muted">
              Add and manage the cards used to pay for your plan.
            </p>
          </div>
          <button
            onClick={() => {
              if (!canAdd) return;
              setShowAddModal(true);
            }}
            aria-disabled={!canAdd}
            title={!canAdd ? 'You do not have permission to add payment methods' : ''}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-md ring-1 transition-colors ${
              canAdd
                ? 'bg-brand-blue text-white shadow-brand-blue/25 ring-white/10 hover:bg-brand-blue-2'
                : 'bg-gray-200 text-gray-400 shadow-none ring-transparent cursor-not-allowed opacity-60'
            }`}
          >
            <Plus className="h-4 w-4" />
            Add Payment Method
          </button>
        </div>

        {/* Loading State — mirrors the stacked payment-method cards (card icon, type/last-four, cardholder line, actions) */}
        {loading && (
          <div className="tf-grid-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <Skeleton className="aspect-[1.586/1] w-full rounded-2xl" />
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-32" />
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-9 w-28 rounded-xl" />
                    <Skeleton className="h-9 w-9 rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && loadError != null && paymentMethods.length === 0 && (
          <LoadErrorState what="payment methods" error={loadError} onRetry={() => { void fetchPaymentMethods(); }} className="tf-card-soft" />
        )}

        {!loading && loadError == null && paymentMethods.length === 0 && (
          <div className="tf-card-soft p-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
              <CreditCard className="h-7 w-7 text-brand-blue" />
            </div>
            <h3 className="tf-section-title">No payment methods</h3>
            <p className="mt-1 tf-body-muted">Add a payment method to manage your subscription</p>
            <button
              onClick={() => {
                if (!canAdd) return;
                setShowAddModal(true);
              }}
              aria-disabled={!canAdd}
              title={!canAdd ? 'You do not have permission to add payment methods' : ''}
              className={`mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-md transition-all ${
                canAdd
                  ? 'bg-brand-blue text-white shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg'
                  : 'bg-gray-200 text-gray-400 shadow-none cursor-not-allowed opacity-60'
              }`}
            >
              <Plus className="h-4 w-4" />
              Add Payment Method
            </button>
          </div>
        )}

        {!loading && paymentMethods.length > 0 && (
          <div className="tf-grid-3">
            {paymentMethods.map((method) => (
              <div key={method.id} className="flex flex-col gap-3">
                {/* The card itself — a credit-card-proportioned face (ISO
                    85.6 × 54mm ≈ 1.586:1) in the network's colours: chip,
                    contactless mark, masked number, holder and expiry. */}
                <div
                  style={{ backgroundImage: cardTheme(method.card_type), backgroundColor: '#1a2b5e', color: '#ffffff' }}
                  className={`relative aspect-[1.586/1] w-full overflow-hidden rounded-2xl p-5 shadow-lg shadow-slate-900/20 transition-transform duration-200 ease-out hover:-translate-y-1 motion-reduce:transform-none ${
                    method.is_default ? 'ring-2 ring-brand-teal ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : 'ring-1 ring-black/5'
                  }`}
                >
                  <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-white/[0.06]" />

                  <div className="relative flex h-full flex-col justify-between">
                    {/* top: chip + contactless | default badge */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="relative block h-8 w-11 overflow-hidden rounded-md bg-gradient-to-br from-amber-200 via-yellow-300 to-amber-500 shadow-inner">
                          <span className="absolute inset-x-0 top-1/2 h-px bg-amber-700/40" />
                          <span className="absolute inset-y-0 left-1/3 w-px bg-amber-700/40" />
                          <span className="absolute inset-y-0 right-1/3 w-px bg-amber-700/40" />
                        </span>
                        <Wifi className="h-5 w-5 rotate-90 text-white/70" aria-hidden="true" />
                      </div>
                      {method.is_default && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide text-white backdrop-blur-sm ring-1 ring-white/30">
                          <ShieldCheck className="h-3 w-3" />
                          Default
                        </span>
                      )}
                    </div>

                    <p className="font-mono text-lg tracking-[0.18em] text-white drop-shadow-sm sm:text-xl" aria-label={`${method.card_type} ending in ${method.card_last_four}`}>
                      •••• •••• •••• {method.card_last_four}
                    </p>

                    {/* bottom: holder + expiry | network */}
                    <div className="flex items-end justify-between gap-3">
                      <div className="flex min-w-0 gap-5">
                        <div className="min-w-0">
                          <p className="text-2xs uppercase tracking-wider text-white/75">Card Holder</p>
                          <p className="truncate text-sm font-semibold uppercase tracking-wide text-white" title={method.cardholder_name}>
                            {method.cardholder_name}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <p className="text-2xs uppercase tracking-wider text-white/75">Expires</p>
                          <p className="text-sm font-semibold text-white">
                            {String(method.expiry_month).padStart(2, '0')}/{String(method.expiry_year).slice(-2)}
                          </p>
                        </div>
                      </div>
                      <CardNetworkMark type={method.card_type} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate tf-body-muted">
                    {[method.billing_city, method.billing_zip].filter(Boolean).join(' · ') || method.card_type}
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    {!method.is_default && (
                      <button
                        onClick={() => {
                          if (!canEdit) return;
                          setAsDefault(method.id);
                        }}
                        aria-disabled={!canEdit}
                        title={!canEdit ? 'You do not have permission to edit payment methods' : ''}
                        className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-all ${
                          canEdit
                            ? 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:border-brand-cyan/25 hover:bg-brand-cyan/[0.04] hover:text-brand-blue'
                            : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-900 text-gray-400 cursor-not-allowed opacity-60'
                        }`}
                      >
                        Set as Default
                      </button>
                    )}
                    <IconButton bare label="Delete payment method" tooltip={!canDelete ? 'You do not have permission to delete payment methods' : 'Delete payment method'}
                      onClick={() => {
                        if (!canDelete) return;
                        deleteMethod(method.id);
                      }}
                      disabled={deleting === method.id || !canDelete}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all disabled:translate-y-0 ${
                        canDelete
                          ? 'border-brand-orange/15 bg-brand-orange/[0.05] text-brand-orange-deep hover:-translate-y-0.5 hover:bg-brand-orange/[0.1] disabled:opacity-50'
                          : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-900 text-gray-400 cursor-not-allowed opacity-60'
                      }`}
                    >
                        {deleting === method.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </IconButton>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="tf-card-soft mt-8 p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 ring-1 ring-brand-teal/15 shadow-sm shadow-brand-teal/10">
              <ShieldCheck className="h-5 w-5 text-brand-teal" />
            </div>
            <div>
              <h3 className="tf-row-title">Secure Payments</h3>
              <p className="mt-1 tf-body-secondary">
                All payment information is securely processed and stored. We use industry-standard encryption to protect your data.
              </p>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Add Payment Method Modal — only renders if user has Add permission */}
      {showAddModal && canAdd && (
        <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm max-sm:items-end max-sm:p-0">
          <div className="max-h-[90dvh] flex flex-col w-full max-w-[95vw] sm:max-w-2xl overflow-hidden rounded-3xl border border-white/40 bg-white dark:bg-slate-900 shadow-2xl ring-1 ring-black/5 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="flex-shrink-0 relative overflow-hidden bg-brand-blue px-5 py-4 text-white sm:px-6">
              <div className="pointer-events-none absolute -top-10 right-0 h-32 w-32 rounded-full bg-white/10 blur-3xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15">
                    <CreditCard className="h-5 w-5 text-white" />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold">Add Payment Method</h2>
                    <p className="mt-0.5 text-sm text-white/75">Enter your card details to save it for future billing.</p>
                  </div>
                </div>
                <IconButton bare label="Close"
                  onClick={() => { setShowAddModal(false); resetForm(); }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </IconButton>
              </div>
            </div>

            <div className="flex-1 min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="space-y-4">
                <h3 className="tf-eyebrow tracking-[0.16em]">Card Information</h3>

                <label className="block">
                  <span className="mb-2 block tf-label">
                    Cardholder Name <span className="text-brand-orange">*</span>
                  </span>
                  <input
                    type="text"
                    value={formData.cardholderName}
                    onChange={(e) => setFormData({ ...formData, cardholderName: e.target.value })}
                    placeholder="Name as it appears on the card"
                    className={`w-full rounded-xl border bg-white dark:bg-slate-900 px-4 h-9 text-sm text-gray-900 dark:text-slate-50 outline-none transition-all placeholder:text-gray-500 focus:ring-4 ${
                      formErrors.cardholderName ? 'border-destructive-line focus:border-destructive-line focus:ring-destructive-line' : 'border-gray-200 dark:border-slate-700 focus:border-brand-blue/30 focus:ring-brand-blue/10'
                    }`}
                  />
                  {formErrors.cardholderName && (
                    <p className="mt-1 tf-error">{formErrors.cardholderName}</p>
                  )}
                </label>

                <label className="block">
                  <span className="mb-2 block tf-label">
                    Card Number <span className="text-brand-orange">*</span>
                  </span>
                  <div className={`flex items-center gap-2 rounded-xl border bg-white dark:bg-slate-900 px-3 py-2.5 transition-all focus-within:ring-4 ${
                    formErrors.cardNumber ? 'border-destructive-line focus-within:border-destructive-line focus-within:ring-destructive-line' : 'border-gray-200 dark:border-slate-700 focus-within:border-brand-blue/30 focus-within:ring-brand-blue/10'
                  }`}>
                    <CreditCard className="h-4 w-4 text-gray-500 dark:text-slate-500" />
                    <input
                      type="text"
                      value={formData.cardNumber}
                      onChange={(e) => setFormData({ ...formData, cardNumber: formatCardNumber(e.target.value) })}
                      placeholder="•••• •••• •••• ••••"
                      maxLength={19}
                      className="flex-1 bg-transparent text-sm text-gray-900 dark:text-slate-50 outline-none placeholder:text-gray-500"
                    />
                  </div>
                  {formErrors.cardNumber && (
                    <p className="mt-1 tf-error">{formErrors.cardNumber}</p>
                  )}
                </label>

                <div className="tf-grid-3">
                  <label className="block">
                    <span className="mb-2 block tf-label">
                      Month <span className="text-brand-orange">*</span>
                    </span>
                    <input
                      type="text"
                      value={formData.expiryMonth}
                      onChange={(e) => setFormData({ ...formData, expiryMonth: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                      placeholder="MM"
                      maxLength={2}
                      className={`w-full rounded-xl border bg-white dark:bg-slate-900 px-4 h-9 text-sm text-gray-900 dark:text-slate-50 outline-none transition-all placeholder:text-gray-500 focus:ring-4 ${
                        formErrors.expiryMonth ? 'border-destructive-line focus:border-destructive-line focus:ring-destructive-line' : 'border-gray-200 dark:border-slate-700 focus:border-brand-blue/30 focus:ring-brand-blue/10'
                      }`}
                    />
                    {formErrors.expiryMonth && (
                      <p className="mt-1 tf-error">{formErrors.expiryMonth}</p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-2 block tf-label">
                      Year <span className="text-brand-orange">*</span>
                    </span>
                    <input
                      type="text"
                      value={formData.expiryYear}
                      onChange={(e) => setFormData({ ...formData, expiryYear: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                      placeholder="YYYY"
                      maxLength={4}
                      className={`w-full rounded-xl border bg-white dark:bg-slate-900 px-4 h-9 text-sm text-gray-900 dark:text-slate-50 outline-none transition-all placeholder:text-gray-500 focus:ring-4 ${
                        formErrors.expiryYear ? 'border-destructive-line focus:border-destructive-line focus:ring-destructive-line' : 'border-gray-200 dark:border-slate-700 focus:border-brand-blue/30 focus:ring-brand-blue/10'
                      }`}
                    />
                    {formErrors.expiryYear && (
                      <p className="mt-1 tf-error">{formErrors.expiryYear}</p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-2 block tf-label">
                      CVV <span className="text-brand-orange">*</span>
                    </span>
                    <input
                      type="password"
                      value={formData.cvv}
                      onChange={(e) => setFormData({ ...formData, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                      placeholder="•••"
                      maxLength={4}
                      className={`w-full rounded-xl border bg-white dark:bg-slate-900 px-4 h-9 text-sm text-gray-900 dark:text-slate-50 outline-none transition-all placeholder:text-gray-500 focus:ring-4 ${
                        formErrors.cvv ? 'border-destructive-line focus:border-destructive-line focus:ring-destructive-line' : 'border-gray-200 dark:border-slate-700 focus:border-brand-blue/30 focus:ring-brand-blue/10'
                      }`}
                    />
                    {formErrors.cvv && (
                      <p className="mt-1 tf-error">{formErrors.cvv}</p>
                    )}
                  </label>
                </div>
              </div>

              <div className="space-y-4 border-t border-gray-100 dark:border-slate-700/60 pt-5">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-brand-blue" />
                  <h3 className="tf-eyebrow tracking-[0.16em]">Billing Address (Optional)</h3>
                </div>

                <label className="block">
                  <span className="mb-2 block tf-label">Street Address</span>
                  <input
                    type="text"
                    value={formData.billingAddress}
                    onChange={(e) => setFormData({ ...formData, billingAddress: e.target.value })}
                    placeholder="Street and number"
                    className="tf-input rounded-xl px-4"
                  />
                </label>

                <div className="tf-grid-2">
                  <label className="block">
                    <span className="mb-2 block tf-label">City</span>
                    <input
                      type="text"
                      value={formData.billingCity}
                      onChange={(e) => setFormData({ ...formData, billingCity: e.target.value })}
                      placeholder="City"
                      className="tf-input rounded-xl px-4"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block tf-label">ZIP Code</span>
                    <input
                      type="text"
                      value={formData.billingZip}
                      onChange={(e) => setFormData({ ...formData, billingZip: e.target.value })}
                      placeholder="Postal code"
                      className="tf-input rounded-xl px-4"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-2 block tf-label">Country</span>
                  <FilterSelect
                    value={formData.billingCountry}
                    onChange={(v) => setFormData({ ...formData, billingCountry: v })}
                    ariaLabel="Country"
                    options={[
                      { value: '', label: 'Select Country' },
                      { value: 'US', label: 'United States' },
                      { value: 'IN', label: 'India' },
                      { value: 'GB', label: 'United Kingdom' },
                      { value: 'CA', label: 'Canada' },
                      { value: 'AU', label: 'Australia' },
                      { value: 'DE', label: 'Germany' },
                      { value: 'FR', label: 'France' },
                      { value: 'SG', label: 'Singapore' },
                      { value: 'AE', label: 'UAE' },
                    ]}
                    className="w-full sm:w-full pl-4 sm:pl-4 pr-4 sm:pr-4 py-2.5 sm:py-2.5 rounded-xl sm:rounded-xl"
                  />
                </label>
              </div>

              <label
                htmlFor="setAsDefault"
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all ${
                  formData.setAsDefault
                    ? 'border-brand-blue/25 bg-brand-blue/[0.04]'
                    : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-cyan/25 hover:bg-brand-cyan/[0.04]'
                }`}
              >
                <input
                  type="checkbox"
                  id="setAsDefault"
                  checked={formData.setAsDefault}
                  onChange={(e) => setFormData({ ...formData, setAsDefault: e.target.checked })}
                  className="tf-checkbox focus:ring-brand-blue/30"
                />
                <span className="tf-label">Set as default payment method</span>
              </label>
            </div>

            <div className="flex flex-col items-stretch justify-end gap-2 border-t border-gray-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-800/50 px-5 py-4 sm:flex-row sm:items-center sm:gap-3 sm:px-6">
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="tf-btn tf-btn-primary rounded-xl bg-brand-blue px-5 py-2.5 text-sm shadow-md shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-70 whitespace-normal hover:bg-brand-blue"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Add Card
                  </>
                )}
              </button>
            </div>
          </div>
        </div></ModalA11y>
      )}
    </main>
  );
}
