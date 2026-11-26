'use client';

/* TEMP preview — "All CRUD inline": current flow (View goes to another page)
   vs recommended (quick-view side panel). Delete after review. */

import { useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Briefcase, ClipboardCheck, ExternalLink, FileText, Pencil, Send, Share2, Trash2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Row = { id: string; title: string; sub: string; status: string; fields: [string, string][]; actions: { label: string; icon: typeof Pencil; danger?: boolean }[] };
type Module = { key: string; label: string; icon: typeof Briefcase; listUrl: string; detailUrl: (r: Row) => string; rows: Row[] };

const MODULES: Module[] = [
  {
    key: 'jobs', label: 'Job Openings', icon: Briefcase, listUrl: '/recruitment/job-openings',
    detailUrl: (r) => `/recruitment/job-details?id=${r.id}`,
    rows: [
      { id: 'JD-152', title: 'QA Test Engineer', sub: 'Information Technology · 2-4 years', status: 'Active',
        fields: [['Location', 'Chennai'], ['Version', 'V2'], ['Created', '12 Nov 2026'], ['Scored', '18 resumes'], ['Assessed', '6'], ['Interviewed', '2']],
        actions: [{ label: 'Edit JD', icon: Pencil }, { label: 'Score resumes', icon: FileText }, { label: 'Delete', icon: Trash2, danger: true }] },
      { id: 'JD-148', title: 'React Developer', sub: 'Information Technology · 3-5 years', status: 'Draft',
        fields: [['Location', 'Remote'], ['Version', 'V1'], ['Created', '08 Nov 2026'], ['Scored', '0 resumes'], ['Assessed', '0'], ['Interviewed', '0']],
        actions: [{ label: 'Edit JD', icon: Pencil }, { label: 'Delete', icon: Trash2, danger: true }] },
    ],
  },
  {
    key: 'assessments', label: 'Assessments', icon: ClipboardCheck, listUrl: '/recruitment/assessments',
    detailUrl: (r) => `/recruitment/assessments/${r.id}`,
    rows: [
      { id: 'AS-101', title: 'Frontend Developer Screening', sub: 'MCQ + Coding · 45 min', status: 'Active',
        fields: [['Job', 'JD-148 React Developer'], ['Questions', '25'], ['Invited', '24'], ['Completed', '18'], ['Pass rate', '61%'], ['Created', '12 Nov 2026']],
        actions: [{ label: 'Send invite', icon: Send }, { label: 'Edit', icon: Pencil }, { label: 'Archive', icon: Trash2, danger: true }] },
    ],
  },
  {
    key: 'ai', label: 'AI Interviews', icon: Video, listUrl: '/recruitment/ai-interviews',
    detailUrl: (r) => `/recruitment/ai-interviews/${r.id}`,
    rows: [
      { id: 'AI-77', title: 'QA Test Engineer — Round 1', sub: '8 questions · 20 min', status: 'Published',
        fields: [['Job', 'JD-152 QA Test Engineer'], ['Questions', '8 (3 HR, 5 skill)'], ['Invited', '12'], ['Completed', '7'], ['Avg score', '68%'], ['Version', 'V1']],
        actions: [{ label: 'Send invite', icon: Send }, { label: 'View results', icon: FileText }, { label: 'Archive', icon: Trash2, danger: true }] },
    ],
  },
  {
    key: 'resumes', label: 'Resume Database', icon: FileText, listUrl: '/recruitment/resume-database',
    detailUrl: (r) => `/recruitment/resume-view/${r.id}`,
    rows: [
      { id: 'R-2041', title: 'Priya Raman', sub: 'Senior QA Engineer · 5 years', status: 'Scored 82%',
        fields: [['Email', 'priya@example.com'], ['Phone', '+91 98400 00000'], ['Skills', 'Selenium, Java, API testing'], ['Uploaded', '20 Nov 2026'], ['Best match', 'JD-152 (82%)'], ['Versions', '2']],
        actions: [{ label: 'Share', icon: Share2 }, { label: 'Invite', icon: Send }, { label: 'Delete', icon: Trash2, danger: true }] },
    ],
  },
];

const phoneQuery = '(max-width: 639.98px)';
const subscribe = (cb: () => void) => { const m = window.matchMedia(phoneQuery); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
function useIsPhone() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(phoneQuery).matches, () => false);
}

