'use client';

import { AlertTriangle, Info, AlertCircle, X } from 'lucide-react';
import { useTerms } from '@/components/providers/TermsProvider';
import { useAuth } from '@/lib/hooks/useAuth';
import { IconButton } from '@/components/ui/icon-button';

// Names for the banner text (the pending document may not be the T&C).
const DOC_NAMES: Record<string, string> = {
  TERMS_AND_CONDITIONS: 'Terms & Conditions',
  PRIVACY_POLICY: 'Privacy Policy',
  COOKIES_POLICY: 'Cookie Policy',
};

const urgencyConfig = {
  info: {
    bg: 'bg-blue-50 border-blue-200',
    text: 'text-blue-800',
    icon: Info,
    iconColor: 'text-blue-500',
    btnBg: 'bg-blue-600 hover:bg-blue-700',
  },
  warning: {
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-800',
    icon: AlertTriangle,
    iconColor: 'text-amber-500',
    btnBg: 'bg-amber-600 hover:bg-amber-700',
  },
  critical: {
    bg: 'bg-red-50 border-red-200',
    text: 'text-red-800',
    icon: AlertCircle,
    iconColor: 'text-red-500',
    btnBg: 'bg-red-600 hover:bg-red-700',
  },
};

export default function TermsReminderBanner() {
  const {
    needsAcceptance,
    isInGracePeriod,
    reminderDismissed,
    dismissReminder,
    openAcceptanceModal,
    urgency,
    daysRemaining,
    currentDocumentType,
    totalDocsRequired,
  } = useTerms();
  const { isTenantAdmin } = useAuth();

  // In the last 2 days (critical) the banner can't be dismissed: access is blocked when it runs out.
  const critical = urgency === 'critical';
  if (!needsAcceptance || !isInGracePeriod || (reminderDismissed && !critical) || !isTenantAdmin) return null;
  const docName = totalDocsRequired > 1
    ? 'Updated legal documents'
    : `The updated ${(currentDocumentType && DOC_NAMES[currentDocumentType]) || 'Terms & Conditions'}`;

  const config = urgencyConfig[urgency];
  const Icon = config.icon;

  return (
    <div role={critical ? 'alert' : 'status'} className={`border-b ${config.bg} px-3 sm:px-4 py-3 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 shrink-0`}>
      <Icon aria-hidden="true" className={`w-5 h-5 ${config.iconColor} flex-shrink-0`} />
      <p className={`text-sm ${config.text} flex-1 min-w-0`}>
        {docName} {totalDocsRequired > 1 ? 'need' : 'needs'} your acceptance.
        {daysRemaining !== null && (
          daysRemaining <= 0
            ? <> <span className="font-semibold">Last day</span> — accept today to keep access for your team.</>
            : <> You have <span className="font-semibold">{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</span> left; after that your team loses access until it is accepted.</>
        )}
      </p>
      <div className="flex w-full sm:w-auto items-center justify-end gap-2">
        <button
          type="button"
          onClick={openAcceptanceModal}
          className={`px-3 py-1.5 ${config.btnBg} text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0`}
        >
          Review & Accept
        </button>
        {!critical && (
          <IconButton bare label="Dismiss"
            onClick={dismissReminder}
            className="p-1 rounded hover:bg-black/5 transition-colors flex-shrink-0"
          >
            <X className={`w-4 h-4 ${config.iconColor}`} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
