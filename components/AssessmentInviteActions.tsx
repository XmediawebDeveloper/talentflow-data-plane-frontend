'use client';

import { useState, useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import {
  Mail, Play, CheckCircle, Clock, Ban, Copy, Loader2, Eye, Pencil, Send,
  MoreVertical, Monitor, RefreshCw, X, History, Link2, Shield,
} from 'lucide-react';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { parseIST } from '@/lib/utils/dateUtils';
import { isValidEmailFormat, EMAIL_FORMAT_ERROR } from '@/lib/utils/email';
import { isValidCandidateName, NAME_FORMAT_ERROR } from '@/lib/utils/name';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { assessmentService, ASSESSMENT_ARCHIVED_ACTION_MESSAGE } from '@/lib/services/assessmentService';
import { ASSESSMENT_JOB_DISABLED_MESSAGE, isJdDisabled } from '@/lib/utils/assessmentJobLock';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import RevokeLinkModal from '@/components/recruitment/RevokeLinkModal';
import ReshareModal, { SystemIssueBadge, toastReshareDispute } from '@/components/recruitment/ReshareModal';
import { PRODUCT_NAME } from '@/lib/constants/brand';
import { TimelineHistoryDialog, type TimelineHistoryRow } from '@/components/ui/timeline-history-dialog';
import { Button } from '@/components/ui/button';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { assessmentRefundTarget, type DisputeTarget } from '@/components/subscription/unit-disputes/FileDisputeModal';

/**
 * Shared invitation-action logic for the Assessment module, ported from (and
 * kept behaviorally identical to) the AI Interview module: Revoke, Edit +
 * "Save & Send", Copy Link, status-gated action visibility, and a full
 * action-log timeline.
 *
 * Unlike AIInterviewInviteTable.tsx (one component that renders the whole
 * row), this is a TOOLKIT — predicates, a row-action builder, and three
 * drop-in dialogs (Edit, Revoke, History) — consumed by three
 * pre-existing, differently-shaped tables (Assessments.tsx's Track Invites
 * popup, its cross-assessment Invitation Status tab, and the read-only
 * TrackInvitesModal.tsx on the Job Details page). Those three tables carry
 * columns this toolkit has no opinion on (job/version, tech/coding score
 * breakdowns), so unifying them into one table component would have meant
 * either dropping those columns or an unwieldy prop surface. Centralizing
 * the status rules and the three new dialogs here is what actually stops
 * the three surfaces from drifting apart — that was the drift risk, not the
 * surrounding column markup.
 */


/** Effective status, falling back to timestamp signals in case the status
 *  field is stale — ported verbatim from TrackInvitesModal's
 *  getEffectiveStatus so every surface keeps agreeing on it. */
export const resolveInviteStatus = (inv: any): string => {
  const s = (inv.status || '').toLowerCase();
  if (s === 'completed' || inv.completed_at) return 'completed';
  if (s === 'revoked') return 'revoked';
  if (s === 'failed') return 'failed';
  if (s === 'expired') return 'expired';
  if (s === 'abandoned') return 'abandoned';
  if (s === 'bounced' || inv.bounced_at) return 'bounced';
  if (s === 'started' || inv.started_at) return 'started';
  if (s === 'opened' || inv.opened_at) return 'opened';
  if (s === 'sent' || inv.sent_at) return 'sent';
  return 'pending';
};

/** Secondary "Expired" flag for a row whose deadline passed before the
 *  backend flipped its status — ported from isInvExpired. */
export const isInviteExpired = (inv: any): boolean => {
  const s = resolveInviteStatus(inv);
  if (['completed', 'failed', 'bounced', 'abandoned', 'expired', 'revoked'].includes(s)) return false;
  if (inv.unit_consumed) return false;
  return !!(inv.expires_at && new Date(inv.expires_at) < new Date());
};

/** Revoke — only while successfully sent and not yet engaged with. Matches
 *  the AI Interview rule: once expired, Resend is the only path back, not
 *  Revoke; once started/completed there is nothing left to revoke. */
export const isRevocableInvitation = (inv: any): boolean => {
  const s = resolveInviteStatus(inv);
  // 'pending' = a Copy Link invite: minted with no email send, so it has no
  // sent_at and its link is live (the backend revoke accepts it).
  return (s === 'sent' || s === 'pending') && !inv.started_at && !inv.completed_at && !isInviteExpired(inv);
};

/** Edit (name + email) only ever appears once revoked — same rule as AI
 *  Interview. This is distinct from the pre-existing failed/bounced "fix the
 *  address" Edit/Change Email flow, which callers keep wiring separately. */
export const canEditInvitation = (inv: any): boolean => ['revoked', 'bounced'].includes(resolveInviteStatus(inv));

/** Resend — expired or failed only now; a plain 'sent' row's only path to a
 *  new link is Revoke, then Edit's Save & Send (mirrors AI Interview
 *  removing direct Resend for a freshly-sent invitation). Failed keeps
 *  direct Resend since nothing was ever revocable — the first send never
 *  went out. */
export const canResendInvite = (inv: any): boolean => {
  const s = resolveInviteStatus(inv);
  return (s === 'expired' || s === 'failed' || isInviteExpired(inv)) && !inv.started_at && !inv.completed_at;
};

/** Re-share — a new invitation and new questions for a candidate who already
 *  started, finished or was terminated (Resend only covers the not-started
 *  ones). Offered for every such status; a running attempt is refused by the
 *  server with a clear message. */
export const canReshareInvite = (inv: any): boolean => {
  const s = resolveInviteStatus(inv);
  return !!(inv.started_at || inv.completed_at || inv.terminated_at || inv.system_issue_at || ['completed', 'abandoned'].includes(s));
};

/** Copy Link — available whenever the link is live: pending (a Copy Link
 *  invite, minted with no email send), sent, system-check ('opened'), or
 *  in-progress. Disappears once revoked — Edit is the only action from there —
 *  mirroring AI Interview's isInterviewLinkLive. */
export const isCopyLinkAvailable = (inv: any): boolean => {
  const s = resolveInviteStatus(inv);
  return !!inv.invitation_link && !['completed', 'failed', 'bounced', 'abandoned', 'expired', 'revoked'].includes(s) && !isInviteExpired(inv);
};

export const copyInvitationLink = async (inv: any) => {
  const link = inv.invitation_link?.startsWith('http')
    ? inv.invitation_link
    : `${window.location.origin}${inv.invitation_link}`;
  await navigator.clipboard.writeText(link);
  toast.success('Assessment link copied!');
};

/* ── Timeline: action -> label/icon, plus the full merge ────────────────
   Every send, resend, revoke and edit is audit-logged (entity_type
   "assessment_invitation"), and start/exit/complete against whichever
   attempt(s) the invitation produced (entity_type "assessment_attempt") —
   see the /timeline endpoint and the list endpoint's bulk equivalent
   (InvitationResponse.timeline). Both the compact column and the full-
   history modal read this same append-only trail now, rather than the
   single mutable columns below, which get overwritten/cleared on
   reactivation (a resend clears revoked_at, a second send overwrites
   sent_at) — that overwriting is what silently collapsed a row's history
   down to just its latest state. */

export type TimelineEntry = {
  label: string;
  at: string;
  Icon: LucideIcon;
  tone: string;
  /** The candidate email the audit row recorded (`details.candidate_email`),
   *  when the API sent one — View History shows it under the event. */
  email?: string;
  /** Why the email bounced (`details.bounce_reason`, from the NDR). */
  reason?: string;
  /** A send's kind, shown as a tag beside "Invited" in View History. */
  tag?: 'Resent' | 'Re-shared';
};

/** Epoch ms for a timeline timestamp, read the way the Timeline column prints
 *  it. The backend's datetimes are naive IST strings; `new Date()` reads those
 *  as the BROWSER's local time while an inferred expiry (built with
 *  `toISOString()`) carries a Z, so outside IST the two could sort a few hours
 *  apart. `parseIST` — what `formatIST` already uses for display — reads every
 *  shape on one clock, so the order the trail is sorted in is the order its
 *  printed times read in. */
const eventMs = (at: string | null | undefined): number => parseIST(at).getTime();

const describeTimelineAction = (action: string): { label: string; Icon: LucideIcon; tone: string } => {
  switch (action) {
    case 'assessment_invite':
    case 'assessment_invite_resend':
      return { label: 'Invited', Icon: Mail, tone: 'text-brand-blue' };
    case 'assessment_link_shared':
      return { label: 'Link Shared', Icon: Link2, tone: 'text-brand-blue' };
    case 'assessment_invitation_revoke':
      return { label: 'Revoked', Icon: Ban, tone: 'text-destructive' };
    case 'assessment_invitation_edit':
      return { label: 'Edited', Icon: Pencil, tone: 'text-brand-orange-deep' };
    case 'assessment_invitation_email_changed':
      return { label: 'Email Changed', Icon: Send, tone: 'text-brand-orange-deep' };
    case 'assessment_start':
      return { label: 'Started', Icon: Play, tone: 'text-brand-orange-deep' };
    case 'assessment_exit':
      return { label: 'Terminated', Icon: Ban, tone: 'text-destructive' };
    case 'assessment_complete':
      return { label: 'Completed', Icon: CheckCircle, tone: 'text-success' };
    case 'assessment_invitation_expired':
      return { label: 'Expired at', Icon: Clock, tone: 'text-brand-orange-deep' };
    case 'assessment_invite_failed':
      return { label: 'Invite Failed', Icon: X, tone: 'text-red-600' };
    case 'assessment_consent_accepted':
      return { label: 'System Check', Icon: Monitor, tone: 'text-brand-cyan' };
    case 'assessment_email_bounced':
      return { label: 'Bounced', Icon: RefreshCw, tone: 'text-destructive' };
    default:
      return { label: action.replace(/_/g, ' '), Icon: Clock, tone: 'text-gray-500' };
  }
};

/** The audit actions describeTimelineAction has a real label for. */
const KNOWN_TIMELINE_ACTIONS = new Set([
  'assessment_invite', 'assessment_invite_resend', 'assessment_link_shared',
  'assessment_invitation_revoke', 'assessment_invitation_edit',
  'assessment_invitation_email_changed', 'assessment_start', 'assessment_exit',
  'assessment_complete', 'assessment_invitation_expired', 'assessment_invite_failed',
  'assessment_consent_accepted', 'assessment_email_bounced',
]);

/** Merges the invitation's embedded audit trail (`inv.timeline`, attached by
 *  the list endpoint) with a same-shaped fallback synthesized from the
 *  invitation's own plain columns — for rows from before this trail existed,
 *  and for the case where the trail only has a LATER occurrence of an
 *  action (a resend's own "Invited" row, say) and would otherwise silently
 *  hide an earlier one that predates the interview_id/invitation_id field.
 *  Real audit rows always win: every occurrence in the trail becomes its
 *  own entry (so a revoke followed by an edited resend shows as three
 *  separate lines, not one), and the fallback for a given type only fires
 *  when there's no real row of that type (or an equivalent one — resend
 *  shares "Invited" with the initial send) AT OR BEFORE its own timestamp —
 *  "no rows at all" would wrongly suppress the fallback for the gap case
 *  above, since a later real row still makes that type non-empty. */
/** Rows that expired and were resent BEFORE expiry was audit-logged have no
 *  "Expired at" record anywhere, so the resend made that line vanish. The
 *  deadline is still derivable: every resend re-applies the original validity
 *  window (span = expires_at - last-send time, both untouched by anything
 *  else), so the earlier deadline was that Invited's time plus the span. Only
 *  a plain Invited -> (next) Invited pair qualifies, and only when the derived
 *  deadline really falls before the resend; if anything else (revoke, start,
 *  a real Expired row...) sits in between, the gap isn't an expiry.
 *  Real audit rows never reach this: it only fills a hole they left. */
const INFERENCE_SAFE_LABELS = new Set(['System Check', 'Email Read']);
const inferMissingExpiries = (
  events: TimelineEntry[],
  spanMs: number,
  expiredAction: string
): TimelineEntry[] => {
  if (!(spanMs > 0)) return events;
  const sorted = [...events].sort(compareTimelineEntries);
  const inferred: TimelineEntry[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].label !== 'Invited') continue;
    let j = i + 1;
    while (j < sorted.length && sorted[j].label !== 'Invited') j++;
    if (j >= sorted.length) break;
    const between = sorted.slice(i + 1, j);
    if (between.some((e) => !INFERENCE_SAFE_LABELS.has(e.label))) continue;
    const deadline = eventMs(sorted[i].at) + spanMs;
    if (deadline < eventMs(sorted[j].at)) {
      inferred.push({ ...describeTimelineAction(expiredAction), at: new Date(deadline).toISOString() });
    }
  }
  return [...events, ...inferred];
};

