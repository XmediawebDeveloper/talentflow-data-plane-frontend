/**
 * Plain-language help for the Audit / Activity log quick-filter pills, shown on
 * hover so a first-time admin knows what each one covers.
 */
export const ISSUE_PILL_HINTS: Record<string, string> = {
  all: 'Every event recorded in this period.',
  system: 'Something failed on the platform side (server, AI, email or database). Not caused by your team or the candidate.',
  violations: 'Proctoring flags in assessments and AI interviews (tab switch, face not visible, more than one face) and sessions ended for violations.',
  tenant: 'Stopped from your organization\'s side, for example an assessment ended by your team or an action blocked by your plan limits.',
  candidate: 'Problems on the candidate\'s side: identity check, OTP or voice enrollment failed, or an error on their device.',
};
