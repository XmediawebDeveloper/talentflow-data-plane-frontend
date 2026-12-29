'use client';

import { PageHelp } from '@/components/help/PageHelp';
import { Building2, Save, Edit2, Loader2, X, AlertCircle, CheckCircle2, MapPin, FileText, Globe, Mail, Phone, Briefcase, Users, CalendarDays, ExternalLink, Check, Navigation, Map as MapIcon, LocateFixed, ChevronRight, RefreshCw, type LucideIcon } from 'lucide-react';
import { CopyIcon } from '@/components/ui/copy-icon';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { useAuth } from '@/lib/hooks/useAuth';
import authService from '@/lib/services/authService';
import { handleUnauthorized, getAccessToken } from '@/lib/services/api';
import Loading from './loading';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/ui/tooltip';
import FilterSelect from '@/components/ui/filter-select';
import AppModal from '@/components/ui/app-modal';
import { useLeaveGuard } from '@/lib/hooks/useLeaveGuard';
import { brandingApi } from '@/lib/services/settingsService';
import PhoneInput, { isValidPhoneNumber, parsePhoneNumber } from 'react-phone-number-input';
import phoneFlags from 'react-phone-number-input/flags';
import 'react-phone-number-input/style.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
const POLL_INTERVAL_MS = 30_000; // 30 seconds
// Saved numbers without a country code (older profiles) are read as Indian.
const DEFAULT_PHONE_COUNTRY = 'IN' as const;

type AddressFields = { address: string; city: string; state: string; country: string; zipCode: string };