/** An invitation can lapse at most once per send: between one "Invited" and
 *  the next there is a single deadline. More than one "Expired at" in that
 *  stretch is always an artefact — rows written out of order around a resend,
 *  or by older code that re-logged the same lapse — so keep the earliest and
 *  drop the rest. A fresh send ("Invited") starts a new stretch, so a genuine
 *  Invited -> Expired -> Invited -> Expired history is untouched. */
const collapseRepeatedExpiries = (sorted: TimelineEntry[]): TimelineEntry[] => {
  let expiredSinceLastSend = false;
  return sorted.filter((entry) => {
    if (entry.label === 'Invited') {
      expiredSinceLastSend = false;
      return true;
    }
    if (entry.label !== 'Expired at') return true;
    if (expiredSinceLastSend) return false;
    expiredSinceLastSend = true;
    return true;
  });
};

/* 10 minutes, not 2 (2026-11-11): the "Invited" audit row lands after the
   email goes out, and a slow or retried send pushed it past 2 minutes — the
   row's own created_at then read as a second send, the duplicate "Invited"
   in Invitation History. */
const FALLBACK_MATCH_WINDOW_MS = 10 * 60 * 1000;

/** The exact-duplicate filter in buildFullTimeline only catches the same
 *  action at the same millisecond. The same event also arrives twice a few
 *  seconds apart — logged by two layers, or once under each of two actions
 *  that read the same (a send and its resend row are both "Invited") — and
 *  prints as two identical lines. So back-to-back entries with the same
 *  label inside this window are one event: the earliest is kept. Only
 *  neighbours in time order merge, so a genuine repeat (Invited -> Revoked
 *  -> Invited, even within the minute) keeps every line. */
