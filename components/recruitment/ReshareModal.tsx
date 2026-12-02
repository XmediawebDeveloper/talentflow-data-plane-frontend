'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CircleCheck, Info, Loader2, RefreshCw } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import { PRODUCT_NAME } from '@/lib/constants/brand';

export interface ResharePreview {
  candidate_name?: string | null;
  candidate_email?: string | null;
  last_status?: string | null;
  in_progress: boolean;
  system_issue: boolean;
  system_issue_code?: string | null;
  cost: 'free' | 'unit';
  can_reshare: boolean;
}

export interface ReshareModalProps {
  /** The invitation / session being re-shared; null keeps the popup closed. */
  target: { candidate_name?: string | null; candidate_email?: string | null } | null;
  /** "assessment" | "interview" — drives the wording. */
  kind: 'assessment' | 'interview';
  /** Loads what the confirmation shows (status, problem on our side, cost). */
  loadPreview: () => Promise<ResharePreview>;
  /** Sends the new invitation. Throw to keep the popup open. */
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}

/** Small row label: a failure in the application (not the candidate) hit this candidate. */
export function SystemIssueBadge({ inv }: { inv: { system_issue_at?: string | null } | null | undefined }) {
  if (!inv?.system_issue_at) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-medium text-amber-800"
      title={`A problem in the ${PRODUCT_NAME} application stopped this candidate. Re-share is recommended.`}
    >
      {PRODUCT_NAME} application issue · Re-share recommended
    </span>
  );
}

const REASONS = [
  `A problem in the ${PRODUCT_NAME} application stopped the candidate`,
  'The candidate had a technical problem',
  'Retake requested by the recruiter',
  'Other',
];

const PROBLEM_TEXT: Array<[string, string]> = [
  ['PISTON', 'The code runner was unavailable.'],
  ['ASR', 'The speech recognition service failed.'],
  ['TTS', 'The voice service failed.'],
  ['AI_PROVIDER', 'An AI service was unavailable.'],
];

const problemText = (code?: string | null) => {
  const c = (code || '').toUpperCase();
  return PROBLEM_TEXT.find(([k]) => c.includes(k))?.[1] || 'A platform error stopped the attempt.';
};

/**
 * Re-share confirmation, shared by Assessments and AI Interviews: the candidate
 * gets a NEW invitation and NEW questions and starts from the beginning; the
 * earlier attempt is kept for reference. Shows whether a problem on our side
 * was found and whether the new attempt is free or uses a unit.
 */
export default function ReshareModal(props: ReshareModalProps) {
  // Keyed per candidate so the form starts empty each time, without resetting state in an effect.
  const { target } = props;
  if (!target) return null;
  return <ReshareModalBody key={target.candidate_email || target.candidate_name || 'target'} {...props} target={target} />;
}

function ReshareModalBody({ target, kind, loadPreview, onConfirm, onCancel }: ReshareModalProps & { target: NonNullable<ReshareModalProps['target']> }) {
  const [preview, setPreview] = useState<ResharePreview | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reasonChoice, setReasonChoice] = useState('');
  const [otherText, setOtherText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    loadPreview().then((p) => { if (live) setPreview(p); }).catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const noun = kind === 'assessment' ? 'assessment' : 'interview';
  const reason = reasonChoice === 'Other' ? otherText.trim() : reasonChoice;
  const reasonOk = reason.length >= 3;
  const blocked = !!preview && !preview.can_reshare;

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm(reason);
    } catch {
      /* the caller shows the error; keep the popup open */
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      open
      size="sm"
      mobileSheet
      tone="warning"
      icon={<RefreshCw className="h-5 w-5" />}
      title="Re-share with a fresh attempt"
      subtitle={target.candidate_email || undefined}
      onCancel={() => { if (!busy) onCancel(); }}
      cancelDisabled={busy}
      actions={[{
        label: 'Confirm & send',
        onClick: confirm,
        loading: busy,
        disabled: !preview || blocked || !reasonOk || busy,
      }]}
    >
      <div className="space-y-4 text-sm text-gray-700">
        {!preview && !loadFailed && (
          <div className="flex items-center gap-2 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Checking the last attempt…</div>
        )}
        {loadFailed && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Couldn&apos;t load the details. Close this and try again.
          </div>
        )}

        {preview && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-gray-900 break-words">{target.candidate_name || target.candidate_email}</span>
              {preview.last_status && (
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs capitalize text-gray-600">Last attempt: {preview.last_status}</span>
              )}
            </div>

            {blocked && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                This candidate is working on the {noun} right now. Re-share is available once the attempt ends.
              </div>
            )}

            {preview.system_issue ? (
              <div className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-green-800">
                <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span><strong>Problem in the {PRODUCT_NAME} application found.</strong> {problemText(preview.system_issue_code)} The new attempt is <strong>free</strong>.</span>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-blue-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>No problem in the {PRODUCT_NAME} application was found. The new attempt <strong>uses 1 unit</strong> when the candidate starts it.</span>
              </div>
            )}

            <div>
              <div className="mb-1 font-medium text-gray-900">What will happen</div>
              <ul className="list-disc space-y-1 pl-5 text-gray-600">
                <li>A <strong>new invitation</strong> is emailed with a new link and deadline.</li>
                <li><strong>New questions</strong> are generated. Nothing from the earlier attempt carries over.</li>
                <li>The earlier link stops working. The earlier attempt is kept for reference.</li>
              </ul>
            </div>

            <div>
              <label htmlFor="reshare-reason" className="mb-1 block font-medium text-gray-900">Reason</label>
              <select
                id="reshare-reason"
                value={reasonChoice}
                onChange={(e) => setReasonChoice(e.target.value)}
                disabled={busy}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select a reason</option>
                {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              {reasonChoice === 'Other' && (
                <textarea
                  value={otherText}
                  onChange={(e) => setOtherText(e.target.value)}
                  maxLength={300}
                  rows={2}
                  disabled={busy}
                  placeholder="Tell us why"
                  className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              )}
            </div>
          </>
        )}
      </div>
    </AppModal>
  );
}
