import { redirect } from 'next/navigation';

// Old job-picker route: Score Resumes now lives in the Resume Scoring page.
export default function ResumeScoringJDSelectionPage() {
  redirect('/recruitment/resume-scoring?mode=new');
}
