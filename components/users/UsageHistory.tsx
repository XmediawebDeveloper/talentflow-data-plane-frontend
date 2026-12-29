'use client';


/**
 * UsageHistory Component
 * Tenant Admin Only - Comprehensive usage history dashboard
 * Shows feature-wise, user-wise, team-wise usage with analytics, filters, export, and pagination
 */

import { PageHelp } from '@/components/help/PageHelp';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ClipboardList,
  ClipboardCheck,
  Video,
  Upload,
  Users,
  UsersRound,
  TrendingDown,
  Download,
  Search,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Shield,
  User,
  Info,
  ExternalLink,
  X,
  Receipt,
  Coins,
} from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { useAuth } from '@/lib/hooks/useAuth';
import { formatIST, formatISTDate } from '@/lib/utils/dateUtils';
import {
  unitPoolService,
  UnitType,
  ConsumptionLogEntry,
  UsersUsageResponse,
  AdjustmentLogEntry,
  AllPoolsResponse,
  ExistingUsageUser,
  getUnitTypeName,
} from '@/lib/services/unitPoolService';
import teamService, { AllTeamsUsageSummary, TeamMembersUsageSummary } from '@/lib/services/teamService';
import dashboardService, { SubscriptionUnits } from '@/lib/services/dashboardService';
import { featurePermissionService, UserLimitsResponse } from '@/lib/services/featurePermissionService';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { DateField } from '@/components/ui/date-field';
import FilterSelect from '@/components/ui/filter-select';
import SearchableSelect from '@/components/ui/searchable-select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { PageHeader } from '@/components/ui/page-header';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { useTableSort, sortRows, ariaSort, SortableHeader, ClearSortChip } from '@/components/ui/sortable-header';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import ListPagination from '@/components/ListPagination';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { exportRows } from '@/lib/utils/exportUtils';
import { useDebounce } from '@/lib/hooks/useDebounce';
import FileDisputeModal, { useCanFileDispute, type DisputeTarget } from '@/components/subscription/unit-disputes/FileDisputeModal';

/** Charges a Unit Dispute can be filed for (Unit Disputes' own types). */
const DISPUTABLE_UNITS = new Set<string>(['AIU', 'AS', 'RS', 'RU']);

type BadgeVariant = React.ComponentProps<typeof Badge>['variant'];

/* Neutral-gray table skeleton whose columns mirror a specific usage-history
   tab. `cols` is one width class (e.g. 'w-24') per column, in table order. */
