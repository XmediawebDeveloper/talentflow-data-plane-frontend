/**
 * AI Interview Service
 */

import api, { handleApiError, dispatchUnitsConsumed } from './api';
import { fetchAllRows } from '@/lib/utils/fetchAllRows';
import { fetchAllPages } from '@/lib/utils/fetchPagesParallel';
import { cachedList, listCacheKey, listReadOptions, withListCacheInvalidation, type ListReadOptions } from '@/lib/utils/listCache';
import { announceBeingEdited, isStaging, markPendingThisVisit } from '@/lib/utils/aiInterviewEditSession';
import { primeLineages, primeVersionCounts } from '@/lib/utils/jdLineagePrime';
import type { JDLineageVersion } from '@/lib/services/jdService';

/** Another user is editing this config in the wizard right now (409 INTERVIEW_BEING_EDITED). */
export class InterviewBeingEditedError extends Error {
  constructor(public editorName: string | null, public since: string | null) {
    super(`This interview is being edited by ${editorName || 'another user'}.`);
    this.name = 'InterviewBeingEditedError';
  }
}

/** The Configure page's text when cluster generation's OpenAI key is missing
 *  (GET /ai-config-status `available: false`, or a write sent with
 *  `requireAiConfig` refused with 412 AI_NOT_CONFIGURED). */
export const AI_NOT_CONFIGURED_MESSAGE =
  'AI is not configured for this workspace (missing OpenAI API key). Contact your admin to configure it before continuing.';

/** A create / update sent with `requireAiConfig` found no AI key. `created` is
 *  the config an OLDER backend (which ignores the flag) created anyway, so the
 *  caller can still track it; null when nothing was written. */
export class AINotConfiguredError extends Error {
  constructor(public created: AIInterviewResponse | null = null) {
    super(AI_NOT_CONFIGURED_MESSAGE);
    this.name = 'AINotConfiguredError';
  }
}

/* Candidate-flow statuses mean the interview is published and in use. */
const LIVE_CONFIG_STATUSES = [
  'published', 'invited', 'consent_pending', 'system_check', 'in_progress', 'scheduled',
];

/** `findLiveConfigForJd`'s test, for a caller that already holds the config
 *  list (the first match in the list's newest-first order is the one). */
export const isLiveConfigForJd = (c: AIInterviewResponse, jdId: string): boolean =>
  c.jd_id === jdId && c.status !== 'archived' && LIVE_CONFIG_STATUSES.includes(c.status);

/** Options for the wizard's create / update. `requireAiConfig` folds GET
 *  /ai-config-status into the write: the server refuses it (nothing written)
 *  when the key is missing, so Next costs one request instead of two. */
export type AIInterviewWriteOptions = { requireAiConfig?: boolean };

const isAiNotConfigured = (error: unknown): boolean => {
  const response = (error as { response?: { status?: number; data?: { detail?: { error?: string } } } })?.response;
  return response?.status === 412 && response?.data?.detail?.error === 'AI_NOT_CONFIGURED';
};

/* An older backend ignores `require_ai_config` and does not send this header;
   then the old separate check runs after the write. */
const aiConfigCheckedByServer = (headers: unknown): boolean => {
  const h = headers as { get?: (name: string) => unknown; [k: string]: unknown } | undefined;
  const value = typeof h?.get === 'function' ? h.get('x-ai-config-checked') : h?.['x-ai-config-checked'];
  return value != null && String(value) !== '';
};

/* A wizard write refused because someone else is editing: tell the step's lock
   gate (so the user gets View only / Take over) and throw a typed error. Any other
   error falls through to the caller's usual handling. */
const rethrowIfBeingEdited = (id: string, error: unknown): void => {
  const response = (error as { response?: { status?: number; data?: { detail?: { error?: string; editor_name?: string | null; since?: string | null } } } })?.response;
  const detail = response?.data?.detail;
  if (response?.status === 409 && detail?.error === 'INTERVIEW_BEING_EDITED') {
    announceBeingEdited({ id, editorName: detail.editor_name ?? null, since: detail.since ?? null });
    throw new InterviewBeingEditedError(detail.editor_name ?? null, detail.since ?? null);
  }
};

export type AIInterviewHRQuestionStage = 'opening' | 'closing';

export interface AIInterviewHRQuestion {
  id: string;
  question_text: string;
  answer_type: string;
  stage?: AIInterviewHRQuestionStage;
}

export interface AIInterviewRoundConfig {
  type: string;
  percentage: number;
  duration_minutes: number;
  topics: string[];
  topic_weights?: Record<string, number>;
  topic_skills?: Record<string, string[]>;
  topic_time_minutes?: Record<string, number>;
  topic_comments?: Record<string, string>;
  enabled: boolean;
  order: number;
  // Skills split by source — so the agent knows which came from JD vs custom-added
  jd_skills?: string[];
  custom_skills?: string[];
  // Deprecated: kept for backward compat with old "technical" round configs only
  must_have_percentage?: number;
  nice_to_have_percentage?: number;
  // HR round: specific questions selected from the question bank
  hr_questions?: AIInterviewHRQuestion[];
  // Timed mode: planned question count for this round (set at config time)
  planned_questions?: number;
}

export interface AIInterviewCreate {
  candidate_name?: string;
  candidate_email?: string;
  position?: string;
  interview_type?: string;
  duration_minutes?: number;
  total_questions?: number;
  scheduled_at?: string;
  recording_enabled?: boolean;
  environment_verification_enabled?: boolean;
  send_email_reminder?: boolean;
  enable_ai_analysis?: boolean;
  ai_voice_language?: string;
  custom_questions?: string[];
  special_instructions?: string;
  jd_id?: string;
  rounds_config?: AIInterviewRoundConfig[];
  title?: string;
  save_as_draft?: boolean;
  // Audit-log hint only: true when this create call is itself the recruiter
  // explicitly leaving the wizard right after creating (no autosave fired
  // first). See routers/ai_interview.py's create_interview.
  save_and_exit?: boolean;
  // false = word-level duplicate check only on this save, no LLM call. The
  // Configure page sends false; the gpt-4o dedup runs at /generate-clusters.
  semantic_skill_check?: boolean;
  introduction_video_url?: string;
}

export interface AIInterviewUpdate {
  candidate_name?: string;
  candidate_email?: string;
  position?: string;
  interview_type?: string;
  duration_minutes?: number;
  total_questions?: number;
  scheduled_at?: string;
  recording_enabled?: boolean;
  environment_verification_enabled?: boolean;
  send_email_reminder?: boolean;
  enable_ai_analysis?: boolean;
  ai_voice_language?: string;
  custom_questions?: string[];
  special_instructions?: string;
  status?: string;
  rounds_config?: AIInterviewRoundConfig[];
  save_as_draft?: boolean;
  // Audit-log hint only, never persisted on the config: true when this save
  // is the recruiter explicitly leaving the wizard (Save as Draft / the
  // unsaved-changes dialog's Save option), as opposed to a silent autosave or
  // a "Continue" save that stays mid-wizard. See update_interview in
  // routers/ai_interview.py.
  save_and_exit?: boolean;
  // false = word-level duplicate check only on this save, no LLM call. The
  // Configure page sends false; the gpt-4o dedup runs at /generate-clusters.
  semantic_skill_check?: boolean;
  introduction_video_url?: string;
  // Keep this save as PENDING edits on the config instead of changing it (the
  // wizard editing an existing config — see lib/utils/aiInterviewEditSession).
  // Normally set by `update` itself; pass false to force a direct write.
  stage_edits?: boolean;
}

/* Keys of an update that are hints, not content: a payload made only of these
   (the audit-only `{ save_and_exit: true }` checkpoint) or a status-only change
   is never staged — status is not something pending edits can carry. */
const NON_CONTENT_UPDATE_KEYS = new Set(['save_and_exit', 'semantic_skill_check', 'save_as_draft', 'status', 'stage_edits']);
const hasContentFields = (data: object) =>
  Object.entries(data).some(([k, v]) => v !== undefined && !NON_CONTENT_UPDATE_KEYS.has(k));

export interface TopicSuggestionResponse {
  round_type: string;
  suggested_topics: string[];
  source: string;
}

/** One bucket's capacity judgement (AIU99 AC 2). */
export interface ClusterCapacityBucket {
  status: 'below' | 'within' | 'exceeds';
  unique_skills: number;
  questions: number;
  floor?: number;
  ceiling?: number;
  /** Set on `exceeds` — true when the bucket could not be reduced further
   *  without dropping a competency that has no substitute. The honest fix is
   *  more questions or fewer skills, not a quieter reduction. */
  coverage_locked?: boolean;
}

/**
 * What refinement judged and did (AIU99 AC 2 / AC 8).
 *
 * `before` is the verdict on the recruiter's own configuration; the top-level
 * `mth`/`nth` describe the result. Everything else exists so a reduction is
 * never invisible: which buckets were actually refined, which skills had to be
 * put back to protect coverage, which were dropped without the model
 * accounting for them, and which retained skills changed priority band (and so
 * changed scoring weight).
 */
/** The verdict on the recruiter's OWN skill list, before AI expansion grew it.
 *
 *  `before` is measured on refine's input, which is already post-expansion — so
 *  it can never say "below". This one can, and `skills_added` says what we did
 *  about it. Absent when the caller didn't send its pre-expansion lists. */
export interface RecruiterInputCapacity extends ClusterCapacityBucket {
  skills_added?: number;
}

export interface ClusterCapacityReport {
  mth: ClusterCapacityBucket;
  nth: ClusterCapacityBucket;
  before?: { mth: ClusterCapacityBucket; nth: ClusterCapacityBucket };
  recruiter_input?: {
    mth: RecruiterInputCapacity | null;
    nth: RecruiterInputCapacity | null;
  };
  refinement_applied?: { mth: boolean; nth: boolean };
  coverage_restored?: { mth: string[]; nth: string[] };
  coverage_at_risk?: { mth: string[]; nth: string[] };
  priority_drift?: {
    mth: { skill: string; from: number; to: number }[];
    nth: { skill: string; from: number; to: number }[];
  };
}

