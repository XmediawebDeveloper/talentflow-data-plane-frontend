/**
 * Plain-English help for the Recruitment, Masters, Reports, Audits and
 * Dashboard modules — one place for the words, so the page banners
 * (`PAGE_HELP`, shown by components/help/PageHelp) and the Help page
 * (`RECRUITMENT_GUIDES`) never disagree.
 *
 * Facts here mirror the code (scoring formula, unit charging) — if a rule
 * changes, change it here too.
 */

export interface ModuleGuide {
  module: string;
  href: string;
  what: string;
  howTo: { task: string; steps: string[] }[];
  statuses: { item: string; meaning: string }[];
  tips: string[];
}

/** Short words reused by page hints and guides. */
export const HELP_TEXT = {
  matchVerdict:
    'AI rates the resume 0-10 on each skill of the job. A rating of 6 or more passes. Exact Match: every must-have skill passes and their average is 8 or more. Partial Match: every must-have passes but the average is below 8. No Match: at least one must-have is below 6.',
  scoringUnits:
    'Scoring uses 1 Resume Scoring unit per resume, charged only when its score is ready. Resumes already scored for the same job are skipped and not charged again.',
  talentMatchUnits:
    'Running AI Talent Match is free. Units are used only when you score the matched resumes: 1 Resume Scoring unit per resume.',
  talentMatchLabel:
    'Match score shows how well a resume fits the job: Excellent (85+), Good (70-84), Moderate (50-69), Low (below 50).',
  assessmentUnits:
    '1 Assessment unit is held when you send an invite and charged only when the candidate starts the assessment. If the link expires unused, the unit is released.',
  interviewUnits:
    '1 AI Interview unit is held when you send an invite and charged only when the candidate starts the interview. If the link expires unused, the unit is released.',
  uploadUnits:
    'Each uploaded resume uses 1 Resume Storage unit. If an upload fails, the unit is given back. Only PDF and DOCX files are accepted; TXT and RTF are not supported.',
  archived:
    'Archived resumes are read-only: you cannot score them, invite them, resend or reshare. Unarchive the resume first.',
  proctoring:
    'Flags the camera and browser noticed during the test, e.g. Tab Switch (left the test tab), Face Not Visible (no face seen for about 15 seconds: camera off, covered, or candidate away) and Multiple Faces. Review them before you decide.',
  interviewRecommendation:
    "Strong Hire, Hire, Consider or No Hire is the AI's suggestion from the interview answers. Always read the answers yourself before deciding.",
  attempts:
    'If a candidate was invited again, each try is a separate attempt. Use the attempt switcher to see each one.',
  hrQuestions:
    'HR questions (notice period, expected salary and similar) are not scored. The answers are only shown to you for review.',
} as const;

