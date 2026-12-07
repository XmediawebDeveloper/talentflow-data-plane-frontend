'use client';

import { useEffect, useState } from 'react';
import { History, Loader2, VideoOff } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { VideoWithDuration } from '@/components/recording/RecordingPlayer';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { formatISTDate, formatISTTime } from '@/lib/utils/dateUtils';

const REFERENCE_BADGE = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ring-1 bg-warning-subtle text-warning-strong ring-warning-line';

const statusLabel = (s: string | null) =>
  (s || 'unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const stamp = (v: string | null) => (v ? `${formatISTDate(v)}, ${formatISTTime(v).toLowerCase()}` : '—');

const scoreText = (a: PreviousAttempt) => {
  const v = a.capability_score ?? a.score;
  return typeof v === 'number' ? `${Math.round(v * 10) / 10}` : '—';
};

/** Small badge for the candidate's name row on the latest result. */
export function ReshareAttemptBadge({ reshareCount }: { reshareCount?: number | null }) {
  if (!reshareCount || reshareCount < 1) return null;
  return (
    <span
      className="px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 bg-brand-blue/10 text-brand-blue ring-brand-blue/20"
      title="This page shows the latest attempt. Earlier attempts are listed under Previous attempts."
    >
      Re-shared · Attempt {reshareCount + 1}
    </span>
  );
}

type Tab = 'summary' | 'transcript' | 'recording' | 'proctoring' | 'reshare';

function AttemptViewer({ sessionId, attempt, onClose }: { sessionId: string; attempt: PreviousAttempt; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('summary');
  const [transcript, setTranscript] = useState<Array<Record<string, unknown>> | null>(null);
  const [transcriptErr, setTranscriptErr] = useState(false);
  const [kind, setKind] = useState<'camera' | 'screen'>('camera');
  const [media, setMedia] = useState<{ key: string; url: string | null; msg?: string }>({ key: '', url: null });
  const mediaKey = `${kind}:${attempt.index}`;
  const hasFile = kind === 'camera' ? attempt.has_recording : attempt.has_screen_recording;

  useEffect(() => {
    if (tab !== 'transcript' || transcript || transcriptErr) return;
    let alive = true;
    aiInterviewService.getPreviousAttemptTranscript(sessionId, attempt.index)
      .then((t) => { if (alive) setTranscript(t); })
      .catch(() => { if (alive) setTranscriptErr(true); });
    return () => { alive = false; };
  }, [tab, transcript, transcriptErr, sessionId, attempt.index]);

  useEffect(() => {
    if (tab !== 'recording') return;
    if (!hasFile) return;
    let alive = true;
    aiInterviewService.getPreviousAttemptRecordingUrl(sessionId, attempt.index, kind)
      .then((r) => {
        if (!alive) return;
        setMedia(r.url
          ? { key: mediaKey, url: r.url }
          : { key: mediaKey, url: null, msg: 'This recording cannot be streamed here.' });
      })
      .catch((e: { response?: { status?: number } }) => {
        if (!alive) return;
        const code = e?.response?.status;
        setMedia({
          key: mediaKey, url: null,
          msg: code === 410 ? "This recording has expired as per your plan's data retention period."
            : code === 404 ? 'No recording was saved for this attempt.'
            : "Couldn't load the recording. Please try again.",
        });
      });
    return () => { alive = false; };
  }, [tab, hasFile, mediaKey, kind, sessionId, attempt.index]);
  const mediaReady = media.key === mediaKey;

  const tabs: Array<[Tab, string]> = [
    ['summary', 'Summary'], ['transcript', 'Transcript'], ['recording', 'Recording'],
    ['proctoring', 'Proctoring'], ['reshare', 'Re-share'],
  ];
  const p = attempt.proctoring;

  return (
    <AppModal
      open
      onCancel={onClose}
      size="lg"
      mobileSheet
      sheetFullHeight
      closeButton
      title={`Attempt ${attempt.attempt_number}`}
      subtitle={`Ended ${stamp(attempt.ended_at)}`}
      headerExtra={<span className={REFERENCE_BADGE}>Reference only — not the final result</span>}
    >
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3" role="tablist">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ring-1 transition-colors ${
              tab === k ? 'bg-brand-blue text-white ring-brand-blue' : 'bg-white text-gray-700 ring-gray-200 hover:bg-brand-blue/5'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'summary' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span>Status: <b>{statusLabel(attempt.status)}</b></span>
            <span>Score: <b>{scoreText(attempt)}</b></span>
            {attempt.hiring_recommendation && <span>Recommendation: <b>{String(attempt.hiring_recommendation).replace(/_/g, ' ')}</b></span>}
          </div>
          {attempt.summary ? <p className="text-sm text-gray-700 whitespace-pre-line">{attempt.summary}</p>
            : <p className="tf-body-muted">No evaluation summary was saved for this attempt.</p>}
          {(attempt.key_strengths.length > 0 || attempt.key_concerns.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-success-line bg-success-subtle p-3">
                <p className="text-sm font-semibold text-success mb-1">Key strengths</p>
                <ul className="list-disc pl-4 text-sm text-gray-700 space-y-0.5">
                  {attempt.key_strengths.slice(0, 6).map((s, i) => <li key={i}>{typeof s === 'string' ? s : JSON.stringify(s)}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-destructive-line bg-destructive-subtle p-3">
                <p className="text-sm font-semibold text-destructive mb-1">Areas of concern</p>
                <ul className="list-disc pl-4 text-sm text-gray-700 space-y-0.5">
                  {attempt.key_concerns.slice(0, 6).map((s, i) => <li key={i}>{typeof s === 'string' ? s : JSON.stringify(s)}</li>)}
                </ul>
              </div>
            </div>
          )}
          {attempt.skill_scores.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="py-1.5 pr-3 font-medium">Skill</th>
                    <th className="py-1.5 pr-3 font-medium">Type</th>
                    <th className="py-1.5 font-medium text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {attempt.skill_scores.map((s, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-1.5 pr-3">{s.skill}</td>
                      <td className="py-1.5 pr-3">{s.priority === 'must_have' ? 'Must have' : s.priority ? 'Nice to have' : '—'}</td>
                      <td className="py-1.5 text-right tabular-nums">{typeof s.final_pct === 'number' ? `${Math.round(s.final_pct)}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'transcript' && (
        !attempt.has_transcript ? <p className="tf-body-muted">No transcript was saved for this attempt.</p>
        : transcriptErr ? <p className="tf-body-muted">Couldn&apos;t load the transcript. Please try again.</p>
        : !transcript ? <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-3/4" /></div>
        : (
          <div className="space-y-2">
            {transcript.filter((m) => m?.content).map((m, i) => {
              const bina = m.role === 'assistant';
              return (
                <div key={i} className={`rounded-lg px-3 py-2 text-sm ${bina ? 'bg-brand-blue/5 ring-1 ring-brand-blue/15' : 'bg-gray-50 ring-1 ring-gray-200'}`}>
                  <p className="text-xs font-semibold text-gray-500 mb-0.5">{bina ? 'Bina (AI Interviewer)' : 'Candidate'}</p>
                  <p className="whitespace-pre-line text-gray-800">{String(m.content)}</p>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'recording' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            {(['camera', 'screen'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`px-3 py-1 rounded-full text-sm ring-1 ${kind === k ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/30' : 'bg-white text-gray-600 ring-gray-200'}`}
              >
                {k === 'camera' ? 'Candidate' : 'Screen'}
              </button>
            ))}
          </div>
          {hasFile && !mediaReady ? <Skeleton className="w-full aspect-video rounded-lg" aria-busy="true" />
            : hasFile && media.url ? <VideoWithDuration key={media.url} src={media.url} onError={() => setMedia({ key: mediaKey, url: null, msg: "Couldn't play the recording." })} />
            : (
              <div className="text-center py-10">
                <VideoOff className="w-8 h-8 text-brand-blue/40 mx-auto mb-2" />
                <p className="tf-body-muted">{hasFile ? media.msg : 'No recording was saved for this attempt.'}</p>
              </div>
            )}
        </div>
      )}

      {tab === 'proctoring' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          {[
            ['Risk level', p.risk_level ? statusLabel(p.risk_level) : '—'],
            ['Violations', String(p.violation_count)],
            ['Tab switches', String(p.tab_switch_count)],
            ['Copy / paste', String(p.copy_paste_count)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg ring-1 ring-gray-200 p-3">
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-base font-semibold mt-0.5">{v}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'reshare' && (
        <dl className="space-y-3 text-sm">
          <div><dt className="text-xs text-gray-500">Re-shared on</dt><dd>{stamp(attempt.reshared_at)}</dd></div>
          <div><dt className="text-xs text-gray-500">Reason</dt><dd className="whitespace-pre-line">{attempt.reason || '—'}</dd></div>
          <div><dt className="text-xs text-gray-500">Cost</dt><dd>{attempt.free_reshare ? 'Free (problem on our side)' : 'Used a new interview unit'}</dd></div>
          {attempt.dispute_filed && <div><dt className="text-xs text-gray-500">Dispute</dt><dd>Filed{attempt.dispute_id ? ` (${attempt.dispute_id})` : ''}</dd></div>}
        </dl>
      )}
    </AppModal>
  );
}

export default function PreviousAttemptsCard({ sessionId, reshareCount }: { sessionId: string; reshareCount?: number | null }) {
  const [attempts, setAttempts] = useState<PreviousAttempt[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<PreviousAttempt | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!sessionId || !reshareCount || reshareCount < 1) return;
    let alive = true;
    aiInterviewService.getPreviousAttempts(sessionId)
      .then((r) => { if (alive) setAttempts(r.attempts); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [sessionId, reshareCount, reloadKey]);

  if (!reshareCount || reshareCount < 1) return null;

  return (
    <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm p-4" aria-label="Previous attempts">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <History className="w-4 h-4 text-brand-blue" aria-hidden />
        <h2 className="text-base font-semibold text-gray-900">Previous attempts ({attempts ? attempts.length : reshareCount})</h2>
        <span className={REFERENCE_BADGE}>Reference only — not the final result</span>
      </div>
      <p className="tf-body-muted mb-3">The result on this page is the latest attempt. Earlier attempts are kept here for reference.</p>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="tf-body-muted">Couldn&apos;t load previous attempts.</span>
          <Button size="sm" variant="secondary" onClick={() => { setError(false); setReloadKey((k) => k + 1); }}>Try again</Button>
        </div>
      ) : !attempts ? (
        <div className="flex items-center gap-2 tf-body-muted"><Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Loading…</div>
      ) : attempts.length === 0 ? (
        <p className="tf-body-muted">No earlier attempts were saved.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {attempts.map((a) => (
            <li key={a.index} className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-sm text-gray-800 min-w-0">
                <b>Attempt {a.attempt_number}</b> · {formatISTDate(a.ended_at || a.reshared_at)} · Score {scoreText(a)} · {statusLabel(a.status)}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setOpen(a)} className="self-start sm:self-auto">View</Button>
            </li>
          ))}
        </ul>
      )}

      {open && <AttemptViewer sessionId={sessionId} attempt={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