export interface PublishedJD {
  id: string;
  job_id?: string;
  title: string;
  department?: string;
  location?: string;
  employment_type?: string;
  job_level?: string;
  must_have_skills: string[];
  nice_to_have_skills: string[];
  experience_min?: number;
  experience_max?: number;
  industry_type?: string;
  domain_keywords?: string[];
  education_requirements?: Record<string, any>;
  description?: string;
  coding_required?: boolean;
  created_at?: string;
  published_at?: string;
  current_version?: number;  // republish counter — not the job version
  version_number?: number;   // job version (v1, v2, ...)
  created_by_name?: string;
  has_published_config?: boolean;
  /** This version has an AI interview in any status but archived (draft
   *  included) — the jd_ids of GET /configs' default list. Absent from an
   *  older backend. */
  has_config?: boolean;
  status?: 'published' | 'disabled' | 'archived';  // disabled/archived JDs are listed read-only
}

export const JD_DISABLED_ACTION_MESSAGE = 'This job is disabled. Enable the job to make changes or run interviews.';

/** A disabled JD stays visible in AI Interview, but nothing can be done with
 *  it — edit, delete, publish, invite, archive — until it is enabled again. */
export function isJdDisabled(jdStatus?: string | null): boolean {
  return (jdStatus || '').toLowerCase() === 'disabled';
}

export const JD_ARCHIVED_ACTION_MESSAGE = 'This job is archived. Archived jobs cannot be changed or run interviews.';

/** An archived JD stays visible in AI Interview too, same as Disabled — read
 *  only, until the job is restored. */
export function isJdArchived(jdStatus?: string | null): boolean {
  return (jdStatus || '').toLowerCase() === 'archived';
}

/** Why an AI interview's actions are locked by its JD, or null when they are
 *  not: an Archived JD takes the Disabled JD's lock — views stay, every action
 *  that changes the interview is greyed. */
export function jdActionLockReason(jdStatus?: string | null): string | null {
  if (isJdDisabled(jdStatus)) return JD_DISABLED_ACTION_MESSAGE;
  if ((jdStatus || '').toLowerCase() === 'archived') return JD_ARCHIVED_ACTION_MESSAGE;
  return null;
}

export const INTERVIEW_ARCHIVED_ACTION_MESSAGE = 'This interview is archived. Invitation actions are disabled.';

/** The interview CONFIG itself is archived (its own `status`, not its JD's) —
 *  a config can be archived while its job stays Published. Invite Status
 *  Tracking keeps every row visible, but Copy Link / Revoke on an Invited row,
 *  Edit on a Revoked row and Resend on an Expired row are all greyed out. */
export function isInterviewConfigArchived(configStatus?: string | null): boolean {
  return (configStatus || '').toLowerCase() === 'archived';
}

/** One thing worth saying about one skill the recruiter is trying to add.
 *
 *  `action` is the field to branch on. `duplicate` is the older boolean and is
 *  true for REJECT only, so a caller that reads it alone still behaves correctly:
 *  it adds whatever it has no UI to ask about, which is the safe direction.
 *  Skills that are simply different are not reported at all.
 */
export interface SkillDuplicateFinding {
  skill: string;
  duplicate: boolean;
  action?: 'REJECT' | 'ASK_RECRUITER' | 'ADD';
  relationship?: 'SAME' | 'RELATED' | 'DIFFERENT';
  tier: 'high' | 'medium' | '';
  match: string | null;
  reason: string;
  /** The question to put to the recruiter. Set on ASK_RECRUITER only. */
  recruiterMessage?: string | null;
  source: 'deterministic' | 'llm';
}

export interface AIInterviewInviteRequest {
  candidate_name: string;
  candidate_email: string;
  scheduled_at?: string;
  expiry_days?: number;
  custom_message?: string;
  base_url?: string;
  resume_id?: string;
}

export interface PreviousAttempt {
  /** Position in the snapshot list (0 = oldest) — what the sub-endpoints take. */
  index: number;
  attempt_number: number;
  reshared_at: string | null;
  reason: string | null;
  status: string | null;
  score: number | null;
  started_at: string | null;
  ended_at: string | null;
  capability_score: number | null;
  hiring_recommendation: string | null;
  summary: string | null;
  key_strengths: string[];
  key_concerns: string[];
  skill_scores: Array<{ skill: string; priority: string | null; final_score: number | null; final_pct: number | null }>;
  proctoring: { risk_level: string | null; proctoring_score: number | null; violation_count: number; tab_switch_count: number; copy_paste_count: number };
  has_transcript: boolean;
  has_recording: boolean;
  has_screen_recording: boolean;
  recording_duration_seconds: number | null;
  free_reshare: boolean;
  dispute_filed: boolean;
  dispute_id: string | null;
}

export interface PreviousAttemptsResponse {
  reshare_count: number;
  current_attempt_number: number;
  attempts: PreviousAttempt[];
}

export interface AIInterviewResponse {
  id: string;
  tenant_id: string;
  /** Which invite flow created the session — set on invitation list rows. */
  invite_source?: 'resume' | 'email' | 'link';
  /** Set only when the candidate was invited from the resume database. */
  resume_id?: string;
  config_id?: string;
  display_id?: string;
  /** Position in the interview's lineage (V1, V2..), stored by the backend. Null on
   *  candidate sessions and on rows that predate it. */
  interview_version?: number | null;
  /** GET /configs (server-paged): the Nth config of its job version, over every config. */
  list_ordinal?: number | null;
  candidate_name?: string;
  candidate_email?: string;
  position?: string;
  interview_type: string;
  duration_minutes: number;
  total_questions: number;
  status: string;
  jd_id?: string;
  jd_title?: string;
  jd_version?: number;
  jd_experience_level?: string;
  jd_location?: string;
  jd_must_have_skills?: string[];
  jd_nice_to_have_skills?: string[];
  jd_description?: string;
  rounds_config?: AIInterviewRoundConfig[];
  interview_token?: string;
  interview_link?: string;
  consent_video: boolean;
  consent_audio: boolean;
  consent_biometric: boolean;
  consent_ai_analysis: boolean;
  consent_terms: boolean;
  consent_accepted_at?: string;
  system_check_passed: boolean;
  system_check_results?: Record<string, any>;
  recording_enabled: boolean;
  environment_verification_enabled?: boolean;
  send_email_reminder: boolean;
  enable_ai_analysis: boolean;
  ai_voice_language: string;
  available_languages?: string[];
  selected_language?: string;
  custom_questions?: string[];
  special_instructions?: string;
  score?: number;
  ai_evaluation?: Record<string, any>;
  conversation_transcript?: Record<string, any>[];
  recording_file_path?: string;
  proctoring_violations?: { event_type: string; severity: string; timestamp?: string; details?: Record<string, any>; screenshot_url?: string | null; ai_summary?: string | null }[];
  tab_switch_count?: number;
  copy_paste_count?: number;
  // Computed at interview completion (AIU-82)
  proctoring_score?: number;
  risk_level?: string;  // "none" | "low" | "medium" | "high"
  unit_consumed?: boolean;
  /** Fresh attempts given by Re-share; the row always holds the latest one. */
  reshare_count?: number;
  /** Set only by GET /session/{id}/previous-attempts/{index}: an earlier attempt, read-only. */
  is_previous_attempt?: boolean;
  attempt_index?: number;
  attempt_number?: number;
  /** On an earlier-attempt list row: the real session id (`id` is the row's own id there). */
  session_id?: string;
  total_attempts?: number;
  reshared_at?: string | null;
  reshare_reason?: string | null;
  reshare_free?: boolean;
  reshare_dispute_filed?: boolean;
  recording_url?: string;
  introduction_video_url?: string;
  identity_name?: string;
  identity_verified?: boolean;
  identity_photo_path?: string;
  screen_recording_file_path?: string;
  screen_recording_url?: string;
  /** Recruiter viewing window = the tenant plan's AI Interview retention days.
   *  Once expired the backend blanks the recording paths/URLs. */
  recording_view_days?: number | null;
  recording_view_until?: string | null;
  recording_view_expired?: boolean;
  invitation_sent: boolean;
  /** Last invite send (resend included); null on rows created before the column. */
  invitation_sent_at?: string | null;
  invitations_count?: number;
  expires_at?: string | null;
  revoked_at?: string | null;
  revoked_by?: string | null;
  jd_short_id?: string;  // JD's short display ID e.g. "JD-003", injected by list endpoint
  jd_industry_type?: string;
  jd_status?: string;  // linked JD's live status — "disabled" makes the config read-only
  // Child-session counts for this config, batch-aggregated server-side at
  // list time — lets callers sum these directly instead of calling
  // /invitations per config per status.
  completed_count?: number;
  terminated_count?: number;
  // JD freshness — set by single-config GET endpoint; null on list responses.
  // True when the linked JD was updated (version bumped or skills changed)
  // AFTER this interview config was created. Recruiter UI should warn the
  // user so they know the questions may not reflect the latest JD.
  jd_stale?: boolean | null;
  jd_stale_reason?: string | null;
  jd_current_version?: number | null;
  // Wizard edits kept beside the config, not yet applied (see stage_edits).
  // On a published config they are "Unpublished changes": the live interview
  // runs as published until Publish applies them.
  has_pending_edits?: boolean;
  pending_edits_updated_at?: string | null;
  // Only from get(id, { withPending }): another user is editing it right now.
  being_edited_by?: string | null;
  being_edited_since?: string | null;
  created_by: string;
  created_by_name?: string;
  scheduled_at?: string;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
  // Global candidate identity
  candidate_id?: string;
  candidate_cid?: string;  // e.g. "CID-0001"
  // Persisted live activity feed — stored via /coverage-events endpoint
  coverage_events?: Array<{
    kind: 'question' | 'covered' | 'medium' | 'low';
    skill?: string;
    qNum?: number;
    isFollowUp?: boolean;
    ts: number;
  }>;
  // Live skill coverage (updated during interview via WebSocket, persisted to session)
  skill_coverage?: {
    round?: string;
    round_name?: string;
    covered: string[];
    medium_covered: string[];
    low_covered: string[];
    uncovered: string[];
    nice_to_have_skills: string[];
    total_questions: number;
    questions_asked: number;
    hr_topics?: Record<string, string>;
  };
}

