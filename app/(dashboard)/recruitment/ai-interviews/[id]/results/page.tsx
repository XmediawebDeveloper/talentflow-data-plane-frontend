'use client';

import { useState, useEffect, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import AIInterviewResults, { type ResultsJobScopeEntry } from '@/components/ai-interview/AIInterviewResults';
import { aiInterviewService, jdActionLockReason, isInterviewConfigArchived } from '@/lib/services/aiInterviewService';
import { loadJobScope } from '@/lib/services/aiInterviewJobScope';
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import { useAuth } from '@/lib/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Radar, UserPlus } from 'lucide-react';

import type { BreadcrumbCrumb } from '@/components/PageBreadcrumb';
import { Skeleton } from '@/components/ui/skeleton';

// The invite status tracker the AI Interviews page's Track opens - loaded on first open.
const AIInterviewTrackInvitesModal = dynamic(() => import('@/components/AIInterviewTrackInvitesModal'), { ssr: false });

// Neutral-gray skeleton mirroring the AI Interview results page: breadcrumb,
// header (JD ID badge + job title), the toolbar card, then the candidate-sessions
// results table (~6 columns × 8 rows). The page has no stat cards.
function AIInterviewResultsSkeleton() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="mb-4 md:mb-6 flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-28" />
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-6">
            <Skeleton className="h-6 w-16 rounded-md" />
            <Skeleton className="h-6 w-64 max-w-full" />
          </div>

          {/* Toolbar card — search + filters, then the status tabs. */}
          <div className="tf-card p-3 sm:p-4 mb-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 min-w-48 flex-1 rounded-lg" />
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-24 rounded-lg" />
              ))}
            </div>
          </div>

          {/* Results table — 6 columns × 8 rows */}
          <div className="rounded-xl border border-gray-100 overflow-hidden">
            <div
              className="hidden md:grid border-b border-gray-100 px-4 py-3"
              style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-3.5 w-20" />
              ))}
            </div>
            <div className="divide-y divide-gray-100">
              {Array.from({ length: 8 }).map((_, r) => (
                <div
                  key={r}
                  className="grid items-center gap-4 px-4 py-4"
                  style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}
                >
                  {Array.from({ length: 6 }).map((_, c) => (
                    <Skeleton key={c} className="h-4" style={{ width: `${55 + ((r + c) * 7) % 40}%` }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function AIInterviewResultsContent() {
  const params = useParams();
  const router = useRouter();

  /* Landing here (the result page's own Back) means the recruiter left the
     Track Invites popup's flow: drop its reopen marker so the popup does not
     pop open on some later visit to AI Interviews. */
  useEffect(() => {
    try { sessionStorage.removeItem('reopenTrackInvites:ai-interviews'); } catch { /* ignore */ }
  }, []);
  const searchParams = useSearchParams();
  const configId = params.id as string;
  // Set when opened from a JD's Job Details page ("AI Interview → Result"), so
  // the breadcrumb and Back stay anchored to that job.
  const fromJobDetails = searchParams.get('from') === 'job-details';
  // Opened from a version row's View Results: one version, so no version
  // columns or filters. A job row's Result opens `scope=job`: every interview
  // version of the job, as that row's Track popup lists them.
  const versionScoped = searchParams.get('scope') === 'version';
  const jobScoped = searchParams.get('scope') === 'job';
  const [jobScope, setJobScope] = useState<ResultsJobScopeEntry[] | null>(null);

  const [configTitle, setConfigTitle] = useState('');
  const [jdTitle, setJdTitle] = useState('');
  const [jdId, setJdId] = useState('');
  const [jdShortId, setJdShortId] = useState('');
  const [jdVersion, setJdVersion] = useState<number | undefined>(undefined);
  // Disabled or Archived job — either greys the Invite button, with its own reason.
  const [jobLockMessage, setJobLockMessage] = useState<string | null>(null);
  const [configArchived, setConfigArchived] = useState(false);
  const [showTrack, setShowTrack] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configId) return;
    const fetchConfig = async () => {
      try {
        const response = await aiInterviewService.get(configId);
        if (response) {
          setConfigTitle(response.position || response.jd_title || 'AI Interview');
          setJdTitle(response.jd_title || '');
          // Taken from the config rather than the URL — the JD this interview
          // belongs to is the authoritative link target for the breadcrumb.
          setJdId(response.jd_id || '');
          setJdShortId(response.jd_short_id || '');
          setJdVersion(response.jd_version ?? undefined);
          setJobLockMessage(jdActionLockReason(response.jd_status));
          setConfigArchived(isInterviewConfigArchived(response.status));
          // Failing that lookup still shows this interview's own results.
          if (jobScoped) setJobScope(await loadJobScope(response).catch(() => null));
        } else {
          setError('AI Interview config not found');
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load config');
      } finally {
        setIsLoading(false);
      }
    };
    fetchConfig();
  }, [configId, jobScoped]);

  /* Invite — THE invite popup on this job (its AI Interview step lists the
     job's interview versions), as Job Details' AI Interview Result tab
     offers. The AI Interviews page's own invite permission; a disabled job
     greys it, with the reason. */
  const { open: openInvite } = useInviteDialog();
  const { user, isTenantAdmin } = useAuth();
  const canInvite = isTenantAdmin || !!user?.permissions?.canInviteAIInterviews;
  const inviteBlocked = !canInvite ? 'You do not have permission to invite candidates'
    : jobLockMessage ? jobLockMessage
    : !jdId ? 'This AI interview is not linked to a job' : null;
  const inviteAction = (
    <Button
      variant="primary"
      size="sm"
      onClick={() => {
        if (inviteBlocked) return;
        openInvite({
          kind: 'interview',
          job: { jdId, jdTitle: jdTitle || configTitle, jdCode: jdShortId || undefined, versionNumber: jdVersion },
          preselect: false,
          hideDuplicate: true,
        });
      }}
      aria-disabled={!!inviteBlocked || undefined}
      title={inviteBlocked ?? "Invite candidates to this job's AI interview"}
      className={`whitespace-nowrap !h-9 !text-sm ${inviteBlocked ? 'opacity-60 cursor-not-allowed' : ''}`}
      icon={<UserPlus className="w-4 h-4" />}
    >
      Invite
    </Button>
  );

  /* Track - the invite status tracker on what this page lists (this interview,
     or every interview version of the job with `scope=job`), the same popup
     the AI Interviews page's Track opens. */
  const trackAction = (
    <Button
      variant="primary"
      size="sm"
      onClick={() => setShowTrack(true)}
      aria-haspopup="dialog"
      title="Track invite status"
      className="whitespace-nowrap !h-[38px] !text-sm"
      icon={<Radar className="w-4 h-4" />}
    >
      Track
    </Button>
  );

  const handleBack = () => {
    router.push(
      fromJobDetails && jdId
        ? `/recruitment/job-details?id=${encodeURIComponent(jdId)}`
        : '/recruitment/ai-interviews',
    );
  };

  // Repeat the Job Details trail and link the JD crumb back to it, so opening
  // results from a job never resets the breadcrumb to the AI Interviews trail.
  const breadcrumbItems: BreadcrumbCrumb[] | undefined =
    fromJobDetails && jdId
      ? [
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Jobs', href: '/recruitment/job-openings' },
          { label: jdTitle || configTitle || 'Job Details', href: `/recruitment/job-details?id=${encodeURIComponent(jdId)}` },
          { label: 'AI Interview Results' },
        ]
      : undefined;

  if (isLoading) {
    return <AIInterviewResultsSkeleton />;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-3 bg-slate-50">
        <div className="text-red-500 text-base">{error}</div>
        <button
          onClick={() => router.push('/recruitment/ai-interviews')}
          className="tf-btn tf-btn-primary px-3 py-2 bg-brand-blue hover:bg-brand-blue-2 text-sm shadow-md shadow-brand-blue/25 ring-1 ring-white/10 whitespace-normal gap-0 font-normal"
        >
          Back to AI Interviews
        </button>
      </div>
    );
  }

  return (
    <>
    <AIInterviewResults
      configId={configId}
      configTitle={configTitle}
      jdTitle={jdTitle}
      jdShortId={jdShortId}
      hideVersionDetails={versionScoped}
      jobScope={jobScope}
      readOnly={!!jobLockMessage}
      onBack={handleBack}
      breadcrumbItems={breadcrumbItems}
      toolbarActions={inviteAction}
      trackAction={trackAction}
    />
    {showTrack && (
      <AIInterviewTrackInvitesModal
        isOpen
        onClose={() => setShowTrack(false)}
        configId={configId}
        jdTitle={jdTitle || configTitle}
        jdShortId={jdShortId || undefined}
        jobVersion={jdVersion}
        hideVersionDetails={versionScoped}
        hideJobVersionFilter={versionScoped}
        scope={jobScope ?? undefined}
        jdDisabled={!!jobLockMessage}
        configArchived={configArchived}
        onViewResult={(inv, rows) => {
          const configOf = (r: { _config_id?: string; config_id?: string }) => r._config_id || r.config_id || configId;
          try {
            sessionStorage.setItem('aiInterviewResultNavList', JSON.stringify(rows.map((r) => ({ id: r.id, configId: configOf(r) }))));
          } catch { /* ignore storage failures */ }
          setShowTrack(false);
          router.push(`/recruitment/ai-interviews/${configOf(inv)}/results/details?session_id=${inv.id}`);
        }}
        onInviteMore={inviteBlocked ? undefined : () => {
          setShowTrack(false);
          openInvite({
            kind: 'interview',
            job: { jdId, jdTitle: jdTitle || configTitle, jdCode: jdShortId || undefined, versionNumber: jdVersion },
            preselect: false,
            hideDuplicate: true,
          });
        }}
        inviteMoreDeniedReason={inviteBlocked ?? undefined}
      />
    )}
    </>
  );
}

export default function AIInterviewResultsPage() {
  return (
    <Suspense fallback={<AIInterviewResultsSkeleton />}>
      <AIInterviewResultsContent />
    </Suspense>
  );
}
