'use client';

import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useState, useEffect, useMemo } from 'react';
import { ScrollText, CheckCircle, AlertCircle, Eye, FileText, Shield, Cookie, Printer, Download, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import type { IconComponent } from '@/lib/types/icon';
import { termsService } from '@/lib/services/termsService';
import type { DocumentType } from '@/lib/services/termsService';
import { formatIST } from '@/lib/utils/dateUtils';
import type { TermsAcceptanceRecord, TermsAndConditions } from '@/lib/types/terms';
import ListPagination from '@/components/ListPagination';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { sanitizeHtml } from '@/lib/utils/sanitizeHtml';
import { IconButton } from '@/components/ui/icon-button';
import AppModal from '@/components/ui/app-modal';
import { IllustratedEmptyState, IconTileIllustration } from '@/components/ui/illustrated-empty-state';
import { tabPill } from '@/components/ui/filter-pills';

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

const FILTERS: { key: 'all' | DocumentType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'TERMS_AND_CONDITIONS', label: 'Terms' },
  { key: 'PRIVACY_POLICY', label: 'Privacy' },
  { key: 'COOKIES_POLICY', label: 'Cookies' },
];

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A standalone HTML copy of a document, for Print and Download. */
const documentFileHtml = (doc: TermsAndConditions, title: string) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)} ${escapeHtml(doc.version)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;line-height:1.6}</style>
</head><body>
<h1>${escapeHtml(title)}</h1>
<p>Version ${escapeHtml(doc.version)} · Effective ${escapeHtml(formatIST(doc.effective_date))}</p>
${sanitizeHtml(doc.content_html)}
</body></html>`;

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

export default function LegalCompliancePage() {
  const [history, setHistory] = useState<TermsAcceptanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<'all' | DocumentType>('all');

  const [viewingDoc, setViewingDoc] = useState<TermsAndConditions | null>(null);
  const [viewingTitle, setViewingTitle] = useState<string>('');
  const [viewingDocType, setViewingDocType] = useState<DocumentType | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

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

  const filteredHistory = filter === 'all'
    ? history
    : history.filter(r => TITLE_TO_DOCUMENT_TYPE[r.terms_title || ''] === filter);

  const paginatedHistory = filteredHistory.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const lastAcceptedAt = history.reduce<string | null>(
    (latest, r) => (!latest || new Date(r.accepted_at) > new Date(latest) ? r.accepted_at : latest),
    null,
  );

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const data = await termsService.getAcceptanceHistory();
        setHistory(data);
      } catch (err: any) {
        console.error('[Legal] Failed to fetch acceptance history:', err);
        setError(`Couldn't load acceptance history. ${err.message || 'Please try again.'}`);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [reloadKey]);

  const retry = () => {
    setError(null);
    setLoading(true);
    setReloadKey(k => k + 1);
  };

  const handleView = async (record: TermsAcceptanceRecord) => {
    const title = record.terms_title || '';
    const documentType = TITLE_TO_DOCUMENT_TYPE[title];
    if (!documentType) return;

    setViewingDoc(null);
    setDocError(null);
    setViewingTitle(title);
    setViewingDocType(documentType);
    setDocLoading(true);
    try {
      const doc = await termsService.getCurrentTerms(documentType);
      setViewingDoc(doc);
    } catch (err: any) {
      setDocError(`Couldn't load this document. ${err.message || 'Please try again.'}`);
    } finally {
      setDocLoading(false);
    }
  };

  const closeModal = () => {
    setViewingDoc(null);
    setDocError(null);
    setViewingTitle('');
    setViewingDocType(null);
  };

  const printDocument = () => {
    if (!viewingDoc) return;
    // A hidden frame, so no pop-up blocker gets in the way. "Save as PDF" is in the print dialog.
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

  const downloadDocument = () => {
    if (!viewingDoc) return;
    const blob = new Blob([documentFileHtml(viewingDoc, viewingTitle)], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${viewingTitle}-${viewingDoc.version}`.replace(/[^a-z0-9.]+/gi, '-').toLowerCase() + '.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const DocIcon = viewingDocType ? DOCUMENT_TYPE_ICON[viewingDocType] : FileText;
  const modalOpen = docLoading || !!viewingDoc || !!docError;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet space-y-4 sm:space-y-6">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Profile Settings', href: '/settings/general-settings' }, { label: 'Legal & Compliance' }]} />

      <section className="relative overflow-hidden tf-card-soft p-4 sm:p-6">
        <div className="relative flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
            <ScrollText className="h-5 w-5 text-brand-blue" />
          </div>
          <div>
            <h1 className="tf-page-title">Legal & Compliance</h1>
            <p className="mt-2 max-w-2xl tf-body-secondary">Audit trail of all legal document acceptances for your organization.</p>
          </div>
        </div>
      </section>

      <div className="tf-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-5 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
              <FileText className="h-5 w-5 text-brand-blue" />
            </span>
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
          />
        ) : filteredHistory.length === 0 ? (
          <IllustratedEmptyState
            bordered={false}
            illustration={<IconTileIllustration icon={Search} />}
            title="No records for this document"
            action={{ label: 'Show all documents', onClick: () => setFilter('all'), variant: 'link' }}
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
                        <IconButton bare label={`View ${record.terms_title || 'document'}`} tooltip="View" type="button" onClick={() => handleView(record)} className="tf-icon-btn-outline">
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
                    <IconButton bare label={`View ${record.terms_title || 'document'}`} tooltip="View" type="button" onClick={() => handleView(record)} className="tf-icon-btn-outline">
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
            {filteredHistory.length} {filteredHistory.length === 1 ? 'document' : 'documents'}
          </p>
        ) : (
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={filteredHistory.length}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            itemLabel="documents"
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
        bodyClassName="prose prose-sm max-w-none dark:prose-invert"
        footerStart={viewingDoc ? <>Effective: {formatIST(viewingDoc.effective_date)}</> : undefined}
        actions={viewingDoc ? [
          { label: 'Print', variant: 'secondary', icon: <Printer className="w-4 h-4" />, onClick: printDocument },
          { label: 'Download', variant: 'secondary', icon: <Download className="w-4 h-4" />, onClick: downloadDocument },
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
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(viewingDoc.content_html) }} />
        ) : null}
      </AppModal>
      </div>
      </div>
    </main>
  );
}