/** Banner text for each page: what it is for + 1-3 key tips. */
export const PAGE_HELP = {
  dashboard: {
    title: 'Your home page: a quick way into every module.',
    tips: [
      'Use the Quick Access cards to open Jobs, Resumes, Scoring, Assessments and AI Interviews.',
      'Not seeing a module? Your role or plan may not include it. Ask your admin.',
    ],
  },
  jobs: {
    title: 'Every hiring flow starts with a job.',
    tips: [
      'Create a job (JD), publish it, then score resumes, run AI Talent Match, or invite candidates against it.',
      'Each published job counts towards your plan\'s job limit.',
      'Configuration holds the Experience, Education and Industry lists used in the job form.',
    ],
  },
  jobsConfig: {
    title: 'The lists that fill the drop-downs in the job form.',
    tips: [
      'Add only what your team really uses. Inactive items are hidden from new jobs.',
      'An item already used by a job shows how many jobs use it, and its code cannot be changed.',
    ],
  },
  jdCreation: {
    title: 'Create a job in 4 steps: Create, Extract, Review, Publish.',
    tips: [
      'Paste or upload a job description; AI extracts the must-have and nice-to-have skills.',
      'Check the skills carefully in Review: resume scores are based on them.',
      'Editing a published job publishes a new version; old scores stay with the old version.',
    ],
  },
  jobDetails: {
    title: 'Everything about one job in one place.',
    tips: [
      'See the job description and the candidates scored, matched, assessed or interviewed for this job.',
      'Use the actions at the top to edit, archive or disable the job.',
    ],
  },
  resumeDatabase: {
    title: 'All your resumes. My Resumes are the ones you uploaded; Shared Database holds resumes shared across your company.',
    tips: [
      'Upload PDF or DOCX files. TXT and RTF are not supported. Each resume uses 1 Resume Storage unit.',
      'Archived resumes are read-only: unarchive one before scoring or inviting it.',
    ],
  },
  resumeView: {
    title: 'One candidate\'s resume, versions, scores and activity.',
    tips: [
      'Score this resume against a job, match it to jobs, or invite the candidate from the actions bar.',
      'Archived resumes are read-only: no scoring, invites, resend or reshare until unarchived.',
    ],
  },
  resumeScoring: {
    title: 'AI scores resumes against a job so you can shortlist faster.',
    tips: [
      'Exact Match: every must-have skill rated 6+ and their average is 8+. Partial Match: all must-haves 6+, average below 8. No Match: any must-have below 6.',
      '1 Resume Scoring unit per resume, charged only when its score is ready. Already scored resumes for the same job are not charged again.',
      'Scoring runs in the background; you can leave the page.',
    ],
  },
  talentMatch: {
    title: 'Pick a job and AI finds the best-fitting resumes in your database.',
    tips: [
      'Running a match is free. Scoring matched resumes uses 1 Resume Scoring unit per resume.',
      'Match labels: Excellent (85+), Good (70-84), Moderate (50-69), Low (below 50).',
    ],
  },
  assessments: {
    title: 'Create skill tests from a job and invite candidates by email.',
    tips: [
      '1 Assessment unit is held when you invite and charged only when the candidate starts. Unused expired links release the unit.',
      'Use Track Invites to see who is Invited, In Progress, Completed, Expired, Terminated or Revoked.',
      'HR Question Bank holds non-scored HR questions you can add to tests.',
    ],
  },
  assessmentDetail: {
    title: 'One assessment: its questions, settings and invites.',
    tips: [
      'Invite candidates from here. 1 Assessment unit is charged only when a candidate starts.',
      'Open Results to see scores once candidates finish.',
    ],
  },
  assessmentResults: {
    title: 'Results for every candidate who took this assessment.',
    tips: [
      'Open a candidate to see answer-by-answer marks and proctoring flags.',
      'Proctoring flags (Tab Switch, Face Not Visible, Multiple Faces) are for you to review.',
    ],
  },
  candidateResult: {
    title: 'One candidate\'s full result: score, answers and proctoring.',
    tips: [
      'Face Not Visible means no face was seen for about 15 seconds (camera off, covered, or away).',
      'If the candidate had more than one attempt, switch attempts at the top.',
    ],
  },
  aiInterviews: {
    title: 'Live AI interviews: candidates answer spoken questions in real time.',
    tips: [
      '1 AI Interview unit is held when you invite and charged only when the candidate starts. Unused expired links release the unit.',
      'Use Track Invites to follow each candidate\'s status, and Results to see the AI evaluation.',
    ],
  },
  aiInterviewDetail: {
    title: 'One AI interview: its questions, settings and invites.',
    tips: [
      'Invite candidates from here. 1 AI Interview unit is charged only when a candidate starts.',
      'Open Results to see the AI evaluation once candidates finish.',
    ],
  },
  aiInterviewResults: {
    title: 'AI evaluation for every candidate interviewed.',
    tips: [
      'Strong Hire, Hire, Consider and No Hire are the AI\'s suggestions; read the answers before deciding.',
      'Open a candidate to watch the recording and see question-by-question scores.',
    ],
  },
  aiInterviewCandidate: {
    title: 'One candidate\'s AI interview: evaluation, answers and recording.',
    tips: [
      'The recommendation (Strong Hire, Hire, Consider, No Hire) is the AI\'s suggestion; check the answers yourself.',
      'If the candidate was invited again, use the attempt switcher to see each attempt.',
    ],
  },
  hrQuestionBank: {
    title: 'Reusable HR questions (notice period, salary, location and more).',
    tips: [
      'HR questions are not scored. Answers are shown to you for review only.',
      'Add them to any assessment or AI interview.',
    ],
  },
  masters: {
    title: 'A list used in the job form drop-downs.',
    tips: [
      'Turn an item inactive instead of deleting it if old jobs use it.',
      'The code of an item already used by a job cannot be changed.',
    ],
  },
  reports: {
    title: 'How your hiring is doing: jobs, candidates, scores and invites over time.',
    tips: [
      'Pick a time range at the top right. Export downloads what you see.',
      'Admins see every recruiter; team leads see their own team.',
    ],
  },
  auditLogs: {
    title: 'Who did what, and when, across your organization.',
    tips: [
      'Audit Logs is the permanent record (cannot be edited or deleted). Activity Logs is a live feed of the last 24 hours.',
      'Use filters and search to find a user, action or date; click a row for full details.',
    ],
  },
  auditTrail: {
    title: 'Every change in your organization, step by step.',
    tips: [
      'Filter by user, action or date to investigate an issue.',
      'Click a row to see what changed and who changed it.',
    ],
  },
  logVerification: {
    title: 'Checks that actions done in this browser were written to the audit log.',
    tips: [
      'Match: the record is there and correct. Mismatch: found, but details differ. Not Found: not recorded yet; retry later.',
      'The list is kept in this browser only.',
    ],
  },
} satisfies Record<string, { title: string; tips: string[] }>;