/** Browser location → address fields, via OpenStreetMap's free reverse geocoder. */
async function lookupCurrentAddress(): Promise<AddressFields> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Your browser does not support location access.');
  }
  const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 60_000,
    }),
  ).catch((err: GeolocationPositionError) => {
    throw new Error(
      err.code === err.PERMISSION_DENIED
        ? 'Location permission was denied. Allow location access for this site and try again.'
        : err.code === err.TIMEOUT
          ? 'Getting your location took too long. Please try again.'
          : 'Could not get your current location.',
    );
  });

  const { latitude, longitude } = pos.coords;
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${latitude}&lon=${longitude}`,
  ).catch(() => null);
  if (!res?.ok) throw new Error('Could not look up an address for your location.');
  const data = (await res.json()) as { address?: Record<string, string> };
  const a = data.address ?? {};

  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const area = a.suburb || a.neighbourhood || a.quarter || '';
  return {
    address: [street, area].filter(Boolean).join(', '),
    city: a.city || a.town || a.village || a.municipality || a.county || '',
    state: a.state || '',
    country: a.country || '',
    zipCode: a.postcode || '',
  };
}

/** Stored phone → E.164 ("+918899887766"), or '' if it can't be parsed. */
function toE164(phone: string): string {
  if (!phone.trim()) return '';
  try {
    return parsePhoneNumber(phone, DEFAULT_PHONE_COUNTRY)?.number ?? '';
  } catch {
    return '';
  }
}

/** Stored phone → "+91 88998 87766" for display; falls back to the raw text. */
function formatPhoneForDisplay(phone: string): string {
  if (!phone.trim()) return '';
  try {
    return parsePhoneNumber(phone, DEFAULT_PHONE_COUNTRY)?.formatInternational() ?? phone;
  } catch {
    return phone;
  }
}

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1001-5000',
  '5000+',
];

const INDUSTRY_OPTIONS = [
  'Technology',
  'Healthcare',
  'Finance & Banking',
  'Education',
  'Retail & E-Commerce',
  'Manufacturing',
  'Media & Entertainment',
  'Logistics & Supply Chain',
  'Real Estate',
  'Hospitality & Tourism',
  'Construction',
  'Consulting',
  'Legal',
  'Non-Profit',
  'Government',
  'Other',
];

interface OrganizationProfile {
  id?: string;
  tenant_id?: string;
  company_name?: string;
  website?: string;
  contact_email?: string;
  contact_phone?: string;
  industry?: string;
  company_size?: string;
  founded_year?: string;
  description?: string;
  logo_url?: string;
  street_address?: string;
  city?: string;
  state?: string;
  country?: string;
  zip_code?: string;
  gstin?: string | null;
}

interface ValidationErrors {
  name?: string;
  website?: string;
  email?: string;
  phone?: string;
  founded?: string;
  zipCode?: string;
  gstin?: string;
  description?: string;
  industry?: string;
}

function validate(data: typeof initialFormState): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!data.name.trim()) {
    errors.name = 'Company name is required.';
  } else if (data.name.trim().length < 2) {
    errors.name = 'Company name must be at least 2 characters.';
  }

  if (data.website && !/^https?:\/\/.+\..+/.test(data.website.trim())) {
    errors.website = 'Enter a valid URL starting with http:// or https://';
  }

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  if (data.phone && !(data.phone.startsWith('+')
    ? isValidPhoneNumber(data.phone)
    : /^[+\d][\d\s\-().]{6,19}$/.test(data.phone.trim()))) {
    errors.phone = 'Enter a valid phone number for the selected country.';
  }

  if (data.founded) {
    const year = parseInt(data.founded, 10);
    const currentYear = new Date().getFullYear();
    if (!/^\d{4}$/.test(data.founded) || year < 1800 || year > currentYear) {
      errors.founded = `Enter a valid year between 1800 and ${currentYear}.`;
    }
  }

  if (data.zipCode && !/^[A-Za-z0-9\s\-]{3,10}$/.test(data.zipCode.trim())) {
    errors.zipCode = 'Enter a valid ZIP / postal code.';
  }

  // GSTIN: 2-digit state code + 13 letters/digits (same lenient check as the server).
  if (data.gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(data.gstin.replace(/[\s-]/g, '').toUpperCase())) {
    errors.gstin = 'Enter a valid 15-character GSTIN (e.g. 33ABCDE1234F1Z5).';
  }

  if (data.description && data.description.length > 2000) {
    errors.description = 'Description must be under 2000 characters.';
  }

  if (data.industry === '__other__') {
    errors.industry = 'Please specify your industry.';
  }

  return errors;
}

const initialFormState = {
  name: '',
  website: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  country: '',
  industry: '',
  size: '',
  founded: '',
  description: '',
  zipCode: '',
  gstin: '',
};

const READ_ONLY_TITLE = "You can view the company profile, but your role can't change it";

// Label and edit-form section of each detail, for the "Missing" list and its jump.
const FIELD_INFO: Record<keyof typeof initialFormState, { label: string; section: string }> = {
  name: { label: 'Company name', section: 'cp-edit-basic' },
  website: { label: 'Website', section: 'cp-edit-basic' },
  email: { label: 'Contact email', section: 'cp-edit-basic' },
  phone: { label: 'Phone', section: 'cp-edit-basic' },
  industry: { label: 'Industry', section: 'cp-edit-basic' },
  size: { label: 'Company size', section: 'cp-edit-basic' },
  founded: { label: 'Founded year', section: 'cp-edit-basic' },
  description: { label: 'Description', section: 'cp-edit-about' },
  address: { label: 'Street address', section: 'cp-edit-address' },
  city: { label: 'City', section: 'cp-edit-address' },
  state: { label: 'State', section: 'cp-edit-address' },
  country: { label: 'Country', section: 'cp-edit-address' },
  zipCode: { label: 'ZIP / postal code', section: 'cp-edit-address' },
  gstin: { label: 'GSTIN', section: 'cp-edit-address' },
};

// Company Size field: dropdown + manual input fallback
const CUSTOM_SIZE = '__custom__';

function CompanySizeField({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  disabled: boolean;
}) {
  const isPreset = COMPANY_SIZE_OPTIONS.includes(value) || value === '';
  const [mode, setMode] = useState<'select' | 'manual'>(isPreset ? 'select' : 'manual');

  if (disabled) {
    return (
      <Input
        type="text"
        value={value}
        disabled
      />
    );
  }

  if (mode === 'manual') {
    return (
      <div className="flex gap-2">
        <Input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. 250 or 1000-2000"
          className="flex-1"
        />
        <Tooltip content="Switch to dropdown">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => { setMode('select'); onChange(''); }}
            className=""
            aria-label="Switch to dropdown"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </Tooltip>
      </div>
    );
  }

  return (
    <FilterSelect
      ariaLabel="Company size"
      placeholder="Select company size"
      value={value}
      onChange={(v) => {
        if (v === CUSTOM_SIZE) { setMode('manual'); onChange(''); }
        else onChange(v);
      }}
      options={[
        ...COMPANY_SIZE_OPTIONS.map((opt) => ({ value: opt, label: opt })),
        { value: CUSTOM_SIZE, label: 'Enter custom value...' },
      ]}
      className="w-full sm:w-full data-[size=default]:h-auto sm:data-[size=default]:h-auto py-2.5 sm:py-2.5 px-3 sm:px-3 rounded-lg sm:rounded-lg focus-visible:ring-4 focus-visible:ring-brand-blue/10 focus-visible:border-brand-blue/30"
    />
  );
}

export default function CompanyProfilePage() {
  const router = useRouter();
  const { tenant, isTenantAdmin, hasPermissionCode, hasPermission } = useAuth();
  // Viewing needs Settings view; CHANGING the profile needs Settings Access
  // (settings:general), same as the server (2026-11-10). Viewer: read-only.
  const canEditProfile = isTenantAdmin || hasPermissionCode('settings:general');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [companyData, setCompanyData] = useState(initialFormState);
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});
  // Last values the server confirmed — drives the unsaved-changes checks.
  const [savedData, setSavedData] = useState(initialFormState);
  const [loadFailed, setLoadFailed] = useState(false);
  const [adminUpdatedWhileEditing, setAdminUpdatedWhileEditing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const isDirty = (Object.keys(initialFormState) as (keyof typeof initialFormState)[])
    .some(k => companyData[k] !== savedData[k]);
  const { pendingHref, clearPending, leave } = useLeaveGuard(isEditing && isDirty);

  // The Branding logo, for the hero. Only for users who may read Branding, so
  // nobody gets a 403; everyone else keeps the initials.
  const canViewBranding = isTenantAdmin || hasPermission('canViewBranding');
  useEffect(() => {
    if (!canViewBranding) return;
    let cancelled = false;
    brandingApi.get()
      .then(b => { if (!cancelled) setLogoUrl(b.logo_url || null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [canViewBranding]);

  const hasFetched = useRef(false);

  useEffect(() => {
    const checkPermission = async () => {
      try {
        const currentUser = await authService.getCurrentUser();
        // Mirrors AuthProvider's canManageSettings mapping (which the route
        // guard/menu use): can_view_settings / can_update_settings also
        // unlock this page, not just the full can_manage_settings flag.
        const hasPermission =
          currentUser.role === 'tenant_admin' ||
          !!currentUser.permissions?.can_manage_settings ||
          !!(currentUser.permissions as any)?.can_view_settings ||
          !!(currentUser.permissions as any)?.can_update_settings;
        if (!hasPermission) {
          toast.error('You do not have permission to access Company Profile');
          router.push('/dashboard');
        }
      } catch {
        router.push('/dashboard');
      }
    };
    checkPermission();
  }, [router]);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchOrganizationProfile();
  }, []);

  // Listen for admin-triggered updates via WebSocket — refresh only if not currently editing
  useEffect(() => {
    const handler = () => {
      if (!isEditing) {
        fetchOrganizationProfile();
        toast.info('Company profile was updated by your admin.', { duration: 4000 });
      } else {
        setAdminUpdatedWhileEditing(true);
      }
    };
    window.addEventListener('company-profile-updated', handler);
    return () => window.removeEventListener('company-profile-updated', handler);
  }, [isEditing]);

  const fetchOrganizationProfile = async () => {
    setIsLoading(true);
    setError('');
    setLoadFailed(false);
    try {
      const token = getAccessToken();
      if (!token) { setError('Session expired. Please log in again.'); setLoadFailed(true); return; }

      const response = await fetch(`${API_URL}/settings/organization-profile`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        const data: OrganizationProfile = await response.json();
        const form = {
          name: data.company_name || tenant?.name || '',
          website: data.website || '',
          email: data.contact_email || '',
          phone: data.contact_phone || '',
          address: data.street_address || '',
          city: data.city || '',
          state: data.state || '',
          country: data.country || '',
          industry: data.industry || '',
          size: data.company_size || '',
          founded: data.founded_year || '',
          description: data.description || '',
          zipCode: data.zip_code || '',
          gstin: data.gstin || '',
        };
        setCompanyData(form);
        setSavedData(form);
        setAdminUpdatedWhileEditing(false);
      } else if (response.status === 401) {
        handleUnauthorized();
      } else {
        setError(`Couldn't load your company profile (error ${response.status}).`);
        setLoadFailed(true);
      }
    } catch {
      setError('Failed to load organization profile');
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!canEditProfile) return;
    const errors = validate(companyData);
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      // Bring the first invalid field into view — the Save button sits far below Company Name.
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>('main [aria-invalid="true"]');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
      });
      return;
    }
    setValidationErrors({});
    setIsSaving(true);
    setError('');
    setSuccessMessage('');

    try {
      const token = getAccessToken();
      if (!token) throw new Error('Session expired. Please log in again.');

      const response = await fetch(`${API_URL}/settings/organization-profile`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: companyData.name,
          website: companyData.website || null,
          contact_email: companyData.email || null,
          contact_phone: companyData.phone || null,
          industry: (companyData.industry && companyData.industry !== '__other__') ? companyData.industry : null,
          company_size: companyData.size || null,
          founded_year: companyData.founded || null,
          description: companyData.description || null,
          street_address: companyData.address || null,
          city: companyData.city || null,
          state: companyData.state || null,
          country: companyData.country || null,
          zip_code: companyData.zipCode || null,
          // '' clears it; the server syncs GSTIN + address to billing for invoices
          gstin: companyData.gstin.replace(/[\s-]/g, '').toUpperCase(),
        }),
      });

      if (response.ok) {
        setSuccessMessage('Organization profile saved successfully');
        setSavedData(companyData);
        setAdminUpdatedWhileEditing(false);
        setIsEditing(false);
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        const data = await response.json();
        if (response.status === 401) { handleUnauthorized(); return; }
        throw new Error(data.detail || 'Failed to save');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to save organization profile');
    } finally {
      setIsSaving(false);
    }
  };

  const discardChanges = () => {
    setConfirmDiscard(false);
    setIsEditing(false);
    setValidationErrors({});
    setAdminUpdatedWhileEditing(false);
    fetchOrganizationProfile();
  };

  const handleCancel = () => {
    if (isDirty) { setConfirmDiscard(true); return; }
    discardChanges();
  };

  // Card "Edit"/"Update" links open edit mode scrolled to their section.
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const openEditAt = (id: string, fieldId?: string) => {
    if (!canEditProfile) return;
    setScrollTarget(id);
    setFocusTarget(fieldId ?? null);
    setIsEditing(true);
  };
  useEffect(() => {
    if (!isEditing || !scrollTarget) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (focusTarget) document.getElementById(focusTarget)?.focus({ preventScroll: true });
      setScrollTarget(null);
      setFocusTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [isEditing, scrollTarget, focusTarget]);

  const [isLocating, setIsLocating] = useState(false);
  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    try {
      const found = await lookupCurrentAddress();
      setCompanyData((prev) => ({
        ...prev,
        ...Object.fromEntries(Object.entries(found).filter(([, v]) => v)),
      }));
      setValidationErrors((prev) => ({ ...prev, zipCode: undefined }));
      toast.success('Address filled from your current location — please review it.');
    } catch (err) {
      showErrorToast(err, "Couldn't get your current location");
    } finally {
      setIsLocating(false);
    }
  };

  const setValue = (key: keyof typeof companyData, value: string) => {
    setCompanyData({ ...companyData, [key]: value });
    if (validationErrors[key as keyof ValidationErrors]) {
      setValidationErrors({ ...validationErrors, [key]: undefined });
    }
  };

  const field = (label: string, key: keyof typeof companyData, opts?: {
    type?: string; placeholder?: string; required?: boolean; className?: string;
    inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; maxLength?: number;
  }) => (
    <div className={opts?.className}>
      <Label htmlFor={`cp-${key}`} className="mb-1.5">
        {label}
        {opts?.required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      <Input
        id={`cp-${key}`}
        type={opts?.type || 'text'}
        inputMode={opts?.inputMode}
        maxLength={opts?.maxLength}
        value={companyData[key]}
        placeholder={opts?.placeholder}
        onChange={(e) => setValue(key, e.target.value)}
        aria-invalid={!!validationErrors[key as keyof ValidationErrors]}
      />
      {validationErrors[key as keyof ValidationErrors] && (
        <p className="mt-1 text-xs font-medium text-destructive">{validationErrors[key as keyof ValidationErrors]}</p>
      )}
    </div>
  );

  if (isLoading) {
    return <Loading />;
  }

  const industryLabel = companyData.industry === '__other__' ? '' : companyData.industry;
  const initials =
    companyData.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'C';
  const websiteHref = companyData.website
    ? /^https?:\/\//i.test(companyData.website) ? companyData.website : `https://${companyData.website}`
    : '';
  const websiteLabel = companyData.website.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  const cityLine = [companyData.city, companyData.state].filter(Boolean).join(', ');
  const addressLines = [
    companyData.address,
    [cityLine, companyData.zipCode].filter(Boolean).join(' '),
    companyData.country,
  ].filter(Boolean);

  const completenessKeys: (keyof typeof companyData)[] = [
    'name', 'website', 'email', 'phone', 'industry', 'size', 'founded',
    'description', 'address', 'city', 'state', 'country', 'zipCode',
  ];
  const filledCount = completenessKeys.filter((k) => {
    const v = companyData[k];
    return k === 'industry' ? !!industryLabel : !!v.trim();
  }).length;
  const completeness = Math.round((filledCount / completenessKeys.length) * 100);
  const missingKeys = completenessKeys.filter((k) => (k === 'industry' ? !industryLabel : !companyData[k].trim()));
  const foundedYear = /^\d{4}$/.test(companyData.founded) ? parseInt(companyData.founded, 10) : null;
  const yearsActive = foundedYear !== null ? new Date().getFullYear() - foundedYear : null;

  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Company Profile' }]} />
        <PageHelp id="org-company-profile" summary="Your organisation's name, contact details, address and tax details (GSTIN, PAN)." tips={["Your GSTIN and billing state are used on your invoices, so keep them correct before you pay.", "Only people whose role allows it can edit these details."]} guideArticle="company-profile" />

        {/* Title — the same icon header card as the Settings pages */}
        <section className="mb-4 flex items-start justify-between gap-3 tf-card-soft p-4 sm:mb-6 sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
            <Building2 className="h-5 w-5 text-brand-blue" />
          </div>
          <div className="min-w-0">
            <h1 className="tf-page-title">Company Profile</h1>
            <p className="mt-2 max-w-2xl tf-body-secondary">
              {isEditing
                ? 'Update your organization’s details, then save.'
                : 'Your organization’s identity, contact info and address.'}
            </p>
          </div>
          </div>
          {!isEditing && !loadFailed && (
            <Button
              variant="primary"
              onClick={() => { if (canEditProfile) setIsEditing(true); }}
              icon={<Edit2 className="h-4 w-4" />}
              aria-disabled={!canEditProfile}
              title={canEditProfile ? undefined : READ_ONLY_TITLE}
              className={`shrink-0 ${!canEditProfile ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="hidden sm:inline">Edit Profile</span>
              <span className="sm:hidden">Edit</span>
            </Button>
          )}
        </section>

        {successMessage && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-brand-teal/20 bg-brand-teal/[0.06] px-4 py-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-teal" />
            <p className="text-sm font-medium text-brand-teal">{successMessage}</p>
          </div>
        )}
        {error && !isEditing && !loadFailed && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-destructive-line bg-destructive-subtle/80 px-4 py-3">
            <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            <p className="text-sm font-medium text-destructive">{error}</p>
          </div>
        )}

        {loadFailed ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-gray-200 px-4 py-12 text-center dark:border-slate-700">
            <p className="flex items-center gap-2 text-sm font-medium text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error || "Couldn't load your company profile."}
            </p>
            <Button variant="secondary" size="sm" onClick={fetchOrganizationProfile} icon={<RefreshCw className="h-4 w-4" />}>
              Retry
            </Button>
          </div>
        ) : (
        <>
        {/* Phones: flat (no card frame) — the details below are a list, not boxes. */}
        <section className="relative mb-5 overflow-hidden sm:mb-6 sm:rounded-2xl sm:border sm:border-gray-200 sm:bg-white sm:p-6 sm:shadow-sm sm:dark:border-slate-700/60 sm:dark:bg-slate-900">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden opacity-40 sm:block dark:opacity-20"
            style={{
              backgroundImage: 'radial-gradient(var(--raw-rgba-148-163-184-0p18) 1px, transparent 1px)',
              backgroundSize: '16px 16px',
            }}
          />
          <div className="relative flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- the Branding logo, any host
                <img
                  src={logoUrl}
                  alt={`${companyData.name || 'Company'} logo`}
                  onError={() => setLogoUrl(null)}
                  className="h-14 w-14 shrink-0 rounded-2xl bg-white object-contain p-1.5 shadow-md ring-1 ring-gray-200 sm:h-20 sm:w-20 sm:ring-4 sm:ring-slate-50 dark:ring-slate-700 sm:dark:ring-slate-800"
                />
              ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-blue via-brand-blue to-slate-900 text-xl font-extrabold tracking-wider text-white shadow-md sm:h-20 sm:w-20 sm:text-3xl sm:ring-4 sm:ring-slate-50 sm:dark:ring-slate-800">
                {initials}
              </div>
              )}
              <div className="min-w-0 space-y-1 sm:space-y-2">
                <h2 className="truncate tf-section-title tracking-tight sm:text-xl">
                  {companyData.name || 'Your company'}
                </h2>
                {websiteHref ? (
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{websiteLabel}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-gray-500" />
                  </a>
                ) : (
                  <p className="tf-hint">No website added</p>
                )}
                {/* Tags hidden on phones — the details list repeats them. */}
                {(industryLabel || companyData.size || companyData.founded) && (
                  <div className="hidden flex-wrap items-center gap-2 pt-1 sm:flex">
                    {industryLabel && <HeroTag icon={Briefcase}>{industryLabel}</HeroTag>}
                    {companyData.size && <HeroTag icon={Users}>{companyData.size} employees</HeroTag>}
                    {companyData.founded && <HeroTag icon={CalendarDays}>Founded {companyData.founded}</HeroTag>}
                  </div>
                )}
              </div>
            </div>

            <div className="w-full border-t border-gray-100 pt-3 dark:border-slate-800 sm:rounded-xl sm:border sm:border-gray-200/80 sm:bg-slate-50/80 sm:p-4 lg:w-80 sm:dark:border-slate-700 sm:dark:bg-slate-800/60">
              <div className="mb-2 flex items-center justify-between">
                <span className="tf-caption">Profile completeness</span>
                <span className="rounded border border-brand-blue/20 bg-brand-blue/[0.06] px-2 py-0.5 text-xs font-bold tabular-nums text-brand-blue dark:bg-brand-blue/20 dark:text-blue-200">
                  {completeness}%
                </span>
              </div>
              <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700">
                <div
                  className="animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full bg-brand-blue transition-[width] duration-500"
                  style={{ width: `${completeness}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 tf-caption">
                {completeness === 100 ? (
                  <span className="flex items-center gap-1 font-semibold text-brand-teal">
                    <Check className="h-3.5 w-3.5" />
                    All details completed
                  </span>
                ) : !isEditing ? (
                  <button
                    type="button"
                    onClick={() => { if (missingKeys[0]) openEditAt(FIELD_INFO[missingKeys[0]].section, `cp-${missingKeys[0]}`); }}
                    aria-disabled={!canEditProfile}
                    title={canEditProfile ? undefined : READ_ONLY_TITLE}
                    className={`font-semibold text-brand-blue hover:underline ${!canEditProfile ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    Complete profile
                  </button>
                ) : (
                  <span>Keep going…</span>
                )}
                <span className="tabular-nums">{filledCount} of {completenessKeys.length} details</span>
              </div>
              {!isEditing && missingKeys.length > 0 && (
                <p className="mt-1.5 tf-caption">
                  Missing: {missingKeys.slice(0, 3).map(k => FIELD_INFO[k].label).join(', ')}
                  {missingKeys.length > 3 ? ` +${missingKeys.length - 3} more` : ''}
                </p>
              )}
            </div>
          </div>
        </section>

        {isEditing ? (
          <div className="space-y-4 sm:space-y-5">
            {adminUpdatedWhileEditing && (
              <div className="flex flex-col gap-2 rounded-xl border border-warning-line bg-warning-subtle px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-warning-strong">Your admin updated this profile while you were editing. Saving will replace their changes.</p>
                <Button variant="secondary" size="sm" onClick={discardChanges} className="shrink-0">Discard my edits & reload</Button>
              </div>
            )}
            <Section id="cp-edit-basic" icon={Building2} title="Basic information" subtitle="Identity, contact and industry details.">
              <div className="tf-grid-2">
                {field('Company Name', 'name', { placeholder: 'Acme Corp', required: true })}
                {field('Website', 'website', { type: 'url', inputMode: 'url', placeholder: 'https://example.com' })}
                {field('Contact Email', 'email', { type: 'email', placeholder: 'admin@company.com' })}
                <div>
                  <Label htmlFor="cp-phone" className="mb-1.5">Phone</Label>
                  <PhoneField
                    id="cp-phone"
                    value={companyData.phone}
                    onChange={(v) => setValue('phone', v)}
                    invalid={!!validationErrors.phone}
                  />
                  {validationErrors.phone && (
                    <p className="mt-1 text-xs font-medium text-destructive">{validationErrors.phone}</p>
                  )}
                </div>

                {/* Industry — dropdown + free text when "Other" */}
                <div>
                  <Label className="mb-1.5">Industry</Label>
                  {(() => {
                    const PRESET = INDUSTRY_OPTIONS.filter(o => o !== 'Other');
                    const isCustom = companyData.industry !== '' && !PRESET.includes(companyData.industry);
                    const selectValue = isCustom ? 'Other' : companyData.industry;
                    return (
                      <div className="space-y-2">
                        <FilterSelect
                          ariaLabel="Industry"
                          placeholder="Select industry"
                          value={selectValue}
                          onChange={(v) => setValue('industry', v === 'Other' ? '__other__' : v)}
                          options={INDUSTRY_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                          className="w-full sm:w-full data-[size=default]:h-auto sm:data-[size=default]:h-auto py-2.5 sm:py-2.5 px-3 sm:px-3 rounded-lg sm:rounded-lg focus-visible:ring-4 focus-visible:ring-brand-blue/10 focus-visible:border-brand-blue/30"
                        />
                        {(isCustom || companyData.industry === '__other__') && (
                          <Input
                            type="text"
                            value={companyData.industry === '__other__' ? '' : companyData.industry}
                            onChange={(e) => setValue('industry', e.target.value || '__other__')}
                            placeholder="Specify your industry"
                            autoFocus
                            aria-invalid={!!validationErrors.industry}
                          />
                        )}
                        {validationErrors.industry && (
                          <p className="text-xs font-medium text-destructive">{validationErrors.industry}</p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <Label className="mb-1.5">Company Size</Label>
                  <CompanySizeField
                    value={companyData.size}
                    onChange={(val) => setValue('size', val)}
                    disabled={false}
                  />
                </div>

                {field('Founded Year', 'founded', { inputMode: 'numeric', maxLength: 4, placeholder: '2010' })}
              </div>
            </Section>

            <Section id="cp-edit-address" icon={MapPin} title="Address" subtitle="Where your organization is headquartered.">
              <div className="tf-grid-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="cp-address" className="mb-1.5">Street Address</Label>
                  {/* "Use current location" sits inside the field, right corner */}
                  <div className="relative">
                    <Input
                      id="cp-address"
                      type="text"
                      value={companyData.address}
                      placeholder="123 Main Street"
                      onChange={(e) => setValue('address', e.target.value)}
                      className="pr-11 sm:pr-44"
                    />
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isLocating}
                      title="Use current location"
                      aria-label="Use current location"
                      className="absolute right-1 top-1/2 inline-flex h-7 -translate-y-1/2 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-brand-blue transition-colors hover:bg-brand-blue/[0.06] disabled:cursor-wait disabled:opacity-70"
                    >
                      {isLocating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline">{isLocating ? 'Locating…' : 'Use current location'}</span>
                    </button>
                  </div>
                </div>
                {field('City', 'city', { placeholder: 'Chennai' })}
                {field('State', 'state', { placeholder: 'Tamil Nadu' })}
                {field('Country', 'country', { placeholder: 'India' })}
                {field('ZIP / Postal Code', 'zipCode', { placeholder: '600001' })}
                {field('GSTIN (for invoices)', 'gstin', { placeholder: '33ABCDE1234F1Z5', maxLength: 15 })}
              </div>
            </Section>

            <Section id="cp-edit-about" icon={FileText} title="About the company" subtitle="A short summary of what your company does.">
              <Textarea
                id="cp-description"
                aria-label="About the company"
                value={companyData.description}
                onChange={(e) => setValue('description', e.target.value)}
                rows={5}
                placeholder="Describe your company..."
                maxLength={2000}
                aria-invalid={!!validationErrors.description}
              />
              <div className="mt-1.5 flex justify-between">
                {validationErrors.description
                  ? <p className="text-xs font-medium text-destructive">{validationErrors.description}</p>
                  : <span />}
                <p className="text-right tf-hint tabular-nums">{companyData.description.length}/2000</p>
              </div>
            </Section>

            {error && (
              <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-destructive-line bg-destructive-subtle/80 px-4 py-3">
                <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                <p className="text-sm font-medium text-destructive">{error}</p>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="hidden tf-meta sm:block">
                Fields marked <span className="text-destructive">*</span> are required.
              </p>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Button variant="secondary" onClick={handleCancel} disabled={isSaving} className="flex-1 sm:flex-none">
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleSave}
                  disabled={isSaving || !isDirty}
                  title={!isDirty && !isSaving ? 'No changes to save' : undefined}
                  icon={isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  className="flex-1 sm:flex-none"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
          {/* Phones: grouped list (label above, rows with dividers) instead of cards */}
          <div className="space-y-5 sm:hidden">
            <MobileGroup disabled={!canEditProfile} title="Contact" onEdit={() => openEditAt('cp-edit-basic')}>
              <MobileRow
                icon={Mail}
                label="Email"
                href={companyData.email ? `mailto:${companyData.email}` : undefined}
                trailing={companyData.email ? <CopyButton text={companyData.email} label="email" /> : undefined}
              >
                {companyData.email}
              </MobileRow>
              <MobileRow
                icon={Phone}
                label="Phone"
                href={companyData.phone ? `tel:${toE164(companyData.phone) || companyData.phone.replace(/\s/g, '')}` : undefined}
              >
                {companyData.phone ? formatPhoneForDisplay(companyData.phone) : ''}
              </MobileRow>
              <MobileRow icon={Globe} label="Website" href={websiteHref || undefined} external>
                {websiteLabel}
              </MobileRow>
            </MobileGroup>

            <MobileGroup disabled={!canEditProfile} title="Company details" onEdit={() => openEditAt('cp-edit-basic')}>
              <MobileRow icon={Briefcase} label="Industry">{industryLabel}</MobileRow>
              <MobileRow icon={Users} label="Company size">{companyData.size ? `${companyData.size} employees` : ''}</MobileRow>
              <MobileRow icon={CalendarDays} label="Founded">
                {companyData.founded
                  ? `${companyData.founded}${yearsActive !== null && yearsActive > 0 ? ` · ${yearsActive} ${yearsActive === 1 ? 'year' : 'years'}` : ''}`
                  : ''}
              </MobileRow>
            </MobileGroup>

            <MobileGroup disabled={!canEditProfile} title="Headquarters" onEdit={() => openEditAt('cp-edit-address')}>
              <MobileRow
                icon={MapPin}
                label="Address"
                wrap
                trailing={addressLines.length > 0 ? <CopyButton text={addressLines.join(', ')} label="address" /> : undefined}
              >
                {addressLines.join('\n')}
              </MobileRow>
              {addressLines.length > 0 && (
                <MobileRow
                  icon={MapIcon}
                  label="Directions"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLines.join(', '))}`}
                  external
                >
                  View on Google Maps
                </MobileRow>
              )}
            </MobileGroup>

            <MobileGroup disabled={!canEditProfile} title="About" onEdit={() => openEditAt('cp-edit-about')} editLabel="Update">
              {companyData.description ? (
                <p className="whitespace-pre-line break-words px-3 py-3 tf-meta leading-relaxed">
                  {companyData.description}
                </p>
              ) : (
                <MobileRow icon={FileText} label="Description">{''}</MobileRow>
              )}
            </MobileGroup>
          </div>

          <div className="hidden grid-cols-1 gap-4 sm:grid sm:gap-6 lg:grid-cols-2">
            <Section
              icon={Mail}
              title="Contact information"
              subtitle="How candidates and clients reach your team."
              action={<SectionEditButton disabled={!canEditProfile} onClick={() => openEditAt('cp-edit-basic')} />}
            >
              <dl className="space-y-3">
                <InfoRow icon={Mail} label="Email">
                  {companyData.email ? (
                    <span className="flex min-w-0 items-center gap-2">
                      <a href={`mailto:${companyData.email}`} className="truncate transition-colors hover:text-brand-blue">
                        {companyData.email}
                      </a>
                      <CopyButton text={companyData.email} label="email" />
                    </span>
                  ) : null}
                </InfoRow>
                <InfoRow icon={Phone} label="Phone">
                  {companyData.phone ? (
                    <a
                      href={`tel:${toE164(companyData.phone) || companyData.phone.replace(/\s/g, '')}`}
                      className="tracking-wide transition-colors hover:text-brand-blue"
                    >
                      {formatPhoneForDisplay(companyData.phone)}
                    </a>
                  ) : null}
                </InfoRow>
                <InfoRow icon={Globe} label="Website" last>
                  {websiteHref ? (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 font-semibold text-brand-blue hover:underline"
                    >
                      <span className="truncate">{websiteLabel}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : null}
                </InfoRow>
              </dl>
            </Section>

            <Section
              icon={Building2}
              title="Company details"
              subtitle="Industry, size and founding year."
              action={<SectionEditButton disabled={!canEditProfile} onClick={() => openEditAt('cp-edit-basic')} />}
            >
              <dl className="space-y-3">
                <InfoRow icon={Briefcase} label="Industry">
                  {industryLabel ? (
                    <span className="truncate rounded-md border border-gray-200/70 bg-slate-50 px-2.5 py-1 font-semibold dark:border-slate-700 dark:bg-slate-800">
                      {industryLabel}
                    </span>
                  ) : null}
                </InfoRow>
                <InfoRow icon={Users} label="Company size">
                  {companyData.size ? <span className="font-semibold">{companyData.size} employees</span> : null}
                </InfoRow>
                <InfoRow icon={CalendarDays} label="Founded" last>
                  {companyData.founded ? (
                    <span className="font-semibold">
                      {companyData.founded}
                      {yearsActive !== null && yearsActive > 0 && (
                        <span className="ml-1 font-normal text-gray-500 dark:text-slate-500">
                          ({yearsActive} {yearsActive === 1 ? 'year' : 'years'})
                        </span>
                      )}
                    </span>
                  ) : null}
                </InfoRow>
              </dl>
            </Section>

            <Section
              icon={MapPin}
              title="Headquarters address"
              subtitle="Where your organization is based."
              action={<SectionEditButton disabled={!canEditProfile} onClick={() => openEditAt('cp-edit-address')} />}
              footer={
                addressLines.length > 0 ? (
                  <>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLines.join(', '))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      View on Google Maps
                    </a>
                    <CopyButton text={addressLines.join(', ')} label="address" showText />
                  </>
                ) : undefined
              }
            >
              {addressLines.length > 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-gray-200/70 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <span className="tf-card-soft mt-0.5 shrink-0 p-2 text-brand-blue">
                    <Navigation className="h-4 w-4" />
                  </span>
                  <address className="min-w-0 space-y-1 break-words tf-meta not-italic">
                    {companyData.address && (
                      <p className="tf-row-title">{companyData.address}</p>
                    )}
                    {(cityLine || companyData.zipCode) && (
                      <p>{[cityLine, companyData.zipCode].filter(Boolean).join(' ')}</p>
                    )}
                    {companyData.gstin && <p>GSTIN: {companyData.gstin}</p>}
                    {companyData.country && (
                      <p className="flex items-center gap-1.5 pt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        <span className="inline-block h-2 w-2 rounded-full bg-gray-400" />
                        {companyData.country}
                      </p>
                    )}
                  </address>
                </div>
              ) : (
                <EmptyHint disabled={!canEditProfile} text="No address added yet." onAdd={() => openEditAt('cp-edit-address')} />
              )}
            </Section>

            <Section
              icon={FileText}
              title="About the company"
              subtitle="A short summary of what your company does."
              action={<SectionEditButton disabled={!canEditProfile} onClick={() => openEditAt('cp-edit-about')} label="Update" />}
            >
              {companyData.description ? (
                <div className="rounded-xl border border-gray-200/70 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <p className="whitespace-pre-line break-words tf-meta leading-relaxed sm:text-sm">
                    {companyData.description}
                  </p>
                </div>
              ) : (
                <EmptyHint disabled={!canEditProfile} text="No description added yet." onAdd={() => openEditAt('cp-edit-about')} />
              )}
            </Section>
          </div>
          </>
        )}
        </>
        )}

        <AppModal
          open={confirmDiscard}
          onCancel={() => setConfirmDiscard(false)}
          size="sm"
          tone="warning"
          icon={<AlertCircle />}
          title="Discard your changes?"
          subtitle="Your edits to the company profile will be lost."
          cancelLabel="Keep editing"
          actions={[{ label: 'Discard', onClick: discardChanges }]}
        >
          <p className="tf-body-secondary">Click Keep editing, then Save Changes to keep them.</p>
        </AppModal>

        <AppModal
          open={!!pendingHref}
          onCancel={clearPending}
          size="sm"
          tone="warning"
          icon={<AlertCircle />}
          title="Leave without saving?"
          subtitle="Your edits to the company profile will be lost."
          cancelLabel="Stay"
          actions={[{ label: 'Leave', onClick: leave }]}
        >
          <p className="tf-body-secondary">Click Stay, then Save Changes to keep them.</p>
        </AppModal>
      </div>
      </div>
    </main>
  );
}


