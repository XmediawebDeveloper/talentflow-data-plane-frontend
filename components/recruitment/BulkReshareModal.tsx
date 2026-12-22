'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import AppModal from '@/components/ui/app-modal';
import FilterSelect from '@/components/ui/filter-select';
import { PRODUCT_NAME } from '@/lib/constants/brand';
import { EXPIRY_OPTIONS } from '@/components/talent-match-invite/inviteDefaults';
import { RESHARE_REASONS, type ResharePreview } from '@/components/recruitment/ReshareModal';

export type BulkResharePreviewItem = Partial<ResharePreview> & { id: string; error?: string };

export interface BulkReshareModalProps {
  /** The selected rows; null keeps the popup closed. */
  rows: { id: string; candidate_name?: string | null; candidate_email?: string | null }[] | null;
  kind: 'assessment' | 'interview';
  /** The single re-share preview for each selected row. */
  loadPreview: () => Promise<BulkResharePreviewItem[]>;
  /** Starts the background re-share (My Activities). `expiryDays` undefined = each keeps its earlier validity. Resolves true once started. */
  onConfirm: (ids: string[], reason: string, expiryDays?: number) => Promise<boolean>;
  /** After a run: reload the list and clear the selection. */
  onDone: () => void | Promise<void>;
  onCancel: () => void;
}

const KEEP = 'keep';

/**
 * Bulk re-share: one reason and one link validity for every selected candidate.
 * Each candidate gets a NEW invitation and NEW questions, exactly as a single
 * re-share. Candidates still working are skipped. Disputes stay single only.
 */
export default function BulkReshareModal(props: BulkReshareModalProps) {
  if (!props.rows || props.rows.length === 0) return null;
  return <BulkReshareBody key={props.rows.map((r) => r.id).join(',')} {...props} rows={props.rows} />;
}

function BulkReshareBody({ rows, kind, loadPreview, onConfirm, onDone, onCancel }: BulkReshareModalProps & { rows: NonNullable<BulkReshareModalProps['rows']> }) {
  const [items, setItems] = useState<BulkResharePreviewItem[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reasonChoice, setReasonChoice] = useState('');
  const [otherText, setOtherText] = useState('');
  const [expiry, setExpiry] = useState(KEEP);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    loadPreview().then((p) => { if (live) setItems(p); }).catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const noun = kind === 'assessment' ? 'assessment' : 'interview';
  const byId = new Map((items || []).map((i) => [i.id, i]));
  const eligible = (items || []).filter((i) => i.can_reshare && !i.error);
  const skipped = (items || []).filter((i) => !i.can_reshare || i.error);
  const free = eligible.filter((i) => i.system_issue).length;
  const held = eligible.length - free;
  const reason = reasonChoice === 'Other' ? otherText.trim() : reasonChoice;

  const confirm = async () => {
    setBusy(true);
    try {
      const started = await onConfirm(eligible.map((i) => i.id), reason, expiry === KEEP ? undefined : Number(expiry));
      if (started) {
        await onDone();
        onCancel();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't re-share");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      open
      size="md"
      mobileSheet
      tone="warning"
      icon={<RefreshCw className="h-5 w-5" />}
      title={`Re-share ${rows.length} candidate${rows.length === 1 ? '' : 's'} with a fresh attempt`}
      onCancel={() => { if (!busy) onCancel(); }}
      cancelDisabled={busy}
      actions={[{
        label: eligible.length ? `Re-share ${eligible.length}` : 'Re-share',
        onClick: confirm,
        loading: busy,
        disabled: !items || eligible.length === 0 || reason.length < 3 || busy,
      }]}
    >
      <div className="space-y-4 text-sm text-gray-700">
        {loadFailed && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Couldn&apos;t load the details. Close this and try again.
          </div>
        )}

        {/* Summary: a fixed-height placeholder while loading, so the popup doesn't grow. */}
        {!loadFailed && (
          items ? (
            <div className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-blue-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>{eligible.length}</strong> will be re-shared
                {free > 0 && <> · <strong>{free}</strong> free (problem in the {PRODUCT_NAME} application)</>}
                {held > 0 && <> · <strong>{held} unit{held === 1 ? '' : 's'} held</strong> from your available balance now, each used when that candidate starts or released if the link expires</>}
                {skipped.length > 0 && <> · <strong>{skipped.length}</strong> skipped</>}.
              </span>
            </div>
          ) : (
            <div className="h-16 animate-pulse rounded-lg bg-gray-100" aria-busy="true" aria-label="Checking the selected candidates…" />
          )
        )}

        <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
          {rows.map((r) => {
            const p = byId.get(r.id);
            const skip = p && (!p.can_reshare || p.error);
            return (
              <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium text-gray-900" title={r.candidate_email || undefined}>{r.candidate_name || r.candidate_email}</span>
                  {p?.candidate_cid && <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600">{p.candidate_cid}</span>}
                  {!!p?.reshare_count && <span className="shrink-0 text-xs text-amber-800">Re-shared {p.reshare_count}×</span>}
                </span>
                {!p ? (
                  <span className="h-5 w-16 shrink-0 animate-pulse rounded-full bg-gray-100" />
                ) : skip ? (
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600" title={p.error || p.blocked_reason || `Working on the ${noun} right now`}>
                    Skipped{p.resume_archived ? ' · archived' : p.in_progress ? ' · in progress' : ''}
                  </span>
                ) : p.system_issue ? (
                  <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-800">Free</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-800">1 unit held</span>
                )}
              </li>
            );
          })}
        </ul>

        <p className="tf-hint">
          Each candidate gets a new invitation, new questions and a new link; earlier attempts are kept for reference.
          Runs in the background — follow it in My Activities. To raise a unit dispute, re-share that candidate on its own.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="bulk-reshare-reason" className="mb-1 block font-medium text-gray-900">Reason</label>
            <select
              id="bulk-reshare-reason"
              value={reasonChoice}
              onChange={(e) => setReasonChoice(e.target.value)}
              disabled={busy}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select a reason</option>
              {RESHARE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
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
          <div>
            <label htmlFor="bulk-reshare-expiry" className="mb-1 block font-medium text-gray-900">Link expires in</label>
            <FilterSelect
              id="bulk-reshare-expiry"
              value={expiry}
              onChange={setExpiry}
              options={[
                { value: KEEP, label: 'Same as each earlier invitation' },
                ...EXPIRY_OPTIONS.filter((o) => o.value > 0 && !o.hidden).map((o) => ({ value: String(o.value), label: o.label })),
              ]}
              disabled={busy}
              className="w-full sm:w-full tf-body px-2 sm:pl-2 sm:pr-2 py-1.5 sm:py-1.5 rounded-lg sm:rounded-lg"
            />
          </div>
        </div>
      </div>
    </AppModal>
  );
}