/** Full guides for the Help page. */
export const RECRUITMENT_GUIDES: ModuleGuide[] = [
  {
    module: 'Dashboard',
    href: '/dashboard',
    what: 'Your home page after sign-in, with quick links to every module you can use.',
    howTo: [
      { task: 'Open a module', steps: ['Click its card under Quick Access, or use the left menu.'] },
    ],
    statuses: [{ item: 'Role badge', meaning: 'Shows your role. Owner is the account owner.' }],
    tips: ['If a module is missing, your role or plan does not include it. Ask your admin.'],
  },
  {
    module: 'Jobs',
    href: '/recruitment/job-openings',
    what: 'Create, publish and manage job descriptions (JDs). Every other recruitment step uses a job.',
    howTo: [
      {
        task: 'Create a job',
        steps: [
          'Click Create Job.',
          'Create: paste or upload the job description.',
          'Extract: AI pulls out must-have and nice-to-have skills.',
          'Review: check and edit the skills and details.',
          'Publish: the job is ready for scoring, matching and invites.',
        ],
      },
      { task: 'Change the drop-down lists', steps: ['Open Jobs > Configuration.', 'Pick Experience Levels, Education Levels or Industry Types.', 'Add, edit or turn items inactive.'] },
    ],
    statuses: [
      { item: 'Draft', meaning: 'Saved but not published yet.' },
      { item: 'Published / Active', meaning: 'Ready to use for scoring, matching and invites.' },
      { item: 'Disabled / Archived', meaning: 'Hidden from daily use; past results are kept.' },
    ],
    tips: [
      'Each published job counts towards your plan\'s job limit.',
      'Editing a published job creates a new version.',
      'Resume scores depend on the skills in the job, so review them carefully.',
    ],
  },
  {
    module: 'Resume Database',
    href: '/recruitment/resume-database',
    what: 'Upload and manage resumes. My Resumes = the ones you uploaded; Shared Database = resumes shared across your company.',
    howTo: [
      { task: 'Upload resumes', steps: ['Click Upload.', 'Choose PDF or DOCX files (TXT and RTF are not supported).', 'Wait for parsing to finish.'] },
      { task: 'Score or invite', steps: ['Tick the resumes.', 'Choose Score, Assessment or AI Interview from the actions bar.'] },
    ],
    statuses: [
      { item: 'Archived', meaning: HELP_TEXT.archived },
      { item: 'Versions', meaning: 'Uploading a new resume for the same candidate adds a version; you can compare versions.' },
    ],
    tips: [HELP_TEXT.uploadUnits],
  },
  {
    module: 'Resume Scoring',
    href: '/recruitment/resume-scoring',
    what: 'AI scores resumes against a job so you can shortlist the best fits.',
    howTo: [
      { task: 'Score resumes', steps: ['Click Score Resumes.', 'Pick a job.', 'Pick resumes from My Resumes, Shared Database or a folder.', 'Start scoring; it runs in the background.'] },
      { task: 'See why a resume got its score', steps: ['Open a scored resume.', 'Check the rating of each must-have and nice-to-have skill.'] },
    ],
    statuses: [
      { item: 'Exact Match', meaning: 'Every must-have skill rated 6 or more, and their average is 8 or more.' },
      { item: 'Partial Match', meaning: 'Every must-have skill rated 6 or more, but the average is below 8.' },
      { item: 'No Match', meaning: 'At least one must-have skill rated below 6.' },
    ],
    tips: [HELP_TEXT.scoringUnits],
  },
  {
    module: 'AI Talent Match',
    href: '/recruitment/ai-talent-match',
    what: 'Pick a job and AI searches your resume database for the best-fitting candidates.',
    howTo: [
      { task: 'Run a match', steps: ['Click Match / New Match.', 'Pick a job.', 'Review the matched resumes and score or invite the ones you like.'] },
    ],
    statuses: [
      { item: 'Excellent Match', meaning: 'Match score 85 or more.' },
      { item: 'Good Match', meaning: 'Match score 70-84.' },
      { item: 'Moderate Match', meaning: 'Match score 50-69.' },
      { item: 'Low Match', meaning: 'Match score below 50.' },
    ],
    tips: [HELP_TEXT.talentMatchUnits],
  },
  {
    module: 'AI Assessments',
    href: '/recruitment/assessments',
    what: 'Create skill tests (MCQ, coding and more) from a job and invite candidates by email.',
    howTo: [
      { task: 'Create an assessment', steps: ['Click Create Assessment.', 'Pick a job.', 'Choose question types and settings.', 'Preview and publish.'] },
      { task: 'Invite candidates', steps: ['Click Invite on the assessment.', 'Pick resumes or type emails.', 'Set the link expiry and send.'] },
      { task: 'Follow up', steps: ['Open Track Invites.', 'Resend expired links, revoke unused ones, or fix a wrong email for a failed invite.'] },
    ],
    statuses: [
      { item: 'Invited', meaning: 'Email sent; the candidate has not started.' },
      { item: 'In Progress', meaning: 'The candidate has started the test.' },
      { item: 'Completed', meaning: 'The candidate submitted; results are ready.' },
      { item: 'Expired', meaning: 'The link ran out before the candidate started. You can resend.' },
      { item: 'Terminated', meaning: 'The test was ended early (by the system or the candidate leaving).' },
      { item: 'Revoked', meaning: 'You cancelled the invite.' },
      { item: 'Invite Failed', meaning: 'The email could not be delivered. Retry, or change the email.' },
      { item: 'Proctoring flags', meaning: HELP_TEXT.proctoring },
    ],
    tips: [HELP_TEXT.assessmentUnits, HELP_TEXT.attempts],
  },
  {
    module: 'AI Interviews',
    href: '/recruitment/ai-interviews',
    what: 'Live AI interviews: candidates answer spoken questions in real time and the AI evaluates the answers.',
    howTo: [
      { task: 'Create an interview', steps: ['Click Create.', 'Pick a job.', 'Configure question clusters.', 'Preview and publish.'] },
      { task: 'Invite and review', steps: ['Invite candidates.', 'Track their status in Track Invites.', 'Open Results to see the evaluation and recording.'] },
    ],
    statuses: [
      { item: 'Strong Hire / Hire / Consider / No Hire', meaning: HELP_TEXT.interviewRecommendation },
    ],
    tips: [HELP_TEXT.interviewUnits, HELP_TEXT.attempts],
  },
  {
    module: 'HR Question Bank',
    href: '/recruitment/hr-question-bank',
    what: 'Reusable HR questions for assessments and AI interviews.',
    howTo: [{ task: 'Add a question', steps: ['Click Add Question.', 'Type the question and answer type.', 'Save; it can now be picked in tests and interviews.'] }],
    statuses: [],
    tips: [HELP_TEXT.hrQuestions],
  },
  {
    module: 'Masters (Experience, Education, Industry)',
    href: '/recruitment/job-openings/config',
    what: 'The lists that fill the drop-downs in the job form.',
    howTo: [{ task: 'Add an item', steps: ['Open the list.', 'Click Add.', 'Enter a label and code, then save.'] }],
    statuses: [
      { item: 'Active / Inactive', meaning: 'Inactive items are hidden from new jobs but stay on old ones.' },
      { item: 'Used by JDs', meaning: 'How many jobs (drafts included) use this item. Its code cannot be changed once used.' },
    ],
    tips: ['Turn items inactive instead of deleting them.'],
  },
  {
    module: 'Performance Reports',
    href: '/reports/performance-reports',
    what: 'Charts and numbers on how your hiring is going.',
    howTo: [{ task: 'Get a report', steps: ['Pick a time range.', 'Switch tabs to see different views.', 'Click Export to download.'] }],
    statuses: [],
    tips: ['Admins see every recruiter in Team Performance; team leads see their own team.'],
  },
  {
    module: 'Audit Logs',
    href: '/audits/activity',
    what: 'A record of who did what, and when, across your organization.',
    howTo: [{ task: 'Find an action', steps: ['Choose Audit Logs (all history) or Activity Logs (last 24 hours).', 'Filter by user, action or date.', 'Click a row for details.'] }],
    statuses: [
      { item: 'Audit Logs', meaning: 'The permanent record. Rows cannot be edited or deleted.' },
      { item: 'Activity Logs', meaning: 'A live feed of the last 24 hours, refreshed every 30 seconds.' },
    ],
    tips: ['Use Export when you need records for compliance.'],
  },
  {
    module: 'Log Verification',
    href: '/audits/verification',
    what: 'Checks that actions done in this browser were saved to the audit log.',
    howTo: [{ task: 'Verify', steps: ['Click Verify All.', 'Retry any Not Found rows later.'] }],
    statuses: [
      { item: 'Pending', meaning: 'Not checked yet.' },
      { item: 'Match', meaning: 'Found in the audit log and the details agree.' },
      { item: 'Mismatch', meaning: 'Found, but some details differ.' },
      { item: 'Not Found', meaning: 'Not in the audit log yet. Retry later.' },
      { item: 'Error', meaning: 'The check itself failed. Try again.' },
    ],
    tips: ['The list lives in this browser only.'],
  },
];
