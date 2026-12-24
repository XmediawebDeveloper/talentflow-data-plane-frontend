'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { showErrorToast } from '@/lib/utils/errorToast';
import AITalentMatchPage from '@/components/AITalentMatchPage';
import { jdService, JDResponse } from '@/lib/services/jdService';
import { mapJDToJob } from '@/lib/utils/jobOpeningDisplay';
import FeatureGate from '@/components/shared/FeatureGate';

interface Job {
  id: string;
  title: string;
  department?: string;
  location: string;
  status: string;
  applicants: number;
  employmentType?: string;
  experience?: string;
  jobId?: string;
  currentVersion?: number;
  /** The raw lineage version number (same JD-ID, one entry per republish) —
   *  separate from `currentVersion` above, which blends in the publish
   *  counter for display. "View Versions" (job list) needs the real number
   *  to group and count a job's sibling versions correctly. */
  versionNumber?: number;
  /** The JD row's republish counter (`current_version`) — ONLY for the
   *  "Published" vs "Republished" status label, never shown as a version. */
  publishCount?: number;
  /* Carried so the job rows can show what the Resume Scoring job rows show.
     All four already exist on the JD record; they were simply never mapped. */
  industryType?: string;
  remoteType?: string;
  postedBy?: string;
  postedDate?: string;
  /** Drives the AI / Manual badge next to Status in the version history table. */
  creationMethod?: string;
  /** ISO timestamp — "View Versions" tie-breaks same-version-number siblings
   *  by recency, the same way groupByLineage does everywhere else. */
  createdAt?: string;
  /** JD salary, for the Matched Jobs rows' details line. */
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string;
  compensationType?: string;
}


// Transform JD API response to Job format for the component
//
// `currentVersion` (this page's own field, badge-visible as "vN" on every
// job card) takes the LINEAGE version first, exactly like Resume Scoring's
// own `toPageJob` mapping in ResumeScoringPage.tsx: routed through the same
// shared `mapJDToJob`, whose `versionNumber` is the lineage's v1/v2/v3 (same
// JD-ID, one entry per republish) while `currentVersion` there is the
// separate publish COUNTER (bumped by republishing without necessarily
// forking a new lineage entry). Reading the raw publish counter directly, as
// this used to, showed a job at a different version here than the identical
// JD showed on the Resume Scoring / Job Openings pages — this mapping is
// what keeps the two in agreement.
function transformJDToJob(jd: JDResponse): Job {
  const mapped = mapJDToJob(jd);
  return {
    id: mapped.id,
    title: mapped.title,
    department: mapped.department,
    location: mapped.location || '',
    status: mapped.status,
    applicants: mapped.applicants ?? 0,
    employmentType: mapped.employmentType,
    experience: mapped.experience,
    jobId: mapped.job_id,
    currentVersion: mapped.versionNumber ?? mapped.currentVersion,
    versionNumber: mapped.versionNumber,
    publishCount: mapped.currentVersion,
    industryType: mapped.industry_type,
    remoteType: mapped.workMode,
    postedBy: mapped.postedBy,
    postedDate: mapped.postedDate,
    creationMethod: mapped.creation_method,
    createdAt: mapped.created_at,
    salaryMin: mapped.salary_min,
    salaryMax: mapped.salary_max,
    salaryCurrency: mapped.salary_currency,
    compensationType: mapped.compensation_type,
  };
}

export default function AITalentMatchRoute() {
  /* The landing is two calls, made by AITalentMatchPage itself (usePagedList):
       GET /ai-match/stats   — the cards
       GET /ai-match/jobs    — one page of matched jobs, JD records attached
     This route no longer pages through every match session, or pulls the JD
     list, before the first paint. The user's JD list is only for the Run AI
     Match picker and deep links, so it loads when the page asks for it. */
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const jobsRequestedRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const requestJobs = useCallback(function loadJobs() {
    if (jobsRequestedRef.current) return;
    jobsRequestedRef.current = true;
    jdService.list({ page_size: 100, source: 'my-jds' })
      .then(res => { if (mountedRef.current) setJobs((res.items || []).map(transformJDToJob)); })
      .catch(err => {
        console.error('[AITalentMatch] Failed to load jobs:', err);
        showErrorToast(err, "Couldn't load your jobs", {
          id: 'ai-talent-match-jobs-load',
          retry: () => {
            jobsRequestedRef.current = false;
            loadJobs();
          },
        });
      })
      .finally(() => { if (mountedRef.current) setJobsLoaded(true); });
  }, []);

  return (
    <FeatureGate feature="ai_talent_match">
      <div className="tf-page relative flex flex-col">
        <AITalentMatchPage
          jobs={jobs}
          jobsLoaded={jobsLoaded}
          onRequestJobs={requestJobs}
          // A finished run is a write: the shared api client clears the list
          // cache and the page's paged lists re-read themselves.
          onMatchComplete={() => { /* lists refresh on the write */ }}
        />
      </div>
    </FeatureGate>
  );
}
