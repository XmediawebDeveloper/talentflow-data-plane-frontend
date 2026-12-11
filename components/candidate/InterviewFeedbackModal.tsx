"use client";

/**
 * AII17 — Post-Interview Candidate Feedback.
 *
 * A concise modal shown OVER the completion screen once the interview is done.
 * Three ratings + an optional short comment. Also used for the AI Assessment
 * flow — pass `prompts` and `onSubmit` to retarget it.
 *
 * HALF-STARS SUPPORTED: 0.5 … 5.0 in 0.5 steps. Each star is two hit areas
 * (left = X.5, right = X.0), so every value is reachable by pointer, and each
 * one is a real radio so it is reachable and announced by keyboard/screen
 * readers too. The backend accepts and stores the same 0.5 steps, so a rating
 * never gets silently rounded on its way to the database.
 *
 * Dismissal is always available (×, Esc, backdrop) and costs the candidate
 * nothing — the backend endpoint writes only the feedback column, so skipping
 * cannot affect their result, evaluation, or application status (AC6).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Star,
  X,
  CheckCircle,
  Loader2,
  AlertCircle,
  ArrowRight,
  MessageCircleMore,
  FileText,
  Laptop,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { candidateAIInterviewService } from "@/lib/services/candidateAIInterviewService";
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

const COMMENT_MAX = 500;

/** The three rated dimensions, in the order the story lists them. Each row has
 *  its own icon and tone (global status tokens) so the three read as distinct
 *  questions at a glance. */
const RATING_ROWS: readonly {
  key: "overall" | "question_quality" | "ai_experience";
  label: string;
  hint: string;
  Icon: LucideIcon;
  iconClass: string;
}[] = [
  { key: "overall", label: "How was your interview experience?", hint: "Rate your overall experience.", Icon: Star, iconClass: "text-amber-400 fill-amber-400" },
  { key: "question_quality", label: "How would you rate the interview questions?", hint: "Were the questions relevant and well-structured?", Icon: FileText, iconClass: "text-info" },
  { key: "ai_experience", label: "How was your experience interacting with the AI interviewer?", hint: "Tell us how the conversation with the AI interviewer felt.", Icon: Laptop, iconClass: "text-success" },
];

type RatingKey = (typeof RATING_ROWS)[number]["key"];

/** The AI Assessment wording for the same three ratings. The stored KEYS are
 *  identical on purpose — the Super Admin dashboard reads both modules through
 *  one contract, so only the prompts differ, never the field names. */
export const ASSESSMENT_RATING_PROMPTS: Record<RatingKey, string> = {
  overall: "How was your assessment experience?",
  question_quality: "How would you rate the assessment questions?",
  ai_experience: "How was your experience using the assessment platform?",
};

/** The AI Assessment helper line under each prompt. */
export const ASSESSMENT_RATING_HINTS: Record<RatingKey, string> = {
  overall: "Rate your overall experience.",
  question_quality: "Were the questions relevant and well-structured?",
  ai_experience: "Tell us about the platform performance and usability.",
};

export type FeedbackRatings = Record<RatingKey, number>;

