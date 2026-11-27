'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { X, FileText, AlertTriangle, Loader2, LogOut, Check, Shield, ShieldCheck, Cookie, ChevronRight, Headphones, ExternalLink } from 'lucide-react';
import type { IconComponent } from '@/lib/types/icon';
import { useTerms } from '@/components/providers/TermsProvider';
import { useAuth } from '@/lib/hooks/useAuth';
import { getLoginUrl } from '@/lib/services/authService';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import type { DocumentType } from '@/lib/services/termsService';
import { sanitizeHtml } from '@/lib/utils/sanitizeHtml';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

const DOC_META: Record<DocumentType, { label: string; checkboxText: string; Icon: IconComponent }> = {
  TERMS_AND_CONDITIONS: {
    label: 'Terms & Conditions',
    checkboxText: 'I have read and understand the Terms & Conditions',
    Icon: FileText,
  },
  PRIVACY_POLICY: {
    label: 'Privacy Policy',
    checkboxText: 'I have read and understand the Privacy Policy',
    Icon: Shield,
  },
  COOKIES_POLICY: {
    label: 'Cookie Policy',
    checkboxText: 'I have read and understand the Cookie Policy',
    Icon: Cookie,
  },
};

export default function TermsAcceptanceModal() {
  const {
    showAcceptanceModal,
    closeAcceptanceModal,
    currentTerms,
    currentDocumentType,
    currentDocStep,
    totalDocsRequired,
    acceptTerms,
    isBlocked,
    isInGracePeriod,
    daysRemaining,
  } = useTerms();
  const { logout } = useAuth();
  const router = useRouter();

  const [accepting, setAccepting] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [checkboxAgreed, setCheckboxAgreed] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  // Reset scroll/checkbox state when the document changes
  useEffect(() => {
    if (showAcceptanceModal) {
      setHasScrolledToBottom(false);
      setCheckboxAgreed(false);
      setAccepting(false);
      // Scroll content to top for new document
      if (contentRef.current) {
        contentRef.current.scrollTop = 0;
      }
    }
  }, [showAcceptanceModal, currentDocumentType]);

  const handleScroll = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const threshold = 50;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    if (isAtBottom) setHasScrolledToBottom(true);
  }, []);

  const canAccept = hasScrolledToBottom || checkboxAgreed;

  const handleAccept = async () => {
    if (!canAccept) return;
    setAccepting(true);
    try {
      const success = await acceptTerms();
      if (success) {
        const docLabel = currentDocumentType ? DOC_META[currentDocumentType].label : 'document';
        toast.success(`${docLabel} accepted successfully`);
      } else {
        showErrorToast(null, `Couldn't accept the ${currentDocumentType ? DOC_META[currentDocumentType].label : 'document'}`);
      }
    } catch (err) {
      showErrorToast(err, `Couldn't accept the ${currentDocumentType ? DOC_META[currentDocumentType].label : 'document'}`);
    } finally {
      setAccepting(false);
    }
  };

  const handleSignOut = async () => {
    const loginUrl = getLoginUrl();
    await logout();
    router.push(loginUrl);
  };

  if (!showAcceptanceModal || !currentTerms || !currentDocumentType) return null;

  const meta = DOC_META[currentDocumentType];
  const DocIcon = meta.Icon;
  const showStepIndicator = totalDocsRequired > 1;
  const updatedAt = new Date(currentTerms.published_at || currentTerms.effective_date);
  const lastUpdated = Number.isNaN(updatedAt.getTime())
    ? null
    : updatedAt.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  return (
    <ModalA11y><div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 px-4 py-4 sm:px-7 sm:py-5 flex items-center justify-between gap-3 shrink-0">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-20 h-44 w-72 rounded-full bg-indigo-400/20" />
          <div className="relative flex items-center gap-3 sm:gap-5 min-w-0">
            <div className="w-11 h-11 sm:w-14 sm:h-14 shrink-0 bg-white/15 ring-1 ring-white/25 rounded-full flex items-center justify-center">
              <DocIcon className="w-5 h-5 sm:w-7 sm:h-7 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 sm:border-l sm:border-white/30 sm:pl-5">
              <h2 className="text-lg sm:text-xl font-bold text-white truncate" title={currentTerms.title}>{currentTerms.title}</h2>
              <p className="text-blue-100 text-sm">
                Version {currentTerms.version}
                {lastUpdated && <><span aria-hidden="true" className="mx-1.5">&bull;</span>Last updated: {lastUpdated}</>}
              </p>
            </div>
          </div>
          {isInGracePeriod && (
            <IconButton bare label="Close"
              onClick={closeAcceptanceModal}
              className="relative shrink-0 p-2 rounded-full bg-white/15 hover:bg-white/25 transition-colors"
            >
              <X className="w-5 h-5 text-white" />
            </IconButton>
          )}
        </div>

        {/* Step indicator (only when multiple docs need acceptance) */}
        {showStepIndicator && (
          <div className="px-4 sm:px-7 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 shrink-0">
            <ol className="flex items-center" aria-label={`Document ${currentDocStep} of ${totalDocsRequired}`}>
              {Array.from({ length: totalDocsRequired }).map((_, i) => (
                <li key={i} className="flex items-center">
                  {i > 0 && <span aria-hidden="true" className={`h-0.5 w-5 sm:w-7 ${i < currentDocStep ? 'bg-blue-600' : 'bg-gray-200'}`} />}
                  <span
                    aria-current={i === currentDocStep - 1 ? 'step' : undefined}
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                      i < currentDocStep - 1
                        ? 'bg-blue-600 text-white'
                        : i === currentDocStep - 1
                        ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {i < currentDocStep - 1 ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
                  </span>
                </li>
              ))}
            </ol>
            <span className="text-sm text-blue-700 font-medium sm:border-l sm:border-gray-200 dark:sm:border-[var(--border)] sm:pl-4">
              Document {currentDocStep} of {totalDocsRequired}: {meta.label}
            </span>
          </div>
        )}

        {/* Grace period info bar */}
        {isInGracePeriod && daysRemaining !== null && (
          <div className="mx-4 sm:mx-7 mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <p className="text-sm text-amber-800">
              You have <span className="font-semibold">{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</span> remaining to accept the updated documents before access is restricted.
            </p>
          </div>
        )}

        {/* What to do */}
        <div className="mx-4 sm:mx-7 mt-4 rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-100 px-4 py-3 flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-600/25">
            <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm sm:text-[0.9375rem] font-semibold text-gray-900">Please read the {meta.label} carefully.</p>
            <p className="text-xs sm:text-sm text-blue-700">Scroll to the end, or tick the box below, to accept.</p>
          </div>
        </div>

        {/* Scrollable content */}
        <div
          ref={contentRef}
          onScroll={handleScroll}
          className="flex-1 min-h-24 overflow-y-auto mx-4 sm:mx-7 mt-3 rounded-2xl border border-gray-200 px-4 sm:px-6 py-4 prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(currentTerms.content_html) }}
        />

        {/* Footer */}
        <div className="px-4 sm:px-7 pt-3 pb-4 space-y-3 shrink-0">
          {/* Checkbox fallback */}
          {!hasScrolledToBottom && (
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={checkboxAgreed}
                onChange={(e) => setCheckboxAgreed(e.target.checked)}
                className="tf-checkbox mt-1 focus:ring-blue-500"
              />
              <span className="tf-body-secondary">{meta.checkboxText}</span>
            </label>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <button
              onClick={handleAccept}
              disabled={!canAccept || accepting}
              className="sm:flex-[2] px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {accepting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Accepting...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  {showStepIndicator && currentDocStep < totalDocsRequired
                    ? <>Accept & Continue ({currentDocStep}/{totalDocsRequired})<ChevronRight className="w-4 h-4" aria-hidden="true" /></>
                    : 'I Accept'}
                </>
              )}
            </button>

            {isInGracePeriod && (
              <button
                onClick={closeAcceptanceModal}
                className="sm:flex-1 px-5 py-3 bg-white text-gray-800 rounded-xl font-semibold hover:bg-gray-50 transition-colors border border-gray-300 flex items-center justify-center"
              >
                Remind Me Later
              </button>
            )}

            {isBlocked && (
              <button
                onClick={handleSignOut}
                className="sm:flex-1 px-5 py-3 bg-white text-gray-800 rounded-xl font-semibold hover:bg-gray-50 transition-colors border border-gray-300 flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            )}
          </div>

          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-3 border-t border-gray-100 text-center tf-body-muted">
            <Headphones className="w-4 h-4 text-gray-500" aria-hidden="true" />
            Need help? Contact us at
            <a
              href="mailto:support@talentflow.com?subject=Terms & Conditions - Support Request"
              className="text-blue-600 hover:text-blue-700 font-medium underline inline-flex items-center gap-1"
            >
              support@talentflow.com
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </p>
        </div>
      </div>
    </div></ModalA11y>
  );
}