const DUPLICATE_EVENT_WINDOW_MS = 60 * 1000;
const collapseRepeatedEvents = (sorted: TimelineEntry[]): TimelineEntry[] =>
  sorted.filter((entry, i) => {
    const prev = sorted[i - 1];
    return !(
      prev &&
      prev.label === entry.label &&
      eventMs(entry.at) - eventMs(prev.at) <= DUPLICATE_EVENT_WINDOW_MS
    );
  });

/** Chronological order isn't quite the same as raw timestamp order in ONE
 *  known case: "Invite Failed" is written by the service layer before
 *  "Invited" is written by the router further up the call stack for the
 *  same send attempt, so a millisecond-accurate sort can show "Invite
 *  Failed" a beat before the "Invited" it belongs to. Every other pair of
 *  events (Edited -> its own resend's Invited, Revoked -> a later Edited,
 *  etc.) is written in true chronological order by the backend already, so
 *  a generic rank table here would do more harm than good — e.g. ranking
 *  Edited ahead of Invited to fix nothing would instead flip the very
 *  common "Edited" -> "Invited" (Save & Send) pair, which is always
 *  genuinely written in that order and just seconds apart. Handle only the
 *  one documented backwards case, and trust real timestamps everywhere
 *  else. */
const ORDER_TIE_WINDOW_MS = 10 * 1000;
const compareTimelineEntries = (a: TimelineEntry, b: TimelineEntry): number => {
  const ta = eventMs(a.at);
  const tb = eventMs(b.at);
  if (Math.abs(ta - tb) <= ORDER_TIE_WINDOW_MS) {
    const aFailed = a.label === 'Invite Failed';
    const bFailed = b.label === 'Invite Failed';
    if (aFailed && b.label === 'Invited') return 1;
    if (bFailed && a.label === 'Invited') return -1;
  }
  return ta - tb;
};