function Fields({ row }: { row: Row }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {row.fields.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="tf-meta">{k}</dt>
          <dd className="truncate text-sm font-medium text-gray-900 dark:text-slate-100" title={v}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function TmpQuickViewPreview() {
  const [flow, setFlow] = useState<'current' | 'recommended'>('recommended');
  const [modKey, setModKey] = useState(MODULES[0].key);
  const [openRow, setOpenRow] = useState<Row | null>(null);
  const [fullPage, setFullPage] = useState<Row | null>(null);
  const isPhone = useIsPhone();
  const mod = MODULES.find((m) => m.key === modKey)!;
  const url = fullPage ? mod.detailUrl(fullPage) : mod.listUrl;

  const openRecord = (r: Row) => (flow === 'current' ? setFullPage(r) : setOpenRow(r));

  return (
    <main className="min-h-screen bg-gray-50 px-3 py-6 text-gray-900 sm:px-6 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-5xl space-y-5">
        <header>
          <h1 className="tf-page-title">All CRUD inline — preview</h1>
          <p className="tf-body-secondary mt-1">Click a record. <b>Current</b>: the app moves to another page. <b>Recommended</b>: the list stays and a quick-view panel opens (right side on desktop, bottom sheet on phones), with <b>Open full page</b> for the deep detail.</p>
        </header>

        {/* Flow switch */}
        <div role="radiogroup" aria-label="Flow" className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-slate-800">
          {(['current', 'recommended'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={flow === f}
              onClick={() => { setFlow(f); setFullPage(null); setOpenRow(null); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${flow === f ? 'bg-white text-brand-blue shadow-sm dark:bg-slate-900' : 'text-gray-600 dark:text-slate-300'}`}>
              {f === 'current' ? 'Current flow (page)' : 'Recommended (side panel)'}
            </button>
          ))}
        </div>

        {/* Module tabs */}
        <div className="flex flex-wrap gap-2">
          {MODULES.map((m) => (
            <button key={m.key} type="button" onClick={() => { setModKey(m.key); setFullPage(null); setOpenRow(null); }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${m.key === modKey ? 'border-brand-blue bg-brand-blue/5 text-brand-blue' : 'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
              <m.icon className="h-4 w-4" aria-hidden />{m.label}
            </button>
          ))}
        </div>

        {/* Fake browser */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
            <span className="flex gap-1" aria-hidden><i className="h-2.5 w-2.5 rounded-full bg-red-300" /><i className="h-2.5 w-2.5 rounded-full bg-amber-300" /><i className="h-2.5 w-2.5 rounded-full bg-emerald-300" /></span>
            <span className={`min-w-0 flex-1 truncate rounded-md px-2 py-1 font-mono text-xs ${fullPage ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-white text-gray-600 dark:bg-slate-900 dark:text-slate-300'}`} title={url}>
              localhost:3003{url}
            </span>
          </div>

          {fullPage ? (
            /* Current flow: a different page */
            <div className="space-y-4 p-4 sm:p-6">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => setFullPage(null)}>Back to {mod.label}</Button>
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
                The app left the list and opened a new page — the list, its filters and scroll position are gone until you go back.
              </div>
              <div>
                <p className="tf-meta">{fullPage.id}</p>
                <h2 className="tf-section-title">{fullPage.title}</h2>
                <p className="tf-body-secondary">{fullPage.sub}</p>
              </div>
              <Fields row={fullPage} />
              <div className="h-40 rounded-lg border border-dashed border-gray-300 dark:border-slate-600" aria-hidden />
            </div>
          ) : (
            /* The list (stays on screen in the recommended flow) */
            <div className="p-3 sm:p-4">
              <p className="tf-row-title mb-3">{mod.label}</p>
              <ul className="space-y-2">
                {mod.rows.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => openRecord(r)}
                      className="flex w-full items-center gap-3 rounded-lg border border-gray-200 px-3 py-3 text-left hover:border-brand-blue/40 hover:bg-brand-blue/[0.02] dark:border-slate-700">
                      <span className="font-mono text-xs font-semibold text-brand-blue">{r.id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="tf-row-name block truncate" title={r.title}>{r.title}</span>
                        <span className="tf-meta block truncate">{r.sub}</span>
                      </span>
                      <span className="tf-badge shrink-0 bg-emerald-50 text-emerald-700">{r.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="tf-hint mt-3">Real page: <span className="font-mono">{mod.listUrl}</span> — clicking a record today opens <span className="font-mono">{mod.detailUrl(mod.rows[0]).replace(mod.rows[0].id, '…')}</span></p>
            </div>
          )}
        </div>
      </div>

      {/* Recommended: quick-view panel */}
      <Sheet open={!!openRow} onOpenChange={(o) => { if (!o) setOpenRow(null); }}>
        <SheetContent side={isPhone ? 'bottom' : 'right'} className="gap-0 p-0 sm:max-w-md max-sm:rounded-t-2xl">
          {openRow && (
            <>
              <SheetHeader className="border-b border-gray-200 p-4 pr-12 dark:border-slate-700">
                <p className="font-mono text-xs font-semibold text-brand-blue">{openRow.id}</p>
                <SheetTitle className="tf-section-title">{openRow.title}</SheetTitle>
                <SheetDescription className="tf-body-secondary">{openRow.sub} · {openRow.status}</SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-5 overflow-y-auto p-4">
                <Fields row={openRow} />
                <div className="grid grid-cols-2 gap-2">
                  {openRow.actions.map((a) => (
                    <Button key={a.label} variant={a.danger ? 'destructive' : 'secondary'} size="sm" icon={<a.icon className="h-4 w-4" />}>{a.label}</Button>
                  ))}
                </div>
              </div>
              <div className="border-t border-gray-200 p-4 dark:border-slate-700">
                <Button className="w-full" icon={<ExternalLink className="h-4 w-4" />} onClick={() => { setOpenRow(null); setFlow('current'); setFullPage(openRow); }}>
                  Open full page
                </Button>
                <p className="tf-micro-hint mt-2 text-center">Full page = today&apos;s {mod.detailUrl(openRow)}</p>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
