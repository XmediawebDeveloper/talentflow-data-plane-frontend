'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CircleCheck, Info, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import AppModal from '@/components/ui/app-modal';
import { Tooltip } from '@/components/ui/tooltip';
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
  /** The user may raise a unit dispute (Upgrade Plan permission). */
  can_file_dispute?: boolean;
  /** The earlier attempt has a unit that can still be disputed. */
  dispute_possible?: boolean;
}

export interface ReshareConfirm {
  reason: string;
  /** Present only when the recruiter chose "a problem in the application stopped this candidate". */
  dispute?: { description: string };
}

/** What the re-share call answers about the dispute. */
export interface ReshareDisputeResult {
  status: 'filed' | 'skipped' | 'failed';
  dispute_id?: string | null;
  message?: string;
}

/** Toast for a re-share that was sent with (or without) a dispute. */
export function toastReshareDispute(dispute: ReshareDisputeResult | null | undefined, sentMessage: string) {
  if (dispute?.status === 'filed') {
    toast.success(`Re-shared. Dispute raised${dispute.dispute_id ? ` (#${dispute.dispute_id})` : ''} — we'll email you the outcome`);
  } else if (dispute?.status === 'failed') {
    toast.warning('Re-shared, but the dispute could not be raised. Use Request unit refund.');
  } else {
    toast.success(sentMessage);
    if (dispute?.status === 'skipped' && dispute.message) toast.info(dispute.message);
  }
}

export interface ReshareModalProps {
  /** The invitation / session being re-shared; null keeps the popup closed. */
  target: { candidate_name?: string | null; candidate_email?: string | null } | null;
  /** "assessment" | "interview" — drives the wording. */
  kind: 'assessment' | 'interview';
  /** Loads what the confirmation shows (status, problem on our side, cost). */
  loadPreview: () => Promise<ResharePreview>;
  /** Sends the new invitation. Throw to keep the popup open. */
  onConfirm: (confirm: ReshareConfirm) => Promise<void>;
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
  'Candidate had an internet or device problem',
  'Candidate could not finish (interrupted or unwell)',
  'Candidate asked for another chance',
  'Retake approved by the hiring team',
  'Attempt ended unexpectedly (cause unknown)',
  'Other',
];

const NO_DISPUTE_PERMISSION = 'Raising a dispute needs the Upgrade Plan permission';
const DISPUTE_CONSENT = `I understand: the candidate is re-shared right away and the new attempt uses 1 unit from my balance now; a unit dispute is raised at the same time for the earlier attempt's unit; ${PRODUCT_NAME} reviews it — if approved the unit is credited back, if rejected it is not.`;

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
  const [appProblem, setAppProblem] = useState(false);
  const [seen, setSeen] = useState('');
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    let live = true;
    loadPreview().then((p) => { if (live) setPreview(p); }).catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const noun = kind === 'assessment' ? 'assessment' : 'interview';
  const reason = reasonChoice === 'Other' ? otherText.trim() : reasonChoice;
  const blocked = !!preview && !preview.can_reshare;
  // The choice only exists when no problem on our side was recorded (that case is already free).
  const canChooseProblem = !!preview && !preview.system_issue;
  const canDispute = !!preview?.can_file_dispute;
  const disputeAvailable = canDispute && preview?.dispute_possible !== false;
  const raiseDispute = canChooseProblem && appProblem;
  const seenText = seen.trim();
  const reasonOk = raiseDispute || reason.length >= 3;
  const disputeOk = !raiseDispute || (seenText.length >= 10 && consent);
  const disputeOption = (
    <label className={`flex items-start gap-2 ${disputeAvailable ? 'text-gray-700' : 'cursor-not-allowed text-gray-500'}`}>
      <input
        type="radio"
        name="reshare-what-happened"
        checked={appProblem}
        onChange={() => setAppProblem(true)}
        disabled={!disputeAvailable}
        className="mt-1 shrink-0"
      />
      <span>I believe a problem in the {PRODUCT_NAME} application stopped this candidate</span>
    </label>
  );

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm(raiseDispute
        ? { reason: `A problem in the ${PRODUCT_NAME} application stopped the candidate (dispute raised)`, dispute: { description: seenText } }
        : { reason });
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
        label: raiseDispute ? 'Re-share and raise dispute' : 'Confirm & send',
        onClick: confirm,
        loading: busy,
        disabled: !preview || blocked || !reasonOk || !disputeOk || busy,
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

            {canChooseProblem && (
              <fieldset className="space-y-2" disabled={busy}>
                <legend className="mb-1 font-medium text-gray-900">What happened?</legend>
                <label className="flex items-start gap-2 text-gray-700">
                  <input
                    type="radio"
                    name="reshare-what-happened"
                    checked={!appProblem}
                    onChange={() => setAppProblem(false)}
                    className="mt-1 shrink-0"
                  />
                  <span>Not an application problem</span>
                </label>
                {disputeAvailable ? disputeOption : (
                  <Tooltip content={canDispute ? 'Dispute not available for this attempt' : NO_DISPUTE_PERMISSION}>{disputeOption}</Tooltip>
                )}
                {!canDispute && <p className="tf-hint">{NO_DISPUTE_PERMISSION}.</p>}
                {canDispute && !disputeAvailable && <p className="tf-hint">Dispute not available for this attempt.</p>}
              </fieldset>
            )}

            {raiseDispute && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="reshare-seen" className="mb-1 block font-medium text-gray-900">What did you see?</label>
                  <textarea
                    id="reshare-seen"
                    value={seen}
                    onChange={(e) => setSeen(e.target.value)}
                    maxLength={1000}
                    rows={3}
                    disabled={busy}
                    placeholder="Describe what went wrong (at least 10 characters)"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-start gap-2 text-gray-700">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    disabled={busy}
                    className="tf-checkbox mt-1 shrink-0"
                  />
                  <span>{DISPUTE_CONSENT}</span>
                </label>
              </div>
            )}

            {!raiseDispute && (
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
            )}
          </>
        )}
      </div>
    </AppModal>
  );
}