const buildFullTimeline = (
  inv: any,
  auditLogs: Array<{ action: string; created_at: string | null; details?: Record<string, unknown> | null }>
): TimelineEntry[] => {
  // Defensive: collapse exact duplicates — same action, same millisecond —
  // rather than every occurrence of an action. The real fix is upstream
  // (the write side no longer double-logs a retry/reconnect as a second
  // "Started"), but this catches any other exact-duplicate row without
  // touching two genuinely repeated actions at different times, e.g.
  // Started 10:00 -> Revoked 10:05 -> Started 10:10 must all still show.
  const seen = new Set<string>();
  const dedupedLogs = auditLogs.filter((log) => {
    // Milestones only, as the AI Interview history: in-test audit rows
    // (assessment_system_check, coding_language_selected, share_bar_verified,
    // proctoring_violation...) have no entry in describeTimelineAction and
    // would print as raw-key rows. Consent Accepted is the System Check
    // itself (labelled System Check), the same as AI Interview.
    if (!KNOWN_TIMELINE_ACTIONS.has(log.action)) return false;
    if (!log.created_at) return true;
    const key = `${log.action}|${eventMs(log.created_at)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const out: TimelineEntry[] = dedupedLogs
    .filter((log) => !!log.created_at)
    .map((log) => {
      const detailEmail = log.details?.candidate_email;
      const email = typeof detailEmail === 'string' ? detailEmail : undefined;
      const detailReason = log.details?.bounce_reason;
      const reason = typeof detailReason === 'string' && detailReason ? detailReason : undefined;
      // assessment_invite_resend is a resend or a re-share — the audit details say which.
      if (log.action === 'assessment_invite_resend' && log.details) {
        if (log.details.reshare) {
          const n = Number(log.details.reshare_number);
          const why = typeof log.details.reshare_reason === 'string' ? log.details.reshare_reason.trim() : '';
          const free = log.details.cost === 'free' ? 'Free re-share' : '';
          return {
            ...describeTimelineAction(log.action), tag: 'Re-shared' as const, at: log.created_at as string,
            ...(email ? { email } : {}),
            reason: [Number.isFinite(n) && n > 0 ? `Attempt ${n + 1}` : '', why ? `Reason: ${why}` : '', free].filter(Boolean).join(' · ') || undefined,
          };
        }
        return { ...describeTimelineAction(log.action), tag: 'Resent' as const, at: log.created_at as string, ...(email ? { email } : {}) };
      }
      return { ...describeTimelineAction(log.action), at: log.created_at as string, ...(email ? { email } : {}), ...(reason ? { reason } : {}) };
    });

  // created_at (row birth, never touched again) rather than sent_at/
  // expires_at (both overwritten by a later resend) — using a mutable
  // column here would make the very fields a resend rewrites decide whether
  // history from BEFORE that resend still shows.
  const clockExpired = !inv.started_at && !inv.unit_consumed && inv.expires_at && eventMs(inv.expires_at) < Date.now();
  // A revoked invitation was killed by the recruiter, not by its deadline —
  // even when a stale expires_at (older revokes overwrote it with the revoke
  // time) says the clock ran out, "Expired at" would be a phantom line.
  const isLiveExpired =
    !inv.completed_at &&
    resolveInviteStatus(inv) !== 'revoked' &&
    (resolveInviteStatus(inv) === 'expired' || clockExpired);
  const fallback: [string, string | null | undefined][] = [
    ['assessment_invite', inv.created_at],
    // A revoke is audit-logged, but rows from before that trail existed only
    // have the column. `revoked_at` is cleared by a resend, so when it is set
    // the revoke is the invite's live state — the AI Interview trail carries
    // the same fallback.
    ['assessment_invitation_revoke', inv.revoked_at],
    ['assessment_start', inv.started_at],
    ['assessment_complete', inv.completed_at],
    ['assessment_exit', inv.terminated_at && !inv.completed_at ? inv.terminated_at : null],
    // Live-computed only as a last resort — a real audit row (backdated to
    // the actual deadline) always wins once one exists.
    ['assessment_invitation_expired', isLiveExpired ? inv.expires_at : null],
  ];
  for (const [action, at] of fallback) {
    if (!at) continue;
    const candidateMs = eventMs(at);
    const wantedLabel = describeTimelineAction(action).label;
    // The audit row is written AFTER the column is set (revoke/start rows
    // land seconds later; the invite row after the email goes out), so a
    // strict "at or before" test saw that later row as a different event and
    // rendered both. The window treats a real row just after the column as
    // the same event; anything genuinely earlier still counts as before.
    const coveredByRealRow = dedupedLogs.some(
      (log) =>
        log.created_at &&
        eventMs(log.created_at) <= candidateMs + FALLBACK_MATCH_WINDOW_MS &&
        describeTimelineAction(log.action).label === wantedLabel
    );
    if (!coveredByRealRow) {
      out.push({ ...describeTimelineAction(action), at });
    }
  }

  // Email Read / Bounced / System Check aren't audit-logged (they're pixel/
  // IMAP/consent signals, not recruiter or candidate actions) — always
  // synthesized from their own columns.
  if (inv.email_read_at) out.push({ label: 'Email Read', at: inv.email_read_at, Icon: Eye, tone: 'text-brand-cyan' });
  // The bounce monitor now also audit-logs each bounce (shown as "Bounced"
  // above, and kept after a resend clears bounced_at) — synthesize from the
  // column only when no such row exists, or it would print twice.
  if (inv.bounced_at && !out.some((e) => e.label === 'Bounced')) {
    out.push({ label: 'Bounced', at: inv.bounced_at, Icon: RefreshCw, tone: 'text-destructive' });
  }
  if (inv.opened_at && !out.some((e) => e.label === 'System Check' && Math.abs(eventMs(e.at) - eventMs(inv.opened_at)) <= FALLBACK_MATCH_WINDOW_MS)) {
    out.push({ label: 'System Check', at: inv.opened_at, Icon: Monitor, tone: 'text-brand-cyan' });
  }

  const merged = inferMissingExpiries(out, inv.expires_at && inv.sent_at ? eventMs(inv.expires_at) - eventMs(inv.sent_at) : 0, 'assessment_invitation_expired').sort(
    compareTimelineEntries
  );
  // Every derivation above (inference, dedup, collapse) assumes ascending
  // input, so the reverse — most recent event first — happens only here, on
  // the way out.
  // A reload re-logs the consent: keep the first System Check of an unbroken run.
  const noRepeatChecks = collapseRepeatedExpiries(collapseRepeatedEvents(merged)).filter(
    (e, i, all) => !(e.label === 'System Check' && all[i - 1]?.label === 'System Check')
  );
  return noRepeatChecks.reverse();
};

/** The per-row Timeline cell: the 4 most recent events, printed oldest
 *  first so the latest update is always the bottom line — and the bottom
 *  status line is what `latestTimelineStatus` puts in the Status column.
 *  Older events drop off the cell, not the trail: "View full history" opens
 *  every one of them. Two lines in every table's Timeline. */
const COMPACT_TIMELINE_LIMIT = 2;
/* The invite email reads "Invited" here too (it used to be renamed "Email
   Shared"), as the AI Interview timeline and View History say (2026-11-11). */
export const timelineEvents = (inv: any, limit: number = COMPACT_TIMELINE_LIMIT): TimelineEntry[] =>
  buildFullTimeline(inv, inv.timeline || []).slice(0, limit).reverse();

/** Timeline entry label -> the status key it puts an invitation in (the keys
 *  the status badge and the Invitation Status tabs use). Only entries that ARE
 *  a status are listed: Edited, Email Changed and Email Read record something
 *  that happened to an invite without changing its status, so they are skipped
 *  over rather than read as one. */
const TIMELINE_LABEL_TO_STATUS: Record<string, string> = {
  'Invited': 'sent',
  'Revoked': 'revoked',
  'System Check': 'opened',
  'Started': 'started',
  'Completed': 'completed',
  'Terminated': 'abandoned',
  'Expired at': 'expired',
  'Invite Failed': 'failed',
  'Bounced': 'bounced',
};

/** An invitation's CURRENT status: the most recent status entry in the same
 *  trail the Timeline column prints (newest first). The Invitation Status
 *  tab's Status badge, its tab counts and its tab filter all read this, so a
 *  row's badge, the tab it sits under and the top of its Timeline cannot
 *  disagree — Invited then Revoked is Revoked, Revoked then a resend is
 *  Invited. Null only when the trail holds no status at all. */
export const latestTimelineStatus = (inv: any): string | null => {
  const latest = buildFullTimeline(inv, inv.timeline || []).find(isStatusEntry);
  return latest ? TIMELINE_LABEL_TO_STATUS[latest.label] : null;
};

/** Whether a timeline entry is a status (vs. an edit / email signal). */
const isStatusEntry = (entry: TimelineEntry): boolean => !!TIMELINE_LABEL_TO_STATUS[entry.label];

/** One line under each event in View History, saying what it means. */
const TIMELINE_EVENT_DESCRIPTION: Record<string, string> = {
  'Invited': 'Invitation sent to candidate',
  'Link Shared': 'Assessment link copied and shared with candidate',
  'Revoked': 'Invitation revoked',
  'Edited': 'Invitation details edited',
  'Email Changed': 'Candidate email changed',
  'Email Read': 'Candidate opened the invitation email',
  'System Check': 'Candidate accepted consent and began the system check',
  'Started': 'Candidate started the assessment',
  'Completed': 'Candidate completed the assessment',
  'Terminated': 'Candidate left before completing the assessment',
  'Expired at': 'Invitation link expired',
  'Invite Failed': 'Invitation email could not be delivered',
  'Bounced': 'Invitation email bounced',
};
/** The event's one-line description, plus the bounce reason when there is one
 *  ("Invitation email bounced – Email address not found"). */
const SEND_TAG_DESCRIPTION: Record<string, string> = {
  'Resent': 'Same invitation sent again — same attempt',
  'Re-shared': 'Candidate given a new attempt with a fresh link',
};
const describeEntry = (entry: TimelineEntry): string | undefined => {
  const base = (entry.tag && SEND_TAG_DESCRIPTION[entry.tag]) || TIMELINE_EVENT_DESCRIPTION[entry.label];
  return entry.reason ? `${base ?? entry.label} – ${entry.reason}` : base;
};


/** "View full history" shows only when the trail has more than the two events
 *  the Timeline cell already shows. */
export const hasMoreTimelineHistory = (inv: any, limit: number = COMPACT_TIMELINE_LIMIT): boolean =>
  buildFullTimeline(inv, inv.timeline || []).length > limit;

/** View History on the Job Details Assessment Result tab: the invitation's
 *  whole trail, oldest first — the embedded `timeline` merged with the audit
 *  endpoint, exactly as the Invitation History dialog reads it. */
export const loadInvitationHistory = async (inv: any, assessmentId: string, invitationId: string): Promise<TimelineHistoryRow[]> => {
  const logs = await assessmentService.getInvitationTimeline(assessmentId, invitationId);
  // buildFullTimeline hands back newest first; reversed to time order.
  // Endpoint rows first: they carry `details` (the Re-shared / Resent tag); the embedded ones don't.
  return buildFullTimeline(inv, [...logs, ...(inv.timeline || [])]).reverse().map((entry) => ({
    ...entry,
    isStatus: isStatusEntry(entry),
    description: describeEntry(entry),
  }));
};

/* ── Row-action builder ─────────────────────────────────────────────────
   One function, called by all three surfaces, so the status rules for
   which actions show can never drift between them again. */

export interface RowAction {
  key: string;
  label: string;
  Icon: LucideIcon;
  run: () => void;
  disabled?: boolean;
  title?: string;
  destructive?: boolean;
  busy?: boolean;
  iconClassName?: string;
}

export const NO_INVITE_PERMISSION_MESSAGE = "You can view invitations, but your role can't resend, edit or revoke them";

export function buildInvitationRowActions(inv: any, opts: {
  onResend?: (inv: any) => void;
  /** Re-share (fresh attempt) for a candidate who already started or finished. */
  onReshare?: (inv: any) => void;
  resendingId?: string | null;
  /** Pre-existing "fix a bad address" flow — failed (Edit Email) / bounced (Change Email). */
  onEditEmail?: (inv: any) => void;
  /** New: edit candidate name + email while revoked, then Save & Send. */
  onEdit?: (inv: any) => void;
  /** New: revoke a single sent invitation. */
  onRevoke?: (inv: any) => void;
  revokingId?: string | null;
  onViewResult?: (inv: any) => void;
  /** Open the result of an attempt a Re-share replaced (the latest one with details). */
  onViewPreviousResult?: (earlierAttemptRow: any) => void;
  /** This invitation's assessment is archived (its own status, not its JD's)
   *  — Copy Link, Resend, Edit and Revoke stay visible but disabled; View
   *  Result is unaffected. Mirrors AI Interview's `configArchived`. */
  archived?: boolean;
  /** This invitation's JD is disabled — same lock as `archived`: Copy Link,
   *  Resend, Edit and Revoke stay visible but disabled; View Result is
   *  unaffected. A row's own `_jd_status` / `jd_status` is honoured too, for
   *  lists that span several assessments/JDs. Mirrors AI Interview's
   *  `jdDisabled`. */
  jdDisabled?: boolean;
  /** The role's Assessments "Invite" permission (2026-11-10). False →
   *  Resend, Edit / Edit Email and Revoke stay visible but disabled, so a
   *  view-only role (Viewer) can't resend expired links. */
  canInvite?: boolean;
  /** Request unit refund on a started attempt — `useUnitRefund()` from the
   *  host (billing RBAC: greyed with `deniedReason`, never hidden). */
  unitRefund?: { request: (t: DisputeTarget) => void; deniedReason?: string };
}): RowAction[] {
  const noInvite = opts.canInvite === false;
  const noInviteProps = noInvite ? { disabled: true, title: NO_INVITE_PERMISSION_MESSAGE } : {};
  const actions: RowAction[] = [];
  const status = resolveInviteStatus(inv);
  const jdLocked = !!opts.jdDisabled || isJdDisabled(inv?._jd_status ?? inv?.jd_status);
  const locked = !!opts.archived || jdLocked;
  const lockedMessage = opts.archived ? ASSESSMENT_ARCHIVED_ACTION_MESSAGE : ASSESSMENT_JOB_DISABLED_MESSAGE;
  const lockedProps = locked ? { disabled: true, title: lockedMessage } : {};

  if (isCopyLinkAvailable(inv)) {
    actions.push({ key: 'copy', label: 'Copy Link', Icon: Copy, run: () => copyInvitationLink(inv), iconClassName: 'text-menu-icon-download', ...lockedProps });
  }
  // Terminated opens the same page — the recording and the Integrity Check
  // evidence. One label for both, as the AI Interview menu (2026-11-11).
  if (opts.onViewResult && (status === 'completed' || status === 'abandoned')) {
    actions.push({
      key: 'view',
      label: 'View Results',
      Icon: Eye,
      run: () => opts.onViewResult!(inv),
      disabled: !inv.attempt_id,
      iconClassName: 'text-menu-icon-view',
    });
  }
  if (opts.onViewPreviousResult && Number(inv.reshare_count || 0) > 0) {
    actions.push({
      key: 'view-previous',
      label: 'View Previous Results',
      Icon: History,
      run: async () => {
        try {
          const res = await assessmentService.getPreviousAttempts(inv._assessment_id || inv.assessment_id, inv.id);
          // Items run oldest first: the newest earlier attempt that has details.
          const items = [...res.items].reverse();
          const attempt = items.find((a) => a.attempt_id && a.details_available) ?? items.find((a) => a.attempt_id);
          if (!attempt?.attempt_id) { toast.info('No earlier attempt result is available for this candidate'); return; }
          // Shaped as a finished row so every host's result opener accepts it.
          const finished = attempt.status === 'completed' || !!attempt.completed_at;
          opts.onViewPreviousResult!({
            ...inv,
            attempt_id: attempt.attempt_id,
            status: finished ? 'completed' : 'abandoned',
            completed_at: attempt.completed_at ?? inv.completed_at,
            terminated_at: finished ? null : (attempt.exited_at ?? attempt.started_at ?? inv.terminated_at),
          });
        } catch (e) {
          showErrorToast(e, "Couldn't load the earlier results");
        }
      },
      iconClassName: 'text-menu-icon-view',
    });
  }
  if (opts.onResend && canResendInvite(inv)) {
    actions.push({
      key: 'resend',
      label: 'Resend Email',
      Icon: Mail,
      run: () => opts.onResend!(inv),
      busy: opts.resendingId === inv.id,
      disabled: opts.resendingId === inv.id || locked,
      iconClassName: 'text-menu-icon-share',
      ...(locked ? { title: lockedMessage } : {}),
      ...noInviteProps,
    });
  }
  // Resend covers not-started rows, Re-share started/finished ones: never both.
  if (opts.onReshare && canReshareInvite(inv) && !canResendInvite(inv)) {
    const recommended = !!inv.system_issue_at;
    actions.push({
      key: 'reshare',
      label: 'Re-share',
      Icon: RefreshCw,
      run: () => opts.onReshare!(inv),
      disabled: locked,
      iconClassName: recommended ? 'text-brand-orange' : 'text-menu-icon-share',
      title: locked ? lockedMessage : recommended
        ? `A problem in the ${PRODUCT_NAME} application stopped this candidate. Re-share recommended.`
        : 'Give this candidate a new invitation with new questions',
      ...noInviteProps,
    });
  }
  // Bounced uses the revoked Edit flow below (canEditInvitation), not this one.
  if (opts.onEditEmail && status === 'failed') {
    actions.push({
      key: 'edit-email',
      label: 'Edit Email',
      Icon: Pencil,
      run: () => opts.onEditEmail!(inv),
      iconClassName: 'text-menu-icon-edit',
      ...noInviteProps,
    });
  }
  if (opts.onEdit && canEditInvitation(inv)) {
    actions.push({
      key: 'edit',
      label: 'Edit Email',
      Icon: Pencil,
      run: () => opts.onEdit!(inv),
      title: locked ? lockedMessage : 'Edit candidate details and send',
      iconClassName: 'text-menu-icon-edit',
      disabled: locked,
      ...noInviteProps,
    });
  }
  if (opts.onRevoke && isRevocableInvitation(inv)) {
    actions.push({
      key: 'revoke',
      label: 'Revoke invite',
      Icon: Ban,
      run: () => opts.onRevoke!(inv),
      disabled: opts.revokingId === inv.id || locked,
      busy: opts.revokingId === inv.id,
      title: locked ? lockedMessage : "Revoke this invitation — the candidate's link will stop working",
      destructive: true,
      ...noInviteProps,
    });
  }
  if (opts.unitRefund && inv.attempt_id && inv.candidate_email) {
    const { request, deniedReason } = opts.unitRefund;
    actions.push({
      key: 'refund',
      label: 'Request unit refund',
      Icon: Shield,
      run: () => request(assessmentRefundTarget(inv.attempt_id, inv.candidate_email, inv.candidate_name,
        inv._assessment_title || inv.assessment_title)),
      disabled: !!deniedReason,
      title: deniedReason || 'Ask for the unit back if the assessment failed because of a platform problem',
      iconClassName: deniedReason ? 'text-gray-500' : 'text-menu-icon-secondary',
    });
  }
  return actions;
}


export function InvitationActionsMenu({ actions, extraItems, className }: {
  actions: RowAction[];
  /** Report/score menu items that aren't part of this shared toolkit (e.g.
   *  "View Result" / "Download Report" on the Invitation Status tab) —
   *  rendered ahead of the built-in actions inside the same menu. */
  extraItems?: React.ReactNode;
  className?: string;
}) {
  if (actions.length === 0 && !extraItems) return <span className="tf-hint">—</span>;
  return (
    <DropdownMenu mobileSheet>
      <DropdownMenuTrigger asChild>
        <IconButton bare label="Actions"
          className="tf-kebab-btn"
        >
          <MoreVertical className="w-4 h-4" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={className || 'w-44'}>
        {extraItems}
        {actions.map(({ key, label, Icon, run, disabled, destructive, busy, iconClassName }) => (
          <DropdownMenuItem
            key={key}
            className="group"
            disabled={disabled}
            variant={destructive ? 'destructive' : 'default'}
            onSelect={run}
          >
            {busy ? (
              <Loader2 className={`w-3.5 h-3.5 animate-spin ${iconClassName || ''}`} />
            ) : (
              <Icon className={`w-3.5 h-3.5 ${iconClassName || ''}`} />
            )}
            <span className={MENU_ITEM_SCALE_CLASS}>{label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function InvitationActionButtons({ actions }: { actions: RowAction[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="flex items-center gap-1 flex-wrap justify-end">
      {actions.map(({ key, label, Icon, run, disabled, title, destructive, busy }) => (
        <button
          key={key}
          onClick={(e) => { e.stopPropagation(); run(); }}
          disabled={disabled}
          title={title || label}
          className={`flex shrink-0 items-center gap-1 px-2 py-1 text-2xs font-medium whitespace-nowrap rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            destructive
              ? 'text-destructive bg-destructive-subtle ring-1 ring-destructive-line hover:bg-destructive-subtle'
              : 'border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue'
          }`}
        >
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Icon className="w-3 h-3" />}
          {label}
        </button>
      ))}
    </div>
  );
}

/** "View full history" trigger — drop next to the compact timeline preview. */
export function ViewFullHistoryLink({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`flex items-center gap-1 font-medium text-brand-blue hover:underline ${compact ? 'text-2xs mb-1.5' : 'text-2xs mt-1'}`}
    >
      <History className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} /> View full history
    </button>
  );
}


/** Edit a revoked invitation's name/email, then resend in one step. */
export function EditInvitationModal({ target, onClose, getAssessmentId, onSaved }: {
  target: any | null;
  onClose: () => void;
  getAssessmentId: (inv: any) => string;
  onSaved: () => void | Promise<void>;
}) {
  const [form, setForm] = useState({ candidate_name: '', candidate_email: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      setForm({ candidate_name: target.candidate_name || '', candidate_email: target.candidate_email || '' });
    }
  }, [target]);

  if (!target) return null;

  const emailTrimmed = form.candidate_email.trim();
  const emailError = emailTrimmed.length > 0 && !isValidEmailFormat(emailTrimmed) ? EMAIL_FORMAT_ERROR : null;
  const nameError =
    form.candidate_name.trim().length > 0 && !isValidCandidateName(form.candidate_name) ? NAME_FORMAT_ERROR : null;

  const save = async () => {
    const name = form.candidate_name.trim();
    const email = form.candidate_email.trim();
    if (!name || !email) {
      toast.error('Candidate name and email are required');
      return;
    }
    if (!isValidCandidateName(name)) {
      toast.error(NAME_FORMAT_ERROR);
      return;
    }
    if (!isValidEmailFormat(email)) {
      toast.error(EMAIL_FORMAT_ERROR);
      return;
    }
    const assessmentId = getAssessmentId(target);
    setSaving(true);
    try {
      await assessmentService.updateInvitationDetails(assessmentId, target.id, { candidate_name: name, candidate_email: email });
      try {
        await assessmentService.resendInvitation(assessmentId, target.id);
        toast.success(`Invitation updated and sent to ${email}`);
      } catch (sendErr: any) {
        showErrorToast(sendErr, "Couldn't send the invitation — the new details were saved");
      }
      await onSaved();
      onClose();
    } catch (err: any) {
      showErrorToast(err, "Couldn't update invitation");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-3 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-full max-w-[95vw] sm:max-w-md max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        <div className="shrink-0 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 border-b border-gray-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate tf-section-title sm:text-lg tracking-tight">Edit Invitation</h3>
          <IconButton label="Close"
            variant="secondary"
            size="sm"
            onClick={() => { if (!saving) onClose(); }}
            className="shrink-0"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          <p className="tf-body-muted">
            Update the candidate's details below. Saving will send them a fresh invitation link automatically.
          </p>
          <div>
            <label className="block tf-caption mb-1">Candidate name</label>
            <input
              type="text"
              value={form.candidate_name}
              onChange={(e) => setForm((f) => ({ ...f, candidate_name: e.target.value }))}
              aria-invalid={nameError ? 'true' : undefined}
              className={`w-full min-w-0 h-9 px-3 py-2 text-sm border bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 ${
                nameError
                  ? 'border-destructive focus:ring-destructive/30 focus:border-destructive'
                  : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/30 focus:border-brand-blue'
              }`}
            />
            {nameError && <p className="mt-1 tf-error">{nameError}</p>}
          </div>
          <div>
            <label className="block tf-caption mb-1">Candidate email</label>
            <input
              type="email"
              value={form.candidate_email}
              onChange={(e) => setForm((f) => ({ ...f, candidate_email: e.target.value }))}
              aria-invalid={emailError ? 'true' : undefined}
              className={`w-full min-w-0 h-9 px-3 py-2 text-sm border bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 ${
                emailError
                  ? 'border-destructive focus:ring-destructive/30 focus:border-destructive'
                  : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/30 focus:border-brand-blue'
              }`}
            />
            {emailError && <p className="mt-1 tf-error">{emailError}</p>}
          </div>
        </div>
        <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-t border-gray-100 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="primary"
            size="md"
            onClick={save}
            disabled={saving || !isValidCandidateName(form.candidate_name) || !isValidEmailFormat(emailTrimmed)}
            icon={saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : undefined}
          >
            Save & Send
          </Button>
        </div>
      </div>
    </div></ModalA11y>
  );
}

/** Revoke confirmation — thin wrapper so all three surfaces confirm the same way. */
export function RevokeInvitationDialog({ target, onClose, getAssessmentId, onRevoked }: {
  target: any | null;
  onClose: () => void;
  getAssessmentId: (inv: any) => string;
  onRevoked: () => void | Promise<void>;
}) {
  const [revoking, setRevoking] = useState(false);
  return (
    <RevokeLinkModal
      isOpen={!!target}
      kind="assessment"
      email={target?.candidate_email}
      isLoading={revoking}
      onCancel={() => { if (!revoking) onClose(); }}
      onConfirm={async () => {
        if (!target) return;
        setRevoking(true);
        try {
          await assessmentService.revokeInvitation(getAssessmentId(target), target.id);
          toast.success(`Invitation for ${target.candidate_email} has been revoked`);
          await onRevoked();
        } catch (err: any) {
          showErrorToast(err, "Couldn't revoke invitation");
        } finally {
          setRevoking(false);
          onClose();
        }
      }}
    />
  );
}

/** Re-share confirmation — shared by the three invitation surfaces. */
export function ReshareInvitationDialog({ target, onClose, getAssessmentId, onDone }: {
  target: any | null;
  onClose: () => void;
  getAssessmentId: (inv: any) => string;
  onDone: () => void | Promise<void>;
}) {
  return (
    <ReshareModal
      kind="assessment"
      target={target}
      loadPreview={() => assessmentService.getReshareInvitationPreview(getAssessmentId(target), target.id)}
      onCancel={onClose}
      onConfirm={async ({ reason, dispute, expiryDays }) => {
        let res: Awaited<ReturnType<typeof assessmentService.reshareInvitation>>;
        try {
          res = await assessmentService.reshareInvitation(getAssessmentId(target), target.id, reason, dispute, expiryDays);
        } catch (err: any) {
          showErrorToast(err, "Couldn't re-share the assessment");
          throw err;
        }
        toastReshareDispute(res?.dispute, `New invitation sent to ${target.candidate_email}`);
        await onDone();
        onClose();
      }}
    />
  );
}

export { SystemIssueBadge };

/** Full history modal — every send, resend, revoke, edit and candidate
 *  lifecycle milestone as its own row, OLDEST FIRST (the order they happened
 *  in). Built by `buildFullTimeline`, the same merge the Timeline column and
 *  `latestTimelineStatus` read, so the modal shows exactly those events —
 *  including the ones synthesized from the row's own columns (a clock expiry,
 *  a pre-audit revoke) — and marks the same latest status as current.
 *
 *  The trail is fetched fresh on open and merged with the one embedded in the
 *  row; `buildFullTimeline` drops exact duplicates (same action, same
 *  instant) and back-to-back repeats of one event, so an event present in
 *  both — or logged twice — appears once. */
export function InvitationHistoryDialog({ target, onClose, getAssessmentId }: {
  target: any | null;
  onClose: () => void;
  getAssessmentId: (inv: any) => string;
}) {
  // The shared Invitation History popup (the one the Results tabs open), fed
  // by loadInvitationHistory — the same trail, merge and status marking.
  if (!target) return null;
  return (
    <TimelineHistoryDialog
      key={target.id}
      candidateName={capitalizedCase(target.candidate_name) || null}
      candidateEmail={target.candidate_email}
      candidateCid={target.candidate_display_id}
      load={() => loadInvitationHistory(target, getAssessmentId(target), target.id)}
      onClose={onClose}
      subject="Assessment"
    />
  );
}
