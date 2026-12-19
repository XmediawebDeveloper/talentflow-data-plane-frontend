'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, Info, Search, Undo2 } from 'lucide-react';
import { getMainPermission, getPermissionLabel, getPermissionParts } from '@/lib/constants/permissionCategories';
import {
  ALWAYS_ON,
  SHOWN_MODULES,
  MODULE_BY_ID,
  MODULE_GROUPS,
  accessCounts,
  applyWithAuto,
  describeModule,
  isHostOn,
  isUpgrade,
  moduleCodes,
  PICKABLE_LEVELS,
  LEVEL_NAMES,
  moduleName,
  missingFullNeeds,
  moduleNeeds,
  NEEDS_FULL,
  shortLabel,
  turnOff,
  turnOn,
  type AccessLevel,
  type AccessModule,
  type AutoMap,
} from '@/lib/permissions/moduleLevels';
import { AccessLevelKey, ModuleIcon } from './AccessDots';
import { Tooltip } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { RolePlainSummary } from './RoleAccessSummary';
import { DANGER_TEXT, areaDangerKinds, dangerKinds } from '@/lib/permissions/roleInsights';

interface Notice { kind: 'up' | 'down' | 'neutral'; text: React.ReactNode; snapshot?: Set<string> }

const listText = (items: React.ReactNode[]) =>
  items.flatMap((item, i) => (i === 0 ? [item] : [i === items.length - 1 ? ' and ' : ', ', item]));
const LEVEL_LABEL = LEVEL_NAMES;