/** Country picker (flag + dial code) + number, capped at the country's max length. */
function PhoneField({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  return (
    <PhoneInput
      id={id}
      international
      countryCallingCodeEditable={false}
      limitMaxLength
      defaultCountry={DEFAULT_PHONE_COUNTRY}
      flags={phoneFlags}
      value={toE164(value)}
      onChange={(v) => onChange(v ?? '')}
      inputComponent={PhoneTextInput}
      placeholder="Enter phone number"
      aria-invalid={invalid}
      className={`tf-phone-input flex h-9 w-full items-center rounded-md border bg-input-background pl-3 transition-[color,box-shadow,border-color] hover:border-[var(--border-dark)] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30 ${
        invalid ? 'border-destructive ring-destructive/20' : 'border-input'
      }`}
    />
  );
}

function PhoneTextInput(props: React.ComponentProps<'input'>) {
  return (
    <input
      {...props}
      className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm text-gray-900 outline-none placeholder:text-muted-foreground focus-visible:!outline-none dark:text-slate-50"
    />
  );
}

function Section({
  id,
  icon: Icon,
  title,
  subtitle,
  action,
  footer,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    // Phones: no card frame — sections are separated by a rule, like a list.
    <section id={id} className="flex scroll-mt-4 flex-col border-b border-gray-100 pb-5 dark:border-slate-800 sm:rounded-2xl sm:border sm:border-gray-200 sm:bg-white sm:p-6 sm:shadow-sm sm:transition-colors sm:hover:border-gray-300 sm:dark:border-slate-700/60 sm:dark:bg-slate-900 sm:dark:hover:border-slate-600">
      <div className="flex items-start justify-between gap-3 sm:border-b sm:border-gray-100 sm:pb-4 sm:dark:border-slate-700/60">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-blue/10 bg-brand-blue/[0.06] text-brand-blue sm:h-10 sm:w-10 sm:rounded-xl dark:bg-brand-blue/20 dark:text-blue-200">
            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="tf-row-title">{title}</h3>
            {subtitle && <p className="tf-meta">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="mt-4 flex-1 sm:mt-5">{children}</div>
      {footer && (
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-slate-700/60">
          {footer}
        </div>
      )}
    </section>
  );
}

/** Phone view: small uppercase group label + Edit link above one bordered list. */
function MobileGroup({
  title,
  onEdit,
  editLabel = 'Edit',
  disabled,
  children,
}: {
  title: string;
  disabled?: boolean;
  onEdit: () => void;
  editLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between px-1">
        <h3 className="tf-eyebrow">{title}</h3>
        <button type="button" onClick={onEdit} aria-disabled={disabled || undefined} title={disabled ? READ_ONLY_TITLE : undefined} className={`text-xs font-semibold text-brand-blue ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
          {editLabel}
        </button>
      </div>
      <div className="divide-y divide-gray-100 overflow-hidden tf-panel dark:divide-slate-800">
        {children}
      </div>
    </section>
  );
}

/** Phone view row: icon, label over value, optional trailing action. A row
    with `href` is tappable as a whole (chevron / external icon on the right). */
function MobileRow({
  icon: Icon,
  label,
  href,
  external,
  wrap,
  trailing,
  children,
}: {
  icon: LucideIcon;
  label: string;
  href?: string;
  external?: boolean;
  wrap?: boolean;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  const empty = !children;
  const body = (
    <>
      <Icon className="h-4 w-4 shrink-0 text-gray-500 dark:text-slate-500" />
      <div className="min-w-0 flex-1">
        <p className="tf-caption">{label}</p>
        <p
          className={`text-sm ${wrap ? 'whitespace-pre-line break-words' : 'truncate'} ${
            empty
              ? 'text-gray-500 dark:text-slate-500'
              : href
              ? 'font-medium text-brand-blue'
              : 'font-medium text-gray-900 dark:text-slate-50'
          }`}
        >
          {empty ? 'Not added' : children}
        </p>
      </div>
    </>
  );
  const rowClass = 'flex min-h-[52px] items-center gap-3 px-3 py-2.5';
  return (
    <div className="flex items-center">
      {href && !empty ? (
        <a
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          className={`${rowClass} min-w-0 flex-1 active:bg-gray-50 dark:active:bg-slate-800`}
        >
          {body}
          {!trailing && (external
            ? <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground dark:text-slate-400" />
            : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground dark:text-slate-400" />)}
        </a>
      ) : (
        <div className={`${rowClass} min-w-0 flex-1`}>{body}</div>
      )}
      {trailing && !empty && <div className="shrink-0 pr-3">{trailing}</div>}
    </div>
  );
}

function SectionEditButton({ onClick, label = 'Edit', disabled }: { onClick: () => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={disabled || undefined}
      title={disabled ? READ_ONLY_TITLE : undefined}
      className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold text-brand-blue transition-colors hover:bg-brand-blue/[0.06] ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      {label}
    </button>
  );
}

function HeroTag({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-gray-200/60 bg-slate-100/90 px-2.5 py-1 tf-caption dark:border-slate-700 dark:bg-slate-800">
      <Icon className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
      {children}
    </span>
  );
}

/** Label on the left, value on the right (stacked on phones). Empty → "Not added". */
function InfoRow({
  icon: Icon,
  label,
  last,
  children,
}: {
  icon: LucideIcon;
  label: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
        last ? '' : 'border-b border-gray-50 pb-3 dark:border-slate-800'
      }`}
    >
      <dt className="flex shrink-0 items-center gap-2 font-medium text-gray-500 dark:text-slate-400">
        <Icon className="h-3.5 w-3.5 text-gray-500 dark:text-slate-500" />
        {label}
      </dt>
      <dd className="flex min-w-0 items-center font-medium text-gray-800 sm:justify-end dark:text-slate-100">
        {children ?? <span className="font-normal text-gray-500 dark:text-slate-500">Not added</span>}
      </dd>
    </div>
  );
}

function CopyButton({ text, label, showText }: { text: string; label: string; showText?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      showErrorToast(error, `Couldn't copy ${label}`);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      title={`Copy ${label}`}
      aria-label={`Copy ${label}`}
      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-gray-500 transition-colors hover:text-gray-600 dark:hover:text-slate-300"
    >
      <CopyIcon copied={copied} className="h-3.5 w-3.5" checkClassName="text-brand-teal" />
      {showText && <span>{copied ? 'Copied' : `Copy ${label}`}</span>}
    </button>
  );
}

function EmptyHint({ text, onAdd, disabled }: { text: string; onAdd: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 px-4 py-4 dark:border-slate-700">
      <span className="tf-hint">{text}</span>
      <button type="button" onClick={onAdd} aria-disabled={disabled || undefined} title={disabled ? READ_ONLY_TITLE : undefined} className={`shrink-0 text-xs font-semibold text-brand-blue hover:underline ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
        Add
      </button>
    </div>
  );
}
