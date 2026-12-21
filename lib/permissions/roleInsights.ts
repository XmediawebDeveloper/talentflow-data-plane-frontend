/**
 * Role page helpers built only on the permission catalogue and moduleLevels:
 * starting templates, a plain-English "can / cannot" summary, and which
 * permissions are sensitive (admin-level). Nothing here changes who can do
 * what: it only describes a set of permission codes, or builds one through
 * the same applyWithAuto the editor uses.
 */
import {
  ALWAYS_ON,
  MODULE_BY_ID,
  SHOWN_MODULES,
  applyWithAuto,
  describeModule,
  moduleCodes,
  turnOff,
  type AccessLevel,
  type AutoMap,
} from '@/lib/permissions/moduleLevels';
import { getAllCatalogCodes } from '@/lib/permissions/permissionRules';
import { getPermissionParts } from '@/lib/constants/permissionCategories';

// Sensitive permissions

export type DangerKind = 'delete' | 'users' | 'roles' | 'billing' | 'api';

export const DANGER_TEXT: Record<DangerKind, { label: string; why: string }> = {
  delete: { label: 'Delete', why: 'Deleting can\u2019t be undone.' },
  users: { label: 'Manage users', why: 'Can add or remove people and change what they can do.' },
  roles: { label: 'Roles & permissions', why: 'Can change what every role, including their own, is allowed to do.' },
  billing: { label: 'Billing & payments', why: 'Can change the plan and payment details, which costs money.' },
  api: { label: 'API keys', why: 'Can create API keys that reach company data from outside the app.' },
};

const USER_ADMIN = new Set(['users:create', 'users:update', 'users:delete', 'users:disable', 'users:assign_role', 'users:reset_password', 'users:force_password_change']);
const BILLING_ADMIN = new Set(['billing:upgrade', 'usage:upgrade', 'payment_methods:create', 'payment_methods:update', 'payment_methods:delete']);

/** Why a permission is sensitive, or null. A code can match more than one kind. */
export const dangerKinds = (code: string): DangerKind[] => {
  const out: DangerKind[] = [];
  if (/(^|:|_)delete(_|$)/.test(code.split(':')[1] ?? '')) out.push('delete');
  if (USER_ADMIN.has(code)) out.push('users');
  if (code === 'settings:permissions_roles') out.push('roles');
  if (BILLING_ADMIN.has(code)) out.push('billing');
  if (code === 'settings:api_management') out.push('api');
  return out;
};

/** Sensitive codes the role has, grouped by kind (only kinds it has). */
export const dangerSummary = (codes: Iterable<string>): { kind: DangerKind; codes: string[] }[] => {
  const by = new Map<DangerKind, string[]>();
  for (const c of codes) {
    if (ALWAYS_ON.has(c)) continue;
    for (const k of dangerKinds(c)) by.set(k, [...(by.get(k) ?? []), c]);
  }
  return (Object.keys(DANGER_TEXT) as DangerKind[]).filter((k) => by.has(k)).map((k) => ({ kind: k, codes: by.get(k)! }));
};

/** Sensitive kinds an area CAN grant (whether or not the role has them). */
export const areaDangerKinds = (moduleId: string): DangerKind[] => {
  const m = MODULE_BY_ID[moduleId];
  if (!m) return [];
  return Array.from(new Set(moduleCodes(m).flatMap(dangerKinds)));
};

// Plain-English summary

const VERBS: Record<string, { view: string; full: string }> = {
  job_description: { view: 'view jobs', full: 'manage jobs' },
  resume_scoring: { view: 'see resume scores', full: 'score resumes' },
  ai_talent_match: { view: 'see AI Talent Match results', full: 'run AI Talent Match' },
  assessments: { view: 'see assessment results', full: 'create assessments and invite candidates' },
  ai_interviews: { view: 'see AI interview results', full: 'run AI interviews and invite candidates' },
  my_resumes: { view: 'see their own resumes', full: 'upload resumes' },
  internal_database: { view: 'browse the shared database', full: 'manage the shared database' },
  hr_question_bank: { view: 'see HR questions', full: 'manage HR questions' },
  user_management: { view: 'see users', full: 'manage users' },
  teams: { view: 'see teams', full: 'manage teams' },
  subscription_billing: { view: 'see billing', full: 'manage billing' },
  settings: { view: 'see company settings', full: 'change company settings' },
};

