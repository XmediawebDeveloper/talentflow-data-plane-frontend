'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ScrollText, CheckCircle, AlertCircle, Eye, FileText, Shield, Cookie, Printer, Download, RefreshCw, Search, Clock, AlertTriangle, GitCompare, ListTree, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import type { IconComponent } from '@/lib/types/icon';
import { termsService } from '@/lib/services/termsService';
import type { DocumentType } from '@/lib/services/termsService';
import { formatIST } from '@/lib/utils/dateUtils';
import type { TermsAcceptanceRecord, TermsAcceptanceStatus, TermsAndConditions } from '@/lib/types/terms';
import ListPagination from '@/components/ListPagination';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { sanitizeHtml } from '@/lib/utils/sanitizeHtml';
import { IconButton } from '@/components/ui/icon-button';
import AppModal from '@/components/ui/app-modal';
import { IllustratedEmptyState, IconTileIllustration } from '@/components/ui/illustrated-empty-state';
import { tabPill } from '@/components/ui/filter-pills';
import SettingsPageHeader, { SettingsIconTile } from '@/components/settings/SettingsPageHeader';
import { useTerms } from '@/components/providers/TermsProvider';
import { useAuth } from '@/lib/hooks/useAuth';

const TITLE_TO_DOCUMENT_TYPE: Record<string, DocumentType> = {
  'Terms & Conditions': 'TERMS_AND_CONDITIONS',
  'Privacy Policy': 'PRIVACY_POLICY',
  'Cookies Policy': 'COOKIES_POLICY',
};

const DOCUMENT_TYPE_ICON: Record<DocumentType, IconComponent> = {
  TERMS_AND_CONDITIONS: FileText,
  PRIVACY_POLICY: Shield,
  COOKIES_POLICY: Cookie,
};

// The three documents, in the order the status cards show them.
const DOCUMENTS: { type: DocumentType; title: string }[] = [
  { type: 'TERMS_AND_CONDITIONS', title: 'Terms & Conditions' },
  { type: 'PRIVACY_POLICY', title: 'Privacy Policy' },
  { type: 'COOKIES_POLICY', title: 'Cookies Policy' },
];

const FILTERS: { key: 'all' | DocumentType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'TERMS_AND_CONDITIONS', label: 'Terms' },
  { key: 'PRIVACY_POLICY', label: 'Privacy' },
  { key: 'COOKIES_POLICY', label: 'Cookies' },
];