/** Phone/tablet card body: the four unit types as a tidy 4-box row. */
function UnitBreakdown({ values }: { values: Record<string, number | undefined> }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {CONSUMPTION_COLUMNS.map((column) => {
        const Icon = column.icon;
        const value = values[column.key];
        return (
          <div key={column.key} title={column.label} className="min-w-0 rounded-lg bg-gray-50 px-2 py-1.5 dark:bg-slate-800/60">
            <p className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-500">
              <Icon className={`h-3 w-3 shrink-0 ${column.iconClass}`} />
              {column.key}
            </p>
            <p className={`mt-0.5 truncate text-sm font-semibold tabular-nums ${value ? 'text-gray-900 dark:text-slate-100' : 'text-muted-foreground dark:text-slate-400'}`}>
              {value ? value.toLocaleString() : '—'}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/** The same 4-unit breakdown as count chips, for a record card's footer. */
function UnitChips({ values }: { values: Record<string, number | undefined> }) {
  return (
    <>
      {CONSUMPTION_COLUMNS.map((column) => {
        const Icon = column.icon;
        const value = values[column.key];
        return (
          <span key={column.key} title={column.label} className="inline-flex">
            <MobileStatChip tone={value ? 'info' : 'neutral'} icon={<Icon />}>
              {column.key} {value ? value.toLocaleString() : '—'}
            </MobileStatChip>
          </span>
        );
      })}
    </>
  );
}

function UsageTableSkeleton({ cols, rows = 8 }: { cols: string[]; rows?: number }) {
  const gridStyle = { gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` };
  return (
    <>
    <div className="divide-y divide-gray-100 lg:hidden">
      {Array.from({ length: 4 }).map((_, r) => (
        <div key={r} className="space-y-2.5 px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3 w-40 max-w-full" />
            </div>
            <Skeleton className="h-6 w-12" />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: 4 }).map((__, c) => (
              <Skeleton key={c} className="h-11 rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
    <div className="hidden overflow-x-auto tf-table-shell lg:block">
      <div
        className="grid gap-4 border-b border-gray-200 bg-gray-50 px-4 py-3"
        style={gridStyle}
      >
        {cols.map((w, i) => (
          <Skeleton key={i} className={`h-3 ${w}`} />
        ))}
      </div>
      <div className="divide-y divide-gray-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid items-center gap-4 px-4 py-3" style={gridStyle}>
            {cols.map((_w, c) => (
              <Skeleton key={c} className="h-4" style={{ width: `${55 + ((r + c) * 7) % 40}%` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
    </>
  );
}


const PAGE_SIZE = 10;

/* Phones: smaller type in this page's record cards (the organization pages use the
   Job Openings card, sized for job titles): title 14px, details 12px, slimmer chips. */
const PHONE_CARD_TEXT =
  'max-sm:[&_:is(.tf-jdv-title,.tf-jdv-title-wrap)]:text-sm max-sm:[&_:is(.tf-jdv-title,.tf-jdv-title-wrap)]:font-semibold ' +
  'max-sm:[&_.tf-jd-card-info]:text-xs max-sm:[&_.tf-jdv-meta-item>svg]:size-3.5 max-sm:[&_.tf-jd-card-meta]:mt-2 ' +
  'max-sm:[&_.tf-jdv-fields]:mt-2 max-sm:[&_.tf-jdv-footer]:mt-2.5 max-sm:[&_.tf-jdv-footer]:pt-2.5 ' +
  'max-sm:[&_.tf-jdv-footer>.tf-stat-chip]:py-1.5 max-sm:[&_.tf-jdv-footer>.tf-stat-chip]:text-xs';

type LucideIcon = React.FC<React.SVGProps<SVGSVGElement>>;

const UNIT_TYPE_CONFIG: Record<UnitType, { label: string; icon: LucideIcon; color: string; bg: string; bar: string }> = {
  RS: { label: 'Resume Scoring', icon: ClipboardList, color: 'text-brand-blue', bg: 'bg-brand-blue/10', bar: 'bg-brand-blue' },
  AS: { label: 'AI Assessment', icon: ClipboardCheck, color: 'text-brand-cyan', bg: 'bg-brand-cyan/10', bar: 'bg-brand-cyan' },
  AIU: { label: 'AI Interview', icon: Video, color: 'text-brand-orange-deep', bg: 'bg-brand-orange/10', bar: 'bg-brand-orange' },
};

const CONSUMPTION_COLUMNS: Array<{
  key: string;
  label: string;
  icon: LucideIcon;
  iconClass: string;
}> = [
  // Display order on every tab: Resume Storage, Resume Scoring, AI Assessment, AI Interview.
  { key: 'RU', label: 'Resume Storage', icon: Upload, iconClass: 'text-brand-orange' },
  { key: 'RS', label: 'Resume Scoring', icon: ClipboardList, iconClass: 'text-brand-blue' },
  { key: 'AS', label: 'AI Assessment', icon: ClipboardCheck, iconClass: 'text-brand-cyan' },
  { key: 'AIU', label: 'AI Interview', icon: Video, iconClass: 'text-brand-orange-deep' },
];

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  SUCCESS: { label: 'Success', color: 'text-success', bg: 'bg-success-subtle' },
  FAILED: { label: 'Failed', color: 'text-destructive', bg: 'bg-destructive-subtle' },
  INSUFFICIENT_UNITS: { label: 'Insufficient', color: 'text-brand-orange-deep', bg: 'bg-brand-orange/10' },
  ABANDONED: { label: 'Abandoned', color: 'text-gray-600', bg: 'bg-gray-100' },
  INTERRUPTED: { label: 'Interrupted', color: 'text-warning', bg: 'bg-warning-subtle' },
  TENANT_SUSPENDED: { label: 'Suspended', color: 'text-destructive', bg: 'bg-destructive-subtle' },
  TENANT_EXPIRED: { label: 'Expired', color: 'text-destructive', bg: 'bg-destructive-subtle' },
  BLOCKED: { label: 'Blocked', color: 'text-gray-700', bg: 'bg-gray-100' },
};

type TabId = 'feature' | 'user' | 'team' | 'refunds';
type ExistingUser = ExistingUsageUser;
type UnitKey = 'RS' | 'AS' | 'AIU' | 'RU';
/** Lower bound sent for "All Time" to endpoints that otherwise default to a recent window. */
const ALL_TIME_START = '2000-01-01';
const UNIT_KEYS: UnitKey[] = ['RU', 'RS', 'AS', 'AIU'];


// The user's own calendar day: toISOString() is UTC, which before 05:30 IST is still yesterday.
function formatDateForInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getUsagePct(consumed: number, allocated: number): number {
  if (!allocated) return 0;
  return Math.min(100, Math.round((consumed / allocated) * 100));
}

function getBarColor(pct: number): string {
  if (pct >= 90) return 'bg-destructive';
  if (pct >= 70) return 'bg-brand-orange';
  return 'bg-gradient-to-r from-brand-blue to-brand-cyan';
}


function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, color: 'text-gray-600', bg: 'bg-gray-100' };
  const variantMap: Record<string, BadgeVariant> = {
    SUCCESS: 'success',
    FAILED: 'destructive',
    INSUFFICIENT_UNITS: 'warning',
    ABANDONED: 'muted',
    INTERRUPTED: 'warning',
    TENANT_SUSPENDED: 'destructive',
    TENANT_EXPIRED: 'destructive',
    BLOCKED: 'muted',
  };
  return <Badge variant={variantMap[status] ?? 'muted'}>{cfg.label}</Badge>;
}

function UnitTypeBadge({ type }: { type: string }) {
  const cfg = UNIT_TYPE_CONFIG[type as UnitType];
  if (!cfg) {
    return <Badge variant="muted">{type}</Badge>;
  }
  const Icon = cfg.icon;
  const ringMap: Record<string, string> = {
    RS: 'ring-brand-blue/20',
    AS: 'ring-brand-cyan/20',
    AIU: 'ring-brand-orange/25',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ${ringMap[type] ?? 'ring-gray-200'} ${cfg.bg} ${cfg.color}`}>
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}


function AnalyticsCards({
  pools,
  subscriptionUnits,
  userLimits,
  periodStart,
  periodEnd,
  nowMs,
}: {
  pools: AllPoolsResponse | null;
  subscriptionUnits: SubscriptionUnits | null;
  userLimits: UserLimitsResponse | null;
  /** Billing period, for the "at this rate" forecast. */
  periodStart?: string | null;
  periodEnd?: string | null;
  nowMs: number;
}) {
  // At the current daily rate, when does a unit run out? Only for a known billing period.
  const forecast = (usedRaw: number | string | null | undefined, leftRaw: number | string | null | undefined): string | null => {
    const consumed = usedRaw == null ? null : Number(usedRaw);
    const remaining = leftRaw == null ? null : Number(leftRaw);
    if (!periodStart || consumed == null || remaining == null || !Number.isFinite(consumed) || !Number.isFinite(remaining) || consumed <= 0) return null;
    const days = Math.max(1, (nowMs - new Date(periodStart).getTime()) / 86400000);
    const daysLeft = Math.floor(remaining / (consumed / days));
    const toEnd = periodEnd ? Math.ceil((new Date(periodEnd).getTime() - nowMs) / 86400000) : null;
    if (toEnd != null && daysLeft >= toEnd) return 'At this rate, lasts the rest of the period';
    if (daysLeft <= 0) return 'At this rate, runs out today';
    return `At this rate, runs out in ~${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
  };
  const unitTypes: UnitType[] = ['RS', 'AS', 'AIU'];

  const tileGradient: Record<UnitType, string> = {
    RS: 'from-brand-blue to-brand-blue-2 shadow-brand-blue/25',
    AS: 'from-brand-cyan to-brand-blue shadow-brand-cyan/25',
    AIU: 'from-brand-orange to-brand-orange-deep shadow-brand-orange/25',
  };
  const ringByType: Record<UnitType, string> = {
    RS: 'ring-brand-blue/20',
    AS: 'ring-brand-cyan/20',
    AIU: 'ring-brand-orange/25',
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {/* One card per row on phones, as the Job Openings stat cards; 2 / 3 / 5 as it widens.
          (A sideways-swiping strip hid the later cards.) */}
      {/* RU — Resume Storage card, first: the tables' order (Resume Storage, Scoring, Assessment, Interview) */}
      {(() => {
        const ru = subscriptionUnits?.RU;
        const pct = ru ? (ru.is_unlimited ? 0 : Math.min(100, Math.round(ru.percentage_used))) : 0;
        const barColor = getBarColor(pct);
        return (
          <div className="group tf-card p-4 hover:shadow-md hover:border-brand-blue/40 hover:-translate-y-0.5 transition-all motion-reduce:transition-none motion-reduce:hover:translate-y-0">
            <div className="flex items-start justify-between mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-orange text-white shadow-sm shadow-brand-orange/25 ring-1 ring-white/10">
                <Upload className="w-4 h-4" />
              </div>
              <span className="tf-badge text-2xs ring-1 ring-brand-orange/30 bg-brand-orange/10 text-brand-orange-deep">RU</span>
            </div>
            <h3 className="tf-label mb-2 truncate" title="Resumes stored right now. Goes down when resumes are deleted, unlike the Resume Storage usage counted in the tables.">Resume Storage <span className="font-normal">(stored now)</span></h3>
            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Limit</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">
                  {ru ? (ru.is_unlimited ? '∞' : ru.limit.toLocaleString()) : '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Used</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">{ru?.used?.toLocaleString() ?? '—'}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Available</p>
                <p className={`text-base max-sm:text-sm font-semibold tabular-nums truncate ${pct >= 90 ? 'text-destructive' : pct >= 70 ? 'text-brand-orange-deep' : 'text-success'}`}>
                  {ru ? (ru.is_unlimited ? '∞' : ru.available.toLocaleString()) : '—'}
                </p>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between tf-hint">
                <span>Usage</span>
                <span className={pct >= 90 ? 'text-destructive font-medium' : ''}>
                  {ru?.is_unlimited ? 'Unlimited' : `${pct}%`}
                </span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div className={`h-1.5 rounded-full transition-all ${barColor}`} style={{ width: ru?.is_unlimited ? '0%' : `${pct}%` }} />
              </div>
            </div>
          </div>
        );
      })()}

      {/* RS, AS, AIU — use subscriptionUnits (dashboard) as primary, unit pool as fallback */}
      {unitTypes.map((type) => {
        const sub = subscriptionUnits?.[type as keyof typeof subscriptionUnits] as import('@/lib/services/dashboardService').UnitAvailability | undefined;
        const pool = pools?.pools?.[type];
        const cfg = UNIT_TYPE_CONFIG[type];
        const Icon = cfg.icon;

        // Prefer subscriptionUnits data (more accurate), fall back to unit pool
        const isUnlimited = sub?.is_unlimited ?? false;
        const purchased = sub ? (isUnlimited ? null : sub.limit) : (pool?.total_allocated ?? null);
        const consumed  = sub ? sub.used : (pool?.total_consumed ?? null);
        const remaining = sub ? (isUnlimited ? null : sub.available) : (pool?.available_units ?? null);
        const pct = isUnlimited ? 0 : (sub ? Math.min(100, Math.round(sub.percentage_used)) : getUsagePct(pool?.total_consumed ?? 0, pool?.total_allocated ?? 0));
        const barColor = getBarColor(pct);

        return (
          <div key={type} className="group tf-card p-4 hover:shadow-md hover:border-brand-blue/40 hover:-translate-y-0.5 transition-all motion-reduce:transition-none motion-reduce:hover:translate-y-0">
            <div className="flex items-start justify-between mb-3">
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${tileGradient[type]} text-white shadow-sm ring-1 ring-white/10`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full ring-1 ${ringByType[type]} ${cfg.bg} ${cfg.color}`}>{type}</span>
            </div>
            <h3 className="tf-label mb-2 break-words">{cfg.label}</h3>
            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Purchased</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">{isUnlimited ? '∞' : (purchased?.toLocaleString() ?? '—')}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Consumed</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">{consumed?.toLocaleString() ?? '—'}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Remaining</p>
                <p className={`text-base max-sm:text-sm font-semibold tabular-nums truncate ${pct >= 90 ? 'text-destructive' : pct >= 70 ? 'text-brand-orange-deep' : 'text-success'}`}>
                  {isUnlimited ? '∞' : (remaining?.toLocaleString() ?? '—')}
                </p>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between tf-hint">
                <span>Usage</span>
                <span className={pct >= 90 ? 'text-destructive font-medium' : ''}>{isUnlimited ? 'Unlimited' : `${pct}%`}</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div className={`h-1.5 rounded-full transition-all ${barColor}`} style={{ width: isUnlimited ? '0%' : `${pct}%` }} />
              </div>
              {!isUnlimited && (() => {
                const f = forecast(consumed, remaining);
                return f ? <p className={`tf-hint ${/today|~[1-7] day/.test(f) ? '!text-destructive font-medium' : ''}`}>{f}</p> : null;
              })()}
            </div>
          </div>
        );
      })}

      {(() => {
        const isUnlimited = userLimits ? userLimits.max_users === -1 : false;
        const pct = userLimits && !isUnlimited ? Math.min(100, Math.round(userLimits.usage_percentage)) : 0;
        const barColor = getBarColor(pct);
        return (
          <div className="group tf-card p-4 hover:shadow-md hover:border-brand-blue/40 hover:-translate-y-0.5 transition-all motion-reduce:transition-none motion-reduce:hover:translate-y-0">
            <div className="flex items-start justify-between mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-blue-2 to-brand-blue text-white shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
                <Users className="w-4 h-4" />
              </div>
              <span className="tf-badge tf-micro-hint ring-1 ring-gray-200 bg-gray-100 dark:bg-slate-800">MAX</span>
            </div>
            <h3 className="tf-label mb-2 break-words">User Seats</h3>
            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Max Users</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">
                  {userLimits ? (isUnlimited ? '∞' : userLimits.max_users.toLocaleString()) : '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Active</p>
                <p className="tf-section-title max-sm:text-sm tabular-nums truncate">{userLimits?.current_users?.toLocaleString() ?? '—'}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate tf-micro-hint">Available</p>
                <p className={`text-base max-sm:text-sm font-semibold tabular-nums truncate ${pct >= 90 ? 'text-destructive' : pct >= 70 ? 'text-brand-orange-deep' : 'text-success'}`}>
                  {userLimits ? (isUnlimited ? '∞' : userLimits.available_slots.toLocaleString()) : '—'}
                </p>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between tf-hint">
                <span>Usage</span>
                <span className={pct >= 90 ? 'text-destructive font-medium' : ''}>
                  {isUnlimited ? 'Unlimited' : `${pct}%`}
                </span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div className={`h-1.5 rounded-full transition-all ${barColor}`} style={{ width: isUnlimited ? '0%' : `${pct}%` }} />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}


function FeatureWiseTab({
  nothingEver,
  items,
  total,
  page,
  onPageChange,
  pageSize,
  onPageSizeChange,
  isLoading,
}: {
  /** No record in any period, so the empty state doesn't point at filters. */
  nothingEver?: boolean;
  items: ConsumptionLogEntry[];
  total: number;
  page: number;
  onPageChange: (p: number) => void;
  pageSize: number;
  onPageSizeChange: (n: number) => void;
  isLoading: boolean;
}) {
  // "Dispute" on a charge opens the Unit Dispute form straight on that charge.
  const canFileDispute = useCanFileDispute();
  const [disputeFor, setDisputeFor] = useState<ConsumptionLogEntry | null>(null);
  const disputeTarget = useMemo<DisputeTarget | null>(() => disputeFor && {
    unitType: disputeFor.unit_type as DisputeTarget['unitType'],
    recordId: disputeFor.id,
    label: disputeFor.entity_name || undefined,
  }, [disputeFor]);
  const canDispute = (entry: ConsumptionLogEntry) =>
    canFileDispute && DISPUTABLE_UNITS.has(entry.unit_type) && entry.units_consumed > 0 && entry.refund_flag !== 'YES';
  const disputeButton = (entry: ConsumptionLogEntry) => (
    <Button
      variant="secondary"
      size="sm"
      onClick={(e) => { e.stopPropagation(); setDisputeFor(entry); }}
      aria-label={`Dispute ${entry.units_consumed} unit${entry.units_consumed === 1 ? '' : 's'}${entry.entity_name ? ` for ${entry.entity_name}` : ''}`}
      title="Ask for these units back if it failed because of a platform problem"
      className="!h-7 !px-2.5 !text-xs gap-1"
    >
      <Shield className="h-3.5 w-3.5" aria-hidden />
      Dispute
    </Button>
  );
  const disputeModal = (
    <FileDisputeModal
      open={!!disputeTarget}
      target={disputeTarget}
      onClose={() => setDisputeFor(null)}
    />
  );

  if (isLoading && !items.length) {
    // Feature, User, Entity, Units, Status, Balance After, Date & Time (+ action).
    return <UsageTableSkeleton cols={['w-24', 'w-24', 'w-20', 'w-12', 'w-16', 'w-20', 'w-24', ...(canFileDispute ? ['w-16'] : [])]} />;
  }

  if (!items.length) {
    return (
      <IllustratedEmptyState
        bordered={false}
        illustration={<IconTileIllustration icon={Receipt} />}
        title={nothingEver ? 'No charges yet' : 'No usage records found'}
        description={nothingEver ? 'Every charge will appear here once someone uses units.' : 'Try adjusting your filters or date range'}
      />
    );
  }

  return (
    <KeepHeight settled={!isLoading} resetKey={`${pageSize}-${total}`} className={isLoading ? 'tf-table-refreshing' : undefined} aria-busy={isLoading || undefined}>
      <p className="tf-hint px-1 pb-3">Every single charge, one row each.{canFileDispute && ' Use Dispute on a row to report a wrong charge.'}</p>
      <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th className="tf-th-cell text-left tf-th">Feature</th>
              <th className="tf-th-cell text-left tf-th">User</th>
              <th className="tf-th-cell text-left tf-th">Entity</th>
              <th className="tf-th-cell text-right tf-th">Units</th>
              <th className="tf-th-cell text-left tf-th">Status</th>
              <th className="tf-th-cell text-right tf-th">Balance After</th>
              <th className="tf-th-cell text-left tf-th">Date & Time</th>
              {canFileDispute && <th className="tf-th-cell text-right tf-th"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((entry) => (
              <tr key={entry.id} className="hover:bg-brand-blue/[0.03] transition-colors">
                <td className="tf-td">
                  <UnitTypeBadge type={entry.unit_type} />
                </td>
                <td className="tf-td">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-blue text-white shadow-sm shadow-brand-blue/25 ring-1 ring-white/10 flex-shrink-0">
                      <User className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <p className="tf-label leading-tight">{entry.user_name || '—'}</p>
                      <p className="tf-hint">{entry.user_email || '—'}</p>
                    </div>
                  </div>
                </td>
                <td className="tf-td">
                  <p className="tf-label">{entry.entity_name || '—'}</p>
                  {entry.entity_type && <p className="tf-hint capitalize">{entry.entity_type.replace(/_/g, ' ')}</p>}
                </td>
                <td className="tf-td text-right">
                  <span className="font-semibold text-gray-900">{entry.units_consumed}</span>
                </td>
                <td className="tf-td">
                  <StatusBadge status={entry.status} />
                  {entry.refund_flag === 'YES' && (
                    <Badge variant="secondary" className="ml-1">Refunded</Badge>
                  )}
                </td>
                <td className="tf-td text-right">
                  <span className="tf-label">{entry.balance_after?.toLocaleString() ?? '—'}</span>
                </td>
                <td className="tf-td">
                  <p className="tf-meta">{formatISTDate(entry.created_at)}</p>
                  <p className="tf-hint">{formatIST(entry.created_at).split(', ')[1] || ''}</p>
                </td>
                {canFileDispute && (
                  <td className="tf-td text-right">{canDispute(entry) && disputeButton(entry)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <MobileRecordList className={PHONE_CARD_TEXT}>
        {items.map((entry) => (
          <MobileRecordCard
            key={entry.id}
            actions={canDispute(entry) ? disputeButton(entry) : undefined}
            badges={
              <>
                <UnitTypeBadge type={entry.unit_type} />
                <StatusBadge status={entry.status} />
                {entry.refund_flag === 'YES' && <Badge variant="secondary">Refunded</Badge>}
              </>
            }
            title={entry.entity_name || '—'}
            meta={[
              { icon: <User className="h-3.5 w-3.5" />, label: entry.user_name || '—' },
              { label: entry.user_email || '—' },
              { icon: <Layers className="h-3.5 w-3.5" />, label: entry.entity_type ? <span className="capitalize">{entry.entity_type.replace(/_/g, ' ')}</span> : null },
            ]}
            fields={[
              { label: 'Balance After', value: entry.balance_after?.toLocaleString() ?? '—' },
              { label: 'Date & Time', value: formatIST(entry.created_at) },
            ]}
            footer={<MobileStatChip tone="info">{entry.units_consumed} units</MobileStatChip>}
          />
        ))}
      </MobileRecordList>
      {(
        <ListPagination attached minimalOnMobile currentPage={page} itemsPerPage={pageSize} totalItems={total} onPageChange={onPageChange} onItemsPerPageChange={onPageSizeChange} pageSizeOptions={[10, 25, 50, 100]} itemLabel="records" />
      )}
      {disputeModal}
    </KeepHeight>
  );
}


// Rows without a real user id (e.g. "Unknown") have no charges to filter to.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function UserWiseTab({
  nothingEver,
  data,
  page,
  onPageChange,
  pageSize,
  onPageSizeChange,
  isLoading,
  onViewCharges,
}: {
  /** No record in any period, so the empty state doesn't point at filters. */
  nothingEver?: boolean;
  data: UsersUsageResponse | null;
  page: number;
  onPageChange: (p: number) => void;
  pageSize: number;
  onPageSizeChange: (n: number) => void;
  isLoading: boolean;
  /** Opens All Charges filtered to this user. */
  onViewCharges: (userId: string) => void;
}) {
  const sort = useTableSort<'userName' | UnitKey | 'total' | 'lastUsed'>({
    descFirst: [...UNIT_KEYS, 'total', 'lastUsed'],
  });
  const handleSort = (key: Parameters<typeof sort.toggleSort>[0]) => {
    sort.toggleSort(key);
    onPageChange(1);
  };
  const tableSort = { ...sort, toggleSort: handleSort };

  // Per-user totals come from the server (same attribution as Team-Wise).
  const userMap = new Map<string, {
    userId: string;
    userName: string;
    userEmail: string;
    byType: Record<string, number>;
    total: number;
    lastUsed: string;
    isExistingUser: boolean;
  }>();
  (data?.users ?? []).forEach((row) => {
    userMap.set(row.user_id, {
      userId: row.user_id,
      userName: row.user_name || row.user_email || 'Unknown',
      userEmail: row.user_email || '—',
      byType: row.by_type as Record<string, number>,
      total: row.total,
      lastUsed: row.last_active || '',
      isExistingUser: row.is_existing_user,
    });
  });

  /* Usage, not balance: the column totals are just the users' usage added up.
     They are not reconciled to the cards above (the quota balance, which goes
     back up when units are returned) — the note under the table explains how
     the two relate, and the audit logs hold every deduction and return. */
  const columnTotals: Partial<Record<UnitKey, number>> = {};
  UNIT_KEYS.forEach((k) => {
    columnTotals[k] = (data?.users ?? []).reduce((acc, r) => acc + (r.by_type[k] ?? 0), 0);
  });
  const grandTotal = UNIT_KEYS.reduce((acc, k) => acc + (columnTotals[k] ?? 0), 0);

  const defaultOrderedUsers = Array.from(userMap.values()).sort((a, b) => {
    if (a.isExistingUser !== b.isExistingUser) {
      return a.isExistingUser ? -1 : 1;
    }
    if (b.total !== a.total) {
      return b.total - a.total;
    }
    return a.userName.localeCompare(b.userName);
  });
  const users = sortRows(defaultOrderedUsers, sort.sortKey, sort.sortDir, {
    userName: (u) => u.userName,
    RS: (u) => u.byType.RS ?? 0,
    AS: (u) => u.byType.AS ?? 0,
    AIU: (u) => u.byType.AIU ?? 0,
    RU: (u) => u.byType.RU ?? 0,
    total: (u) => u.total,
    lastUsed: (u) => u.lastUsed,
  });
  const paginatedUsers = users.slice((page - 1) * pageSize, page * pageSize);

  if (isLoading && !users.length) {
    // #, User, RU, RS, AS, AIU, Total, Last Active.
    return <UsageTableSkeleton cols={['w-6', 'w-24', 'w-14', 'w-14', 'w-14', 'w-14', 'w-14', 'w-20']} />;
  }

  if (!users.length) {
    return (
      <IllustratedEmptyState
        bordered={false}
        illustration={<IconTileIllustration icon={User} />}
        title={nothingEver ? 'No usage yet' : 'No user usage data found'}
        description={nothingEver ? 'Units used by each person will appear here.' : 'Try adjusting your filters or date range'}
      />
    );
  }

  return (
    <KeepHeight settled={!isLoading} resetKey={`${pageSize}-${users.length}`} className={isLoading ? 'tf-table-refreshing' : undefined} aria-busy={isLoading || undefined}>
      <p className="tf-hint px-1 pb-3">Units used by each person in this period.</p>
      {/* Below lg: one card per user — name + total, the 4-unit breakdown,
          then last active. */}
      <MobileRecordList className={`p-3 ${PHONE_CARD_TEXT}`}>
        {paginatedUsers.map((u) => (
          <MobileRecordCard
            key={u.userId}
            title={
              <span className="flex min-w-0 items-center gap-2">
                <NameAvatar name={u.userName} fallback={u.userEmail} userId={u.userId} size="sm" />
                <span className="min-w-0 truncate">{u.userName}</span>
              </span>
            }
            meta={[
              { icon: <User className="h-3.5 w-3.5" />, label: u.userEmail },
              { icon: <Clock className="h-3.5 w-3.5" />, label: u.lastUsed ? `Last active ${formatIST(u.lastUsed)}` : 'No activity yet' },
            ]}
            footer={
              <>
                <UnitChips values={u.byType} />
                {UUID_RE.test(u.userId) && (
                  <button type="button" onClick={() => onViewCharges(u.userId)} className="text-xs font-semibold text-brand-blue hover:underline">
                    View charges
                  </button>
                )}
              </>
            }
          />
        ))}
      </MobileRecordList>

      {/* Clear-sort bar — only while a column is sorted (desktop table). */}
      {sort.sortKey && (
        <div className="hidden items-center justify-end border-b border-gray-100 px-4 py-2 lg:flex">
          <ClearSortChip sort={sort} labels={{ userName: 'User', RS: 'Resume Scoring', AS: 'AI Assessment', AIU: 'AI Interview', RU: 'Resume Storage', total: 'Total', lastUsed: 'Last Active' }} onClear={() => { sort.clearSort?.(); onPageChange(1); }} />
        </div>
      )}
      <div className="hidden overflow-x-auto tf-table-shell lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th className="tf-th-cell text-left tf-th">#</th>
              <th aria-sort={ariaSort(tableSort, 'userName')} className="tf-th-cell text-left tf-th">
                <SortableHeader label="User" column="userName" sort={tableSort} />
              </th>
              {CONSUMPTION_COLUMNS.map((column) => {
                const Icon = column.icon;
                const key = column.key as UnitKey;
                return (
                  <th key={column.key} aria-sort={ariaSort(tableSort, key)} className="tf-th-cell text-right tf-th tf-wrap">
                    <SortableHeader
                      label={
                        <span className="inline-flex items-center gap-1">
                          <Icon className={`w-3.5 h-3.5 ${column.iconClass}`} />
                          {column.label}
                        </span>
                      }
                      column={key}
                      sort={tableSort}
                      align="right"
                    />
                  </th>
                );
              })}
              <th aria-sort={ariaSort(tableSort, 'total')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="Total" column="total" sort={tableSort} align="right" />
              </th>
              <th aria-sort={ariaSort(tableSort, 'lastUsed')} className="tf-th-cell text-left tf-th">
                <SortableHeader label="Last Active" column="lastUsed" sort={tableSort} />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedUsers.map((u, idx) => (
              <tr key={u.userId} className="hover:bg-brand-blue/[0.03] transition-colors">
                <td className="tf-td tf-caption">{(page - 1) * pageSize + idx + 1}</td>
                <td className="tf-td">
                  <div className="flex items-center gap-2">
                    <NameAvatar name={u.userName} fallback={u.userEmail} userId={u.userId} size="sm" />
                    <div>
                      <p className="tf-label">{u.userName}</p>
                      <p className="tf-hint">{u.userEmail}</p>
                      {UUID_RE.test(u.userId) && (
                        <button
                          type="button"
                          onClick={() => onViewCharges(u.userId)}
                          aria-label={`View charges for ${u.userName || u.userEmail}`}
                          className="text-xs font-semibold text-brand-blue hover:underline"
                        >
                          View charges
                        </button>
                      )}
                    </div>
                  </div>
                </td>
                {CONSUMPTION_COLUMNS.map((column) => (
                  <td key={column.key} className="tf-td text-right text-gray-700 font-medium">
                    {u.byType[column.key]?.toLocaleString() || '—'}
                  </td>
                ))}
                <td className="tf-td text-right">
                  <span className="font-bold text-brand-blue">{u.total.toLocaleString()}</span>
                </td>
                <td className="tf-td tf-meta">{u.lastUsed ? formatIST(u.lastUsed) : '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-gray-200 bg-white">
              <td className="tf-td" />
              <td className="tf-td">
                <p className="tf-label">Total</p>
                <p className="tf-hint">Units used by these users</p>
              </td>
              {CONSUMPTION_COLUMNS.map((column) => (
                <td key={column.key} className="tf-td text-right font-semibold text-gray-900">
                  {(columnTotals[column.key as UnitKey] ?? 0).toLocaleString()}
                </td>
              ))}
              <td className="tf-td text-right">
                <span className="font-bold text-brand-blue">{grandTotal.toLocaleString()}</span>
              </td>
              <td className="tf-td" />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mx-4 my-3 flex gap-2.5 rounded-lg border border-brand-blue/15 bg-brand-blue/[0.04] px-3 py-2.5 text-xs text-gray-600 dark:border-blue-400/20 dark:bg-blue-400/[0.06] dark:text-slate-300">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-blue" aria-hidden="true" />
        <div className="space-y-1">
          <p>
            This table counts every unit used. The cards above show your balance, which goes back up when a unit is
            returned (for example, a deleted resume), so the two may not match. Returns are listed under Balance Changes.
          </p>
        </div>
      </div>
      {(
        <ListPagination attached minimalOnMobile currentPage={page} itemsPerPage={pageSize} totalItems={users.length} onPageChange={onPageChange} onItemsPerPageChange={onPageSizeChange} pageSizeOptions={[10, 25, 50, 100]} itemLabel="users" />
      )}
    </KeepHeight>
  );
}


function TeamWiseTab({
  teamsData,
  page,
  onPageChange,
  pageSize,
  onPageSizeChange,
  startDate,
  endDate,
  isBilling,
  isLoading,
  searchQuery,
}: {
  teamsData: AllTeamsUsageSummary | null;
  page: number;
  onPageChange: (p: number) => void;
  pageSize: number;
  onPageSizeChange: (n: number) => void;
  startDate: string;
  endDate: string;
  isBilling?: boolean;
  isLoading: boolean;
  /** Name search in use: an empty list then means "no match", not "no data". */
  searchQuery?: string;
}) {
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const sort = useTableSort<'team_name' | UnitKey>({
    descFirst: [...UNIT_KEYS],
  });
  const handleSort = (key: Parameters<typeof sort.toggleSort>[0]) => {
    sort.toggleSort(key);
    onPageChange(1);
  };
  const tableSort = { ...sort, toggleSort: handleSort };

  if (isLoading && !teamsData?.teams?.length) {
    return <UsageTableSkeleton cols={['w-6', 'w-28', 'w-14', 'w-14', 'w-14', 'w-14']} />;
  }

  if (!teamsData?.teams?.length) {
    if (searchQuery) {
      return <IllustratedEmptyState bordered={false} illustration={<IconTileIllustration icon={UsersRound} />} title="No teams match your search" description={`Nothing found for "${searchQuery}". Try another name.`} />;
    }
    return (
      <IllustratedEmptyState
        bordered={false}
        illustration={<IconTileIllustration icon={UsersRound} />}
        title="No team usage data found"
        description="Teams data will appear once team members start using features"
      />
    );
  }

  const totalTeams = teamsData.teams.length;
  const sortedTeams = sortRows(teamsData.teams, sort.sortKey, sort.sortDir, {
    team_name: (t) => t.team_name,
    RS: (t) => t.by_type?.RS?.total_consumed ?? 0,
    AS: (t) => t.by_type?.AS?.total_consumed ?? 0,
    AIU: (t) => t.by_type?.AIU?.total_consumed ?? 0,
    RU: (t) => t.by_type?.RU?.total_consumed ?? 0,
  });
  const paginatedTeams = sortedTeams.slice((page - 1) * pageSize, page * pageSize);
  const unitsOf = (t: (typeof teamsData.teams)[number]) => ({
    RS: t.by_type?.RS?.total_consumed ?? 0,
    AS: t.by_type?.AS?.total_consumed ?? 0,
    AIU: t.by_type?.AIU?.total_consumed ?? 0,
    RU: t.by_type?.RU?.total_consumed ?? 0,
  });
  const grandTotals = teamsData.teams.reduce(
    (sum, t) => {
      const u = unitsOf(t);
      return { RS: sum.RS + u.RS, AS: sum.AS + u.AS, AIU: sum.AIU + u.AIU, RU: sum.RU + u.RU };
    },
    { RS: 0, AS: 0, AIU: 0, RU: 0 },
  );

  return (
    <KeepHeight settled={!isLoading} resetKey={`${pageSize}-${teamsData?.teams?.length}`} className={isLoading ? 'tf-table-refreshing' : undefined} aria-busy={isLoading || undefined}>
      <p className="tf-hint px-1 pb-3">Units used by each team in this period, with JDs and assessments created.</p>
      {/* Below lg: one card per team. Tap to open its members (also cards);
          a totals card closes the list. */}
      <div className={`tf-record-list p-3 lg:hidden ${PHONE_CARD_TEXT}`}>
        {paginatedTeams.map((team) => {
          const units = unitsOf(team);
          const isExpanded = expandedTeamId === team.team_id;
          return (
            <div key={team.team_id} className="space-y-2">
              <MobileRecordCard
                selected={isExpanded}
                onClick={() => setExpandedTeamId(isExpanded ? null : team.team_id)}
                title={
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15">
                      <UsersRound className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 truncate">{team.team_name || 'Unnamed Team'}</span>
                  </span>
                }
                footer={
                  <>
                    <UnitChips values={units} />
                  </>
                }
                actions={
                  <IconButton bare label={isExpanded ? 'Hide team members' : 'Show team members'}
                    type="button"
                    onClick={() => setExpandedTeamId(isExpanded ? null : team.team_id)}
                    aria-expanded={isExpanded}
                    className="tf-icon-btn-outline"
                  >
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-brand-blue' : ''}`} />
                  </IconButton>
                }
              />
              {isExpanded && (
                <div className="rounded-xl bg-brand-blue/[0.03] p-2">
                  <InlineTeamMembersUsage
                    teamId={team.team_id}
                    teamName={team.team_name || 'Unnamed Team'}
                    startDate={startDate}
                    endDate={endDate}
                    isBilling={isBilling}
                  />
                </div>
              )}
            </div>
          );
        })}
        <div className="space-y-2 rounded-xl bg-gray-50 px-3 py-3 sm:px-4 dark:bg-slate-800/40">
          <p className="tf-eyebrow">
            {totalTeams} team{totalTeams !== 1 ? 's' : ''} total
          </p>
          <UnitBreakdown values={grandTotals} />
        </div>
      </div>

      {/* Clear-sort bar — only while a column is sorted (desktop table). */}
      {sort.sortKey && (
        <div className="hidden items-center justify-end border-b border-gray-100 px-4 py-2 lg:flex">
          <ClearSortChip sort={sort} labels={{ team_name: 'Team', RS: 'Resume Scoring', AS: 'AI Assessment', AIU: 'AI Interview', RU: 'Resume Storage' }} onClear={() => { sort.clearSort?.(); onPageChange(1); }} />
        </div>
      )}
      <div className="hidden overflow-x-auto tf-table-shell lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th className="tf-th-cell text-left tf-th">#</th>
              <th aria-sort={ariaSort(tableSort, 'team_name')} className="tf-th-cell text-left tf-th">
                <SortableHeader label="Team" column="team_name" sort={tableSort} />
              </th>
              {CONSUMPTION_COLUMNS.map((column) => {
                const Icon = column.icon;
                const key = column.key as UnitKey;
                return (
                  <th key={column.key} aria-sort={ariaSort(tableSort, key)} className="tf-th-cell text-right tf-th tf-wrap">
                    <SortableHeader
                      label={
                        <span className="inline-flex items-center gap-1">
                          <Icon className={`w-3.5 h-3.5 ${column.iconClass}`} />
                          {column.label}
                        </span>
                      }
                      column={key}
                      sort={tableSort}
                      align="right"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedTeams.map((team, idx) => {
              const rsConsumed = team.by_type?.RS?.total_consumed ?? 0;
              const asConsumed = team.by_type?.AS?.total_consumed ?? 0;
              const aiuConsumed = team.by_type?.AIU?.total_consumed ?? 0;
              const ruConsumed = team.by_type?.RU?.total_consumed ?? 0;
              const totalConsumed = rsConsumed + asConsumed + aiuConsumed + ruConsumed;
              const isExpanded = expandedTeamId === team.team_id;
              return (
                <React.Fragment key={team.team_id}>
                  <tr {...clickableRowProps}
                    className={`hover:bg-brand-blue/[0.03] transition-colors cursor-pointer ${isExpanded ? 'bg-brand-blue/[0.04]' : ''}`}
                    onClick={() => setExpandedTeamId(isExpanded ? null : team.team_id)}
                  >
                    <td className="tf-td tf-caption">{(page - 1) * pageSize + idx + 1}</td>
                    <td className="tf-td">
                      <div className="flex items-center gap-2">
                        <IconButton bare label={isExpanded ? 'Collapse team users' : 'Expand team users'}
                          type="button"
                          className="text-gray-500 hover:text-brand-blue transition-colors"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </IconButton>
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 flex-shrink-0">
                          <UsersRound className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="tf-label">{team.team_name || 'Unnamed Team'}</p>
                          <p className="tf-hint">{totalConsumed.toLocaleString()} units total</p>
                        </div>
                      </div>
                    </td>
                    <td className="tf-td text-right text-gray-700 font-medium">{ruConsumed ? ruConsumed.toLocaleString() : '—'}</td>
                    <td className="tf-td text-right text-gray-700 font-medium">{rsConsumed ? rsConsumed.toLocaleString() : '—'}</td>
                    <td className="tf-td text-right text-gray-700 font-medium">{asConsumed ? asConsumed.toLocaleString() : '—'}</td>
                    <td className="tf-td text-right text-gray-700 font-medium">{aiuConsumed ? aiuConsumed.toLocaleString() : '—'}</td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-gradient-to-b from-brand-blue/[0.03] to-slate-50/70 dark:to-gray-900/70">
                      <td colSpan={6} className="tf-td">
                        <InlineTeamMembersUsage
                          teamId={team.team_id}
                          teamName={team.team_name || 'Unnamed Team'}
                          startDate={startDate}
                          endDate={endDate}
                          isBilling={isBilling}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
          <tfoot>
            {/* Totals: plain and calm — the column headers already carry the unit colours. */}
            <tr className="border-t border-gray-200 bg-gray-50">
              <td className="tf-td" colSpan={2}>
                <span className="tf-eyebrow">{teamsData.teams.length} team{teamsData.teams.length !== 1 ? 's' : ''} total</span>
              </td>
              {UNIT_KEYS.map((key) => (
                <td key={key} className="tf-td text-right tf-row-title tabular-nums">
                  {grandTotals[key].toLocaleString()}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {(
        <ListPagination attached minimalOnMobile currentPage={page} itemsPerPage={pageSize} totalItems={totalTeams} onPageChange={onPageChange} onItemsPerPageChange={onPageSizeChange} pageSizeOptions={[10, 25, 50, 100]} itemLabel="teams" />
      )}
    </KeepHeight>
  );
}

function InlineTeamMembersUsage({
  teamId,
  teamName,
  startDate,
  endDate,
  isBilling,
}: {
  teamId: string;
  teamName: string;
  startDate: string;
  endDate: string;
  isBilling?: boolean;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membersUsage, setMembersUsage] = useState<TeamMembersUsageSummary | null>(null);
  const sort = useTableSort<'user_name' | UnitKey | 'total' | 'last_activity'>({
    descFirst: [...UNIT_KEYS, 'total', 'last_activity'],
  });

  useEffect(() => {
    let isMounted = true;

    const loadMembersUsage = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await teamService.getTeamMembersUsage(teamId, startDate, endDate, isBilling ? 'billing' : undefined);
        if (isMounted) {
          setMembersUsage(data);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err?.response?.data?.detail?.message || err?.message || 'Failed to load team user usage');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadMembersUsage();

    return () => {
      isMounted = false;
    };
  }, [endDate, startDate, teamId, isBilling]);

  if (isLoading) {
    return (
      <div className="tf-card-soft overflow-hidden" aria-busy="true" aria-label="Loading team users usage">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-lg sm:h-9 sm:w-9" />
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="hidden h-3 w-44 sm:block" />
            </div>
          </div>
          <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
        </div>
        <div className="divide-y divide-gray-100">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3 sm:px-4">
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-36 max-w-full" />
                <Skeleton className="h-3 w-48 max-w-full" />
              </div>
              <div className="hidden items-center gap-6 lg:flex">
                {Array.from({ length: 5 }).map((__, j) => (
                  <Skeleton key={j} className="h-3.5 w-10" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive-line bg-destructive-subtle px-4 py-3 text-sm text-destructive ring-1 ring-destructive-line">
        {error}
      </div>
    );
  }

  const memberUnits = (m: TeamMembersUsageSummary['members'][number], key: UnitKey) =>
    m.by_type?.[key]?.total_consumed ?? 0;
  const members = sortRows(membersUsage?.members || [], sort.sortKey, sort.sortDir, {
    user_name: (m) => m.user_name,
    RS: (m) => memberUnits(m, 'RS'),
    AS: (m) => memberUnits(m, 'AS'),
    AIU: (m) => memberUnits(m, 'AIU'),
    RU: (m) => memberUnits(m, 'RU'),
    total: (m) => UNIT_KEYS.reduce((sum, key) => sum + memberUnits(m, key), 0),
    last_activity: (m) => m.last_activity,
  });

  if (!members.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 tf-body-muted shadow-sm">
        No usage found for users in {teamName} during the selected date range.
      </div>
    );
  }

  return (
    <div className="tf-card-soft overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 sm:h-9 sm:w-9">
            <UsersRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate tf-row-title sm:text-base">{teamName} Users</p>
            <p className="hidden tf-meta sm:block">Usage details for team members</p>
          </div>
        </div>
        <span className="tf-badge shrink-0 text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20">{members.length} user{members.length !== 1 ? 's' : ''}</span>
      </div>

      <MobileRecordList className={`p-3 ${PHONE_CARD_TEXT}`}>
        {members.map((member) => {
          const values = {
            RS: member.by_type?.RS?.total_consumed ?? 0,
            AS: member.by_type?.AS?.total_consumed ?? 0,
            AIU: member.by_type?.AIU?.total_consumed ?? 0,
            RU: member.by_type?.RU?.total_consumed ?? 0,
          };
          return (
            <MobileRecordCard
              key={member.user_id}
              title={
                <span className="flex min-w-0 items-center gap-2">
                  <NameAvatar name={member.user_name} fallback={member.user_email} userId={member.user_id} size="sm" />
                  <span className="min-w-0 truncate">{member.user_name || 'Unknown User'}</span>
                </span>
              }
              meta={[
                { icon: member.last_activity ? <Clock className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />, label: member.last_activity ? `Last active ${formatIST(member.last_activity)}` : member.user_email || '—' },
              ]}
              footer={
                <>
                  <UnitChips values={values} />
                </>
              }
            />
          );
        })}
      </MobileRecordList>

      {/* Clear-sort bar — only while a column is sorted (desktop table). */}
      {sort.sortKey && (
        <div className="hidden items-center justify-end border-b border-gray-100 px-4 py-2 lg:flex">
          <ClearSortChip sort={sort} labels={{ user_name: 'User', RS: 'Resume Scoring', AS: 'AI Assessment', AIU: 'AI Interview', RU: 'Resume Storage', total: 'Total', last_activity: 'Last Active' }} onClear={() => { sort.clearSort?.(); }} />
        </div>
      )}
      <div className="hidden overflow-x-auto tf-table-shell lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th aria-sort={ariaSort(sort, 'user_name')} className="tf-th-cell text-left tf-th">
                <SortableHeader label="User" column="user_name" sort={sort} />
              </th>
              <th aria-sort={ariaSort(sort, 'RU')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="Resume Storage" column="RU" sort={sort} align="right" />
              </th>
              <th aria-sort={ariaSort(sort, 'RS')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="Resume Scoring" column="RS" sort={sort} align="right" />
              </th>
              <th aria-sort={ariaSort(sort, 'AS')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="AI Assessment" column="AS" sort={sort} align="right" />
              </th>
              <th aria-sort={ariaSort(sort, 'AIU')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="AI Interview" column="AIU" sort={sort} align="right" />
              </th>
              <th aria-sort={ariaSort(sort, 'total')} className="tf-th-cell text-right tf-th">
                <SortableHeader label="Total" column="total" sort={sort} align="right" />
              </th>
              <th aria-sort={ariaSort(sort, 'last_activity')} className="tf-th-cell text-left tf-th">
                <SortableHeader label="Last Active" column="last_activity" sort={sort} />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {members.map((member) => {
              const rs = member.by_type?.RS?.total_consumed ?? 0;
              const as = member.by_type?.AS?.total_consumed ?? 0;
              const aiu = member.by_type?.AIU?.total_consumed ?? 0;
              const ru = member.by_type?.RU?.total_consumed ?? 0;
              const total = rs + as + aiu + ru;
              return (
                <tr key={member.user_id} className="hover:bg-brand-blue/[0.03] transition-colors">
                  <td className="tf-td">
                    <div className="flex items-center gap-2">
                      <NameAvatar name={member.user_name} fallback={member.user_email} userId={member.user_id} size="sm" />
                      <div>
                        <p className="tf-label">{member.user_name || 'Unknown User'}</p>
                        <p className="tf-hint">{member.user_email || '—'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="tf-td text-right text-gray-700 font-medium">{ru ? ru.toLocaleString() : '—'}</td>
                  <td className="tf-td text-right text-gray-700 font-medium">{rs ? rs.toLocaleString() : '—'}</td>
                  <td className="tf-td text-right text-gray-700 font-medium">{as ? as.toLocaleString() : '—'}</td>
                  <td className="tf-td text-right text-gray-700 font-medium">{aiu ? aiu.toLocaleString() : '—'}</td>
                  <td className="tf-td text-right font-bold text-brand-blue">{total.toLocaleString()}</td>
                  <td className="tf-td tf-meta">{member.last_activity ? formatIST(member.last_activity) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}


// Balance Changes: one plain label per adjustment type. "positive" = units put back into the pool (+).
const BALANCE_CHANGE_TYPES: Record<string, { label: string; variant: BadgeVariant; positive: boolean }> = {
  INIT: { label: 'Plan started', variant: 'muted', positive: true },
  REPLENISH: { label: 'Plan renewed', variant: 'default', positive: true },
  UPGRADE: { label: 'Plan upgraded', variant: 'secondary', positive: true },
  ADD_ON: { label: 'Add-on purchased', variant: 'success', positive: true },
  REFUND: { label: 'Refunded', variant: 'secondary', positive: true },
  ADJUST_ADD: { label: 'Units added', variant: 'success', positive: true },
  ADJUST_DEDUCT: { label: 'Units removed', variant: 'destructive', positive: false },
  EXPIRE: { label: 'Units expired', variant: 'muted', positive: false },
};
const balanceChangeType = (action: string) =>
  BALANCE_CHANGE_TYPES[action] ?? { label: action, variant: 'muted' as BadgeVariant, positive: false };
const signedUnits = (entry: AdjustmentLogEntry) =>
  `${balanceChangeType(entry.action_type).positive ? '+' : '−'}${Math.abs(entry.units_amount).toLocaleString()}`;

function RefundsTab({
  nothingEver,
  items,
  total,
  page,
  onPageChange,
  pageSize,
  onPageSizeChange,
  isLoading,
  unavailable,
}: {
  /** No record in any period, so the empty state doesn't point at filters. */
  nothingEver?: boolean;
  items: AdjustmentLogEntry[];
  total: number;
  page: number;
  onPageChange: (p: number) => void;
  pageSize: number;
  onPageSizeChange: (n: number) => void;
  isLoading: boolean;
  unavailable?: boolean;
}) {


  if (isLoading && !items.length) {
    return <UsageTableSkeleton cols={['w-20', 'w-20', 'w-12', 'w-14', 'w-24', 'w-28', 'w-20']} />;
  }

  if (unavailable) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Balance Changes Not Yet Available"
        description="This feature requires a database migration that hasn't been applied to your tenant yet. Please contact your system administrator."
      />
    );
  }

  if (!items.length) {
    return (
      <IllustratedEmptyState
        bordered={false}
        illustration={<IconTileIllustration icon={Coins} />}
        title={nothingEver ? 'No balance changes yet' : 'No balance changes in this period'}
        description="Plan renewals, add-ons, refunds and expired units will appear here"
      />
    );
  }

  return (
    <KeepHeight settled={!isLoading} resetKey={`${pageSize}-${total}`} className={isLoading ? 'tf-table-refreshing' : undefined} aria-busy={isLoading || undefined}>
      <p className="tf-hint px-1 pb-3">Every time your unit balance changed outside normal usage: plan renewals, add-ons, refunds, manual changes and expired units.</p>
      <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th className="tf-th-cell text-left tf-th">Type</th>
              <th className="tf-th-cell text-left tf-th">Feature</th>
              <th className="tf-th-cell text-right tf-th">Units</th>
              <th className="tf-th-cell text-right tf-th">Balance after</th>
              <th className="tf-th-cell text-left tf-th">By</th>
              <th className="tf-th-cell text-left tf-th">Reason</th>
              <th className="tf-th-cell text-left tf-th">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((entry) => {
              const acfg = balanceChangeType(entry.action_type);
              return (
                <tr key={entry.id} className="hover:bg-brand-blue/[0.03] transition-colors">
                  <td className="tf-td">
                    <Badge variant={acfg.variant}>{acfg.label}</Badge>
                  </td>
                  <td className="tf-td">
                    <UnitTypeBadge type={entry.unit_type} />
                  </td>
                  <td className="tf-td text-right">
                    <span className={`font-bold ${acfg.positive ? 'text-success' : 'text-destructive'}`}>
                      {signedUnits(entry)}
                    </span>
                  </td>
                  <td className="tf-td text-right" title={`Before: ${entry.balance_before.toLocaleString()} → After: ${entry.balance_after.toLocaleString()}`}>
                    <p className="tf-label">{entry.balance_after.toLocaleString()}</p>
                    <p className="tf-hint">was {entry.balance_before.toLocaleString()}</p>
                  </td>
                  <td className="tf-td">
                    <p className="tf-body">{entry.actor_name || entry.actor_email || '—'}</p>
                    <p className="tf-hint capitalize">{entry.actor_type?.toLowerCase()}</p>
                  </td>
                  <td className="tf-td">
                    <p className="tf-body-secondary max-w-[200px] truncate" title={entry.reason}>{entry.reason}</p>
                    {entry.notes && <p className="tf-hint truncate max-w-[200px]" title={entry.notes}>{entry.notes}</p>}
                  </td>
                  <td className="tf-td tf-meta whitespace-nowrap">{formatISTDate(entry.created_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <MobileRecordList>
        {items.map((entry) => {
          const acfg = balanceChangeType(entry.action_type);
          return (
            <MobileRecordCard
              key={entry.id}
              badges={
                <>
                  <Badge variant={acfg.variant}>{acfg.label}</Badge>
                  <UnitTypeBadge type={entry.unit_type} />
                </>
              }
              title={<span title={entry.reason}>{entry.reason}</span>}
              meta={[
                { icon: <User className="h-3.5 w-3.5" />, label: entry.actor_name || entry.actor_email || '—' },
                { icon: <Shield className="h-3.5 w-3.5" />, label: entry.actor_type ? <span className="capitalize">{entry.actor_type.toLowerCase()}</span> : null },
              ]}
              fields={[
                { label: 'Notes', value: entry.notes },
                { label: 'Balance', value: `${entry.balance_before.toLocaleString()} → ${entry.balance_after.toLocaleString()}` },
                { label: 'Date', value: formatISTDate(entry.created_at) },
              ]}
              footer={
                <MobileStatChip tone={acfg.positive ? 'success' : 'danger'}>
                  {signedUnits(entry)} units
                </MobileStatChip>
              }
            />
          );
        })}
      </MobileRecordList>
      {(
        <ListPagination attached minimalOnMobile currentPage={page} itemsPerPage={pageSize} totalItems={total} onPageChange={onPageChange} onItemsPerPageChange={onPageSizeChange} pageSizeOptions={[10, 25, 50, 100]} itemLabel="entries" />
      )}
    </KeepHeight>
  );
}


export default function UsageHistory() {
  const { user, isTenantAdmin } = useAuth();
  const today = useMemo(() => new Date(), []);
  const defaultStartDate = useMemo(
    () => formatDateForInput(new Date(today.getFullYear(), today.getMonth(), 1)),
    [today]
  );
  const defaultEndDate = useMemo(() => formatDateForInput(today), [today]);

  const [activeTab, setActiveTab] = useState<TabId>('user');
  // "See all" on the Top users card scrolls here.
  const usageTableRef = useRef<HTMLDivElement>(null);

  const [startDateInput, setStartDateInput] = useState<string>('');
  const [endDateInput, setEndDateInput] = useState<string>('');
  // Default = the cards' period, so the table adds up to the cards on arrival.
  const [quickPeriod, setQuickPeriod] = useState<string>('billing');
  // Feature filter: shown (and applied) on All Charges and Balance Changes only.
  const [filterUnitType, setFilterUnitType] = useState<UnitType | 'RU' | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  // All Charges only: one user, and a text search (candidate / JD / file, user name or email).
  const [filterUserId, setFilterUserId] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const debouncedSearch = useDebounce(searchInput.trim(), 350);
  // Balance Changes only: one change type.
  const [filterChangeType, setFilterChangeType] = useState<string>('all');
  // User-Wise / Team-Wise: name search over the loaded rows (no server call).
  const [listSearch, setListSearch] = useState<string>('');
  // "How Usage History works" panel: closed by default, opened from its header.
  const [guideOpen, setGuideOpen] = useState(false);

  const [featurePage, setFeaturePage] = useState(1);
  const [userPage, setUserPage] = useState(1);
  const [teamPage, setTeamPage] = useState(1);
  const [refundsPage, setRefundsPage] = useState(1);

  const [pools, setPools] = useState<AllPoolsResponse | null>(null);
  const [consumptionItems, setConsumptionItems] = useState<ConsumptionLogEntry[]>([]);
  const [consumptionTotal, setConsumptionTotal] = useState(0);
  const [teamsData, setTeamsData] = useState<AllTeamsUsageSummary | null>(null);
  const [adjustmentItems, setAdjustmentItems] = useState<AdjustmentLogEntry[]>([]);
  const [adjustmentTotal, setAdjustmentTotal] = useState(0);
  const [existingUsers, setExistingUsers] = useState<ExistingUser[]>([]);
  const [usersUsage, setUsersUsage] = useState<UsersUsageResponse | null>(null);
  // What User-Wise / Team-Wise show (and export): the loaded rows narrowed by the name search.
  const listQuery = listSearch.trim().toLowerCase();
  const shownUsersUsage = useMemo(() => (
    usersUsage && listQuery
      ? { ...usersUsage, users: usersUsage.users.filter((u) => `${u.user_name ?? ''} ${u.user_email ?? ''}`.toLowerCase().includes(listQuery)) }
      : usersUsage
  ), [usersUsage, listQuery]);
  const shownTeamsData = useMemo(() => (
    teamsData && listQuery
      ? { ...teamsData, teams: teamsData.teams.filter((t) => (t.team_name ?? '').toLowerCase().includes(listQuery)) }
      : teamsData
  ), [teamsData, listQuery]);
  // Tab flags start true: each tab's first render comes before its load effect,
  // so it would otherwise flash its empty state.
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [billingPeriod, setBillingPeriod] = useState<{ start: string; end: string | null } | null>(null);
  const usersSeqRef = useRef(0);
  const [subscriptionUnits, setSubscriptionUnits] = useState<SubscriptionUnits | null>(null);
  const [userLimits, setUserLimits] = useState<UserLimitsResponse | null>(null);

  const [isLoadingPools, setIsLoadingPools] = useState(true);
  const [isLoadingConsumption, setIsLoadingConsumption] = useState(true);
  const [isLoadingTeams, setIsLoadingTeams] = useState(true);
  const [isLoadingAdjustments, setIsLoadingAdjustments] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  const [showExportModal, setShowExportModal] = useState(false);

  /* Bumped by every loadConsumption / loadPoolData run, so only the latest
     request applies. The By Feature and By User tabs share the consumption
     state, and the mount loads run with defaults before the saved filters
     and dates are restored — an older response landing last used to show
     the other tab's rows / totals or the default period's numbers. Declared
     here, above the access guard's early return, with the other hooks. */
  const consumptionSeqRef = useRef(0);
  const poolSeqRef = useRef(0);

  /* Whether the account has any charge / balance change at all, in any period.
     Asked (one row, no dates) only when a tab comes back empty: an empty billing
     period alone must keep the Period filter, or older usage is out of reach. */
  const [everHad, setEverHad] = useState<{ charges?: boolean; changes?: boolean }>({});
  const checkEverHad = useCallback(async (kind: 'charges' | 'changes', tenantId?: string) => {
    try {
      const res = kind === 'charges'
        ? await unitPoolService.getConsumptionHistory({ limit: 1, offset: 0 })
        : await unitPoolService.getAdjustmentHistory(tenantId ?? '', { limit: 1, offset: 0 });
      setEverHad((prev) => ({ ...prev, [kind]: res.total > 0 }));
    } catch { /* not known: the filters stay */ }
  }, []);

  // ── Computed date range (memoized to prevent infinite effect loops) ────────
  const { dateStart, dateEnd } = useMemo(() => {
    const start = startDateInput ? new Date(startDateInput) : null;
    const end = endDateInput ? new Date(endDateInput) : null;

    if (start && end && start > end) {
      return { dateStart: end, dateEnd: end };
    }

    return {
      dateStart: start ?? new Date(defaultStartDate),
      dateEnd: end ?? new Date(defaultEndDate),
    };
  }, [defaultEndDate, defaultStartDate, endDateInput, startDateInput]);

  // Team-Wise range. With no dates ("All Time") the team endpoints used to fall
  // back to the last 30 days (team list) / this month (member breakdown).
  const teamRangeStart = startDateInput || ALL_TIME_START;
  const teamRangeEnd = endDateInput || defaultEndDate;

  // Persist scroll + view state so returning to Usage History lands the user
  // where they left off. Re-detect the scroll container when the active tab
  // flips (each tab renders a differently-sized table). Per-tab page numbers and
  // the page size are persisted too; the page resets below use
  // useResetPageOnChange, so the restore itself doesn't wipe them.
  const rootRef = useScrollRestoration('org-usage-history', !isLoadingPools, [activeTab]);
  const listStateRestored = useListStatePersistence(
    'org-usage-history',
    { activeTab, startDateInput, endDateInput, quickPeriod, filterStatus, filterUnitType, filterUserId, searchInput, filterChangeType, listSearch, featurePage, userPage, teamPage, refundsPage, pageSize },
    (s) => {
      if (s.activeTab === 'feature' || s.activeTab === 'user' || s.activeTab === 'team' || s.activeTab === 'refunds') {
        setActiveTab(s.activeTab as TabId);
      }
      if (typeof s.startDateInput === 'string') setStartDateInput(s.startDateInput);
      if (typeof s.endDateInput === 'string') setEndDateInput(s.endDateInput);
      if (typeof s.quickPeriod === 'string') setQuickPeriod(s.quickPeriod);
      if (typeof s.filterStatus === 'string') setFilterStatus(s.filterStatus);
      if (s.filterUnitType === 'all' || s.filterUnitType === 'RU' || s.filterUnitType === 'RS' || s.filterUnitType === 'AS' || s.filterUnitType === 'AIU') setFilterUnitType(s.filterUnitType);
      if (typeof s.filterUserId === 'string') setFilterUserId(s.filterUserId);
      if (typeof s.searchInput === 'string') setSearchInput(s.searchInput);
      if (typeof s.filterChangeType === 'string') setFilterChangeType(s.filterChangeType);
      if (typeof s.listSearch === 'string') setListSearch(s.listSearch);
      if (typeof s.featurePage === 'number' && s.featurePage >= 1) setFeaturePage(s.featurePage);
      if (typeof s.userPage === 'number' && s.userPage >= 1) setUserPage(s.userPage);
      if (typeof s.teamPage === 'number' && s.teamPage >= 1) setTeamPage(s.teamPage);
      if (typeof s.refundsPage === 'number' && s.refundsPage >= 1) setRefundsPage(s.refundsPage);
      if (typeof s.pageSize === 'number' && s.pageSize >= 1) setPageSize(s.pageSize);
    },
  );

  // ── Access guard ─────────────────────────────────────────────────────────
  // Owner only (user decision 2026-11-10): the same rule as the route
  // (lib/navigation/routeAccess.ts) and the tab (OrganizationTabs.tsx). The
  // backend only serves company-wide usage to the owner.
  if (!isTenantAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60dvh] text-center p-8">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue/10 ring-1 ring-brand-blue/15 mb-4">
          <Shield className="w-8 h-8 text-brand-blue" />
        </div>
        <h2 className="tf-section-title max-sm:text-sm mb-2">Access Restricted</h2>
        <p className="tf-body-muted max-w-sm">Usage History is only accessible to Tenant Admins.</p>
      </div>
    );
  }

  /* None of these depend on the date range, so they load once (and on
     Refresh). GET /unit-pool/usage-summary used to ride along with the range
     as a dependency: the billing period arriving moved the range and re-ran all
     four, and the summary it fetched was never rendered (AnalyticsCards does
     not read it) — so it is no longer requested. */
  /* `reuseRecent` (arrival only): the dashboard and seat limits were very likely
     read moments ago on the Dashboard / User Management, so reuse an answer from
     the last 30 s. Refresh passes nothing and asks the server. */
  /* Why each tab's last read failed; the tab shows it instead of "no usage found". */
  const [loadErrors, setLoadErrors] = useState<Partial<Record<'consumption' | 'users' | 'teams' | 'adjustments', unknown>>>({});
  const loadPoolData = useCallback(async (opts?: { reuseRecent?: boolean }) => {
    const seq = ++poolSeqRef.current;
    const isStale = () => seq !== poolSeqRef.current;
    setIsLoadingPools(true);
    try {
      const [poolsRes, dashRes, limitsRes] = await Promise.all([
        unitPoolService.getPoolStatus(),
        dashboardService.getDashboard(opts).catch(() => null),
        featurePermissionService.getUserLimits(opts).catch(() => null),
      ]);
      if (isStale()) return;
      setPools(poolsRes);
      if (dashRes?.subscription_units) setSubscriptionUnits(dashRes.subscription_units);
      if (limitsRes) setUserLimits(limitsRes);
    } catch (err: any) {
      if (isStale()) return;
      showErrorToast(err, "Couldn't load unit pool data", { id: 'usage-pools' });
    } finally {
      if (!isStale()) setIsLoadingPools(false);
    }
  }, []);

  const loadConsumption = useCallback(async (page: number, mode: 'feature' | 'user' = 'feature') => {
    const seq = ++consumptionSeqRef.current;
    const isStale = () => seq !== consumptionSeqRef.current;
    setIsLoadingConsumption(true);
    try {
      const res = await unitPoolService.getConsumptionHistory({
        unit_type: filterUnitType === 'all' ? undefined : filterUnitType,
        status: filterStatus === 'all' ? undefined : filterStatus,
        user_id: filterUserId === 'all' ? undefined : filterUserId,
        search: debouncedSearch || undefined,
        start_date: startDateInput || undefined,
        end_date: endDateInput || undefined,
        limit: mode === 'user' ? 10000 : pageSize,
        offset: mode === 'user' ? 0 : (page - 1) * pageSize,
      });
      if (isStale()) return;
      setConsumptionItems(res.items);
      setLoadErrors((prev) => ({ ...prev, consumption: null }));
      setExistingUsers(res.users || []);
      setConsumptionTotal(mode === 'user' ? (res.users?.length ?? res.items.length) : res.total);
      if (!res.items.length) void checkEverHad('charges');
    } catch (err: any) {
      if (isStale()) return;
      setLoadErrors((prev) => ({ ...prev, consumption: err }));
      showErrorToast(err, "Couldn't load consumption history", { id: 'usage-consumption' });
    } finally {
      if (!isStale()) setIsLoadingConsumption(false);
    }
  }, [filterUnitType, filterStatus, filterUserId, debouncedSearch, dateStart, dateEnd, pageSize, checkEverHad]);

  // ── Load per-user usage (User-Wise) ───────────────────────────────────────
  // In billing mode the dates are display-only, so they don't trigger a reload.
  const usersRangeKey = quickPeriod === 'billing' ? 'billing' : `${startDateInput}|${endDateInput}`;
  const loadUsersUsage = useCallback(async () => {
    const seq = ++usersSeqRef.current;
    const isStale = () => seq !== usersSeqRef.current;
    setIsLoadingUsers(true);
    try {
      const res = await unitPoolService.getUsersUsage(
        quickPeriod === 'billing'
          ? { period: 'billing' }
          : { start_date: startDateInput || undefined, end_date: endDateInput || undefined },
      );
      if (isStale()) return;
      setUsersUsage(res);
      if (!res.users.length) void checkEverHad('charges');
      setLoadErrors((prev) => ({ ...prev, users: null }));
      if (res.billing_period) setBillingPeriod(res.billing_period);
    } catch (err) {
      if (isStale()) return;
      setLoadErrors((prev) => ({ ...prev, users: err }));
      showErrorToast(err, "Couldn't load user usage", { id: 'usage-users' });
    } finally {
      if (!isStale()) setIsLoadingUsers(false);
    }
  }, [usersRangeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadTeams = useCallback(async () => {
    setIsLoadingTeams(true);
    try {
      // 'billing' resolves to the exact billing-period-start instant server-side,
      // same as the User-Wise tab, instead of midnight of teamRangeStart's date —
      // otherwise day-one activity before that instant counted here but not there.
      const res = quickPeriod === 'billing'
        ? await teamService.getAllTeamsUsage(undefined, undefined, 'billing')
        : await teamService.getAllTeamsUsage(teamRangeStart, teamRangeEnd);
      setTeamsData(res);
      if (!res.teams?.length) void checkEverHad('charges');
      setLoadErrors((prev) => ({ ...prev, teams: null }));
    } catch (err: any) {
      setLoadErrors((prev) => ({ ...prev, teams: err }));
      showErrorToast(err, "Couldn't load team usage", { id: 'usage-teams' });
    } finally {
      setIsLoadingTeams(false);
    }
  }, [teamRangeStart, teamRangeEnd, quickPeriod, checkEverHad]);

  const [adjustmentsUnavailable, setAdjustmentsUnavailable] = useState(false);

  const loadAdjustments = useCallback(async (page: number) => {
    if (!user?.tenantId) return;
    setIsLoadingAdjustments(true);
    try {
      // Same range as the other tabs: an empty From is All Time, an empty To is today.
      const res = await unitPoolService.getAdjustmentHistory(user.tenantId, {
        unit_type: filterUnitType === 'all' ? undefined : filterUnitType,
        start_date: startDateInput || undefined,
        end_date: endDateInput || undefined,
        action_type: filterChangeType === 'all' ? undefined : filterChangeType,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      setAdjustmentItems(res.items);
      setLoadErrors((prev) => ({ ...prev, adjustments: null }));
      setAdjustmentTotal(res.total);
      if (!res.items.length) void checkEverHad('changes', user.tenantId);
      setAdjustmentsUnavailable(false);
    } catch (err: any) {
      // Only a missing table (migration not applied) shows the "not yet available" state;
      // any other server error is a normal error toast.
      const detail = `${err?.response?.data?.detail ?? ''} ${err?.message ?? ''}`.toLowerCase();
      if (detail.includes('unit_adjustment_logs') || detail.includes('does not exist') || detail.includes('undefinedtable')) {
        setAdjustmentsUnavailable(true);
      } else {
        setLoadErrors((prev) => ({ ...prev, adjustments: err }));
      showErrorToast(err, "Couldn't load adjustments", { id: 'usage-adjustments' });
      }
    } finally {
      setIsLoadingAdjustments(false);
    }
  }, [user?.tenantId, filterUnitType, filterChangeType, startDateInput, endDateInput, pageSize, checkEverHad]);


  useEffect(() => {
    loadPoolData({ reuseRecent: true });
  }, [loadPoolData]);

  // Reset pages when filters/dates change (no API call here). Each tab keeps its
  // own page across a tab switch, and the saved pages survive the restore (see the hook).
  useResetPageOnChange([filterUnitType, filterStatus, filterUserId, debouncedSearch, listQuery, dateStart, dateEnd, pageSize], () => {
    setFeaturePage(1);
    setUserPage(1);
    setTeamPage(1);
  }, listStateRestored);

  // Single consumption load effect — loadConsumption encodes all filter+date deps via useCallback
  useEffect(() => {
    if (activeTab === 'feature') {
      loadConsumption(featurePage, 'feature');
    }
  }, [activeTab, loadConsumption, featurePage]);

  useEffect(() => {
    if (activeTab === 'user') loadUsersUsage();
  }, [activeTab, loadUsersUsage]);

  // "Current Billing Period" is the default; once its start is known, show it
  // in the date fields (and use it for the Team-Wise view).
  useEffect(() => {
    if (quickPeriod === 'billing' && billingPeriod?.start && !startDateInput) {
      setStartDateInput(billingPeriod.start.slice(0, 10));
      setEndDateInput(defaultEndDate);
    }
  }, [quickPeriod, billingPeriod, startDateInput, defaultEndDate]);

  useEffect(() => {
    if (activeTab === 'team') loadTeams();
  }, [loadTeams, activeTab]);

  useResetPageOnChange([filterUnitType, filterChangeType, dateStart, dateEnd, pageSize], () => setRefundsPage(1), listStateRestored);

  useEffect(() => {
    if (activeTab === 'refunds') loadAdjustments(refundsPage);
  }, [loadAdjustments, refundsPage, activeTab]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      loadPoolData(),
      activeTab === 'feature'
        ? loadConsumption(featurePage, 'feature')
        : activeTab === 'user'
          ? loadUsersUsage()
          : Promise.resolve(),
      activeTab === 'team' ? loadTeams() : Promise.resolve(),
      activeTab === 'refunds' ? loadAdjustments(refundsPage) : Promise.resolve(),
    ]);
    setIsRefreshing(false);
    toast.success('Data refreshed');
  };

  // ── Export ─────────────────────────────────────────────────────────────────
  // Export follows the open tab: All Charges = every charge (server file); the summaries = their own rows.
  const unitCols = ['RU', 'RS', 'AS', 'AIU'] as const;
  const unitNames: Record<string, string> = { RU: 'Resume Storage', RS: 'Resume Scoring', AS: 'AI Assessment', AIU: 'AI Interview' };
  const EXPORT_HEADERS: Record<'user' | 'team' | 'refunds', string[]> = {
    user: ['Name', 'Email', ...unitCols.map((k) => unitNames[k]), 'Total', 'Last active'],
    team: ['Team', ...unitCols.map((k) => unitNames[k]), 'JDs created', 'Assessments created', 'Seats used'],
    refunds: ['Change', 'Unit', 'Units', 'Balance before', 'Balance after', 'By', 'Reason', 'Date'],
  };
  // The range the list shows: an empty From is All Time, an empty To is today.
  const exportStart = startDateInput || ALL_TIME_START;
  const exportEnd = endDateInput || defaultEndDate;
  const rangeLabel = `${startDateInput || 'all-time'}-to-${exportEnd}`;
  // Errors bubble up: ExportFormatModal stays open and shows the toast.
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    if (activeTab === 'feature') {
      const blob = await unitPoolService.exportConsumptionHistory({
        format: format === 'xlsx' ? 'excel' : 'csv',
        unit_type: filterUnitType === 'all' ? undefined : filterUnitType,
        status: filterStatus === 'all' ? undefined : filterStatus,
        user_id: filterUserId === 'all' ? undefined : filterUserId,
        search: debouncedSearch || undefined,
        start_date: exportStart,
        end_date: exportEnd,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `usage-history-${rangeLabel}.${format === 'csv' ? 'csv' : 'xlsx'}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      const headers = EXPORT_HEADERS[activeTab];
      let rows: unknown[][] = [];
      if (activeTab === 'user') {
        rows = (shownUsersUsage?.users ?? []).map((u) => [
          u.user_name || '', u.user_email || '', ...unitCols.map((k) => u.by_type[k] ?? 0), u.total,
          u.last_active ? formatIST(u.last_active) : '',
        ]);
      } else if (activeTab === 'team') {
        rows = (shownTeamsData?.teams ?? []).map((t) => [
          t.team_name || '', ...unitCols.map((k) => t.by_type[k]?.net_consumed ?? t.by_type[k]?.total_consumed ?? 0), t.jds_created, t.assessments_created, t.seats_used,
        ]);
      } else if (user?.tenantId) {
        const all = await unitPoolService.getAdjustmentHistory(user.tenantId, {
          unit_type: filterUnitType === 'all' ? undefined : filterUnitType,
          start_date: startDateInput || undefined,
          end_date: endDateInput || undefined,
          action_type: filterChangeType === 'all' ? undefined : filterChangeType,
          limit: 10000,
          offset: 0,
        });
        rows = all.items.map((r) => [
          balanceChangeType(r.action_type).label, unitNames[r.unit_type] ?? r.unit_type, (balanceChangeType(r.action_type).positive ? 1 : -1) * Math.abs(r.units_amount), r.balance_before, r.balance_after, r.actor_name || r.actor_email || r.actor_type, r.reason, formatIST(r.created_at),
        ]);
      }
      const keep = headers.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter((i) => i >= 0);
      await exportRows(format, keep.map((i) => headers[i]), rows.map((r) => keep.map((i) => r[i])), `usage-${activeTab}-${rangeLabel}`,
        { sheetName: { user: 'User-Wise', team: 'Team-Wise', refunds: 'Balance Changes' }[activeTab] });
    }
    toast.success(`Exported as ${format === 'xlsx' ? 'Excel' : 'CSV'}`);
  };

  /* The toggle's columns are equal (the sliding tile needs that), so every
     tab is as wide as the longest label: `phone` below sm, `mid` up to xl, the
     full `label` from xl — the four fit at every width. */
  const TABS: { id: TabId; label: string; mid: string; phone: string; icon: LucideIcon }[] = [
    { id: 'user', label: 'User-Wise', mid: 'User-Wise', phone: 'Users', icon: User },
    { id: 'team', label: 'Team-Wise', mid: 'Team-Wise', phone: 'Teams', icon: UsersRound },
    // Every charge, one row each — where a single charge can be disputed.
    { id: 'feature', label: 'All Charges', mid: 'All Charges', phone: 'Charges', icon: Receipt },
    // Every balance change outside usage: renewals, add-ons, refunds, manual changes, expiries.
    { id: 'refunds', label: 'Balance Changes', mid: 'Balance', phone: 'Balance', icon: Coins },
  ];

  /* What the toolbar shows for the open tab. No rows with none of the tab's own
     filters on: those filters go, there is nothing to narrow. Nothing in any period
     either: Period and the dates go too. `null` = the last load succeeded. */
  const nothingEver = activeTab === 'refunds' ? everHad.changes === false : everHad.charges === false;
  const openTab = {
    user: { ok: loadErrors.users === null, loading: isLoadingUsers, rows: usersUsage?.users.length ?? 0, filtered: !!listSearch.trim() },
    team: { ok: loadErrors.teams === null, loading: isLoadingTeams, rows: teamsData?.teams?.length ?? 0, filtered: !!listSearch.trim() },
    feature: {
      ok: loadErrors.consumption === null, loading: isLoadingConsumption, rows: consumptionItems.length,
      filtered: filterUnitType !== 'all' || filterStatus !== 'all' || filterUserId !== 'all' || !!searchInput.trim() || !!debouncedSearch,
    },
    refunds: {
      ok: loadErrors.adjustments === null, loading: isLoadingAdjustments, rows: adjustmentItems.length,
      filtered: filterUnitType !== 'all' || filterChangeType !== 'all',
    },
  }[activeTab];
  const changesUnavailable = activeTab === 'refunds' && adjustmentsUnavailable;
  const tabEmpty = changesUnavailable
    || (openTab.ok && openTab.rows === 0 && (nothingEver || (!openTab.loading && !openTab.filtered)));
  const showPeriod = !(tabEmpty && (nothingEver || changesUnavailable));

  return (
    // Card, breadcrumb, organization tabs and the tab panel come from
    // app/(dashboard)/organization/layout.tsx — this renders the panel's content.
    <div ref={rootRef} className="space-y-6">
      <PageHelp id="org-usage-history" summary="Every unit charge: who used it, for what, which team, and why your balance changed." tips={["Units: RU = Resume Upload, RS = Resume Scoring, AS = Assessment, AIU = AI Interview.", "All Charges lists each use. Balance Changes lists units added back (refunds, approved disputes) or bought.", "Think a charge is wrong? Raise a Unit Dispute from Support Tickets."]} guideArticle="subscription-billing" />
      <PageHeader
        icon={<TrendingDown className="h-5 w-5" />}
        title="Usage History"
        // Hidden on phones — saves a row; the title says enough there.
        description={<span className="hidden sm:inline">See who used units, which team, every single charge, and why your balance changed.</span>}
        actions={
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="secondary"
              onClick={handleRefresh}
              disabled={isRefreshing}
              icon={<RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />}
              aria-label="Refresh"
              title="Refresh"
              className="max-sm:gap-0 max-sm:px-3"
            >
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => setShowExportModal(true)}
              icon={<Download className="w-4 h-4" />}
            >
              Export
            </Button>
          </div>
        }
      />

      {/* ── How Usage History works: closed by default, a click opens it ── */}
      <section className="rounded-xl border border-brand-blue/15 bg-brand-blue/[0.04] dark:border-blue-400/20 dark:bg-blue-400/[0.06]">
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          aria-expanded={guideOpen}
          aria-controls="usage-guide-body"
          className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-left"
        >
          <Info className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
          <span className="tf-label flex-1">How Usage History works</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-brand-blue transition-transform duration-200 motion-reduce:transition-none ${guideOpen ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {guideOpen && (
          <div id="usage-guide-body" className="px-4 pb-4">
            <p className="tf-hint mb-3">Every feature uses units from your plan. This page shows where they went.</p>
            <ul className="grid gap-2 text-xs text-gray-600 dark:text-slate-300 sm:grid-cols-2">
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">Cards at the top:</span> units left for each feature in your plan, and how long they will last.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">User-Wise:</span> how many units each person used.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">Team-Wise:</span> how many units each team used.</li>
              <li><span className="font-semibold text-gray-800 dark:text-slate-100">All Charges:</span> every single charge (who, what, when). Report a wrong one with Dispute.</li>
              <li className="sm:col-span-2"><span className="font-semibold text-gray-800 dark:text-slate-100">Balance Changes:</span> why your balance went up or down outside normal use: plan renewals, add-ons, refunds and expired units.</li>
            </ul>
            <p className="tf-hint mt-3">Units are charged only when an action completes. To see failed or blocked attempts, use Status in All Charges. Period sets the dates for every tab.</p>
          </div>
        )}
      </section>

      <AnalyticsCards
        pools={isLoadingPools ? null : pools}
        subscriptionUnits={subscriptionUnits}
        userLimits={userLimits}
        periodStart={billingPeriod?.start}
        periodEnd={billingPeriod?.end}
        nowMs={today.getTime()}
      />

      {/* ── Top users this period (from the User-Wise numbers, once loaded) ── */}
      {usersUsage && usersUsage.users.length > 0 && (
        <div className="tf-card-soft p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="tf-label">Top users {quickPeriod === 'billing' ? 'this billing period' : 'in this range'}</h3>
            <button
              type="button"
              onClick={() => {
                // User-Wise is often already open, so also bring the table into view.
                setActiveTab('user');
                const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                usageTableRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
              }}
              className="text-xs font-semibold text-brand-blue hover:underline"
            >
              See all
            </button>
          </div>
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {[...usersUsage.users].sort((a, b) => b.total - a.total).slice(0, 5).map((u, i) => (
              <li key={u.user_id} className="flex min-w-0 items-center gap-2.5 rounded-lg bg-gray-50 px-3 py-2 dark:bg-slate-800/50">
                <span className="w-4 shrink-0 text-xs font-semibold tabular-nums text-gray-500">{i + 1}</span>
                <NameAvatar name={u.user_name} fallback={u.user_email} userId={u.user_id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-gray-900 dark:text-slate-100" title={u.user_name || u.user_email || undefined}>{u.user_name || u.user_email || 'Unknown'}</span>
                  <span className="block text-xs tabular-nums text-gray-500 dark:text-slate-400">{u.total.toLocaleString()} units</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div ref={usageTableRef} className="tf-card-soft overflow-hidden scroll-mt-4">
        {/* Toolbar: the view toggle on its own row (four tabs, too wide to
            share a row with the filters), the filters under it. */}
        <div className="flex flex-col gap-2.5 border-b border-gray-200 px-3 py-3 sm:gap-3 sm:px-4">
          {showPeriod && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
            <label className="flex items-center gap-2 tf-label">
              Period
              <FilterSelect
                value={quickPeriod}
                ariaLabel="Period"
                onChange={(val) => {
                  setQuickPeriod(val);
                  if (!val) {
                    setStartDateInput('');
                    setEndDateInput('');
                    return;
                  }
                  if (val === 'billing') {
                    setStartDateInput(billingPeriod?.start ? billingPeriod.start.slice(0, 10) : '');
                    setEndDateInput(billingPeriod?.start ? formatDateForInput(new Date()) : '');
                    return;
                  }
                  const now = new Date();
                  const end = formatDateForInput(now);
                  let start = '';
                  if (val === 'last_week') {
                    const d = new Date(now); d.setDate(d.getDate() - 7); start = formatDateForInput(d);
                  } else if (val === 'last_month') {
                    const d = new Date(now); d.setMonth(d.getMonth() - 1); start = formatDateForInput(d);
                  } else if (val === 'last_quarter') {
                    const d = new Date(now); d.setMonth(d.getMonth() - 3); start = formatDateForInput(d);
                  } else if (val === 'last_year') {
                    const d = new Date(now); d.setFullYear(d.getFullYear() - 1); start = formatDateForInput(d);
                  }
                  setStartDateInput(start);
                  setEndDateInput(end);
                }}
                options={[
                  { value: 'billing', label: 'Current Billing Period' },
                  { value: '', label: 'All Time' },
                  { value: 'last_week', label: 'Last Week' },
                  { value: 'last_month', label: 'Last Month' },
                  { value: 'last_quarter', label: 'Last Quarter' },
                  { value: 'last_year', label: 'Last Year' },
                ]}
                className="h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-auto flex-1 sm:flex-none text-sm font-normal rounded-lg sm:rounded-lg px-3 sm:px-3 text-gray-700 hover:border-brand-blue/40"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 tf-label sm:flex sm:items-center">
              <span className="hidden sm:inline">From</span>
              <DateField
                aria-label="From date"
                value={startDateInput}
                max={endDateInput || defaultEndDate}
                onChange={(v) => { setStartDateInput(v); setQuickPeriod(''); }}
                className="w-full min-w-0 sm:w-[150px]"
              />
              <span className="hidden sm:inline">To</span>
              <DateField
                aria-label="To date"
                value={endDateInput}
                min={startDateInput || undefined}
                max={defaultEndDate}
                onChange={(v) => { setEndDateInput(v); setQuickPeriod(''); }}
                className="w-full min-w-0 sm:w-[150px]"
              />
            </div>

            {!tabEmpty && (activeTab === 'user' || activeTab === 'team') && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
                <input
                  type="search"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  maxLength={100}
                  placeholder={activeTab === 'user' ? 'Search name or email' : 'Search team name'}
                  aria-label={activeTab === 'user' ? 'Search users by name or email' : 'Search teams by name'}
                  className="tf-input h-9 w-full pl-8 placeholder:text-gray-500"
                />
              </div>
            )}

            {!tabEmpty && (activeTab === 'feature' || activeTab === 'refunds') && (
              <label className="flex items-center gap-2 tf-label">
                Feature
                <FilterSelect
                  value={filterUnitType}
                  onChange={(v) => setFilterUnitType(v as UnitType | 'RU' | 'all')}
                  ariaLabel="Feature"
                  options={[
                    { value: 'all', label: 'All Features' },
                    ...CONSUMPTION_COLUMNS.map((c) => ({ value: c.key, label: c.label })),
                  ]}
                  className="h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-auto flex-1 sm:flex-none text-sm font-normal rounded-lg sm:rounded-lg px-3 sm:px-3 text-gray-700 hover:border-brand-blue/40"
                />
              </label>
            )}

            {!tabEmpty && activeTab === 'feature' && (
              <label className="flex items-center gap-2 tf-label">
                User
                <SearchableSelect
                  value={filterUserId === 'all' ? '' : filterUserId}
                  onChange={(v) => setFilterUserId(v || 'all')}
                  allLabel="All Users"
                  placeholder="All Users"
                  searchPlaceholder="Search users..."
                  ariaLabel="Filter by user"
                  emptyMessage="No user found"
                  options={[
                    ...(filterUserId !== 'all' && !existingUsers.some((u) => u.id === filterUserId)
                      ? [{ value: filterUserId, label: usersUsage?.users.find((u) => u.user_id === filterUserId)?.user_name || 'Selected user' }]
                      : []),
                    ...existingUsers.map((u) => ({ value: u.id, label: u.name || u.email, hint: u.name ? u.email : undefined })),
                  ]}
                  className="w-full sm:w-52"
                />
              </label>
            )}

            {!tabEmpty && activeTab === 'refunds' && (
              <label className="flex items-center gap-2 tf-label">
                Type
                <FilterSelect
                  value={filterChangeType}
                  onChange={(v) => setFilterChangeType(v)}
                  ariaLabel="Change type"
                  options={[
                    { value: 'all', label: 'All Types' },
                    ...Object.entries(BALANCE_CHANGE_TYPES).map(([value, t]) => ({ value, label: t.label })),
                  ]}
                  className="h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-auto flex-1 sm:flex-none text-sm font-normal rounded-lg sm:rounded-lg px-3 sm:px-3 text-gray-700 hover:border-brand-blue/40"
                />
              </label>
            )}

            {!tabEmpty && activeTab === 'feature' && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  maxLength={100}
                  placeholder="Search candidate, JD, file or user"
                  aria-label="Search charges by candidate, JD, file or user"
                  className="tf-input h-9 w-full pl-8 placeholder:text-gray-500"
                />
              </div>
            )}

            {!tabEmpty && activeTab === 'feature' && (
              <label className="flex items-center gap-2 tf-label">
                Status
                <FilterSelect
                  value={filterStatus}
                  onChange={(v) => setFilterStatus(v)}
                  ariaLabel="Status"
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'SUCCESS', label: 'Success' },
                    { value: 'FAILED', label: 'Failed' },
                    { value: 'INSUFFICIENT_UNITS', label: 'Insufficient Units' },
                    { value: 'ABANDONED', label: 'Abandoned' },
                    { value: 'INTERRUPTED', label: 'Interrupted' },
                  ]}
                  className="h-9 data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 w-auto flex-1 sm:flex-none text-sm font-normal rounded-lg sm:rounded-lg px-3 sm:px-3 text-gray-700 hover:border-brand-blue/40"
                />
              </label>
            )}

          </div>
          )}

          {/* Filters in use, as chips — anything that differs from the default view. */}
          {showPeriod && (quickPeriod !== 'billing'
            || ((activeTab === 'user' || activeTab === 'team') && !!listQuery)
            || (activeTab === 'feature' && (filterStatus !== 'all' || filterUserId !== 'all' || !!searchInput.trim()))
            || ((activeTab === 'feature' || activeTab === 'refunds') && filterUnitType !== 'all')
            || (activeTab === 'refunds' && filterChangeType !== 'all')) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {quickPeriod !== 'billing' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Period: {({ '': startDateInput || endDateInput ? `${startDateInput || '…'} – ${endDateInput || '…'}` : 'All time', last_week: 'Last week', last_month: 'Last month', last_quarter: 'Last quarter', last_year: 'Last year' } as Record<string, string>)[quickPeriod] ?? quickPeriod}
                  <IconButton bare label="Back to the current billing period" type="button" onClick={() => { setQuickPeriod('billing'); setStartDateInput(billingPeriod?.start ? billingPeriod.start.slice(0, 10) : ''); setEndDateInput(billingPeriod?.start ? formatDateForInput(new Date()) : ''); }} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {activeTab === 'feature' && filterStatus !== 'all' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Status: {STATUS_CONFIG[filterStatus]?.label ?? filterStatus}
                  <IconButton bare label="Clear the status filter" type="button" onClick={() => setFilterStatus('all')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {(activeTab === 'user' || activeTab === 'team') && !!listQuery && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Search: {listSearch.trim()}
                  <IconButton bare label="Clear the search" type="button" onClick={() => setListSearch('')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {(activeTab === 'feature' || activeTab === 'refunds') && filterUnitType !== 'all' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Feature: {CONSUMPTION_COLUMNS.find((c) => c.key === filterUnitType)?.label ?? filterUnitType}
                  <IconButton bare label="Clear the feature filter" type="button" onClick={() => setFilterUnitType('all')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {activeTab === 'feature' && filterUserId !== 'all' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  User: {existingUsers.find((u) => u.id === filterUserId)?.name || usersUsage?.users.find((u) => u.user_id === filterUserId)?.user_name || 'Selected user'}
                  <IconButton bare label="Clear the user filter" type="button" onClick={() => setFilterUserId('all')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {activeTab === 'feature' && !!searchInput.trim() && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Search: {searchInput.trim()}
                  <IconButton bare label="Clear the search" type="button" onClick={() => setSearchInput('')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              {activeTab === 'refunds' && filterChangeType !== 'all' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/[0.06] py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/15">
                  Type: {balanceChangeType(filterChangeType).label}
                  <IconButton bare label="Clear the type filter" type="button" onClick={() => setFilterChangeType('all')} className="grid h-4 w-4 place-items-center rounded hover:bg-brand-blue/15">
                    <X className="h-3 w-3" />
                  </IconButton>
                </span>
              )}
              <button
                type="button"
                onClick={() => { setQuickPeriod('billing'); setStartDateInput(billingPeriod?.start ? billingPeriod.start.slice(0, 10) : ''); setEndDateInput(billingPeriod?.start ? formatDateForInput(new Date()) : ''); setFilterStatus('all'); setFilterUnitType('all'); setFilterUserId('all'); setSearchInput(''); setFilterChangeType('all'); setListSearch(''); }}
                className="text-xs font-semibold text-brand-blue hover:underline"
              >
                Clear all
              </button>
            </div>
          )}

          {/* View toggle — the sliding white tile from Resume Scoring's "View by"
              toggle: equal halves on one track, the tile slides under the
              active one. */}
          <div
            role="radiogroup"
            aria-label="Usage view"
            className="relative grid h-9 p-1 rounded-lg bg-brand-blue/5 ring-1 ring-brand-blue/10 order-first w-full shrink-0 sm:w-auto sm:self-start"
            style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}
          >
            <span
              aria-hidden
              className="absolute top-1 bottom-1 left-1 rounded-md bg-white dark:bg-slate-800 shadow-sm shadow-brand-blue/15 ring-1 ring-brand-blue/10 transition-transform duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `calc((100% - 0.5rem) / ${TABS.length})`,
                transform: `translateX(${Math.max(0, TABS.findIndex((t) => t.id === activeTab)) * 100}%)`,
              }}
            />
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  title={tab.label !== tab.mid ? tab.label : undefined}
                  className={`relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 px-1 sm:px-4 rounded-md text-sm font-medium whitespace-nowrap transition-colors duration-300 ${
                    isActive ? 'text-brand-blue' : 'text-gray-600 dark:text-slate-400 hover:text-brand-blue'
                  }`}
                >
                  <Icon className="hidden sm:block w-4 h-4 shrink-0" aria-hidden />
                  <span className="sm:hidden">{tab.phone}</span>
                  <span className="hidden sm:inline xl:hidden">{tab.mid}</span>
                  <span className="hidden xl:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          {activeTab === 'feature' && (loadErrors.consumption && !consumptionItems.length && !isLoadingConsumption ? (
            <LoadErrorState what="usage records" error={loadErrors.consumption} onRetry={() => { void loadConsumption(featurePage); }} />
          ) : (
            <FeatureWiseTab
              nothingEver={nothingEver}
              items={consumptionItems}
              total={consumptionTotal}
              page={featurePage}
              onPageChange={setFeaturePage}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              isLoading={isLoadingConsumption}
            />
          ))}
          {activeTab === 'user' && (loadErrors.users && !usersUsage && !isLoadingUsers ? (
            <LoadErrorState what="user usage" error={loadErrors.users} onRetry={() => { void loadUsersUsage(); }} />
          ) : (
            <UserWiseTab
              nothingEver={nothingEver}
              data={shownUsersUsage}
              page={userPage}
              onPageChange={setUserPage}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              isLoading={isLoadingUsers}
              onViewCharges={(id) => {
                setFilterUserId(id);
                setActiveTab('feature');
                usageTableRef.current?.scrollIntoView({ block: 'start' });
              }}
            />
          ))}
          {activeTab === 'team' && (loadErrors.teams && !teamsData && !isLoadingTeams ? (
            <LoadErrorState what="team usage" error={loadErrors.teams} onRetry={() => { void loadTeams(); }} />
          ) : (
            <TeamWiseTab
              teamsData={shownTeamsData}
              page={teamPage}
              onPageChange={setTeamPage}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              startDate={teamRangeStart}
              endDate={teamRangeEnd}
              isBilling={quickPeriod === 'billing'}
              isLoading={isLoadingTeams}
              searchQuery={listSearch.trim() || undefined}
            />
          ))}
          {activeTab === 'refunds' && (loadErrors.adjustments && !adjustmentItems.length && !isLoadingAdjustments ? (
            <LoadErrorState what="balance changes" error={loadErrors.adjustments} onRetry={() => { void loadAdjustments(refundsPage); }} />
          ) : (
            <RefundsTab
              nothingEver={nothingEver}
              items={adjustmentItems}
              total={adjustmentTotal}
              page={refundsPage}
              onPageChange={setRefundsPage}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              isLoading={isLoadingAdjustments}
              unavailable={adjustmentsUnavailable}
            />
          ))}
        </div>
      </div>

      {/* ── Audit note ── */}
      <div className="flex items-start gap-3 tf-meta bg-gradient-to-r from-brand-blue/[0.04] to-brand-cyan/[0.03] rounded-xl p-4 border border-brand-blue/15 ring-1 ring-brand-blue/5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-blue text-white shadow-sm shadow-brand-blue/25 ring-1 ring-white/10 flex-shrink-0">
          <Info className="w-3.5 h-3.5" />
        </div>
        <p className="pt-1">All dashboard access and exports are audit-logged with your Tenant ID, User ID, and timestamp in compliance with platform policies.</p>
      </div>

      <ExportFormatModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        title={`Export ${{ user: 'User-Wise Usage', team: 'Team-Wise Usage', feature: 'All Charges', refunds: 'Balance Changes' }[activeTab]}`}
        recordCount={activeTab === 'user' ? shownUsersUsage?.users.length : activeTab === 'team' ? shownTeamsData?.teams.length : activeTab === 'feature' ? consumptionTotal : adjustmentTotal}
        columns={activeTab === 'feature' ? undefined : EXPORT_HEADERS[activeTab]}
        columnPrefsKey={activeTab === 'feature' ? undefined : `usageHistoryExport:${activeTab}`}
        defaultFormat="xlsx"
        onExport={handleExport}
      />
    </div>
  );
}