const ALL_DELETE_CODES = (() => {
  try { return getAllCatalogCodes().filter((c) => dangerKinds(c).includes('delete')); } catch { return []; }
})();

/**
 * "Can: view jobs, upload resumes … Cannot: delete anything, see billing …".
 * Can = every area with access (its level's verb). Cannot = the important
 * things first (delete, billing, users, roles), then other areas without access.
 */
export const plainSummary = (codes: Set<string>): { can: string[]; cannot: string[] } => {
  const can: string[] = [];
  const cannotAreas: string[] = [];
  for (const m of SHOWN_MODULES) {
    const d = describeModule(codes, m);
    const v = VERBS[m.id] ?? { view: `see ${m.name}`, full: `use ${m.name}` };
    if (d.base === 'none') cannotAreas.push(m.id);
    else can.push(d.base === 'view' ? v.view : v.full);
  }
  const cannot: string[] = [];
  const has = (c: string) => codes.has(c);
  const anyDelete = ALL_DELETE_CODES.some(has);
  if (!anyDelete) cannot.push('delete anything');
  if (cannotAreas.includes('subscription_billing')) cannot.push('see billing');
  else if (!Array.from(BILLING_ADMIN).some(has)) cannot.push('change billing');
  if (cannotAreas.includes('user_management')) cannot.push('see or manage users');
  else if (!Array.from(USER_ADMIN).some(has)) cannot.push('manage users');
  if (!has('settings:permissions_roles')) cannot.push('change roles');
  for (const id of cannotAreas) {
    if (id === 'subscription_billing' || id === 'user_management' || id === 'settings') continue;
    cannot.push(`use ${MODULE_BY_ID[id]?.name ?? id}`);
  }
  return { can, cannot };
};

/** "a, b and c" */
export const joinList = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

// Templates

export interface RoleTemplate {
  id: string;
  name: string;
  about: string;
  /** Area levels, applied in order with the editor's own rules. */
  levels: [string, AccessLevel][];
  /** Sensitive kinds switched off after the levels are set. */
  without?: DangerKind[];
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    id: 'recruiter',
    name: 'Recruiter',
    about: 'Jobs, resumes, scoring, assessments and AI interviews. No deleting, no admin.',
    levels: [
      ['job_description', 'full'], ['my_resumes', 'full'], ['resume_scoring', 'full'], ['ai_talent_match', 'full'],
      ['internal_database', 'full'], ['assessments', 'full'], ['ai_interviews', 'full'], ['hr_question_bank', 'full'],
    ],
    without: ['delete'],
  },
  {
    id: 'hiring_manager',
    name: 'Hiring Manager',
    about: 'Manages jobs, scoring, Talent Match, assessments, AI interviews and teams. No deleting, no admin.',
    levels: [
      ['job_description', 'full'], ['resume_scoring', 'full'], ['ai_talent_match', 'full'],
      ['assessments', 'full'], ['ai_interviews', 'full'], ['teams', 'full'],
    ],
    without: ['delete'],
  },
];

/** The codes and Auto marks a template starts with (same rules as picking levels by hand). */
export const buildTemplate = (t: RoleTemplate): { codes: Set<string>; auto: AutoMap } => {
  let codes = new Set<string>(ALWAYS_ON);
  let auto: AutoMap = {};
  for (const [id, level] of t.levels) {
    const m = MODULE_BY_ID[id];
    if (!m) continue;
    const r = applyWithAuto(codes, auto, m, level);
    codes = r.codes;
    auto = r.auto;
  }
  if (t.without?.length) {
    const off = Array.from(codes).filter((c) => dangerKinds(c).some((k) => t.without!.includes(k)));
    codes = turnOff(codes, off);
  }
  return { codes, auto };
};

/** "Delete" on "Jobs" style label for a code. */
export const codeLabel = (code: string) => {
  const { label, section } = getPermissionParts(code);
  return section ? `${label} (${section})` : label;
};
