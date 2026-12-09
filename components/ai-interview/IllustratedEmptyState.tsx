'use client';

import { useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import {
  ILLUSTRATION_ACCENT as ACCENT,
  ILLUSTRATION_DEEP,
  IllustratedEmptyState,
  Illustration,
} from '@/components/ui/illustrated-empty-state';

/* Empty states for the AI interview result's QR Verification and Recording
   tabs, on the shared illustrated empty-state card. */

function QrIllustration() {
  return (
    <Illustration>
      {ids => (
        <>
          <circle cx="34" cy="62" r="4" fill="none" stroke={ACCENT} strokeWidth="2.5" />
          <path d="M168 12l2-7M175 20l6-5M178 30l8-1" stroke={ACCENT} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="60" y="30" width="110" height="74" rx="7" fill={`url(#${ids.blue})`} />
          <rect x="67" y="37" width="96" height="60" rx="3" fill="var(--raw-ffffff)" />
          <path d="M46 104h138a2 2 0 012 2v2a6 6 0 01-6 6H50a6 6 0 01-6-6v-2a2 2 0 012-2z" fill={`url(#${ids.blue})`} />
          <rect x="104" y="104" width="22" height="3" rx="1.5" fill="var(--raw-1f57c8)" />
          <g fill="none" stroke={ACCENT} strokeWidth="3">
            <rect x="94" y="45" width="12" height="12" rx="1.5" />
            <rect x="116" y="45" width="12" height="12" rx="1.5" />
            <rect x="94" y="67" width="12" height="12" rx="1.5" />
            <path d="M89 50v-8h8M133 42h8v8M141 76v8h-8M97 84h-8v-8" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g fill={ACCENT}>
            <rect x="98" y="49" width="4" height="4" />
            <rect x="120" y="49" width="4" height="4" />
            <rect x="98" y="71" width="4" height="4" />
            <rect x="116" y="67" width="5" height="5" />
            <rect x="123" y="72" width="5" height="5" />
            <rect x="116" y="75" width="4" height="4" />
          </g>
          <rect x="166" y="46" width="42" height="74" rx="8" fill={`url(#${ids.light})`} />
          <rect x="170" y="53" width="34" height="61" rx="4" fill="var(--raw-ffffff)" />
          <rect x="182" y="49" width="10" height="2" rx="1" fill="var(--raw-ffffff)" opacity="0.8" />
          <rect x="180" y="72" width="14" height="14" rx="1" fill="var(--raw-dce9ff)" />
          <path d="M176 72v-5h5M193 67h5v5M198 86v5h-5M181 91h-5v-5" fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </Illustration>
  );
}

function RecordingIllustration() {
  return (
    <Illustration>
      {ids => (
        <>
          <circle cx="44" cy="86" r="4" fill="none" stroke={ACCENT} strokeWidth="2.5" />
          <circle cx="194" cy="80" r="4" fill="none" stroke={ACCENT} strokeWidth="2.5" />
          <path d="M182 24v12M176 30h12" stroke={ACCENT} strokeWidth="3" strokeLinecap="round" />
          <path d="M98 10h38l16 16v46H98a4 4 0 01-4-4V14a4 4 0 014-4z" fill="var(--raw-ffffff)" stroke="var(--raw-a9cbff)" strokeWidth="2" />
          <path d="M136 10v12a4 4 0 004 4h12" fill="var(--raw-dce9ff)" stroke="var(--raw-a9cbff)" strokeWidth="2" />
          <path d="M106 30h24M106 40h36" stroke="var(--raw-7fb0ff)" strokeWidth="3" strokeLinecap="round" />
          <path d="M76 56a8 8 0 018-8h24l8 8h48a8 8 0 018 8v52a8 8 0 01-8 8H84a8 8 0 01-8-8z" fill={`url(#${ids.blue})`} />
          <rect x="100" y="74" width="44" height="32" rx="6" fill="var(--raw-ffffff)" opacity="0.3" />
          <path d="M115 81l16 9-16 9z" fill="var(--raw-ffffff)" />
          <circle cx="166" cy="118" r="17" fill="var(--raw-ffffff)" stroke={ACCENT} strokeWidth="4" />
          <path d="M166 108v11h8" fill="none" stroke={ILLUSTRATION_DEEP} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </Illustration>
  );
}

export function QrVerificationEmptyState({ message }: { message: string }) {
  return <IllustratedEmptyState illustration={<QrIllustration />} title={message} />;
}

const RECORDING_REQUEST_STORAGE = 'tf-recording-access-requests';

function readRequests(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(RECORDING_REQUEST_STORAGE) || '{}');
  } catch {
    return {};
  }
}

const requestListeners = new Set<() => void>();
function subscribeRequests(listener: () => void) {
  requestListeners.add(listener);
  return () => { requestListeners.delete(listener); };
}

/**
 * The recording was deleted at the end of the plan's data retention period.
 * Explains why (retention policy / GDPR) and lets the recruiter ask the team
 * for help. UI only for now: the request is remembered in this browser, per
 * `requestKey`, and nothing is sent to the backend.
 */
export function RecordingExpiredEmptyState({ message, requestKey }: { message: string; requestKey?: string }) {
  const [localRequestedAt, setLocalRequestedAt] = useState<string | null>(null);
  const storedRequestedAt = useSyncExternalStore(
    subscribeRequests,
    () => (requestKey ? readRequests()[requestKey] ?? null : null),
    () => null,
  );
  const requestedAt = storedRequestedAt ?? localRequestedAt;

  const submitRequest = () => {
    const now = new Date().toISOString();
    setLocalRequestedAt(now);
    if (!requestKey) return;
    try {
      localStorage.setItem(RECORDING_REQUEST_STORAGE, JSON.stringify({ ...readRequests(), [requestKey]: now }));
    } catch {
      /* storage full or blocked: the local state still shows the confirmation */
    }
    requestListeners.forEach(l => l());
  };

  return (
    <IllustratedEmptyState
      illustration={<RecordingIllustration />}
      title="Recording no longer available"
      description={`${message}. This recording has been deleted in line with your plan's data retention period and applicable data protection regulations.`}
    >
      {requestedAt ? (
        <div
          role="status"
          aria-live="polite"
          className="flex max-w-md items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left dark:border-emerald-800 dark:bg-emerald-950/40"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <div>
            <p className="tf-row-title">Request submitted</p>
            <p className="tf-body-secondary mt-0.5">
              Thank you. Our team has received your request and will get back to you shortly.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={submitRequest}
            className="tf-btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-semibold"
          >
            <Send className="h-4 w-4" aria-hidden />
            Request recording
          </button>
          <p className="tf-hint max-w-sm">Need this recording for a legal or compliance reason? Send a request to our team.</p>
        </div>
      )}
    </IllustratedEmptyState>
  );
}
