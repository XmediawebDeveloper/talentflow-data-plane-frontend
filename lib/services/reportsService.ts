import api from './api';

export type PerformanceRange = '7days' | '30days' | '90days' | '1year';

export interface PerformanceReport {
  range: PerformanceRange;
  comparison: string;
  stats: {
    active_jobs: number;
    candidates_scored: number;
    avg_scored_per_job: number;
    avg_response_hours: number | null;
    team_avg_response_hours: number | null;
    invites_sent: number;
    assessments_sent: number;
    ai_interviews_sent: number;
    completed: number;
    jobs_published_in_period: number;
  };
  trends: {
    candidates_scored: number | null;
    jobs_published: number | null;
    response_time: number | null;
    invites_sent: number | null;
    completed: number | null;
  };
  timeline: { points: { label: string; value: number }[]; total: number };
  funnel: { stage: string; count: number; percentage: number; conversion: number | null }[];
  assessment_pass_rate: number | null;
  top_jobs: {
    /** Job description id (older backends omit it). */
    id?: string;
    title: string;
    scored: number;
    assessments: number;
    interviews: number;
    completed: number;
    completion_rate: number | null;
    status: string;
  }[];
  response_bands: { timeframe: string; label: string; count: number; percentage: number }[];
  response_total: number;
  assessment_performance: { type: string; sent: number; completed: number; passed: number; rate: number }[];
  assessment_completion_rate: number | null;
  sources: { source: string; count: number; percentage: number; scored_rate: number }[];
  stages: { stage: string; days: number | null; percentage: number }[];
  stage_total_days: number;
  recent_activity: { id: string; kind: string; action: string; time_ago: string; entity_id: string | null }[];
}

export interface TeamPerformanceRow {
  user_id: string;
  name: string;
  email: string | null;
  is_active: boolean;
  /** Active teams the recruiter belongs to. */
  teams: string[];
  jobs_created: number;
  jobs_published: number;
  resumes_scored: number;
  assessments_sent: number;
  assessments_completed: number;
  ai_interviews_sent: number;
  ai_interviews_completed: number;
}

export type TeamPerformanceMetric = Exclude<keyof TeamPerformanceRow, 'user_id' | 'name' | 'email' | 'is_active' | 'teams'>;

export interface TeamPerformanceReport {
  range: PerformanceRange;
  /** all = tenant admin (every user); team = team lead (their members). */
  scope: 'all' | 'team';
  rows: TeamPerformanceRow[];
  totals: Record<TeamPerformanceMetric, number>;
}

export const reportsService = {
  async getPerformance(range: PerformanceRange): Promise<PerformanceReport> {
    return (await api.get<PerformanceReport>('/reports/performance', { params: { range } })).data;
  },

  /** Per-recruiter counts. 403 for anyone who is neither a tenant admin nor a team lead. */
  async getTeamPerformance(range: PerformanceRange): Promise<TeamPerformanceReport> {
    return (await api.get<TeamPerformanceReport>('/reports/team-performance', { params: { range } })).data;
  },
};

export default reportsService;
