'use client';

import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, PieChart, Pie, Cell, LabelList } from 'recharts';
import { InViewResponsiveContainer } from '@/components/charts/InViewResponsiveContainer';
import { FileText } from 'lucide-react';
import FilterSelect from '@/components/ui/filter-select';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { formatInvoiceAmount } from '@/lib/utils/billingInvoices';

// Structural subset of the billing-history invoice — only what the reports read.
export interface ReportInvoice {
  id: number;
  invoice_number: string;
  invoice_type?: string;
  status: string;
  issue_date: string;
  total_amount_inr: number;
  tax_amount_inr: number;
  plan_name?: string;
}

interface BillingReportsProps<T extends ReportInvoice> {
  invoices: T[];
  getDescription: (inv: T) => string;
  /** Opens the Invoices tab (the full invoice list lives there, not in Reports). */
  onViewInvoices?: () => void;
}

// Modules an invoice can be attributed to, matched against its description.
// Order matters: the first pattern that matches wins.
const MODULES = [
  { key: 'Resume Scoring', pattern: /resume scor/i, color: 'var(--brand-blue)', badge: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20' },
  { key: 'AI Interview', pattern: /ai interview/i, color: 'var(--brand-cyan)', badge: 'bg-brand-cyan/10 text-brand-cyan ring-brand-cyan/20' },
  { key: 'Resume Storage', pattern: /resume (upload|storage)/i, color: 'var(--raw-7c3aed)', badge: 'bg-violet-50 text-violet-700 ring-violet-200' },
  { key: 'AI Assessment', pattern: /assessment/i, color: 'var(--raw-10b981)', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  { key: 'Max Users', pattern: /max (users|seats)|seat/i, color: 'var(--brand-orange)', badge: 'bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/20' },
  { key: 'Subscription', pattern: /plan|subscription|upgrade|renew/i, color: 'var(--brand-teal)', badge: 'bg-brand-teal/10 text-brand-teal ring-brand-teal/20' },
] as const;
const OTHERS = { key: 'Others', color: 'var(--raw-94a3b8)', badge: 'bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700' };

const STATUSES = [
  { key: 'PAID', label: 'Paid', color: 'var(--raw-10b981)' },
  { key: 'PENDING', label: 'Pending', color: 'var(--brand-orange)' },
  { key: 'FAILED', label: 'Failed', color: 'var(--raw-f87171)' },
  { key: 'REFUNDED', label: 'Refunded', color: 'var(--raw-94a3b8)' },
] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Invoice dates are shown in IST everywhere else, so bucket them in IST too.
const istParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric' });
function getYearMonth(iso: string): { year: number; month: number } | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = istParts.formatToParts(d);
  return {
    year: Number(parts.find(p => p.type === 'year')?.value),
    month: Number(parts.find(p => p.type === 'month')?.value) - 1,
  };
}

// Pending/open invoices share one bucket, as in the stat cards above.
function normalizeStatus(status: string) {
  const s = (status || '').toUpperCase();
  return s === 'OPEN' ? 'PENDING' : s;
}

const inrCompact = (n: number) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${n}`;

const cardClass =
  'tf-card-soft p-4 sm:p-5';

function Select({ label, value, onChange, options }: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="inline-flex items-center gap-2 tf-meta">
      {label}
      <FilterSelect
        value={value}
        onChange={onChange}
        options={options}
        ariaLabel={label}
        className="w-auto sm:w-auto py-2 sm:py-2 pl-3 sm:pl-3 rounded-lg sm:rounded-lg text-gray-800 dark:text-slate-100"
      />
    </label>
  );
}

export default function BillingReports<T extends ReportInvoice>({
  invoices, getDescription, onViewInvoices,
}: BillingReportsProps<T>) {
  const getModule = (inv: T) => {
    const text = `${getDescription(inv)} ${inv.invoice_type || ''}`;
    return MODULES.find(m => m.pattern.test(text)) ?? OTHERS;
  };

  const years = useMemo(() => {
    const set = new Set<number>();
    invoices.forEach(inv => { const ym = getYearMonth(inv.issue_date); if (ym) set.add(ym.year); });
    return Array.from(set).sort((a, b) => b - a);
  }, [invoices]);

  const [groupBy, setGroupBy] = useState<'month' | 'quarter'>('month');
  const [year, setYear] = useState<string>('');
  const [moduleFilter, setModuleFilter] = useState('all');
  // Keep the report's grouping and filters across tab switches and navigation.
  useListStatePersistence('sub-billing-reports', { groupBy, year, moduleFilter }, (s) => {
    if (s.groupBy === 'month' || s.groupBy === 'quarter') setGroupBy(s.groupBy);
    if (typeof s.year === 'string') setYear(s.year);
    // Only a module this report still has (two were renamed: Resume Storage, AI Assessment).
    if (typeof s.moduleFilter === 'string' && (s.moduleFilter === 'all' || [...MODULES, OTHERS].some(m => m.key === s.moduleFilter))) setModuleFilter(s.moduleFilter);
  });

  // Until the user picks one, show the most recent year that has invoices.
  const activeYear = year || (years.length ? String(years[0]) : "");

  const changeYear = setYear;
  const changeModule = setModuleFilter;

  // Invoices in scope for the charts: selected year + module.
  const scoped = useMemo(() => invoices.filter(inv => {
    const ym = getYearMonth(inv.issue_date);
    if (activeYear && ym?.year !== Number(activeYear)) return false;
    if (moduleFilter !== 'all' && getModule(inv).key !== moduleFilter) return false;
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [invoices, activeYear, moduleFilter]);

  // Billing amounts count only paid invoices — what was actually charged.
  const paidScoped = useMemo(() => scoped.filter(inv => normalizeStatus(inv.status) === 'PAID'), [scoped]);

  const periodData = useMemo(() => {
    const labels = groupBy === 'month' ? MONTHS : ['Q1', 'Q2', 'Q3', 'Q4'];
    const totals = labels.map(label => ({ label, amount: 0 }));
    paidScoped.forEach(inv => {
      const ym = getYearMonth(inv.issue_date);
      if (!ym) return;
      const idx = groupBy === 'month' ? ym.month : Math.floor(ym.month / 3);
      totals[idx].amount += inv.total_amount_inr || 0;
    });
    return totals;
  }, [paidScoped, groupBy]);

  const moduleData = useMemo(() => {
    const map = new Map<string, { name: string; value: number; color: string }>();
    paidScoped.forEach(inv => {
      const m = getModule(inv);
      const entry = map.get(m.key) ?? { name: m.key, value: 0, color: m.color };
      entry.value += inv.total_amount_inr || 0;
      map.set(m.key, entry);
    });
    return Array.from(map.values()).filter(e => e.value > 0).sort((a, b) => b.value - a.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidScoped]);
  const moduleTotal = moduleData.reduce((s, m) => s + m.value, 0);

  const statusData = STATUSES.map(s => ({
    label: s.label,
    color: s.color,
    count: scoped.filter(inv => normalizeStatus(inv.status) === s.key).length,
  }));

  const moduleOptions = [{ value: 'all', label: 'All Modules' }, ...[...MODULES, OTHERS].map(m => ({ value: m.key, label: m.key }))];
  // No invoices at all: the year/module controls have nothing to narrow, so hide them.
  const noInvoicesYet = invoices.length === 0;

  const emptyChart = (
    <div className="flex h-full items-center justify-center tf-body-muted">No paid invoices in this period</div>
  );

  return (
    <div className="flex flex-col gap-5">
      {!noInvoicesYet && (
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Select label="Group by" value={groupBy} onChange={(v) => setGroupBy(v as 'month' | 'quarter')} options={[{ value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }]} />
        <Select label="Year" value={activeYear} onChange={changeYear} options={(years.length ? years : [new Date().getFullYear()]).map(y => ({ value: String(y), label: String(y) }))} />
        <Select label="Module" value={moduleFilter} onChange={changeModule} options={moduleOptions} />
      </div>
      )}

      <div className="tf-grid-3">
        <div className={cardClass}>
          <h3 className="tf-row-title">{groupBy === 'month' ? 'Monthly' : 'Quarterly'} Billing Amount</h3>
          <div className="mt-3 h-52">
            {paidScoped.length === 0 ? emptyChart : (
              <InViewResponsiveContainer width="100%" height="100%">
                <BarChart data={periodData} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  {/* preserveStartEnd (not interval={0}): on a phone all 12 month
                      labels were forced in and ran together ("JanFebMarApr…");
                      now labels that would overlap are skipped. */}
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={6} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} tickFormatter={inrCompact} width={52} />
                  <ReTooltip
                    cursor={{ fill: 'var(--border)', opacity: 0.4 }}
                    contentStyle={{ backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }}
                    formatter={(v) => [formatInvoiceAmount(Number(v)), 'Billed']}
                  />
                  <Bar dataKey="amount" fill="var(--brand-blue)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              </InViewResponsiveContainer>
            )}
          </div>
        </div>

        <div className={cardClass}>
          <h3 className="tf-row-title">Amount by Module</h3>
          <div className="mt-3 flex h-52 items-center gap-4">
            {moduleData.length === 0 ? emptyChart : (
              <>
                <div className="relative h-40 w-40 shrink-0">
                  <InViewResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={moduleData} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={1} stroke="none">
                        {moduleData.map(m => <Cell key={m.name} fill={m.color} />)}
                      </Pie>
                      <ReTooltip contentStyle={{ backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }} formatter={(v, n) => [formatInvoiceAmount(Number(v)), String(n)]} />
                    </PieChart>
                  </InViewResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    {/* Paise shown now (shared format), so one size down to fit the ring. */}
                    <span className="tf-row-title !text-xs tabular-nums">{formatInvoiceAmount(moduleTotal)}</span>
                    <span className="tf-micro-hint">Total</span>
                  </div>
                </div>
                <ul className="min-w-0 flex-1 space-y-2">
                  {moduleData.map(m => (
                    <li key={m.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 text-gray-700 dark:text-slate-300">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.color }} />
                        <span className="truncate">{m.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-slate-50">
                        {Math.round((m.value / moduleTotal) * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>

        <div className={cardClass}>
          <h3 className="tf-row-title">Invoices by Status</h3>
          <div className="mt-3 h-52">
            {scoped.length === 0 ? (
              <div className="flex h-full items-center justify-center tf-body-muted">No invoices in this period</div>
            ) : (
              <InViewResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 20, right: 4, left: 4, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis hide allowDecimals={false} />
                  <ReTooltip cursor={{ fill: 'var(--border)', opacity: 0.4 }} contentStyle={{ backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }} formatter={(v) => [String(v), 'Invoices']} />
                  <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={44} minPointSize={3}>
                    {statusData.map(s => <Cell key={s.label} fill={s.color} />)}
                    <LabelList dataKey="count" position="top" style={{ fontSize: 12, fontWeight: 600, fill: 'var(--text-muted)' }} />
                  </Bar>
                </BarChart>
              </InViewResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {onViewInvoices && (
        <div className="flex justify-end">
          <button type="button" onClick={onViewInvoices} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-blue hover:underline">
            <FileText aria-hidden="true" className="h-4 w-4" />
            View all invoices
          </button>
        </div>
      )}
    </div>
  );
}
