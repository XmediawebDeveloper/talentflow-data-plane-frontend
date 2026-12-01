'use client';

import { AlertTriangle, Info, AlertCircle, X } from 'lucide-react';
import { usePlanChange } from '@/components/providers/PlanChangeProvider';
import { IconButton } from '@/components/ui/icon-button';

const urgencyConfig = {
  info: {
    bg: 'bg-brand-blue/5 border-brand-blue/15 dark:bg-brand-cyan/10 dark:border-brand-cyan/25',
    text: 'text-brand-blue dark:text-brand-sky',
    icon: Info,
    iconColor: 'text-brand-cyan',
    btnBg: 'bg-brand-blue hover:bg-brand-blue/90',
  },
  warning: {
    bg: 'bg-brand-orange/10 border-brand-orange/25',
    text: 'text-[color-mix(in_srgb,var(--brand-orange-deep)_75%,black)] dark:text-brand-orange',
    icon: AlertTriangle,
    iconColor: 'text-brand-orange-deep dark:text-brand-orange',
    btnBg: 'bg-[color-mix(in_srgb,var(--brand-orange-deep)_85%,black)] hover:bg-[color-mix(in_srgb,var(--brand-orange-deep)_75%,black)]',
  },
  critical: {
    bg: 'bg-red-50 border-red-200',
    text: 'text-red-800',
    icon: AlertCircle,
    iconColor: 'text-red-500',
    btnBg: 'bg-red-600 hover:bg-red-700',
  },
};

export default function PlanChangeReviewBanner() {
  const {
    hasPendingChanges,
    isInAcceptancePeriod,
    reminderDismissed,
    dismissReminder,
    openReviewModal,
    urgency,
    daysRemaining,
  } = usePlanChange();

  if (!hasPendingChanges || !isInAcceptancePeriod || reminderDismissed) return null;

  const config = urgencyConfig[urgency];
  const Icon = config.icon;

  return (
    <div className={`border-b ${config.bg} px-4 py-3 flex items-center gap-3 shrink-0`}>
      <Icon className={`w-5 h-5 ${config.iconColor} flex-shrink-0`} />
      <p className={`text-sm ${config.text} flex-1`}>
        Your plan has upcoming changes.
        {daysRemaining !== null && (
          <> <span className="font-semibold">{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</span> to review.</>
        )}
      </p>
      <button
        onClick={openReviewModal}
        className={`px-3 py-1.5 ${config.btnBg} text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0`}
      >
        Review Changes
      </button>
      <IconButton bare label="Dismiss"
        onClick={dismissReminder}
        className="p-1 rounded hover:bg-black/5 transition-colors flex-shrink-0"
      >
        <X className={`w-4 h-4 ${config.iconColor}`} />
      </IconButton>
    </div>
  );
}
