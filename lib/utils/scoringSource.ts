/** Where a resume score was started from (RS_078). Sent as `scoring_source`
 *  on POST /scoring/bulk-async and /scoring/score; returned on every score row.
 *  Null on scores made before the field existed. */
export type ScoringSource =
  | 'resume_scoring'
  | 'my_resumes'
  | 'shared_database'
  | 'resume_details'
  | 'ai_talent_match'
  | 'new_upload';

export const SCORING_SOURCE_LABELS: Record<ScoringSource, string> = {
  resume_scoring: 'Resume Scoring',
  my_resumes: 'My Resumes',
  shared_database: 'Shared Database',
  resume_details: 'Resume Details',
  ai_talent_match: 'AI Talent Match',
  new_upload: 'New Upload',
};

/** The label for a score's source, or null when it has none (older scores). */
export function scoringSourceLabel(source: string | null | undefined): string | null {
  return (source && SCORING_SOURCE_LABELS[source as ScoringSource]) || null;
}