export interface AIInterviewListResponse {
  items: AIInterviewResponse[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  /* GET /configs `include=` extras — present only when asked for. */
  /** Every version (status all) of the jobs on the page (`include=job_versions`). */
  job_versions?: AIInterviewResponse[] | null;
  /** The job short ids `job_versions` covers. */
  job_versions_for?: string[] | null;
  /** GET /jd/lineages' answer for the rows' jd_ids (`include=lineages`). */
  lineages?: Record<string, JDLineageVersion[]> | null;
  /** GET /jd/version-counts' answer (`include=version_counts`). */
  version_counts?: Record<string, { total: number; active: number }> | null;
  /** GET /ai-interview/invitation-counts' answer for the page + job_versions (`include=invitation_counts`). */
  invitation_counts?: Record<string, { total: number; completed: number }> | null;
  /** Collapsed pages (`include=matching_ids`): ids of the on-screen jobs' configs that
   *  pass the page's own filters — the set the server's count ranges summed. */
  matching_ids?: string[] | null;
}

export interface AIInterviewInvitationListResponse extends AIInterviewListResponse {
  completed: number;
  in_progress: number;
  terminated: number;
  cancelled: number;
  average_score: number | null;
  /* Echoed only when `also` was sent: every config the rows were read across.
     Missing on an older backend that ignored `also` (its rows cover ONE config). */
  scoped_config_ids?: string[];
  /** Re-shared sessions in the configs read; sent only when `attempts` was asked for. */
  reshared_total?: number;
}

export interface AIInterviewStatsResponse {
  total_interviews: number;
  total_configs: number;
  published_configs: number;
  draft_configs: number;
  archived_configs: number;
  scheduled: number;
  completed: number;
  in_progress: number;
  cancelled: number;
  average_score: number | null;
  candidates_invited: number;
  /** Distinct candidate emails with a finished interview (one per person). */
  candidates_interviewed?: number;
  /** Finished interviews (completed + terminated), repeats included. */
  interview_sessions?: number;
  /** Distinct jobs (JD lineages) with a config, for the same filters. */
  total_jobs?: number;
  /** Configs with at least one invitation ("Invite Shared"). */
  invited_configs?: number;
  /** Configs in completed / cancelled status. */
  completed_configs?: number;
}

/** GET /ai-interview/all-invitations — the Invitation Status tab, server-paged. */
export interface AllInvitationsQuery {
  page: number;
  page_size: number;
  search?: string;
  /** Card bucket: invited | expired | in_progress | completed | terminated | revoked. */
  status?: string;
  /** JD short id. */
  job?: string;
  jd_version?: number | string;
  interview_version?: number | string;
  invite_source?: string;
  /** pass | fail | unscored */
  result?: string;
  invite_date_from?: string;
  invite_date_to?: string;
  /** Score range (0-100), on the Score the row shows (Must-Have %). */
  score_min?: number;
  score_max?: number;
  /** Comma-separated session ids. */
  ids?: string;
  /** desc (newest, default) | asc */
  sort_dir?: 'asc' | 'desc';
  include_stats?: boolean;
}

export interface AllInvitationsStats {
  total: number;
  invited: number;
  expired: number;
  in_progress: number;
  completed: number;
  terminated: number;
  revoked: number;
  /** Bounced invite emails (backend bucket "failed"). Optional: older backends omit it. */
  failed?: number;
}

export interface AllInvitationsPage {
  items: any[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  stats?: AllInvitationsStats;
  filter_options?: {
    jobs: { value: string; title: string }[];
    job_versions: number[];
    interview_versions: number[];
  };
}

/**
 * GET /ai-interview/configs and /configs/stats filter params — ONE builder on
 * the server reads them for both, so a card's count equals the list's total.
 * Every field optional; absent = the endpoint's original behaviour.
 */
export interface AIConfigListFilters {
  /** One status, a comma list, or 'all' (archived included). */
  status?: string;
  search?: string;
  /** 'table' = job name / JD id / AI id / creator; 'list' = + must-have skills. */
  search_scope?: 'table' | 'list';
  mode?: 'timed' | 'flexible';
  job?: string;
  jd_version?: number;
  interview_version?: number;
  created_by?: string;
  created_from?: string;
  created_to?: string;
  invited_only?: boolean;
  /** Count ranges (Configured Jobs columns). Interviews / invitations / completed
   *  are the job's totals over the configs the other filters keep; job_versions
   *  is the job's non-draft version count. */
  job_versions_min?: number;
  job_versions_max?: number;
  interviews_min?: number;
  interviews_max?: number;
  invitations_min?: number;
  invitations_max?: number;
  completed_min?: number;
  completed_max?: number;
}

export interface AIConfigListQuery extends AIConfigListFilters {
  page: number;
  page_size: number;
  sort_by?: string;
  sort_dir?: 'asc' | 'desc';
  status_first?: 'published' | 'active' | 'draft';
  collapse?: 'lineage';
  /** Extras folded into the page: job_versions, lineages, version_counts, invitation_counts. */
  include?: string;
  [k: string]: unknown;
}

export interface AIConfigFilterOptions {
  jobs: { value: string; label: string; count: number }[];
  job_versions: number[];
  interview_versions: number[];
  creators: string[];
  /** Created by filter options: value = user UUID, or 'system' (no creator / no name —
   *  shown as "System"). Send `value` as `created_by`. */
  creator_options?: { value: string; label: string }[];
}

/**
 * GET /ai-interview/candidate-results (Results tab) filters — ONE builder on
 * the server reads them for the page, /stats and /ids, so a count equals the
 * list's total. Every field optional.
 */
export interface AICandidateResultsFilters {
  search?: string;
  /** JD short id (JD-014). */
  job?: string;
  jd_version?: number;
  interview_version?: number;
  invite_source?: string;
  /** completed | terminated (comma list); default both. */
  status?: string;
  result?: 'pass' | 'fail' | 'unscored';
  risk?: 'High' | 'Medium' | 'Low' | 'None';
  completed_from?: string;
  completed_to?: string;
  /** Score range (0-100), on the Score the table shows (Must-Have %). */
  score_min?: number;
  score_max?: number;
}

export interface AICandidateResultsQuery extends AICandidateResultsFilters {
  page: number;
  page_size: number;
  sort_by?: 'newest' | 'oldest';
  /** Session ids (comma list) — rows by id for select-all / export. */
  ids?: string;
}

/** A light result row: the session plus the labels the tab joins on. */
export type AICandidateResultRow = AIInterviewResponse & {
  _config_id: string;
  _config_title: string;
  _job_id: string;
  _job_version: number;
  _interview_version: number;
};

export interface AICandidateResultsStats {
  total: number;
  completed: number;
  terminated: number;
  passed: number;
  failed: number;
  unscored: number;
}

export interface AICandidateResultsFilterOptions {
  jobs: { value: string; title: string }[];
  job_versions: number[];
  interview_versions: number[];
}

export interface AIInvitationOverview {
  total: number;
  invited: number;
  completed: number;
  in_progress: number;
  terminated: number;
  cancelled: number;
  revoked: number;
  expired: number;
}

/** Drop empty values so the request (and the list cache key) carries only set filters. */
export function cleanAIConfigParams<T extends object>(params: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    out[k] = v;
  }
  return out as Partial<T>;
}

export interface SendInviteRequest {
  candidates: { fullName: string; email: string }[];
  message?: string;
}

export interface ConsentRequest {
  consent_video: boolean;
  consent_audio: boolean;
  consent_biometric: boolean;
  consent_ai_analysis: boolean;
  consent_terms: boolean;
  consent_ip?: string;
}

export interface SystemCheckRequest {
  camera: string;
  microphone: string;
  network: string;
  ai_engine: string;
}

export interface CompleteInterviewRequest {
  score?: number;
  ai_evaluation?: Record<string, any>;
}

export interface AIInterviewSettingsResponse {
  id?: string;
  tenant_id?: string;
  default_duration: number;
  ai_voice_language: string;
  auto_record: boolean;
  send_reminders: boolean;
  ai_sentiment_analysis: boolean;
}

export interface AIInterviewSettingsUpdate {
  default_duration?: number;
  ai_voice_language?: string;
  auto_record?: boolean;
  send_reminders?: boolean;
  ai_sentiment_analysis?: boolean;
}

export interface AIInterviewVersionHistoryItem {
  id: string;
  config_id: string;
  version: number;
  jd_id?: string;
  jd_title?: string;
  position?: string;
  interview_type?: string;
  duration_minutes?: number;
  total_questions?: number;
  rounds_config?: AIInterviewRoundConfig[];
  recording_enabled?: boolean;
  environment_verification_enabled?: boolean;
  ai_voice_language?: string;
  custom_questions?: string[];
  special_instructions?: string;
  status?: string;
  changed_by?: string;
  changed_by_name?: string;
  change_summary?: string;
  created_at: string;
}

export interface AIInterviewCloneResponse {
  original_id: string;
  cloned_id: string;
  cloned_title: string;
  message: string;
}

export interface AIInterviewAuditActivity {
  id: string;
  category: string;
  activity_type: string;
  title: string;
  description: string;
  config_id?: string;
  config_title?: string;
  jd_title?: string;
  actor_name?: string;
  candidate_name?: string;
  candidate_email?: string;
  /** Global Candidate ID (CID), looked up from the candidate's email. */
  candidate_cid?: string | null;
  score?: number;
  timestamp: string;
  details?: Record<string, any>;
}

export interface AIInterviewAuditTrailResponse {
  items: AIInterviewAuditActivity[];
  total: number;
  page: number;
  page_size: number;
  total_lifecycle_events: number;
  total_candidate_events: number;
  interviews_created?: number;
  candidates_invited?: number;
  candidates_in_progress?: number;
  candidates_completed?: number;
}

export const aiInterviewService = {
  /**
   * List AI interviews
   */
  async list(params?: {
    status?: string;
    search?: string;
    page?: number;
    page_size?: number;
    /** Rows without transcript / timer / coverage payloads (lists only). */
    compact?: boolean;
  }): Promise<AIInterviewListResponse> {
    try {
      // Trailing slash on purpose: the list route is registered at "/", so the
      // bare path is answered with a redirect and costs a second request.
      const response = await api.get<AIInterviewListResponse>('/ai-interview/', { params });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get dashboard stats
   */
  async getStats(opts?: ListReadOptions): Promise<AIInterviewStatsResponse> {
    try {
      // `reuseRecent`: the Dashboard reuses a read from the last 30 s (writes clear it).
      return await cachedList(
        listCacheKey('ai-interview|stats'),
        async () => (await api.get<AIInterviewStatsResponse>('/ai-interview/stats')).data,
        listReadOptions(opts),
      );
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get single interview. `withPending` overlays the config's pending wizard
   * edits — the wizard's view of a config being edited. Without it (details
   * page, invites, lists) the live config is returned.
   */
  async get(id: string, opts?: { withPending?: boolean }): Promise<AIInterviewResponse> {
    try {
      const response = await api.get<AIInterviewResponse>(
        `/ai-interview/${id}`,
        opts?.withPending ? { params: { with_pending: true } } : undefined,
      );
      if (opts?.withPending && response.data.being_edited_by) {
        announceBeingEdited({
          id,
          editorName: response.data.being_edited_by,
          since: response.data.being_edited_since ?? null,
        });
      }
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Create interview
   */
  async create(data: AIInterviewCreate, opts?: AIInterviewWriteOptions): Promise<AIInterviewResponse> {
    let created: AIInterviewResponse;
    try {
      // Trailing slash = the backend's route. Without it the backend answered with a
      // redirect, which behind the HTTPS proxy came back as http:// (mixed content).
      const response = await api.post<AIInterviewResponse>(
        '/ai-interview/',
        data,
        opts?.requireAiConfig ? { params: { require_ai_config: true } } : undefined,
      );
      dispatchUnitsConsumed();
      created = response.data;
      if (!opts?.requireAiConfig || aiConfigCheckedByServer(response.headers)) return created;
    } catch (error) {
      if (isAiNotConfigured(error)) throw new AINotConfiguredError();
      throw new Error(handleApiError(error));
    }
    // Older backend: the config exists; run the separate check it skipped.
    const { available } = await aiInterviewService.getAIConfigStatus();
    if (!available) throw new AINotConfiguredError(created);
    return created;
  },

  /**
   * Update interview
   */
  async update(id: string, data: AIInterviewUpdate, opts?: AIInterviewWriteOptions): Promise<AIInterviewResponse> {
    let updated: AIInterviewResponse;
    try {
      // While a wizard step is editing this EXISTING config, every content save
      // is staged as pending edits rather than written into the config — one
      // decision here instead of at each of the wizard's many save sites. An
      // explicit `stage_edits` from the caller wins; hint-only payloads (the
      // audit-only save_and_exit checkpoint) and status changes are never staged.
      const stage = data.stage_edits ?? (isStaging(id) && hasContentFields(data));
      const body = stage ? { ...data, stage_edits: true } : data;
      const response = await api.put<AIInterviewResponse>(
        `/ai-interview/${id}`,
        body,
        opts?.requireAiConfig ? { params: { require_ai_config: true } } : undefined,
      );
      if (stage) markPendingThisVisit(id);
      updated = response.data;
      if (!opts?.requireAiConfig || aiConfigCheckedByServer(response.headers)) return updated;
    } catch (error) {
      rethrowIfBeingEdited(id, error);
      if (isAiNotConfigured(error)) throw new AINotConfiguredError();
      throw new Error(handleApiError(error));
    }
    // Older backend: saved; run the separate check it skipped.
    const { available } = await aiInterviewService.getAIConfigStatus();
    if (!available) throw new AINotConfiguredError();
    return updated;
  },

  /**
   * Write the config's pending wizard edits onto it (Save as Draft on a draft
   * config). Returns the updated config.
   */
  async applyPendingEdits(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/pending-edits/apply`);
      return response.data;
    } catch (error) {
      rethrowIfBeingEdited(id, error);
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Drop the config's pending wizard edits (Discard). The config is unchanged.
   */
  /** "Being edited by X" -> Take over: become this config's editor (their pending edits are kept). */
  async takeOverEditing(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/editing/take-over`);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  async discardPendingEdits(id: string): Promise<void> {
    try {
      await api.delete(`/ai-interview/${id}/pending-edits`);
    } catch (error) {
      rethrowIfBeingEdited(id, error);
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Delete interview
   */
  async delete(id: string): Promise<void> {
    try {
      await api.delete(`/ai-interview/${id}`);
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Send invite to candidates
   */
  async sendInvite(id: string, data: SendInviteRequest): Promise<{ message: string; count: number }> {
    try {
      const response = await api.post<{ message: string; count: number }>(
        `/ai-interview/${id}/send-invite`,
        data,
      );
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Cancel interview
   */
  async cancelInterview(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/cancel`);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get settings
   */
  async getSettings(): Promise<AIInterviewSettingsResponse> {
    try {
      const response = await api.get<AIInterviewSettingsResponse>('/ai-interview/settings');
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Whether the OpenAI key backing cluster generation is configured.
   * Fails open (returns available: true) on error so a transient network
   * issue here never blocks the recruiter — actual generation still has
   * its own error surfaced on the Clusters page.
   */
  async getAIConfigStatus(): Promise<{ available: boolean }> {
    try {
      const response = await api.get<{ available: boolean }>('/ai-interview/ai-config-status');
      return response.data;
    } catch {
      return { available: true };
    }
  },

  /**
   * Save settings
   */
  async saveSettings(data: AIInterviewSettingsUpdate): Promise<AIInterviewSettingsResponse> {
    try {
      const response = await api.put<AIInterviewSettingsResponse>('/ai-interview/settings', data);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get published JDs for interview creation
   */
  /** Read through the shared list cache: the JD picker and the Configure step
   *  it opens pass `reuseRecent` on arrival, so Configure reuses the picker's
   *  read instead of asking again (any write clears it). */
  async getPublishedJDs(opts?: ListReadOptions): Promise<{ items: PublishedJD[]; total: number }> {
    try {
      return await cachedList(
        listCacheKey('ai-interview|jds-for-interview'),
        async () => (await api.get<{ items: PublishedJD[]; total: number }>('/ai-interview/jds-for-interview')).data,
        listReadOptions(opts),
      );
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Suggest topics for a round based on JD
   */
  async suggestTopics(jdId: string, roundType: string): Promise<TopicSuggestionResponse> {
    try {
      const response = await api.post<TopicSuggestionResponse>('/ai-interview/suggest-topics', {
        jd_id: jdId,
        round_type: roundType,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * List AI interview configs (parent records, not candidate sessions)
   */
  /**
   * Find the config that already "owns" a JD — published, or past publish and
   * into the candidate flow. Archived configs don't count; a JD whose only
   * interview was archived can be configured again.
   *
   * Used both to stop a second interview being configured for a JD that
   * already has a live one, and to resolve the config an invite should be sent
   * against. This check used to live on the AI Interviews list page, which
   * meant every "Create" / "Send Invite" click had to route through that page
   * just to run it.
   *
   * Throws on API failure rather than returning null, so callers can tell
   * "this JD has no live interview" apart from "the lookup failed" — those
   * need different handling and a different message.
   */
  async findLiveConfigForJd(jdId: string): Promise<AIInterviewResponse | null> {
    try {
      const isLive = (c: AIInterviewResponse) => isLiveConfigForJd(c, jdId);
      // Paginate rather than trusting one big page — a tenant with many
      // configs would otherwise silently fall off the end and get a duplicate.
      // Page 1 alone (a match there needs nothing more), then the rest a few
      // at a time; pages are read in page order and reading stops after the
      // first page with a match, so the first match in page order still wins.
      const configs = await fetchAllPages<AIInterviewResponse>(
        (page) => this.listConfigs({ page, page_size: 100, compact: true }),
        { pageSize: 100, maxPages: 20, stopAfter: (items) => items.some(isLive) },
      );
      return configs.find(isLive) ?? null;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  async listConfigs(params?: {
    status?: string;
    search?: string;
    page?: number;
    page_size?: number;
    compact?: boolean;
  }): Promise<AIInterviewListResponse> {
    try {
      const response = await api.get<AIInterviewListResponse>('/ai-interview/configs', { params });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Every interview config, split into the default (non-archived) list and the
   * archived one — both in full, fetched in parallel, one request each.
   *
   * Seven screens each paged the live list 100 at a time and only then probed
   * the archived list for its total before fetching it: three-plus serial round
   * trips, repeated per screen. Identical concurrent calls are shared by the
   * API client, so screens that load together pay for it once.
   */
  async listAllConfigsSplit(opts?: ListReadOptions): Promise<{ live: AIInterviewResponse[]; archived: AIInterviewResponse[] }> {
    const [live, archived] = await Promise.all([
      aiInterviewService.listAllConfigRows({}, opts),
      aiInterviewService.listAllConfigRows({ status: 'archived' }, opts),
    ]);
    return { live, archived };
  },

  /**
   * Every compact config of one status filter (none = the default non-archived
   * list), all pages (`fetchAllRows`). Read through the shared list cache
   * (lib/utils/listCache): identical reads in flight share one request; with
   * `reuseRecent` a completed one is reused for a short while; `fresh` always
   * asks the server. Every mutating function below clears it.
   */
  async listAllConfigRows(params: { status?: string } = {}, opts?: ListReadOptions): Promise<AIInterviewResponse[]> {
    return cachedList(
      listCacheKey('ai-configs|all-rows', { status: params.status, compact: true }),
      async () => {
        const result = await fetchAllRows((page_size, page) =>
          aiInterviewService.listConfigs({ ...(params.status ? { status: params.status } : {}), page, page_size, compact: true }),
        );
        return result.items || [];
      },
      listReadOptions(opts),
    );
  },

  /** One page of configs for the given filters / sort (server-side paging). */
  async listConfigsPage(query: AIConfigListQuery): Promise<AIInterviewListResponse> {
    try {
      const response = await api.get<AIInterviewListResponse>('/ai-interview/configs', {
        params: { compact: true, ...cleanAIConfigParams(query) },
      });
      /* Lineages / version counts folded into the page answer the follow-up
         GET /jd/lineages and /jd/version-counts without a round trip. */
      primeLineages(response.data?.lineages);
      primeVersionCounts(response.data?.version_counts);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Every config matching the filters — only for actions that need them all
   *  (export of a whole filtered set), at click time, never on landing. */
  async listAllMatchingConfigs(query: Omit<AIConfigListQuery, 'page' | 'page_size'>): Promise<AIInterviewResponse[]> {
    const result = await fetchAllRows((page_size, page) => aiInterviewService.listConfigsPage({ ...query, page, page_size } as AIConfigListQuery));
    return result.items || [];
  },

  /** Card counts for the same filters the list takes. */
  async getConfigStatsFiltered(filters: AIConfigListFilters = {}): Promise<AIInterviewStatsResponse> {
    try {
      const response = await api.get<AIInterviewStatsResponse>('/ai-interview/configs/stats', {
        params: cleanAIConfigParams(filters),
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Ids of every config matching the filters — select-all across pages. */
  async getConfigIds(filters: AIConfigListFilters = {}): Promise<string[]> {
    try {
      const response = await api.get<{ ids: string[] }>('/ai-interview/configs/ids', {
        params: cleanAIConfigParams(filters),
      });
      return response.data?.ids || [];
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** The filter panel's option lists — fetched when the panel opens. */
  async getConfigFilterOptions(status?: string): Promise<AIConfigFilterOptions> {
    try {
      const response = await api.get<AIConfigFilterOptions>('/ai-interview/configs/filter-options', {
        params: status ? { status } : {},
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Results tab: one page of finished candidate sessions across every interview. */
  async listCandidateResults(query: AICandidateResultsQuery): Promise<{ items: AICandidateResultRow[]; total: number }> {
    try {
      const response = await api.get<{ items: AICandidateResultRow[]; total: number }>(
        '/ai-interview/candidate-results',
        { params: cleanAIConfigParams(query) },
      );
      return { items: response.data?.items || [], total: response.data?.total ?? 0 };
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Results tab counts for the same filters the page takes. */
  async getCandidateResultsStats(filters: AICandidateResultsFilters = {}): Promise<AICandidateResultsStats> {
    try {
      const response = await api.get<AICandidateResultsStats>('/ai-interview/candidate-results/stats', {
        params: cleanAIConfigParams(filters),
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Every result row matching the filters, as {id, config_id}, in list order. */
  async getCandidateResultIds(
    filters: AICandidateResultsFilters & { sort_by?: 'newest' | 'oldest' } = {},
  ): Promise<{ id: string; config_id: string; session_id?: string; attempt_index?: number | null }[]> {
    try {
      const response = await api.get<{ items: { id: string; config_id: string; session_id?: string; attempt_index?: number | null }[] }>(
        '/ai-interview/candidate-results/ids',
        { params: cleanAIConfigParams(filters) },
      );
      return response.data?.items || [];
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Result rows by session id, 200 per request (select-all / export). */
  async getCandidateResultsByIds(ids: string[]): Promise<AICandidateResultRow[]> {
    const out: AICandidateResultRow[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const res = await aiInterviewService.listCandidateResults({ page: 1, page_size: chunk.length, ids: chunk.join(',') });
      out.push(...res.items);
    }
    return out;
  },

  /** Results tab filter panel options — fetched when the panel opens. */
  async getCandidateResultsFilterOptions(): Promise<AICandidateResultsFilterOptions> {
    try {
      const response = await api.get<AICandidateResultsFilterOptions>('/ai-interview/candidate-results/filter-options');
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Invitation overview cards for many configs in one request (≤200 ids per call). */
  async getInvitationOverview(configIds: string[]): Promise<Record<string, AIInvitationOverview>> {
    const ids = Array.from(new Set(configIds.filter(Boolean)));
    const out: Record<string, AIInvitationOverview> = {};
    for (let i = 0; i < ids.length; i += 200) {
      try {
        const response = await api.get<{ overview: Record<string, AIInvitationOverview> }>(
          '/ai-interview/invitation-overview',
          { params: { ids: ids.slice(i, i + 200).join(',') } },
        );
        Object.assign(out, response.data?.overview || {});
      } catch (error) {
        throw new Error(handleApiError(error));
      }
    }
    return out;
  },

  /**
   * Get config-level stats
   */
  async getConfigStats(opts?: ListReadOptions): Promise<AIInterviewStatsResponse> {
    try {
      // `reuseRecent` (page arrival only): coming back within 30 s shows the
      // cards it just read. Any write clears the cache.
      return await cachedList(
        listCacheKey('ai-interview:config-stats'),
        async () => (await api.get<AIInterviewStatsResponse>('/ai-interview/configs/stats')).data,
        listReadOptions(opts),
      );
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Publish a config
   */
  async publishConfig(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/publish`);
      return response.data;
    } catch (error) {
      rethrowIfBeingEdited(id, error);
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Invite a candidate to a published config
   */
  async inviteCandidate(configId: string, data: AIInterviewInviteRequest): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${configId}/invite-candidate`, data);
      dispatchUnitsConsumed();
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Deprecated: coverage events are now emitted and persisted by the backend
   * evaluator + question-timer pipeline. The frontend no longer writes them,
   * which removes the dual-storage divergence between `ai_evaluation.skill_coverage_map`
   * and `coverage_events`. Kept as a no-op so any straggling caller fails closed
   * without hitting the network.
   */
  async appendCoverageEvents(_sessionId: string, _events: object[]): Promise<void> {
    return;
  },

  /**
   * Download a report for a completed AI interview.
   * @param sessionId - The interview session ID
   * @param reportType - 'coverage' or 'evaluation'
   * @param format - 'pdf', 'excel', or 'json'
   * @returns Blob for download
   */
  async downloadReport(
    sessionId: string,
    reportType: 'coverage' | 'evaluation',
    format: 'pdf' | 'excel' | 'json' = 'pdf',
    /** Earlier attempt number (1 = first) to build the report from. */
    attempt?: number,
  ): Promise<Blob> {
    const response = await api.get(
      `/ai-interview/${sessionId}/reports/${reportType}?format=${format}${attempt ? `&attempt=${attempt}` : ''}`,
      { responseType: 'blob' },
    );
    return response.data;
  },

  /**
   * The "Download Report (PDF)" button on the candidate results page
   * (EvalReportCombined.tsx) builds the PDF entirely client-side with
   * jsPDF - there's no file-generation request for the backend to audit,
   * so it calls this immediately after `doc.save()` triggers the download.
   * Best-effort: a logging failure should never surface as a download error.
   */
  async logReportDownload(sessionId: string, reportType: 'coverage' | 'evaluation' = 'evaluation', attempt?: number): Promise<void> {
    try {
      await api.post(`/ai-interview/${sessionId}/reports/log-download?report_type=${reportType}${attempt ? `&attempt=${attempt}` : ''}`);
    } catch (error) {
      console.error('Failed to log AI interview report download activity:', error);
    }
  },

  /**
   * Audit-before-download for the browser-built PDFs (evaluation report, chat
   * transcript). Throws on a 403 (no download_report) or when the audit write
   * fails, so the caller aborts before generating the file.
   */
  async logClientDownload(sessionId: string, kind: 'evaluation_pdf' | 'transcript_pdf', attempt?: number): Promise<void> {
    try {
      await api.post(`/ai-interview/${sessionId}/log-client-download`, { kind, ...(attempt ? { attempt } : {}) });
    } catch (error) {
      const { response, status } = error as { response?: unknown; status?: number };
      throw Object.assign(new Error(handleApiError(error)), { response, status });
    }
  },

  /**
   * The "Export to CSV" button on the interview detail page header
   * (AIInterviewDetailsView.tsx) builds the CSV entirely client-side from
   * data already on screen - there's no file-generation request for the
   * backend to audit, so it calls this immediately after triggering the
   * download. Best-effort: a logging failure should never surface as a
   * download error.
   */
  async logConfigExport(interviewId: string): Promise<void> {
    try {
      await api.post(`/ai-interview/${interviewId}/config/log-export`);
    } catch (error) {
      console.error('Failed to log AI interview config export activity:', error);
    }
  },

  /**
   * The "Download Recording" link on the results page (CandidateResultsView.tsx)
   * is a plain <a href> to a presigned URL for S3-backed recordings - the
   * browser follows it directly and the download itself never touches our
   * backend, so this is fired from the link's onClick instead of after a
   * fetch resolves. Best-effort: a logging failure should never block or
   * surface as a download error.
   */
  async logRecordingDownload(interviewId: string, recordingType: 'candidate' | 'screen', attempt?: number): Promise<void> {
    try {
      await api.post(`/ai-interview/${interviewId}/recording/log-download?recording_type=${recordingType}${attempt ? `&attempt=${attempt}` : ''}`);
    } catch (error) {
      console.error('Failed to log AI interview recording download activity:', error);
    }
  },

  /**
   * Trigger a browser download from a Blob.
   */
  triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  },

  /**
   * Get invitations for a config
   */
  async getConfigInvitations(configId: string, params?: {
    search?: string;
    status?: string;
    score_min?: number;
    score_max?: number;
    date_from?: string;
    date_to?: string;
    invite_date_from?: string;
    invite_date_to?: string;
    page?: number;
    page_size?: number;
    compact?: boolean;
    /** More config ids read in the same request (a job's Track Invites). */
    also?: string;
    /** 'invited' = newest invited first (default: newest created first). */
    order?: 'invited';
    /** count = also report reshared_total; rows = also add one row per earlier attempt (page 1). */
    attempts?: 'count' | 'rows';
  }): Promise<AIInterviewInvitationListResponse> {
    try {
      const response = await api.get<AIInterviewInvitationListResponse>(
        `/ai-interview/${configId}/invitations`,
        { params }
      );
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Invitation total and completed count for MANY interview configs, in ONE
   * request — config id → { total, completed }. The batched form of
   * `getConfigInvitations(id, { page_size: 1 })`, whose `total` and `completed`
   * the Interview list reads per config.
   */
  /**
   * ONE page of the Invitation Status tab (every invitation of every
   * interview), filtered / sorted / paged on the server. Rows carry the labels
   * the tab shows (_config_id, _config_title, _jd_id, _jd_short_id,
   * _jd_version, _interview_version) and the job's `jd_status`.
   * `include_stats` also returns the seven cards (over the whole set, not the
   * filter) and the filter options. `ids` narrows to those sessions (export
   * of rows ticked on other pages).
   */
  async listAllInvitationsPage(params: AllInvitationsQuery): Promise<AllInvitationsPage> {
    try {
      const clean: Record<string, string | number | boolean> = {};
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== 'all') clean[k] = v as string | number | boolean;
      });
      const response = await api.get<AllInvitationsPage>('/ai-interview/all-invitations', { params: clean });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  async getInvitationCounts(configIds: string[]): Promise<Record<string, { total: number; completed: number }>> {
    const ids = Array.from(new Set(configIds.filter(Boolean)));
    if (ids.length === 0) return {};
    try {
      const response = await api.get<{ counts: Record<string, { total: number; completed: number }> }>(
        '/ai-interview/invitation-counts',
        { params: { ids: ids.join(',') } },
      );
      return response.data?.counts || {};
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Full action history for one invitation — every send, resend, revoke,
   * edit and candidate-lifecycle milestone as its own row, oldest first.
   * Reads the same audit trail the Activity Log is built from, scoped to
   * this session, rather than the invitation row's single latest-value
   * columns (which get overwritten, e.g. a resend clears revoked_at).
   */
  async getSessionTimeline(sessionId: string, attempt?: number): Promise<Array<{
    action: string;
    action_label: string;
    details: Record<string, any>;
    created_at: string | null;
  }>> {
    try {
      const response = await api.get(`/ai-interview/session/${sessionId}/timeline`, { params: attempt !== undefined ? { attempt } : undefined });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Archive a config
   */
  async archive(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/archive`);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Unarchive a config (restore to draft)
   */
  async unarchive(id: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/${id}/unarchive`);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Clone/duplicate a config
   */
  async clone(id: string, newTitle?: string): Promise<AIInterviewCloneResponse> {
    try {
      const response = await api.post<AIInterviewCloneResponse>(`/ai-interview/${id}/clone`, newTitle ? { title: newTitle } : {});
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get version history for a config
   */
  async getVersionHistory(id: string): Promise<{ items: AIInterviewVersionHistoryItem[]; total: number }> {
    try {
      const response = await api.get<{ items: AIInterviewVersionHistoryItem[]; total: number }>(
        `/ai-interview/${id}/version-history`
      );
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get combined audit trail
   */
  async getAuditTrail(params?: {
    category?: string;
    config_id?: string;
    search?: string;
    page?: number;
    page_size?: number;
    /** YYYY-MM-DD, inclusive, app timezone. */
    date_from?: string;
    date_to?: string;
    /** Exact activity type, e.g. 'candidate_completed'. */
    activity_type?: string;
    score_min?: number;
    score_max?: number;
  }): Promise<AIInterviewAuditTrailResponse> {
    try {
      const response = await api.get<AIInterviewAuditTrailResponse>('/ai-interview/audit-trail/combined', { params });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Puts an Activity Logs export on the audit trail. The file is built in
   *  the browser, so nothing server-side would otherwise know it happened. */
  async logActivityLogsExport(payload: {
    format: 'csv' | 'excel';
    record_count: number;
    selected: boolean;
    category?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
  }): Promise<void> {
    try {
      await api.post('/ai-interview/audit-trail/export-log', payload);
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /** Puts an All / Active / Draft / Archived list export (Actions → Export)
   *  on the audit trail. Best-effort by default (the file is already
   *  downloaded, a failure only warns). With `strict` the call is the export's
   *  authorisation: it throws on a 403 or network error so the caller can
   *  abort BEFORE generating the file. */
  async logListExport(info: {
    format: 'csv' | 'xls' | 'excel';
    recordCount: number;
    tab: string;
    ids: string[];
    /** Which page's export — 'ai_interview_list' (default), 'ai_interview_candidate_results', 'ai_interview_results', … */
    exportType?: string;
  }, options: { strict?: boolean } = {}): Promise<void> {
    try {
      await api.post('/ai-interview/export/log', {
        format: info.format,
        record_count: info.recordCount,
        export_type: info.exportType || 'ai_interview_list',
        tab: info.tab,
        ids: info.ids,
      });
    } catch (error) {
      if (options.strict) throw new Error(handleApiError(error));
      console.warn('[aiInterviewService] list export audit log failed:', error);
    }
  },

  /**
   * Expand a small main-skill list into JD-grounded sub-skills (timed mode only).
   * Called silently from Configure page when parents < Q for a bucket.
   */
  async expandSkills(args: {
    mainSkills: string[];
    targetSkillCount: number;
    bucket: 'MTH' | 'NTH';
    jdTitle?: string;
    jdDescription?: string;
    // Skills the recruiter typed in the OTHER bucket. Backend uses this
    // to keep MTH expansion from absorbing NTH-configured skills (e.g.
    // pulling "Git" into MTH when it was explicitly placed in NTH).
    otherBucketSkills?: string[];
  }): Promise<{
    expanded_skills: { parent: string; sub_skills: string[] }[];
    flat_skills: string[];
  }> {
    try {
      const response = await api.post('/ai-interview/expand-skills', {
        main_skills: args.mainSkills,
        target_skill_count: args.targetSkillCount,
        bucket: args.bucket,
        jd_title: args.jdTitle,
        jd_description: args.jdDescription,
        other_bucket_skills: args.otherBucketSkills,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Generate AI-powered skill clusters
   */
  /** Ask the backend whether each candidate skill duplicates one already present.
   *
   *  Two layers server-side: the same deterministic matcher the UI runs locally
   *  (instant, free) and — only for what that clears — an industry-aware LLM call.
   *  The LLM layer is what generalises: true synonyms share no root and cannot be
   *  derived structurally ("Data Analytics"/"Data Analysis", "Goods
   *  Inward"/"Receiving", "ECG"/"EKG"), and every industry has its own set, so no
   *  vocabulary list in the code could ever keep up.
   *
   *  THREE ANSWERS, not two (2026-09-05). `action` is the one to read:
   *    REJECT        — the same skill under another name; do not add it.
   *    ASK_RECRUITER — connected to an existing skill, but not necessarily the
   *                    same one. `recruiterMessage` is the question to put to
   *                    them; only they can settle it.
   *    ADD           — a different skill. These are not returned at all.
   *  `duplicate` is true for REJECT only, so a caller that reads just that key
   *  keeps its old behaviour and adds anything it cannot ask about.
   *
   *  Pass `interactive` when somebody is waiting on the answer and can respond to
   *  a question. Leave it off for an AUDIT of an already-saved list, which has
   *  nobody to ask and can only act on a definite duplicate.
   *
   *  Nothing here is ever deleted.
   *
   *  RESOLVES TO NULL ON ANY FAILURE, and to [] when the check ran and found
   *  nothing worth saying. The two are not the same event and a caller that
   *  conflates them gets the worst of both: it either treats an outage as "this
   *  skill is fine" and drops its own local warning, or treats a clean answer as
   *  an outage and warns about a skill the backend just cleared. Either way the
   *  add still goes through — the check is never a reason someone cannot add a
   *  skill — but the caller can say something honest about which happened.
   */
  async checkSkillDuplicates(args: {
    candidates: string[];
    existing: string[];
    otherBucket?: string[];
    otherBucketLabel?: string;
    jdId?: string;
    industryType?: string;
    /** Ask the three-way question — someone is there to answer it. */
    interactive?: boolean;
    /** Give up and allow the add after this long (ms). */
    timeoutMs?: number;
    /** false = word-level checks only, no LLM call. */
    semantic?: boolean;
  }): Promise<SkillDuplicateFinding[] | null> {
    if (!args.candidates?.length) return [];
    try {
      const response = await api.post(
        '/ai-interview/check-skill-duplicates',
        {
          candidates: args.candidates,
          existing: args.existing || [],
          other_bucket: args.otherBucket || [],
          other_bucket_label: args.otherBucketLabel,
          jd_id: args.jdId,
          industry_type: args.industryType,
          interactive: args.interactive ?? false,
          use_llm: args.semantic ?? true,
        },
        // The interactive question costs a second model call (the finding, then
        // the substitution test that gates every rejection), so it gets longer
        // before the client gives up and lets the add through.
        // Read-only (the endpoint only reports), so it must not clear the
        // shared GETs / list cache the step just read (`invalidatesCache`).
        { timeout: args.timeoutMs ?? (args.interactive ? 12000 : 6000), invalidatesCache: false },
      );
      const findings = response.data?.findings;
      if (!Array.isArray(findings)) return null;
      // snake_case on the wire, camelCase in the client.
      return findings.map((f: Record<string, unknown>) => ({
        ...(f as unknown as SkillDuplicateFinding),
        recruiterMessage: (f.recruiter_message ?? null) as string | null,
      }));
    } catch {
      return null;   // fail open — never block the recruiter
    }
  },

  /** Deterministic duplicate backstop for clusters loaded from a SAVED config.
   *
   *  `/generate-clusters` and `/refine-clusters` both guarantee "no duplicate
   *  skills" on their own output — but a cluster the Clusters page restores
   *  from `special_instructions.mth_clusters`/`nth_clusters` on mount never
   *  passed through either endpoint just now; it's whatever was saved,
   *  possibly before this guard existed at all. This re-runs the same
   *  deterministic check (no LLM, no re-clustering) so historical data gets
   *  the same guarantee before it's shown.
   *
   *  Fails open — returns the INPUT unchanged on any error, so a load-time
   *  cleanup call can never block the page from rendering.
   */
  async dedupeClusters(args: {
    mthClusters: any[];
    nthClusters: any[];
  }): Promise<{ mthClusters: any[]; nthClusters: any[] }> {
    if (!args.mthClusters?.length && !args.nthClusters?.length) {
      return { mthClusters: args.mthClusters || [], nthClusters: args.nthClusters || [] };
    }
    try {
      const response = await api.post(
        '/ai-interview/dedupe-clusters',
        { mth_clusters: args.mthClusters || [], nth_clusters: args.nthClusters || [] },
        { timeout: 6000 },
      );
      return {
        mthClusters: response.data?.mth_clusters ?? args.mthClusters ?? [],
        nthClusters: response.data?.nth_clusters ?? args.nthClusters ?? [],
      };
    } catch {
      return { mthClusters: args.mthClusters || [], nthClusters: args.nthClusters || [] };
    }
  },

  async generateClusters(
    mthSkills: string[],
    nthSkills: string[],
    jdTitle?: string,
    jdDescription?: string,
    mthTimeMin?: number,
    nthTimeMin?: number,
    mthMaxClusters?: number,
    nthMaxClusters?: number,
    /** Optional parent → sub_skills bindings produced by /expand-skills. Passing
     * these makes the backend keep each parent's family in a single cluster
     * (and repair any LLM mis-routing deterministically). */
    mthParentGroups?: { parent: string; sub_skills: string[] }[],
    nthParentGroups?: { parent: string; sub_skills: string[] }[],
    /** Per-skill type from the recruiter UI dropdown ('Skill' | 'Command' |
     * 'Certification'). Backend uses this to keep Command and Certification
     * skills in separate clusters. */
    mthSkillTypes?: Record<string, string>,
    nthSkillTypes?: Record<string, string>,
    /** JD context so the backend can judge skills inside the right DOMAIN. This is
     *  a multi-industry platform; without it the clustering + dedup prompts fall
     *  back on their built-in examples, which were all software. Send `jdId` and
     *  the backend resolves `job_descriptions.industry_type` itself; send
     *  `industryType` directly if the caller already has it. */
    jdContext?: { jdId?: string; industryType?: string },
  ): Promise<{
    mth_clusters: { id: string; name: string; priority: number; skills: string[]; reason?: string }[];
    nth_clusters: { id: string; name: string; priority: number; skills: string[]; reason?: string }[];
    /** Input skills the backend's dedup pass dropped as meaning-duplicates of
     *  `kept`. The caller removes these from the saved main-skill list so the
     *  same pair isn't re-sent (and re-judged) on every regeneration. */
    removed_duplicates?: { skill: string; kept: string; bucket: 'mth' | 'nth' }[];
    /** Set when the model call failed and the skills were grouped by rule. */
    used_fallback?: boolean;
    warning?: string;
  }> {
    try {
      const response = await api.post('/ai-interview/generate-clusters', {
        mth_skills: mthSkills,
        nth_skills: nthSkills,
        jd_title: jdTitle,
        jd_description: jdDescription,
        mth_time_min: mthTimeMin,
        nth_time_min: nthTimeMin,
        mth_max_clusters: mthMaxClusters,
        nth_max_clusters: nthMaxClusters,
        mth_parent_groups: mthParentGroups,
        nth_parent_groups: nthParentGroups,
        mth_skill_types: mthSkillTypes,
        nth_skill_types: nthSkillTypes,
        jd_id: jdContext?.jdId,
        industry_type: jdContext?.industryType,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Refine existing clusters — applies skill relevance + question-limit rules.
   * Server returns refined clusters per bucket plus the `capacity` verdict
   * (AIU99 AC 2/AC 8): what the recruiter's own configuration was judged to be,
   * whether refinement actually ran, and which skills were restored or left
   * unverified. The caller is expected to surface this — a reduction from 52
   * skills to 28 is not something to apply silently.
   */
  async refineClusters(args: {
    mthClusters: { id?: string; name: string; priority: number; skills: string[]; reason?: string }[];
    nthClusters: { id?: string; name: string; priority: number; skills: string[]; reason?: string }[];
    mthQuestions: number;
    nthQuestions: number;
    mthMaxClusters?: number;
    nthMaxClusters?: number;
    jdTitle?: string;
    jdDescription?: string;
    /** When true, forbid the LLM from renaming/merging skills — only drop
     * irrelevant + rebalance allowed. Used by the silent post-expansion
     * flow so all input skills appear verbatim in the refined clusters. */
    preserveSkillNames?: boolean;
    /** Same parent → sub_skills bindings as in generateClusters; lets the
     * backend re-route any sub-skill that ended up in the wrong cluster. */
    mthParentGroups?: { parent: string; sub_skills: string[] }[];
    nthParentGroups?: { parent: string; sub_skills: string[] }[];
    /** Per-skill type from the recruiter UI dropdown ('Skill' | 'Command' |
     * 'Certification'). REQUIRED to keep refine from re-merging Commands and
     * Certifications back into Skill clusters. */
    mthSkillTypes?: Record<string, string>;
    nthSkillTypes?: Record<string, string>;
    /** Recruiter-configured per-question duration in seconds. Passed so refine
     * uses the actual setting (default 120s) instead of a hardcoded "2 minutes"
     * string in the LLM prompt. */
    perQuestionSeconds?: number;
    /** Total assessment time per bucket (minutes). Lets the LLM judge
     * meaningful coverage against the real time budget instead of just Q
     * count. */
    mthTimeMin?: number;
    nthTimeMin?: number;
    /** JD context so refine judges skills inside the right DOMAIN — same reason as
     *  generateClusters. Send jdId and the backend resolves industry_type. */
    jdId?: string;
    industryType?: string;
    /** The recruiter's own skill lists as they stood BEFORE /expand-skills ran.
     * Lets the backend report the capacity verdict on what they actually
     * configured (AIU99 AC 2) instead of on the already-topped-up list. */
    mthInputSkills?: string[];
    nthInputSkills?: string[];
  }): Promise<{
    mth_clusters: { id: string; name: string; priority: number; skills: string[]; reason?: string }[];
    nth_clusters: { id: string; name: string; priority: number; skills: string[]; reason?: string }[];
    capacity?: ClusterCapacityReport;
    /** Set when the model call failed and the skills were regrouped by rule. */
    used_fallback?: boolean;
    warning?: string;
  }> {
    try {
      const response = await api.post('/ai-interview/refine-clusters', {
        mth_clusters: args.mthClusters,
        nth_clusters: args.nthClusters,
        mth_questions: args.mthQuestions,
        nth_questions: args.nthQuestions,
        mth_max_clusters: args.mthMaxClusters,
        nth_max_clusters: args.nthMaxClusters,
        jd_title: args.jdTitle,
        jd_description: args.jdDescription,
        preserve_skill_names: args.preserveSkillNames ?? false,
        mth_parent_groups: args.mthParentGroups,
        nth_parent_groups: args.nthParentGroups,
        mth_skill_types: args.mthSkillTypes,
        nth_skill_types: args.nthSkillTypes,
        per_question_seconds: args.perQuestionSeconds,
        mth_time_min: args.mthTimeMin,
        nth_time_min: args.nthTimeMin,
        jd_id: args.jdId,
        industry_type: args.industryType,
        mth_input_skills: args.mthInputSkills,
        nth_input_skills: args.nthInputSkills,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * AI-driven mapping of refined-cluster skills onto interview questions.
   * Each question gets a PRIMARY skill + up to 2 SECONDARIES from the same
   * cluster. Backend ensures EVERY input skill appears at least once — no
   * silent drops (unlike a pure math formula which caps at 2/Q and loses
   * skills when clusters are dense).
   */
  async distributeSkills(args: {
    mthClusters: { id?: string; name: string; priority: number; skills: string[] }[];
    nthClusters: { id?: string; name: string; priority: number; skills: string[] }[];
    mthQuestions: number;
    nthQuestions: number;
    jdTitle?: string;
    jdDescription?: string;
    // Broader JD-extracted skill pools — used as a widening pool when a
    // bucket has fewer cluster skills than allocated questions. Prevents
    // every question in an under-populated bucket from probing the same skill.
    mthJdSkillPool?: string[];
    nthJdSkillPool?: string[];
  }): Promise<{
    mth_questions: Array<{
      question_number: number;
      primary_skill: string;
      secondary_skills: string[];
      cluster_id?: string;
      cluster_name?: string;
      priority?: number;
    }>;
    nth_questions: Array<{
      question_number: number;
      primary_skill: string;
      secondary_skills: string[];
      cluster_id?: string;
      cluster_name?: string;
      priority?: number;
    }>;
  }> {
    try {
      const response = await api.post('/ai-interview/distribute-skills', {
        mth_clusters: args.mthClusters,
        nth_clusters: args.nthClusters,
        mth_questions: args.mthQuestions,
        nth_questions: args.nthQuestions,
        jd_title: args.jdTitle,
        jd_description: args.jdDescription,
        jd_must_have_skill_pool: args.mthJdSkillPool,
        jd_nice_to_have_skill_pool: args.nthJdSkillPool,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Upload introduction video for an AI interview config
   */
  async uploadIntroVideo(file: File): Promise<{ url: string; file_url: string; file_name: string; size_bytes: number }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post<{ url: string; file_url: string; file_name: string; size_bytes: number }>(
        '/ai-interview/upload-intro-video',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Get recording URL for an interview
   */
  getRecordingUrl(interviewId: string): string {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
    return `${baseUrl}/ai-interview/${interviewId}/recording`;
  },

  /**
   * Get tenant-level invitation quota stats
   * Returns how many invitations are pending (held) vs consumed vs available
   */
  async getInvitationStats(): Promise<{
    total_quota: number;
    consumed: number;
    pending: number;
    available: number;
  } | null> {
    try {
      const response = await api.get('/ai-interview/invitation-stats');
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Generate a tracked share link for any share method (copy, whatsapp, linkedin, etc.)
   * Creates an anonymous session with expiry and AIU unit lock.
   */
  async generateShareLink(configId: string, shareMethod: string, expiryDays: number = 1): Promise<{
    session_id: string;
    link: string;
    expires_at: string | null;
    share_method: string;
  }> {
    const response = await api.post(`/ai-interview/${configId}/generate-link`, {
      expiry_days: expiryDays,
      share_method: shareMethod,
    });
    return response.data;
  },

  /**
   * Create a named session for a specific candidate WITHOUT sending an email.
   * Returns the interview link so the caller can copy/share it manually.
   * Quota unit is locked immediately.
   */
  async createInviteLink(configId: string, data: {
    candidate_name: string;
    candidate_email: string;
    expiry_days?: number;
  }): Promise<{ session_id: string; link: string; expires_at: string | null }> {
    try {
      const response = await api.post(`/ai-interview/${configId}/create-invite-link`, {
        ...data,
        base_url: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      dispatchUnitsConsumed();
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Send the invitation email for an already-created session.
   * Used when Copy Link was clicked first and user also wants to send via email.
   * Does NOT create a new session or deduct additional quota.
   */
  async sendSessionEmail(sessionId: string, data: {
    custom_message?: string;
    base_url?: string;
    /** Email the session's current link instead of rotating it (keeps a copied link working). */
    keep_link?: boolean;
  }): Promise<{ message: string; session_id: string }> {
    const response = await api.post(`/ai-interview/session/${sessionId}/send-invite-email`, data);
    return response.data;
  },

  /** Earlier attempts of a re-shared session, newest first (reference only). */
  async getPreviousAttempts(sessionId: string): Promise<PreviousAttemptsResponse> {
    const response = await api.get(`/ai-interview/session/${sessionId}/previous-attempts`);
    return response.data;
  },

  /** One earlier attempt shaped like the normal result (read-only). 404 = no such attempt. */
  async getPreviousAttemptDetail(sessionId: string, index: number): Promise<AIInterviewResponse> {
    const response = await api.get<AIInterviewResponse>(`/ai-interview/session/${sessionId}/previous-attempts/${index}`);
    return response.data;
  },

  async getPreviousAttemptTranscript(sessionId: string, index: number): Promise<Array<Record<string, unknown>>> {
    const response = await api.get(`/ai-interview/session/${sessionId}/previous-attempts/${index}/transcript`);
    return response.data?.transcript || [];
  },

  /** Signed URL for an earlier attempt's recording; 404 = no file, 410 = retention expired. */
  async getPreviousAttemptRecordingUrl(
    sessionId: string, index: number, kind: 'camera' | 'screen' = 'camera',
  ): Promise<{ url: string | null; download_url?: string; size?: number }> {
    const tail = kind === 'screen' ? 'screen-recording-url' : 'recording-url';
    const response = await api.get(`/ai-interview/session/${sessionId}/previous-attempts/${index}/${tail}`);
    return response.data;
  },

  /** What the Re-share confirmation shows: last status, problem on our side, cost. */
  async getReshareSessionPreview(sessionId: string): Promise<any> {
    const response = await api.get(`/ai-interview/session/${sessionId}/reshare-preview`);
    return response.data;
  },

  /** Re-share: a new invitation and a brand-new interview for a candidate who already started or finished. */
  async reshareSession(sessionId: string, reason: string, dispute?: { description: string }, expiryDays?: number): Promise<{ message: string; session_id: string; dispute?: { status: 'filed' | 'skipped' | 'failed'; dispute_id?: string | null; message?: string } | null }> {
    const response = await api.post(`/ai-interview/session/${sessionId}/reshare`, { reason, base_url: window.location.origin, ...(dispute ? { dispute } : {}), ...(expiryDays ? { expiry_days: expiryDays } : {}) });
    return response.data;
  },

  /** Bulk re-share: the single preview for each selected session. */
  async bulkResharePreview(sessionIds: string[]): Promise<{ items: Array<{ id: string } & Record<string, unknown>> }> {
    const response = await api.post('/ai-interview/sessions/bulk-reshare-preview', { session_ids: sessionIds });
    return response.data;
  },

  /**
   * Revoke a sent invitation. The candidate's existing link stops working
   * immediately; the invitation row/token are kept so it can be edited and
   * resent afterwards.
   */
  async revokeInvitation(sessionId: string): Promise<AIInterviewResponse> {
    try {
      const response = await api.post<AIInterviewResponse>(`/ai-interview/session/${sessionId}/revoke`);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Count of INVITED/CONSENT_PENDING candidate sessions on this interview
   * config that the bulk revoke action would invalidate right now. Used by
   * the confirmation modal — mirrors assessmentService.getRevokableInvitationsCount.
   */
  async getRevokableInvitationsCount(interviewId: string): Promise<number> {
    try {
      const response = await api.get<{ count: number }>(
        `/ai-interview/${interviewId}/invitations/revokable-count`
      );
      return response.data.count;
    } catch (error) {
      console.error('Failed to fetch revokable invitations count:', error);
      return 0;
    }
  },

  /**
   * Revoke all INVITED/CONSENT_PENDING candidate sessions on this interview
   * config at once. Candidates who already reached system check or further
   * are untouched — distinct from revokeInvitation, which revokes one
   * session at a time. Mirrors assessmentService.revokePendingInvitations.
   */
  async revokePendingInvitations(
    interviewId: string
  ): Promise<{ revoked_count: number; revoked_ids: string[] }> {
    try {
      const response = await api.post<{ revoked_count: number; revoked_ids: string[] }>(
        `/ai-interview/${interviewId}/invitations/revoke-pending`
      );
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Edit a REVOKED invitation's candidate name/email. Only allowed while
   * the invitation is revoked — does not change status.
   */
  async updateInvitation(sessionId: string, data: {
    candidate_name?: string;
    candidate_email?: string;
  }): Promise<AIInterviewResponse> {
    try {
      const response = await api.patch<AIInterviewResponse>(`/ai-interview/session/${sessionId}`, data);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Log a proctoring violation event (AIU81)
   */
  async logViolationEvent(sessionId: string, data: {
    event_type: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    metadata?: Record<string, any>;
  }): Promise<void> {
    await api.post(`/ai-interviews/${sessionId}/violation-events`, data);
  },

  /**
   * Get the full skill coverage map for a session (AIU52)
   */
  async getCoverageMap(sessionId: string): Promise<any> {
    // Router is mounted at singular /api/v1/ai-interview (see backend main.py).
    const response = await api.get(`/ai-interview/${sessionId}/coverage-map`);
    return response.data;
  },

  /**
   * Trigger AI evaluation for a completed session (AIU53)
   */
  async triggerEvaluation(sessionId: string): Promise<any> {
    const response = await api.post(`/ai-interview/${sessionId}/evaluate`, {});
    return response.data;
  },

  /**
   * SAFE, ONE-TIME recruiter re-evaluation for an interview whose candidate
   * reached the END of the interview but whose result is stuck partial /
   * disconnected. Backend enforces eligibility (crossed-end), one-time, and
   * not-in-flight; on success the row becomes COMPLETED with a full evaluation.
   */
  async reEvaluatePartial(sessionId: string): Promise<any> {
    const response = await api.post(`/ai-interview/${sessionId}/re-evaluate`, {});
    return response.data;
  },

  /** Same re-evaluation for ONE earlier attempt; the result is saved on that attempt only. Returns the attempt's refreshed result. */
  async reEvaluatePreviousAttempt(sessionId: string, index: number): Promise<AIInterviewResponse> {
    const response = await api.post<AIInterviewResponse>(`/ai-interview/session/${sessionId}/previous-attempts/${index}/re-evaluate`, {});
    return response.data;
  },
};

/* Every function that writes (or can change a config, its counts, its
   jd_status or an invitation) clears the shared list cache before and after
   it runs. The API client's write hook clears it too; this keeps the rule
   visible here. Read-only helpers (suggestTopics, skill / cluster AI helpers)
   and the best-effort log* calls are left out on purpose. */
withListCacheInvalidation(aiInterviewService, [
  'create',
  'update',
  'applyPendingEdits',
  'takeOverEditing',
  'discardPendingEdits',
  'delete',
  'sendInvite',
  'cancelInterview',
  'saveSettings',
  'publishConfig',
  'inviteCandidate',
  'archive',
  'unarchive',
  'clone',
  'generateShareLink',
  'createInviteLink',
  'sendSessionEmail',
  'reshareSession',
  'revokeInvitation',
  'revokePendingInvitations',
  'updateInvitation',
  'triggerEvaluation',
  'reEvaluatePartial',
  'reEvaluatePreviousAttempt',
]);
