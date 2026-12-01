'use client';

import { FileText, LogOut, ExternalLink, ShieldCheck, ArrowRight, Headphones } from 'lucide-react';
import { useTerms } from '@/components/providers/TermsProvider';
import { useAuth } from '@/lib/hooks/useAuth';
import { getLoginUrl } from '@/lib/services/authService';
import { useRouter } from 'next/navigation';
import { ModalA11y } from '@/components/ui/modal-a11y';
import type { ReactNode } from 'react';

const DOCUMENT_LABELS: Record<string, string> = {
  TERMS_AND_CONDITIONS: 'Terms & Conditions',
  PRIVACY_POLICY: 'Privacy Policy',
  COOKIES_POLICY: 'Cookies Policy',
};

/**
 * Renders the generic suspended screen unless the block is an overdue legal
 * document. The terms status endpoints only answer for a suspended tenant
 * when it was suspended for not accepting documents (backend rule), so
 * `isBlocked` here means the admin can fix it by accepting.
 */
export function SuspendedUnlessTermsBlocked({ children }: { children: ReactNode }) {
  const { isBlocked } = useTerms();
  if (isBlocked) return null;
  return <>{children}</>;
}

interface TermsBlockingOverlayProps {
  /** Kept for callers; a terms-caused suspension still shows this overlay. */
  accountSuspended?: boolean;
}

export default function TermsBlockingOverlay(_props: TermsBlockingOverlayProps) {
  const { isBlocked, openAcceptanceModal, currentTerms, currentDocumentType } = useTerms();
  const { logout, isTenantAdmin, user } = useAuth();
  const router = useRouter();

  if (!isBlocked) return null;

  const documentLabel = (currentDocumentType && DOCUMENT_LABELS[currentDocumentType]) || 'Terms & Conditions';

  const handleSignOut = async () => {
    const loginUrl = getLoginUrl();
    await logout();
    router.push(loginUrl);
  };

  const handleContactSupport = () => {
    window.location.href = 'mailto:support@talentflow.com?subject=Legal documents - Support Request';
  };

  return (
    <ModalA11y><div className="fixed inset-0 z-[95] overflow-y-auto">
      <div className="min-h-[100dvh] bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-3 sm:p-6">
        <div className="w-full max-w-2xl">
          <div className="bg-white rounded-3xl shadow-2xl shadow-blue-900/10 border border-blue-100 overflow-hidden">
            <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 px-5 py-5 sm:px-8 sm:py-7">
              <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
              <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-16 h-48 w-72 rounded-full bg-indigo-400/20" />
              <div className="relative flex items-center gap-4 sm:gap-6">
                <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 bg-white/15 ring-1 ring-white/25 rounded-2xl flex items-center justify-center">
                  <FileText className="w-6 h-6 sm:w-8 sm:h-8 text-white" aria-hidden="true" />
                </div>
                <div className="min-w-0 sm:border-l sm:border-white/30 sm:pl-6">
                  <h1 className="text-xl sm:text-2xl font-bold text-white">{documentLabel} Update</h1>
                  <p className="text-blue-100 text-sm sm:text-base mt-1">Action required to continue using TalentFlow</p>
                </div>
              </div>
            </div>

            <div className="px-4 py-5 sm:px-8 sm:py-7">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-100 p-4 sm:p-6 mb-6">
                <div aria-hidden="true" className="relative mx-auto sm:mx-0 h-24 w-28 shrink-0">
                  <div className="absolute left-0 top-6 h-16 w-16 rounded-full bg-blue-100" />
                  <div className="absolute left-4 top-1 h-[84px] w-16 rotate-[-6deg] rounded-xl bg-white shadow-lg shadow-blue-900/10 ring-1 ring-blue-100 px-2.5 py-3 space-y-1.5">
                    <div className="h-1.5 w-8 rounded-full bg-blue-500" />
                    <div className="h-1.5 w-10 rounded-full bg-blue-200" />
                    <div className="h-1.5 w-9 rounded-full bg-blue-200" />
                    <div className="h-1.5 w-6 rounded-full bg-blue-200" />
                  </div>
                  <div className="absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-600/30">
                    <ShieldCheck className="h-6 w-6 text-white" />
                  </div>
                </div>
                <div className="min-w-0 sm:border-l sm:border-blue-200 sm:pl-6">
                  {isTenantAdmin ? (
                    <>
                      <p className="text-base sm:text-lg font-semibold text-gray-900 mb-1.5">
                        Our {documentLabel} has been updated and requires your acceptance to continue.
                      </p>
                      <p className="text-sm text-gray-600">
                        The grace period for accepting the update has ended. Please review and accept it to regain access.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-base sm:text-lg font-semibold text-gray-900 mb-1.5">
                        Your organization&apos;s administrator needs to accept the updated {documentLabel}.
                      </p>
                      <p className="text-sm text-gray-600">
                        Access is on hold until the account owner accepts the updated {documentLabel}. Please contact your administrator{user?.tenantAdminEmail ? ` at ${user.tenantAdminEmail}` : ''} to restore access.
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="divide-y divide-gray-100 mb-6">
                <div className="flex items-start gap-4 pb-4">
                  <div className="w-11 h-11 bg-blue-50 rounded-full flex items-center justify-center shrink-0">
                    <span className="text-blue-700 text-lg font-bold" aria-hidden="true">!</span>
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <h3 className="font-semibold text-gray-900 mb-1">What do I need to do?</h3>
                    <p className="tf-body-secondary">
                      Review the updated terms and accept them to restore full access to your account and all features.
                    </p>
                  </div>
                </div>

                {currentTerms && (
                  <div className="flex items-start gap-4 pt-4">
                    <div className="w-11 h-11 bg-blue-50 rounded-full flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-blue-700" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <h3 className="font-semibold text-gray-900 mb-1">Updated {documentLabel}</h3>
                      <p className="tf-body-secondary">
                        {currentTerms.title} - Version {currentTerms.version}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {isTenantAdmin && (
                  <button
                    onClick={openAcceptanceModal}
                    className="group sm:flex-[3] px-5 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-600/25 hover:shadow-xl flex items-center justify-center gap-2.5"
                  >
                    <FileText className="w-5 h-5" aria-hidden="true" />
                    Review & Accept
                    <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                  </button>
                )}

                <button
                  onClick={handleSignOut}
                  className="sm:flex-[2] px-5 py-3.5 bg-white text-gray-800 rounded-xl font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2.5 border border-gray-300"
                >
                  <LogOut className="w-5 h-5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>

              <div className="mt-6 pt-5 border-t border-gray-100">
                <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center tf-body-muted">
                  <Headphones className="w-4 h-4 text-gray-500" aria-hidden="true" />
                  Need help? Contact us at
                  <button
                    onClick={handleContactSupport}
                    className="text-blue-600 hover:text-blue-700 font-medium underline inline-flex items-center gap-1"
                  >
                    support@talentflow.com
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div></ModalA11y>
  );
}