interface StarRatingProps {
  label: string;
  hint: string;
  Icon: LucideIcon;
  iconClass: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** One labelled HALF-STAR rating row: 0.5 … 5.0 in 0.5 steps.
 *
 *  Each of the five stars is split into two hit areas — the left half commits
 *  X.5, the right half commits X.0 — so all ten values are reachable. Every hit
 *  area is a real `role="radio"` button inside one radiogroup, which keeps the
 *  control keyboard reachable and correctly announced ("2.5 stars"); a pair of
 *  clickable divs would be neither.
 *
 *  Hover preview is visual only — the committed value is what `value` says. */
function StarRating({ label, hint, Icon, iconClass, value, onChange, disabled }: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const shown = hovered || value;

  return (
    <div className="flex items-start gap-3 sm:gap-4 py-4 first:pt-0">
      <Icon className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 mt-0.5 ${iconClass}`} aria-hidden />
      <div className="min-w-0 flex-1">
      <p className="tf-row-title sm:text-base">{label}</p>
      <p className="tf-body-muted mt-0.5 mb-2.5">{hint}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex items-center gap-1.5 sm:gap-2"
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const full = shown >= star;
          const half = !full && shown >= star - 0.5;
          return (
            <span
              key={star}
              className="relative inline-block w-5 h-5 transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] hover:-translate-y-0.5 hover:scale-125 motion-reduce:transition-none motion-reduce:hover:transform-none"
            >
              <Star strokeWidth={1.6} className="absolute inset-0 w-5 h-5 fill-transparent text-gray-300 dark:text-slate-600" />
              {/* Filled star clipped to 50% for a half, 100% for a full one.
                  Clipping a real star keeps the shape identical to the outline
                  — a separate "half star" glyph never lines up exactly. The
                  clip's width eases, so a rating fills in rather than jumping. */}
              <span
                className="absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none"
                style={{ width: full ? "100%" : half ? "50%" : "0%" }}
                aria-hidden="true"
              >
                <Star strokeWidth={1.6} className="w-5 h-5 fill-amber-300 text-amber-400" />
              </span>
              {[star - 0.5, star].map((v, idx) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={value === v}
                  aria-label={`${v} star${v === 1 ? "" : "s"}`}
                  disabled={disabled}
                  onMouseEnter={() => setHovered(v)}
                  onFocus={() => setHovered(v)}
                  onBlur={() => setHovered(0)}
                  onClick={() => onChange(v)}
                  className={`absolute inset-y-0 w-1/2 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed ${
                    idx === 0 ? "left-0" : "left-1/2"
                  }`}
                />
              ))}
            </span>
          );
        })}
        {value > 0 && (
          <span className="ml-2 sm:ml-3 tf-row-title tabular-nums">
            {value.toFixed(1)} / 5
          </span>
        )}
      </div>
      </div>
    </div>
  );
}

interface InterviewFeedbackModalProps {
  token: string;
  /** Called when the dialog should disappear — after a successful submit, or
   *  on any dismissal. The caller decides whether to remember that. */
  onClose: () => void;
  /** Override the three rating prompts. Defaults to the AI Interview wording;
   *  pass ASSESSMENT_RATING_PROMPTS for the assessment flow. Only the wording
   *  changes — the submitted field names stay identical across both modules. */
  prompts?: Record<RatingKey, string>;
  /** Override the helper line under each prompt; pass ASSESSMENT_RATING_HINTS
   *  alongside ASSESSMENT_RATING_PROMPTS. */
  hints?: Record<RatingKey, string>;
  /** Override the submit call. Defaults to the AI Interview endpoint. */
  onSubmit?: (payload: {
    overall: number | null;
    question_quality: number | null;
    ai_experience: number | null;
    comment: string;
  }) => Promise<{ success: boolean; message: string }>;
}

export default function InterviewFeedbackModal({
  token,
  onClose,
  prompts,
  hints,
  onSubmit,
}: InterviewFeedbackModalProps) {
  const [ratings, setRatings] = useState<Record<RatingKey, number>>({
    overall: 0,
    question_quality: 0,
    ai_experience: 0,
  });
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Submit needs at least the OVERALL rating — that is the one question the
  // story treats as the point of the dialog. The other two stay optional.
  const canSubmit = ratings.overall > 0 && !submitting;

  const handleClose = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    onClose();
  }, [onClose]);

  // Esc dismisses, exactly like the × button. Not trapped while submitting —
  // a candidate is never held in this dialog against their will.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose, submitting]);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const submit = onSubmit
        ?? ((payload: Parameters<NonNullable<typeof onSubmit>>[0]) =>
              candidateAIInterviewService.submitFeedback(token, payload));
      const result = await submit({
        overall: ratings.overall || null,
        question_quality: ratings.question_quality || null,
        ai_experience: ratings.ai_experience || null,
        comment,
      });
      // The endpoint answers HTTP 200 even when it could not save (so a
      // candidate never sees a raw error page), so success is carried in the
      // BODY — a 200 alone does not mean it was stored.
      if (!result?.success) throw new Error(result?.message || "Failed to save feedback");
      setSubmitted(true);
      // Brief confirmation, then close itself so the candidate is left on the
      // completion screen rather than having to dismiss one more thing.
      closeTimerRef.current = setTimeout(() => onClose(), 2500);
    } catch (err) {
      // Log the real reason — without this a failed save is indistinguishable
      // from "the thank-you message never appeared", which is exactly how the
      // missing-column case presented. The server logs the matching [FEEDBACK]
      // line with the underlying exception.
      console.error("[FEEDBACK] submit failed:", err);
      setError("Could not save your feedback. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <ModalA11y innerDialog closeOnEscape={false}><div
      className="fixed inset-0 z-[400] flex items-center justify-center max-sm:items-end bg-black/50 backdrop-blur-sm p-4 max-sm:p-0"
      // Backdrop click dismisses; clicks inside the card must not bubble here.
      onClick={() => { if (!submitting) handleClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        className="bg-white rounded-2xl shadow-xl w-full max-w-[95vw] sm:max-w-lg md:max-w-xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {submitted ? (
          // ── Confirmation state (AC5) ──
          <div className="p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-success-subtle flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-7 h-7 text-success" />
            </div>
            <h2 className="tf-section-title mb-1">Thank you for your feedback!</h2>
            <p className="tf-body-muted">We appreciate you taking the time.</p>
          </div>
        ) : (
          <>
            {/* Header — stays put while the body scrolls on short screens. */}
            <div className="shrink-0 flex items-start gap-3 sm:gap-4 px-5 sm:px-6 pt-5 sm:pt-6 pb-4">
              <MessageCircleMore className="w-7 h-7 sm:w-8 sm:h-8 text-brand-blue shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <h2 id="feedback-title" className="tf-section-title sm:text-xl tracking-tight">
                  Quick feedback
                </h2>
                <p className="tf-body-muted mt-0.5">
                  Optional, and it won&apos;t affect your result.
                </p>
              </div>
              <IconButton bare label="Close feedback"
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="p-1.5 -mr-1.5 -mt-1 rounded-lg text-gray-500 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-50 transition-colors"
              >
                <X className="w-5 h-5" />
              </IconButton>
            </div>

            {/* Body — the three ratings and the comment, one divided list. */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-4">
              <div className="divide-y divide-border">
                {RATING_ROWS.map((row) => (
                  <StarRating
                    key={row.key}
                    label={prompts?.[row.key] ?? row.label}
                    hint={hints?.[row.key] ?? row.hint}
                    Icon={row.Icon}
                    iconClass={row.iconClass}
                    value={ratings[row.key]}
                    disabled={submitting}
                    onChange={(value) => setRatings((prev) => ({ ...prev, [row.key]: value }))}
                  />
                ))}

                <div className="flex items-start gap-3 sm:gap-4 pt-4">
                  <MessageSquareText className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 mt-0.5 text-brand-blue" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <label htmlFor="feedback-comment" className="block tf-row-title sm:text-base mb-2">
                      Any quick feedback? <span className="font-normal text-sm text-gray-500">(optional)</span>
                    </label>
                    <Textarea
                      id="feedback-comment"
                      value={comment}
                      // Hard-capped here as well as by maxLength so a paste can't
                      // exceed the limit the backend also enforces.
                      onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX))}
                      maxLength={COMMENT_MAX}
                      disabled={submitting}
                      rows={3}
                      placeholder="Tell us anything that would make this better…"
                      className="min-h-[84px] max-h-40"
                    />
                    <p className="tf-hint mt-1 text-right tabular-nums">
                      {comment.length}/{COMMENT_MAX}
                    </p>
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive-subtle border border-destructive-line"
                >
                  <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                  <p className="text-sm text-destructive leading-snug">{error}</p>
                </div>
              )}
            </div>

            <div className="shrink-0 flex items-center justify-end gap-2 sm:gap-3 px-5 sm:px-6 py-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:flex-col-reverse max-sm:items-stretch border-t border-border">
              <Button
                type="button"
                variant="secondary"
                onClick={handleClose}
                disabled={submitting}
                className="max-sm:w-full border-transparent bg-transparent text-gray-600 hover:text-gray-900 hover:bg-[var(--surface-hover)]"
              >
                Skip
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="max-sm:w-full sm:px-6"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "Submitting…" : "Submit Feedback"}
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </Button>
            </div>
          </>
        )}
      </div>
    </div></ModalA11y>
  );
}
