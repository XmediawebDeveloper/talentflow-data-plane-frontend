import { aiInterviewService, type AIInterviewResponse } from '@/lib/services/aiInterviewService';
import { interviewVersionOrdinal } from '@/lib/utils/aiInterviewVersion';

export type JobScopeEntry = { configId: string; jobVersion: number; interviewVersion: number };

/* Every interview of `own`'s job, any status, each with its job and interview version. */
export async function loadJobScope(own: AIInterviewResponse): Promise<JobScopeEntry[]> {
  const lineageKey = (c: AIInterviewResponse) => c.jd_short_id || c.jd_id || `__unlinked__:${c.id}`;
  const { live, archived } = await aiInterviewService.listAllConfigsSplit();
  const all = [...live, ...archived];
  const lineage = all.filter((c) => lineageKey(c) === lineageKey(own));
  if (!lineage.some((c) => c.id === own.id)) lineage.push(own);
  return lineage.map((c) => ({
    configId: c.id,
    jobVersion: c.jd_version ?? 1,
    interviewVersion: interviewVersionOrdinal(c, all),
  }));
}