// Above this many paragraphs on either side, "Compare" is skipped (the diff is O(n·m)).
const MAX_COMPARE_PARAGRAPHS = 800;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A standalone HTML copy of a document, for Print. */
const documentFileHtml = (doc: TermsAndConditions, title: string) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)} ${escapeHtml(doc.version)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;line-height:1.6}</style>
</head><body>
<h1>${escapeHtml(title)}</h1>
<p>Version ${escapeHtml(doc.version)} · Effective ${escapeHtml(formatIST(doc.effective_date))}</p>
${sanitizeHtml(doc.content_html)}
</body></html>`;

/** A real document (the API answers `{ data: null }` when nothing is published). */
const isDocument = (doc: unknown): doc is TermsAndConditions =>
  !!doc && typeof doc === 'object' && 'id' in doc && 'content_html' in doc && !!(doc as TermsAndConditions).id;

/** Paragraphs of a document, for Compare: the plain text, else the HTML with tags removed. */
const paragraphsOf = (doc: TermsAndConditions): string[] => {
  let text = doc.content_plain || '';
  if (!text && typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(sanitizeHtml(doc.content_html), 'text/html');
    parsed.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,div,br,tr').forEach(el => el.append('\n'));
    text = parsed.body.textContent || '';
  }
  return text.split(/\n+/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
};

type DiffPart = { kind: 'same' | 'added' | 'removed'; text: string };

/** Paragraph-level diff (longest common subsequence). */
const diffParagraphs = (before: string[], after: string[]): DiffPart[] => {
  const n = before.length;
  const m = after.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) { out.push({ kind: 'same', text: after[j] }); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) { out.push({ kind: 'removed', text: before[i] }); i++; }
    else { out.push({ kind: 'added', text: after[j] }); j++; }
  }
  while (i < n) out.push({ kind: 'removed', text: before[i++] });
  while (j < m) out.push({ kind: 'added', text: after[j++] });
  return out;
};

/** Sanitised document HTML with ids on its headings, plus the heading list for "Contents". */
const withHeadingAnchors = (html: string): { html: string; headings: { id: string; text: string; level: number }[] } => {
  const clean = sanitizeHtml(html);
  if (typeof DOMParser === 'undefined') return { html: clean, headings: [] };
  const parsed = new DOMParser().parseFromString(clean, 'text/html');
  const headings: { id: string; text: string; level: number }[] = [];
  parsed.body.querySelectorAll('h1,h2,h3').forEach((el, i) => {
    const text = (el.textContent || '').trim();
    if (!text) return;
    const id = `legal-doc-section-${i}`;
    el.setAttribute('id', id);
    headings.push({ id, text, level: Number(el.tagName.slice(1)) });
  });
  return { html: parsed.body.innerHTML, headings };
};

function DocTitle({ title }: { title?: string }) {
  const type = TITLE_TO_DOCUMENT_TYPE[title || ''];
  const Icon = type ? DOCUMENT_TYPE_ICON[type] : FileText;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden="true" />
      <span className="truncate" title={title || undefined}>{title || '—'}</span>
    </span>
  );
}

function AcceptedBadge() {
  return (
    <span className="tf-badge shrink-0 bg-brand-teal/10 text-brand-teal ring-1 ring-brand-teal/15">
      <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
      Accepted
    </span>
  );
}

function TypeBadge({ latest }: { latest: boolean }) {
  return latest ? (
    <span className="tf-badge shrink-0 bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/15" title="Latest version accepted for this document">
      Latest
    </span>
  ) : (
    <span className="tf-badge shrink-0 bg-gray-100 text-gray-600 ring-1 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700" title="A newer version of this document was accepted later">
      Older
    </span>
  );
}

type DocState = { doc: TermsAndConditions | null; status: TermsAcceptanceStatus | null };

export default function LegalCompliancePage() {
  const { isTenantAdmin } = useAuth();
  const terms = useTerms();

  const [history, setHistory] = useState<TermsAcceptanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<'all' | DocumentType>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Current version + this organization's acceptance status, per document.
  const [docStates, setDocStates] = useState<Partial<Record<DocumentType, DocState>>>({});
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);

  const [viewingDoc, setViewingDoc] = useState<TermsAndConditions | null>(null);
  const [viewingTitle, setViewingTitle] = useState<string>('');
  const [viewingDocType, setViewingDocType] = useState<DocumentType | null>(null);
  const [viewingNote, setViewingNote] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(false);
  const [previousDoc, setPreviousDoc] = useState<TermsAndConditions | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const docBodyRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLElement>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const rootRef = useScrollRestoration<HTMLElement>('settings-legal', !loading);
  useListStatePersistence(
    'settings-legal',
    { currentPage, itemsPerPage, filter },
    (s) => {
      if (FILTERS.some((f) => f.key === s.filter)) setFilter(s.filter as 'all' | DocumentType);
      if (typeof s.currentPage === 'number') setCurrentPage(s.currentPage);
      if (typeof s.itemsPerPage === 'number') setItemsPerPage(s.itemsPerPage);
    },
  );

  // The newest acceptance of each document is "Latest"; earlier ones are "Older".
  const latestIds = useMemo(() => {
    const newest = new Map<string, TermsAcceptanceRecord>();
    for (const r of history) {
      const key = r.terms_title || r.terms_id;
      const seen = newest.get(key);
      if (!seen || new Date(r.accepted_at) > new Date(seen.accepted_at)) newest.set(key, r);
    }
    return new Set([...newest.values()].map(r => r.id));
  }, [history]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: history.length };
    for (const r of history) {
      const type = TITLE_TO_DOCUMENT_TYPE[r.terms_title || ''];
      if (type) c[type] = (c[type] || 0) + 1;
    }
    return c;
  }, [history]);

  const searchText = search.trim().toLowerCase();
  const fromTime = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
  const toTime = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;
  const hasExtraFilters = !!searchText || fromTime !== null || toTime !== null;

  const filteredHistory = history.filter(r => {
    if (filter !== 'all' && TITLE_TO_DOCUMENT_TYPE[r.terms_title || ''] !== filter) return false;
    if (searchText) {
      const haystack = [r.terms_title, r.terms_version, r.accepted_by, r.accepted_by_name, r.accepted_by_email]
        .filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(searchText)) return false;
    }
    const at = new Date(r.accepted_at).getTime();
    if (fromTime !== null && at < fromTime) return false;
    if (toTime !== null && at > toTime) return false;
    return true;
  });

  const paginatedHistory = filteredHistory.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const lastAcceptedAt = history.reduce<string | null>(
    (latest, r) => (!latest || new Date(r.accepted_at) > new Date(latest) ? r.accepted_at : latest),
    null,
  );

  const clearHistoryFilters = () => {
    setFilter('all');
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
  };

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const data = await termsService.getAcceptanceHistory();
        setHistory(data);
      } catch (err: unknown) {
        console.error('[Legal] Failed to fetch acceptance history:', err);
        setError(`Couldn't load acceptance history. ${(err instanceof Error && err.message) || 'Please try again.'}`);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [reloadKey]);

  const loadDocStates = useCallback(async (forceRefresh: boolean) => {
    const results = await Promise.all(DOCUMENTS.map(async ({ type }) => {
      const [doc, status] = await Promise.allSettled([
        termsService.getCurrentTerms(type),
        termsService.getAcceptanceStatus(forceRefresh, type),
      ]);
      return [type, {
        doc: doc.status === 'fulfilled' && isDocument(doc.value) ? doc.value : null,
        status: status.status === 'fulfilled' ? status.value : null,
      }, doc.status === 'rejected' && status.status === 'rejected'] as const;
    }));
    setDocStates(Object.fromEntries(results.map(([type, state]) => [type, state])));
    setStatusError(results.every(([, , failed]) => failed));
    setStatusLoading(false);
  }, []);

  // Load once, and again whenever the acceptance flow (banner / modal) finishes a document.
  const pendingSignature = `${terms.needsAcceptance}|${terms.currentDocumentType ?? ''}`;
  const firstLoad = useRef(true);
  useEffect(() => {
    const run = async () => {
      await loadDocStates(!firstLoad.current);
      if (!firstLoad.current) setReloadKey(k => k + 1); // a new acceptance belongs in the history too
      firstLoad.current = false;
    };
    run();
  }, [pendingSignature, loadDocStates]);

  const retry = () => {
    setError(null);
    setLoading(true);
    setReloadKey(k => k + 1);
  };

  const resetViewer = () => {
    setViewingDoc(null);
    setDocError(null);
    setViewingNote(null);
    setCompareOn(false);
    setPreviousDoc(null);
    setCompareError(null);
    setReadProgress(0);
  };

  const openDocument = async (title: string, documentType: DocumentType, load: () => Promise<TermsAndConditions>, fallback?: () => Promise<TermsAndConditions>) => {
    resetViewer();
    setViewingTitle(title);
    setViewingDocType(documentType);
    setDocLoading(true);
    try {
      const doc = await load();
      if (!isDocument(doc)) throw new Error('This document is not published yet.');
      setViewingDoc(doc);
    } catch (err: unknown) {
      if (fallback) {
        try {
          const doc = await fallback();
          if (!isDocument(doc)) throw new Error('This document is not published yet.');
          setViewingDoc(doc);
          setViewingNote("The accepted version couldn't be loaded, so the current version is shown.");
          return;
        } catch {
          // fall through to the error below
        }
      }
      setDocError(`Couldn't load this document. ${(err instanceof Error && err.message) || 'Please try again.'}`);
    } finally {
      setDocLoading(false);
    }
  };

  // History row: the exact version that was accepted (current version if that fails).
  const handleView = (record: TermsAcceptanceRecord) => {
    const title = record.terms_title || '';
    const documentType = TITLE_TO_DOCUMENT_TYPE[title];
    if (!documentType) return;
    openDocument(title, documentType, () => termsService.getTermsVersion(record.terms_id), () => termsService.getCurrentTerms(documentType));
  };

  const viewCurrent = (type: DocumentType) => {
    const title = DOCUMENTS.find(d => d.type === type)?.title || 'Document';
    const known = docStates[type]?.doc;
    openDocument(title, type, () => (known ? Promise.resolve(known) : termsService.getCurrentTerms(type)));
  };

  const closeModal = () => {
    resetViewer();
    setViewingTitle('');
    setViewingDocType(null);
  };

  const toggleCompare = async () => {
    if (compareOn) { setCompareOn(false); return; }
    setCompareOn(true);
    if (previousDoc || !viewingDoc?.previous_version_id) return;
    setCompareLoading(true);
    setCompareError(null);
    try {
      const prev = await termsService.getTermsVersion(viewingDoc.previous_version_id);
      if (!isDocument(prev)) throw new Error('The previous version is not available.');
      setPreviousDoc(prev);
    } catch (err: unknown) {
      setCompareError(`Couldn't load the previous version. ${(err instanceof Error && err.message) || ''}`.trim());
    } finally {
      setCompareLoading(false);
    }
  };

  const docContent = useMemo(
    () => (viewingDoc ? withHeadingAnchors(viewingDoc.content_html) : { html: '', headings: [] }),
    [viewingDoc],
  );

  const diff = useMemo(() => {
    if (!compareOn || !viewingDoc || !previousDoc) return null;
    const before = paragraphsOf(previousDoc);
    const after = paragraphsOf(viewingDoc);
    if (before.length > MAX_COMPARE_PARAGRAPHS || after.length > MAX_COMPARE_PARAGRAPHS) return 'too-long' as const;
    return diffParagraphs(before, after);
  }, [compareOn, viewingDoc, previousDoc]);

  // Reading progress: follow the modal's own scroll area (the nearest scrollable parent).
  useEffect(() => {
    if (!viewingDoc) return;
    const el = docBodyRef.current;
    let scroller: HTMLElement | null = el?.parentElement ?? null;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    const target = scroller;
    const onScroll = () => {
      const max = target.scrollHeight - target.clientHeight;
      setReadProgress(max > 0 ? Math.min(100, Math.round((target.scrollTop / max) * 100)) : 100);
    };
    onScroll();
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [viewingDoc, compareOn]);

  const printDocument = () => {
    if (!viewingDoc) return;
    // A hidden frame, so no pop-up blocker gets in the way.
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
    document.body.appendChild(frame);
    const frameDoc = frame.contentDocument;
    if (!frameDoc || !frame.contentWindow) {
      frame.remove();
      toast.error("Couldn't open the print dialog");
      return;
    }
    frameDoc.open();
    frameDoc.write(documentFileHtml(viewingDoc, viewingTitle));
    frameDoc.close();
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1000);
  };

  // A real PDF (same html2pdf approach as the interview transcript export).
  const downloadPdf = async () => {
    if (!viewingDoc || pdfBusy) return;
    setPdfBusy(true);
    const root = document.createElement('div');
    root.style.cssText = 'width:720px;padding:8px 4px;font-family:Inter,"Segoe UI",Arial,sans-serif;line-height:1.6;font-size:12px;background:#fff;color:#111';
    root.innerHTML = `<h1 style="font-size:20px;margin:0 0 4px">${escapeHtml(viewingTitle)}</h1>
<p style="margin:0 0 16px;color:#555">Version ${escapeHtml(viewingDoc.version)} · Effective ${escapeHtml(formatIST(viewingDoc.effective_date))}</p>
${sanitizeHtml(viewingDoc.content_html)}`;
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      await html2pdf().set({
        margin: [12, 12, 14, 12],
        filename: `${viewingTitle}-${viewingDoc.version}`.replace(/[^a-z0-9.]+/gi, '-').toLowerCase() + '.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      }).from(root).save();
    } catch (err) {
      console.error('[Legal] PDF export failed:', err);
      toast.error("Couldn't create the PDF — use Print and choose “Save as PDF” instead");
    } finally {
      setPdfBusy(false);
    }
  };

  const DocIcon = viewingDocType ? DOCUMENT_TYPE_ICON[viewingDocType] : FileText;
  const modalOpen = docLoading || !!viewingDoc || !!docError;

  // Organisation-wide summary line (everyone sees it; only the owner can accept).
  const pendingDocs = DOCUMENTS.filter(d => docStates[d.type]?.doc && docStates[d.type]?.status && !docStates[d.type]?.status?.has_accepted_current);
  const publishedCount = DOCUMENTS.filter(d => docStates[d.type]?.doc).length;
  const newestAcceptance = (type: DocumentType, termsId?: string | null) => history
    .filter(r => TITLE_TO_DOCUMENT_TYPE[r.terms_title || ''] === type && (!termsId || r.terms_id === termsId))
    .sort((a, b) => new Date(b.accepted_at).getTime() - new Date(a.accepted_at).getTime())[0];

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet space-y-4 sm:space-y-6">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Profile Settings', href: '/settings/general-settings' }, { label: 'Legal & Compliance' }]} />
        <PageHelp id="settings-legal" summary="Read the Terms, Privacy Policy and other legal documents, and see which versions you accepted." tips={["When a document is updated you may be asked to accept the new version before you continue."]} guideArticle="general-settings" />

      <SettingsPageHeader
        icon={ScrollText}
        title="Legal & Compliance"
        description="The legal documents your organization works under, and a record of every acceptance."
      />

      {/* Current documents — what is in force now and whether it is accepted. */}
      <section ref={cardsRef} aria-labelledby="legal-current-docs" className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <SettingsIconTile icon={Shield} />
            <div className="min-w-0">
              <h2 id="legal-current-docs" className="tf-section-title">Current documents</h2>
              <p className="tf-body-muted">The versions in force now, and whether they are accepted.</p>
            </div>
          </div>
          {!statusLoading && !statusError && publishedCount > 0 && (
            <p className={`tf-meta flex items-center gap-1.5 ${pendingDocs.length ? '!text-brand-orange-deep' : ''}`}>
              {pendingDocs.length === 0 ? (
                <><CheckCircle aria-hidden="true" className="h-3.5 w-3.5 text-brand-teal" />Your organization has accepted the latest version of every document.</>
              ) : isTenantAdmin ? (
                <><AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />{pendingDocs.length} updated {pendingDocs.length === 1 ? 'document needs' : 'documents need'} your acceptance.</>
              ) : (
                <><AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />{pendingDocs.length} updated {pendingDocs.length === 1 ? 'document is' : 'documents are'} waiting for your account owner to accept.</>
              )}
            </p>
          )}
        </div>

        {statusLoading ? (
          <div className="tf-grid-3">
            {DOCUMENTS.map(d => (
              <div key={d.type} className="tf-card-soft p-4 space-y-3">
                <div className="flex items-center gap-2"><Skeleton className="h-8 w-8 rounded-lg" /><Skeleton className="h-4 w-32" /></div>
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-3.5 w-44" />
                <Skeleton className="h-8 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : statusError ? (
          <div className="tf-card-soft flex flex-col items-center gap-3 p-6 text-center">
            <p className="flex items-center gap-2 text-destructive">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              Couldn&apos;t load the current documents.
            </p>
            <Button variant="secondary" size="sm" onClick={() => { setStatusLoading(true); loadDocStates(true); }} icon={<RefreshCw className="w-4 h-4" />}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="tf-grid-3">
            {DOCUMENTS.map(({ type, title }) => {
              const state = docStates[type];
              const doc = state?.doc ?? null;
              const status = state?.status ?? null;
              const Icon = DOCUMENT_TYPE_ICON[type];
              const accepted = !!status?.has_accepted_current;
              const pending = !!doc && !!status && !accepted;
              const overdue = pending && (status?.acceptance_overdue === true);
              const days = status?.days_remaining ?? null;
              const acceptance = accepted ? newestAcceptance(type, status?.current_terms_id) : undefined;
              return (
                <article
                  key={type}
                  className={`tf-card-soft flex flex-col overflow-hidden ${pending ? (overdue ? '!border-destructive/40 ring-1 !ring-destructive/20' : '!border-brand-orange/40 ring-1 !ring-brand-orange/20') : ''}`}
                >
                  {pending && (
                    <div className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium ${overdue ? 'bg-destructive-subtle text-destructive' : 'bg-brand-orange/10 text-brand-orange-deep'}`}>
                      <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      {overdue
                        ? 'Overdue — access is blocked until it is accepted'
                        : `New version ${doc?.version ?? ''} waiting${days !== null ? ` · ${days <= 0 ? 'last day' : `${days} day${days === 1 ? '' : 's'} left`}` : ''}`}
                    </div>
                  )}
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
                        <Icon aria-hidden="true" className="h-4 w-4 text-brand-blue" />
                      </span>
                      <h3 className="tf-row-title truncate">{title}</h3>
                    </div>

                    {!doc ? (
                      <p className="tf-meta">Not published yet.</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tf-badge bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/15">{doc.version}</span>
                          {accepted ? <AcceptedBadge /> : status ? (
                            <span className={`tf-badge ${overdue ? 'bg-destructive-subtle text-destructive' : 'bg-brand-orange/10 text-brand-orange-deep'}`}>
                              <Clock aria-hidden="true" className="h-3.5 w-3.5" />Pending
                            </span>
                          ) : null}
                        </div>
                        <p className="tf-meta">Effective {formatIST(doc.effective_date)}</p>
                        {accepted && (
                          <p className="tf-meta">
                            {acceptance
                              ? <>Accepted by <span className="font-medium text-gray-900 dark:text-slate-100">{acceptance.accepted_by || acceptance.accepted_by_name}</span> on {formatIST(acceptance.accepted_at)}</>
                              : 'Accepted by your organization'}
                          </p>
                        )}
                        {pending && !isTenantAdmin && (
                          <p className="tf-meta">Your account owner needs to accept this version.</p>
                        )}
                      </>
                    )}

                    {doc && (
                      <div className="mt-auto flex flex-wrap gap-2 pt-1">
                        <Button type="button" variant="secondary" size="sm" onClick={() => viewCurrent(type)} icon={<Eye className="w-4 h-4" />}>
                          View
                        </Button>
                        {pending && isTenantAdmin && (
                          <Button type="button" variant="primary" size="sm" onClick={terms.openAcceptanceModal} icon={<CheckCircle className="w-4 h-4" />}>
                            Review &amp; Accept
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="tf-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <SettingsIconTile icon={FileText} />
              <div className="min-w-0">
                <h2 className="tf-section-title">Acceptance History</h2>
                {loading ? (
                  <Skeleton className="mt-1 h-3 w-40" aria-busy="true" aria-label="Loading acceptance count" />
                ) : (
                  <p className="tf-meta">
                    {`${history.length} ${history.length === 1 ? 'acceptance' : 'acceptances'}${lastAcceptedAt ? ` · last on ${formatIST(lastAcceptedAt)}` : ''}`}
                  </p>
                )}
              </div>
            </div>
            {!loading && !error && history.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by document">
                {FILTERS.map(f => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => { setFilter(f.key); setCurrentPage(1); }}
                    className={tabPill(filter === f.key)}
                  >
                    {f.label}
                    <span className="tabular-nums opacity-80">{counts[f.key] || 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Search + date range — for when the history grows long. */}
          {!loading && !error && history.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                  placeholder="Search version, name or email"
                  aria-label="Search acceptance history"
                  className="tf-input h-9 w-full pl-9"
                />
              </div>
              <div className="flex items-end gap-2">
                <label className="flex flex-col gap-1 tf-meta">
                  From
                  <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }} className="tf-input h-9" />
                </label>
                <label className="flex flex-col gap-1 tf-meta">
                  To
                  <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }} className="tf-input h-9" />
                </label>
              </div>
              {(hasExtraFilters || filter !== 'all') && (
                <Button type="button" variant="secondary" size="sm" onClick={clearHistoryFilters} icon={<X className="w-4 h-4" />} className="sm:mb-0.5">
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              {/* Neutral skeleton matching the Acceptance History table columns:
                  Title, Version, Accepted By, Accepted On, Status, Type, View. */}
              <div className="grid grid-cols-7 gap-4 border-b border-gray-100 bg-gray-50 px-6 py-3">
                {['w-20', 'w-16', 'w-24', 'w-24', 'w-16', 'w-14', 'w-20'].map((w, i) => (
                  <Skeleton key={i} className={`h-3 ${w}`} />
                ))}
              </div>
              <div className="divide-y divide-gray-100">
                {Array.from({ length: 6 }).map((_, r) => (
                  <div key={r} className="grid grid-cols-7 items-center gap-4 px-6 py-4">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-5 w-14 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                    <Skeleton className="h-6 w-14 rounded-full" />
                    <Skeleton className="h-7 w-16 rounded-lg" />
                  </div>
                ))}
              </div>
            </div>
            {/* Phones / tablets: card skeletons, like the cards that follow. */}
            <div className="space-y-3 p-3 lg:hidden">
              {Array.from({ length: 3 }).map((_, r) => (
                <div key={r} className="space-y-2.5 rounded-xl border border-gray-100 dark:border-slate-700/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-7 w-7 rounded-lg" />
                  </div>
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-10 rounded-full" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3.5 w-48" />
                  <Skeleton className="h-3.5 w-36" />
                </div>
              ))}
            </div>
          </>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
            <p className="flex items-center gap-2 text-destructive">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
            <Button variant="secondary" size="sm" onClick={retry} icon={<RefreshCw className="w-4 h-4" />}>
              Retry
            </Button>
          </div>
        ) : history.length === 0 ? (
          <IllustratedEmptyState
            bordered={false}
            illustration={<IconTileIllustration icon={ScrollText} />}
            title="No acceptance records yet"
            description="When someone in your organization accepts the Terms, Privacy or Cookies policy, it shows up here."
            action={{
              label: 'View current documents',
              onClick: () => {
                const first = DOCUMENTS.find(d => docStates[d.type]?.doc);
                if (first) viewCurrent(first.type);
                else cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
              variant: 'link',
            }}
          />
        ) : filteredHistory.length === 0 ? (
          <IllustratedEmptyState
            bordered={false}
            illustration={<IconTileIllustration icon={Search} />}
            title="No records match these filters"
            action={{ label: 'Clear filters', onClick: clearHistoryFilters, variant: 'link' }}
          />
        ) : (
          <>
          <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
            <table className="w-full">
              <thead>
                <tr className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-700/60">
                  <th className="tf-th-cell text-left tf-th">Title</th>
                  <th className="tf-th-cell text-left tf-th">Version</th>
                  <th className="tf-th-cell text-left tf-th">Accepted By</th>
                  <th className="tf-th-cell text-left tf-th">Accepted On</th>
                  <th className="tf-th-cell text-left tf-th">Status</th>
                  <th className="tf-th-cell text-left tf-th">Type</th>
                  <th className="tf-th-cell text-left tf-th">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {paginatedHistory.map((record) => (
                  <tr key={record.id} className="hover:bg-brand-cyan/[0.04] transition-colors">
                    <td className="tf-td tf-body"><DocTitle title={record.terms_title} /></td>
                    <td className="tf-td tf-row-name">
                      <span className="tf-badge bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/15">{record.terms_version}</span>
                    </td>
                    <td className="tf-td">
                      <div>
                        <p className="tf-row-name">{record.accepted_by || record.accepted_by_name}</p>
                        <p className="tf-meta max-w-[10rem] truncate" title={record.accepted_by_email}>{record.accepted_by_email}</p>
                      </div>
                    </td>
                    <td className="tf-td tf-body-secondary">
                      {formatIST(record.accepted_at)}
                    </td>
                    <td className="tf-td">
                      <AcceptedBadge />
                    </td>
                    <td className="tf-td">
                      <TypeBadge latest={latestIds.has(record.id)} />
                    </td>
                    <td className="tf-td">
                      {TITLE_TO_DOCUMENT_TYPE[record.terms_title || ''] ? (
                        <IconButton bare label={`View ${record.terms_title || 'document'} ${record.terms_version}`} tooltip="View this version" type="button" onClick={() => handleView(record)} className="tf-icon-btn-outline">
                          <Eye />
                        </IconButton>
                      ) : (
                        <span className="tf-hint">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MobileRecordList className="p-3">
            {paginatedHistory.map((record) => (
              <MobileRecordCard
                key={record.id}
                /* 👁 View at the right end of the name line, as on the Support Tickets cards. */
                className="tf-jdv-actions-inline"
                badges={
                  <>
                    <span className="tf-badge bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/15">{record.terms_version}</span>
                    <AcceptedBadge />
                    <TypeBadge latest={latestIds.has(record.id)} />
                  </>
                }
                title={<DocTitle title={record.terms_title} />}
                actions={
                  TITLE_TO_DOCUMENT_TYPE[record.terms_title || ''] ? (
                    <IconButton bare label={`View ${record.terms_title || 'document'} ${record.terms_version}`} tooltip="View this version" type="button" onClick={() => handleView(record)} className="tf-icon-btn-outline">
                      <Eye />
                    </IconButton>
                  ) : undefined
                }
                fields={[
                  { label: 'Accepted By', value: record.accepted_by || record.accepted_by_name },
                  ...(record.accepted_by_email
                    ? [{ label: 'Email', value: <span className="block truncate" title={record.accepted_by_email}>{record.accepted_by_email}</span> }]
                    : []),
                  { label: 'Accepted On', value: formatIST(record.accepted_at) },
                ]}
              />
            ))}
          </MobileRecordList>
          </>
        )}
      </div>

      {/* Pagination — a plain count while everything fits on one page */}
      {!loading && !error && filteredHistory.length > 0 && (
        filteredHistory.length <= itemsPerPage ? (
          <p className="tf-meta text-center sm:text-left">
            {filteredHistory.length} {filteredHistory.length === 1 ? 'record' : 'records'}
          </p>
        ) : (
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={filteredHistory.length}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            itemLabel="records"
          />
        )
      )}

      <AppModal
        open={modalOpen}
        onCancel={closeModal}
        size="md"
        zIndexClass="z-[90]"
        mobileSheet
        closeButton
        icon={<DocIcon />}
        title={viewingTitle || 'Document'}
        subtitle={viewingDoc ? `Version ${viewingDoc.version}` : undefined}
        bodyClassName="max-w-none"
        footerStart={viewingDoc ? <>Effective: {formatIST(viewingDoc.effective_date)}</> : undefined}
        actions={viewingDoc ? [
          { label: 'Print', variant: 'secondary', icon: <Printer className="w-4 h-4" />, onClick: printDocument },
          { label: pdfBusy ? 'Creating PDF…' : 'Download PDF', variant: 'secondary', icon: pdfBusy ? <RefreshCw className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <Download className="w-4 h-4" />, onClick: downloadPdf },
        ] : []}
        compactFooter
      >
        {docLoading ? (
          <div className="space-y-4 py-2">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ) : docError ? (
          <div className="flex items-center justify-center py-16 text-destructive">
            <AlertCircle className="w-5 h-5 mr-2" />
            <span>{docError}</span>
          </div>
        ) : viewingDoc ? (
          <div ref={docBodyRef} className="space-y-4">
            {/* Reading progress — sticks to the top of the scrolling body. */}
            <div className="sticky top-0 z-10 -mx-1 bg-white dark:bg-[var(--surface)] px-1 pb-2 pt-0.5">
              <div
                role="progressbar"
                aria-label="Reading progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={readProgress}
                className="h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700"
              >
                <div className="h-full rounded-full bg-brand-blue transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${readProgress}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {viewingDoc.previous_version_id && (
                  <Button
                    type="button"
                    variant={compareOn ? 'primary' : 'secondary'}
                    size="sm"
                    aria-pressed={compareOn}
                    onClick={toggleCompare}
                    icon={compareLoading ? <RefreshCw className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <GitCompare className="w-4 h-4" />}
                  >
                    {compareOn ? 'Showing changes' : 'Compare with previous version'}
                  </Button>
                )}
                {!compareOn && docContent.headings.length > 1 && (
                  <details className="relative">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-1.5 text-sm text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800">
                      <ListTree aria-hidden="true" className="h-4 w-4" />Contents ({docContent.headings.length})
                    </summary>
                    <nav aria-label="Document contents" className="absolute left-0 z-20 mt-1 max-h-72 w-72 max-w-[80vw] overflow-y-auto rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-[var(--surface)]">
                      {docContent.headings.map(h => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={(e) => {
                            document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                          }}
                          className={`block w-full truncate rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-brand-blue/5 dark:text-slate-200 ${h.level > 2 ? 'pl-5' : ''}`}
                          title={h.text}
                        >
                          {h.text}
                        </button>
                      ))}
                    </nav>
                  </details>
                )}
              </div>
            </div>

            {viewingNote && (
              <p className="flex items-start gap-2 rounded-lg border border-brand-orange/25 bg-brand-orange/10 p-2.5 text-sm text-brand-orange-deep">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{viewingNote}
              </p>
            )}

            {viewingDoc.summary_of_changes && !compareOn && (
              <div className="rounded-lg border border-brand-blue/20 bg-brand-blue/5 p-3">
                <p className="mb-1 flex items-center gap-1.5 tf-row-title"><Sparkles aria-hidden="true" className="h-4 w-4 text-brand-blue" />What changed in this version</p>
                <p className="whitespace-pre-line tf-body-secondary">{viewingDoc.summary_of_changes}</p>
              </div>
            )}

            {compareOn ? (
              compareLoading ? (
                <div className="space-y-3 py-2">
                  <Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-2/3" />
                </div>
              ) : compareError ? (
                <p className="flex items-center gap-2 py-6 text-destructive"><AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" />{compareError}</p>
              ) : diff === 'too-long' ? (
                <p className="py-6 tf-body-secondary">This document is too long to compare here. Download both versions as PDF to compare them.</p>
              ) : diff ? (
                <div className="space-y-2">
                  <p className="tf-meta flex flex-wrap items-center gap-3">
                    Comparing {previousDoc?.version} → {viewingDoc.version}
                    <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-success" />Added</span>
                    <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-destructive" />Removed</span>
                  </p>
                  {diff.every(p => p.kind === 'same') && (
                    <p className="tf-body-secondary">No text changes between these versions.</p>
                  )}
                  {diff.map((part, i) => (
                    <p
                      key={i}
                      className={`rounded-md px-2.5 py-1.5 text-sm leading-relaxed ${
                        part.kind === 'added' ? 'bg-success-subtle text-gray-900 dark:text-slate-100 border-l-4 border-success'
                          : part.kind === 'removed' ? 'bg-destructive-subtle text-gray-600 line-through decoration-destructive/60 dark:text-slate-400 border-l-4 border-destructive'
                          : 'text-gray-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="sr-only">{part.kind === 'added' ? 'Added: ' : part.kind === 'removed' ? 'Removed: ' : ''}</span>
                      {part.text}
                    </p>
                  ))}
                </div>
              ) : null
            ) : (
              <div className="prose prose-sm max-w-none dark:prose-invert [&_h1]:scroll-mt-20 [&_h2]:scroll-mt-20 [&_h3]:scroll-mt-20" dangerouslySetInnerHTML={{ __html: docContent.html }} />
            )}
          </div>
        ) : null}
      </AppModal>
      </div>
      </div>
    </main>
  );
}