/** One colour per area icon, so the list is easy to scan. `tile` = with access, `icon` = without. */
const AREA_TONES: Record<string, { tile: string; icon: string }> = {
  job_description: { tile: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300', icon: 'text-blue-600 dark:text-blue-300' },
  resume_scoring: { tile: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', icon: 'text-violet-600 dark:text-violet-300' },
  ai_talent_match: { tile: 'bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15 dark:text-fuchsia-300', icon: 'text-fuchsia-600 dark:text-fuchsia-300' },
  assessments: { tile: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300', icon: 'text-amber-600 dark:text-amber-300' },
  ai_interviews: { tile: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', icon: 'text-rose-600 dark:text-rose-300' },
  my_resumes: { tile: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300', icon: 'text-cyan-600 dark:text-cyan-300' },
  internal_database: { tile: 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300', icon: 'text-teal-600 dark:text-teal-300' },
  hr_question_bank: { tile: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300', icon: 'text-indigo-600 dark:text-indigo-300' },
  user_management: { tile: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300', icon: 'text-sky-600 dark:text-sky-300' },
  teams: { tile: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', icon: 'text-emerald-600 dark:text-emerald-300' },
  subscription_billing: { tile: 'bg-lime-50 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300', icon: 'text-lime-700 dark:text-lime-300' },
  settings: { tile: 'bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300', icon: 'text-slate-600 dark:text-slate-300' },
  analytics: { tile: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300', icon: 'text-orange-600 dark:text-orange-300' },
  support: { tile: 'bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300', icon: 'text-pink-600 dark:text-pink-300' },
};
const DEFAULT_TONE = { tile: 'bg-brand-blue/10 text-brand-blue', icon: 'text-brand-blue' };

/** Checkbox chip used by the "Turned off" list. */
function Chip({ state, label, note, title, onClick }: {
  state: 'on' | 'off' | 'na' | 'home';
  label: string;
  note?: string;
  title?: string;
  onClick?: () => void;
}) {
  const clickable = !!onClick && state !== 'na' && state !== 'home';
  const box = state === 'on' || state === 'home'
    ? 'border-brand-blue bg-brand-blue text-white'
    : state === 'off'
      ? 'border-warning bg-white dark:bg-slate-900'
      : 'border-dashed border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-900';
  return (
    <span
      role={clickable ? 'checkbox' : undefined}
      aria-checked={clickable ? state === 'on' : undefined}
      tabIndex={clickable ? 0 : undefined}
      title={title}
      onClick={clickable ? onClick : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onClick!(); } } : undefined}
      className={`inline-flex select-none items-center gap-1.5 text-[12.5px] ${clickable ? 'cursor-pointer' : state === 'na' ? 'cursor-not-allowed text-gray-500 dark:text-slate-500' : 'cursor-default'} ${state === 'off' ? 'text-gray-500 dark:text-slate-400' : 'text-gray-800 dark:text-slate-200'}`}
    >
      <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border-[1.5px] ${box}`}>
        {(state === 'on' || state === 'home') && <Check className="h-[11px] w-[11px]" strokeWidth={3.2} />}
      </span>
      <span>{label}</span>
      {note && <span className={`text-[11.5px] font-semibold ${state === 'off' ? 'text-warning-strong' : 'font-medium text-gray-500'}`}>{note}</span>}
    </span>
  );
}

export interface RoleAccessEditorProps {
  codes: Set<string>;
  onChange: (next: Set<string>) => void;
  /** Areas switched on automatically (shown as "Auto"), and their setter. */
  auto?: AutoMap;
  onAutoChange?: (next: AutoMap) => void;
}

/**
 * "What this role can do": one No access / Partial (view only) / Access choice
 * per area. Partial is offered only where the area has its own View
 * permission codes (m.view); elsewhere a line says view-only isn't available.
 * The per-permission Advanced view was removed from the UI (user decision
 * 2026-11-06). Only used in Create / Edit / Duplicate Role — user screens only
 * SHOW access (RoleAccessSummary).
 */
export default function RoleAccessEditor({ codes, onChange, auto = {}, onAutoChange }: RoleAccessEditorProps) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [query, setQuery] = useState('');
  const [onlyOn, setOnlyOn] = useState(false);

  // Undo restores the access and the Auto marks together.
  const [undoAuto, setUndoAuto] = useState<AutoMap | null>(null);
  const change = (next: Set<string>, n: Notice | null, nextAuto?: AutoMap) => {
    if (n?.snapshot) setUndoAuto(auto);
    onChange(next);
    if (nextAuto) onAutoChange?.(nextAuto);
    setNotice(n);
  };

  const setLevel = (m: AccessModule, level: AccessLevel) => {
    if (m.always && level === 'none') return;
    const { codes: next, changed, auto: nextAuto, autoOff } = applyWithAuto(codes, auto, m, level);
    const up = changed.filter(isUpgrade);
    const down = changed.filter((c) => !isUpgrade(c));
    const fmt = (arr: typeof changed) => listText(arr.map((c) => <b key={c.module.id}>{c.module.name} ({LEVEL_LABEL[c.to]})</b>));
    const parts: React.ReactNode[] = [];
    if (up.length) parts.push(<span key="up">We also turned on {fmt(up)}, because {m.name} needs {up.length === 1 ? 'it' : 'them'}. </span>);
    if (down.length) parts.push(<span key="down">We also changed {fmt(down)}, because {down.length === 1 ? 'it needs' : 'they need'} {m.name}. </span>);
    if (autoOff.length) {
      parts.push(
        <span key="auto">
          We also turned off {listText(autoOff.map((o) => <b key={o.id}>{o.name}</b>))}: {autoOff.length === 1 ? 'it was' : 'they were'} only on because {m.name} needed {autoOff.length === 1 ? 'it' : 'them'}.
        </span>,
      );
    }
    change(next, parts.length ? { kind: down.length || autoOff.length ? 'down' : 'up', text: parts, snapshot: codes } : null, nextAuto);
  };

  const toggleOne = (code: string) => {
    const was = codes.has(code);
    const main = getMainPermission(code);
    const next = was ? turnOff(codes, [code]) : turnOn(codes, main ? [main, code] : [code]);
    const { label, section } = getPermissionParts(code);
    change(next, {
      kind: was ? 'down' : 'up',
      text: <span>{label}{main ? <> on the <b>{section}</b> page</> : null} turned {was ? 'off' : 'back on'}.</span>,
      snapshot: codes,
    });
  };

  const matchLabel = (m: AccessModule, c: string) => {
    const entry = m.entries.find((e) => e.code === c);
    return entry ? `${shortLabel(c)} on ${moduleName(entry.host)}` : shortLabel(c);
  };
  /** Permissions in `m` whose name (or sensitive kind) contains the search text. */
  const permissionMatches = (m: AccessModule, q: string) =>
    moduleCodes(m).filter((c) => !ALWAYS_ON.has(c)
      && `${matchLabel(m, c)} ${getPermissionLabel(c)} ${dangerKinds(c).map((k) => `${DANGER_TEXT[k].label} sensitive`).join(' ')}`.toLowerCase().includes(q));

  const moduleRow = (m: AccessModule, matches: string[] = []) => {
    const d = describeModule(codes, m);
    const level = d.base;
    const adjusted = d.distance > 0;
    // Anything turned off in an older role (incl. a button hidden on another
    // page, "Score Resume on Job Descriptions"); ticking it turns it back on.
    const ownMissing = d.missing.filter((c) => {
      const entry = m.entries.find((e) => e.code === c);
      return !entry || isHostOn(codes, entry.host);
    });
    const missingLabel = (c: string) => {
      const entry = m.entries.find((e) => e.code === c);
      return entry ? `${shortLabel(c)} on ${moduleName(entry.host)}` : shortLabel(c);
    };
    const alsoGives = level === 'none'
      ? Array.from(new Set([...moduleNeeds(m).map((n) => n.name), ...(NEEDS_FULL[m.id] ?? []).map((id) => MODULE_BY_ID[id]?.name ?? id)]))
      : [];
    // Custom roles are Access / No access only (decision 2026-11-06, reaffirmed
    // 2026-12-19): Partial (view only) is never offered. A role that already has
    // an area at Partial still shows that state; it just can't be picked here.
    const viewPickable = false;
    const levels: AccessLevel[] = viewPickable ? ['none', 'view', 'full'] : PICKABLE_LEVELS;
    let can: React.ReactNode;
    if (level === 'view') {
      can = <span className="font-medium text-gray-700 dark:text-slate-300">{LEVEL_NAMES.view} · choose {LEVEL_NAMES.full} or {LEVEL_NAMES.none}, or leave it as it is</span>;
    } else if (!adjusted) can = m.about;
    else if (level === 'full') {
      can = (
        <>
          <span className="font-medium text-warning-strong">{LEVEL_NAMES.full}, {d.missing.length} turned off</span>
          {' · '}
          <button type="button" className="font-semibold text-brand-blue hover:underline" onClick={() => setLevel(m, 'full')}>Turn everything back on</button>
        </>
      );
    }
    const levelButton = (v: AccessLevel) => {
      const disabled = m.always && v === 'none';
      const on = level === v;
      return (
        // Shared Tooltip: the reason shows on hover and on keyboard focus.
        <Tooltip key={v} content={disabled ? 'Everyone always has this' : on && adjusted ? 'Click to turn everything back on' : ''}>
          <button
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={disabled || undefined}
            aria-label={disabled ? `${LEVEL_LABEL[v]} (everyone always has this)` : undefined}
            onClick={disabled ? undefined : () => setLevel(m, v)}
            className={`relative z-10 w-full whitespace-nowrap rounded-[7px] px-3 py-1.5 text-center text-[12.5px] font-semibold transition-colors duration-200 motion-reduce:transition-none ${
              on ? (v === 'full' ? 'text-white' : 'text-gray-900 dark:text-slate-100') : v === 'full' ? 'text-gray-500 hover:text-brand-blue dark:text-slate-400 dark:hover:text-sky-300' : 'text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-100'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            {LEVEL_LABEL[v]}
            {on && adjusted && <span className="absolute right-[3px] top-[3px] h-1.5 w-1.5 rounded-full bg-warning ring-1 ring-white dark:ring-[var(--surface)]" />}
          </button>
        </Tooltip>
      );
    };
    const tone = AREA_TONES[m.id] ?? DEFAULT_TONE;
    const tile = level === 'none' ? `bg-gray-100 dark:bg-slate-800 ${tone.icon}` : tone.tile;
    const needs = missingFullNeeds(codes, m).map((o) => o.name).join(' and ');
    // Switched on automatically: the names of the areas that needed it.
    const autoBy = (auto[m.id] ?? []).map((id) => MODULE_BY_ID[id]?.name).filter((n): n is string => !!n);
    // Sensitive powers this area can give (badge always; the reason once it has access).
    const danger = areaDangerKinds(m.id);
    const dangerOn = danger.filter((k) => moduleCodes(m).some((c) => codes.has(c) && dangerKinds(c).includes(k)));
    const dangerTip = danger.map((k) => `${DANGER_TEXT[k].label}: ${DANGER_TEXT[k].why}`).join(' ');
    return (
      <div key={m.id} className="border-b border-gray-100 px-4 py-3.5 last:border-b-0 dark:border-slate-800">
        <div className="flex items-center gap-3 max-md:flex-wrap">
          <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg ${tile}`}><ModuleIcon module={m} className="h-[17px] w-[17px]" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-gray-900 dark:text-slate-100">
              {m.name}
              {adjusted && (
                <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-xs font-medium text-warning-strong">
                  {d.missing.length} turned off
                </span>
              )}
              {level === 'view' && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-300">{LEVEL_NAMES.view}</span>
              )}
              {autoBy.length > 0 && (
                <Tooltip content={`Turned on automatically because ${autoBy.join(' and ')} ${autoBy.length === 1 ? 'needs' : 'need'} it`}>
                  <span
                    tabIndex={0}
                    aria-label={`Auto: turned on automatically because ${autoBy.join(' and ')} ${autoBy.length === 1 ? 'needs' : 'need'} it`}
                    className="inline-block rounded-full bg-brand-blue/[0.06] px-2 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-inset ring-brand-blue/20 focus-visible:ring-2 focus-visible:ring-brand-blue/50 dark:text-sky-300"
                  >
                    Auto
                  </span>
                </Tooltip>
              )}
              {m.always && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">Always on</span>}
              {danger.length > 0 && (
                <Tooltip content={dangerTip}>
                  <Badge variant="warning" tabIndex={0} aria-label={`Sensitive: ${dangerTip}`}>
                    <AlertTriangle aria-hidden />Sensitive
                  </Badge>
                </Tooltip>
              )}
            </div>
            <div className="text-[13px] text-gray-500 dark:text-slate-400">{can}</div>
          </div>
          <div role="radiogroup" aria-label={`${m.name} access`} className={`relative grid shrink-0 rounded-[9px] bg-gray-100 p-[3px] dark:bg-slate-800 max-md:ml-[46px] max-md:w-[calc(100%-46px)] ${viewPickable ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {/* Sliding pill: white under No access / Partial, brand blue under Access.
                Hidden while the area is Partial and Partial can't be picked here. */}
            {(level !== 'view' || viewPickable) && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-[3px] left-[3px] rounded-[7px] shadow-sm transition-[transform,background-color] duration-200 ease-out motion-reduce:transition-none ${viewPickable ? 'w-[calc((100%-6px)/3)]' : 'w-[calc(50%-3px)]'} ${
                  level === 'full'
                    ? `${viewPickable ? 'translate-x-[200%]' : 'translate-x-full'} bg-brand-blue shadow-brand-blue/30`
                    : level === 'view' ? 'translate-x-full bg-white dark:bg-slate-900' : 'translate-x-0 bg-white dark:bg-slate-900'
                }`}
              />
            )}
            {levels.map(levelButton)}
          </div>
        </div>
        {dangerOn.length > 0 && (
          <div className="ml-[46px] mt-1.5 flex items-start gap-1.5 text-[12.5px] text-warning-strong">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{dangerOn.map((k) => DANGER_TEXT[k].why).join(' ')}</span>
          </div>
        )}
        {matches.length > 0 && (
          <div className="ml-[46px] mt-2.5 flex items-start gap-2.5 max-md:flex-col max-md:gap-1">
            <span className="min-w-[86px] pt-px text-[12.5px] text-gray-500 dark:text-slate-400">Matches</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {matches.map((c) => {
                // Only areas at Access can switch one permission on or off here;
                // Partial and No access areas show the state only.
                const editable = level === 'full' && !ALWAYS_ON.has(c);
                const on = codes.has(c);
                return (
                  <Chip
                    key={c}
                    state={editable ? (on ? 'on' : 'off') : on ? 'home' : 'na'}
                    label={matchLabel(m, c)}
                    note={dangerKinds(c).length ? 'Sensitive' : undefined}
                    title={editable ? (on ? 'Untick to turn it off' : 'Tick to turn it on') : level === 'full' ? undefined : `Give ${m.name} ${LEVEL_NAMES.full} to change this`}
                    onClick={editable ? () => toggleOne(c) : undefined}
                  />
                );
              })}
            </div>
          </div>
        )}
        {ownMissing.some((c) => !matches.includes(c)) && (
          <div className="ml-[46px] mt-2.5 flex items-start gap-2.5 max-md:flex-col max-md:gap-1">
            <span className="min-w-[86px] pt-px text-[12.5px] text-gray-500 dark:text-slate-400">Turned off</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {ownMissing.filter((c) => !matches.includes(c)).map((c) => <Chip key={c} state="off" label={missingLabel(c)} title="Tick to turn it back on" onClick={() => toggleOne(c)} />)}
            </div>
          </div>
        )}
        {needs && (
          <div className="ml-[46px] mt-2 text-[12.5px] font-medium text-warning-strong">
            {needs} doesn&apos;t have {LEVEL_NAMES.full}, so there may be no resumes to work with.{' '}
            <button
              type="button"
              className="font-semibold text-brand-blue hover:underline"
              onClick={() => missingFullNeeds(codes, m).forEach((o) => setLevel(o, 'full'))}
            >
              Give {needs} {LEVEL_NAMES.full}
            </button>
          </div>
        )}
        {autoBy.length > 0 && level !== 'none' && (
          <div className="ml-[46px] mt-2 text-[12.5px] text-gray-500 dark:text-slate-400">
            Turned on automatically for {autoBy.join(' and ')}. It turns off again if {autoBy.length === 1 ? 'that is' : 'those are'} turned off.{' '}
            <button
              type="button"
              className="font-semibold text-brand-blue hover:underline"
              onClick={() => {
                const next = { ...auto };
                delete next[m.id];
                onAutoChange?.(next);
              }}
            >
              Keep it on anyway
            </button>
          </div>
        )}
        {level === 'none' && alsoGives.length > 0 && (
          <div className="ml-[46px] mt-2 text-[12.5px] text-gray-500 dark:text-slate-400">
            Choosing {LEVEL_NAMES.full} here also gives {LEVEL_NAMES.full} to {alsoGives.join(' and ')}.
          </div>
        )}
      </div>
    );
  };

  const noticeTone = notice?.kind === 'down'
    ? 'bg-warning-subtle [&>svg]:text-warning-strong'
    : notice?.kind === 'up' ? 'bg-success-subtle [&>svg]:text-success-strong' : 'bg-brand-blue/5 [&>svg]:text-brand-blue';

  return (
    <div>
      <div className="mt-1 border-t border-gray-100 pt-4 dark:border-slate-800">
        <div className="text-[15px] font-semibold text-gray-900 dark:text-slate-100">What this role can do</div>
      </div>
      <AccessLevelKey counts={accessCounts(codes)} className="mb-3.5 mt-2" />
      {(() => {
        const on = SHOWN_MODULES.filter((m) => describeModule(codes, m).base !== 'none');
        const has = (id: string) => on.some((m) => m.id === id);
        const admin = ['user_management', 'subscription_billing', 'settings'].filter(has);
        return (
          <>
            <RolePlainSummary codes={codes} className="mb-3" />
            {admin.length >= 2 && (
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-warning-subtle px-3.5 py-2.5 text-[13px] text-warning-strong">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>This role can manage {listText(admin.map((id) => MODULE_BY_ID[id]?.name ?? id))}. That is admin-level access — give it only to people who need it.</span>
              </div>
            )}
          </>
        );
      })()}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an area or permission, e.g. delete" aria-label="Find an area or permission" className="tf-input pl-9" />
        </div>
        <label className="tf-choice">
          <input type="checkbox" className="tf-checkbox" checked={onlyOn} onChange={(e) => setOnlyOn(e.target.checked)} />
          Only areas with access
        </label>
      </div>
      {notice && (
        <div className={`mb-3.5 flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] text-gray-900 dark:text-slate-100 ${noticeTone}`}>
          {notice.kind === 'down' ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <Check className="mt-0.5 h-4 w-4 shrink-0" />}
          <div className="flex-1">{notice.text}</div>
          {notice.snapshot && (
            <button
              type="button"
              className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline"
              onClick={() => { onChange(notice.snapshot!); if (undoAuto) onAutoChange?.(undoAuto); setNotice(null); }}
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo
            </button>
          )}
        </div>
      )}
      {(() => {
        const q = query.trim().toLowerCase();
        // An area shows when its name matches, or any of its permissions does
        // (e.g. "delete" lists every Delete across areas, under "Matches").
        const matchesOf = (m: AccessModule) => (q ? permissionMatches(m, q) : []);
        const show = (m: AccessModule) => (!q || `${m.name} ${m.about ?? ''}`.toLowerCase().includes(q) || matchesOf(m).length > 0) && (!onlyOn || describeModule(codes, m).base !== 'none');
        const groups = MODULE_GROUPS.filter((g) => SHOWN_MODULES.some((m) => m.group === g && show(m)));
        const total = q ? SHOWN_MODULES.filter(show).reduce((n, m) => n + matchesOf(m).length, 0) : 0;
        if (!groups.length) return <p className="mb-4 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-[13px] text-gray-500 dark:border-slate-700 dark:text-slate-400">No areas or permissions match &ldquo;{query.trim()}&rdquo;.</p>;
        return (<>
          {q && <p className="mb-2 text-[12.5px] text-gray-500 dark:text-slate-400" role="status">{total ? `${total} matching permission${total === 1 ? '' : 's'} in ${SHOWN_MODULES.filter((m) => show(m) && matchesOf(m).length).length} area(s)` : 'Matching areas'}</p>}
          {groups.map((group) => (
          <div key={group} className="mb-4">
            <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">{group}</div>
            <div className="rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              {SHOWN_MODULES.filter((m) => m.group === group && show(m)).map((m) => moduleRow(m, matchesOf(m)))}
            </div>
          </div>
          ))}
        </>);
      })()}
    </div>
  );
}
