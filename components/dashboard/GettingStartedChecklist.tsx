'use client';

/**
 * Getting started — the first-run checklist on the owner's dashboard.
 *
 * Each step is "done" from a real /dashboard count (no extra API), so it ticks
 * itself off as the workspace is set up. Steps the plan doesn't include are
 * left out. The card hides once every step is done, or when the owner clicks
 * Hide (remembered per user in this browser).
 */

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, Rocket } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePlanFeatures } from '@/lib/hooks/usePlanFeature';
import { safeLocalStorage } from '@/lib/utils/browserCompat';
import type { DashboardStats } from '@/lib/services/dashboardService';
import type { PlanFeatureKey } from '@/lib/types/planFeatures';

interface Step {
  id: string;
  title: string;
  hint: string;
  href: string;
  done: boolean;
  planFeature?: PlanFeatureKey;
}

const hiddenKey = (userId: string) => `tf-getting-started-hidden:${userId}`;

export default function GettingStartedChecklist({ stats }: { stats: DashboardStats | null | undefined }) {
  const { user, isTenantAdmin } = useAuth();
  const { hasPlanFeature, loading: planLoading } = usePlanFeatures();
  const userId = user?.id ? String(user.id) : null;
  const [hiddenNow, setHiddenNow] = useState(false);
  const hidden = hiddenNow || (!!userId && safeLocalStorage.getItem(hiddenKey(userId)) === '1');

  if (!isTenantAdmin || !stats || !userId || hidden || planLoading) return null;

  const allSteps: Step[] = [
    { id: 'team', title: 'Invite your team', hint: 'Add recruiters and reviewers so you can hire together.', href: '/organization/user-management', done: stats.total_users > 1 },
    { id: 'job', title: 'Create your first job', hint: 'Write a job description with AI in a few minutes.', href: '/recruitment/jd-creation', done: stats.total_jds > 0 },
    { id: 'resumes', title: 'Upload resumes', hint: 'Add candidates to your Resume Database — bulk upload works.', href: '/recruitment/resume-database', done: stats.total_resumes > 0, planFeature: 'resume_upload' },
    { id: 'scoring', title: 'Score resumes against a job', hint: 'See how well each candidate fits the role.', href: '/recruitment/resume-scoring', done: stats.total_scorings > 0, planFeature: 'resume_scoring' },
    { id: 'assessment', title: 'Send an AI assessment', hint: "Test candidates' skills with AI-scored assessments.", href: '/recruitment/assessments', done: stats.total_assessments > 0, planFeature: 'assessment' },
  ];
  const steps = allSteps.filter((s) => !s.planFeature || hasPlanFeature(s.planFeature));

  const doneCount = steps.filter((s) => s.done).length;
  if (steps.length === 0 || doneCount === steps.length) return null;
  const nextId = steps.find((s) => !s.done)?.id;

  const hide = () => {
    safeLocalStorage.setItem(hiddenKey(userId), '1');
    setHiddenNow(true);
  };

  return (
    <section
      aria-labelledby="getting-started-title"
      className="rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-5 shadow-sm md:px-8 md:py-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center dark:bg-brand-blue/20">
            <Rocket className="w-5 h-5 text-brand-blue dark:text-blue-300" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 id="getting-started-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg">
              Get started with Talent72
            </h2>
            <p className="tf-meta mt-0.5">
              {doneCount} of {steps.length} done — finish these to set up your workspace.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={hide}
          className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors motion-reduce:transition-none"
        >
          Hide
        </button>
      </div>

      <div
        className="mt-4 h-1.5 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
      >
        <div
          className="animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full bg-brand-blue transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      <ol className="mt-4 divide-y divide-gray-100 dark:divide-slate-800">
        {steps.map((step, index) => {
          const isNext = step.id === nextId;
          return (
            <li key={step.id}>
              {step.done ? (
                <div className="flex items-center gap-3 py-3">
                  <CheckCircle2 className="w-6 h-6 shrink-0 text-success-strong" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-500 line-through" title={step.title}>{step.title}</span>
                  <span className="sr-only">Done</span>
                </div>
              ) : (
                <Link
                  href={step.href}
                  className="group flex items-center gap-3 py-3 rounded-lg -mx-2 px-2 hover:bg-brand-blue/[0.04] dark:hover:bg-blue-400/10 transition-colors motion-reduce:transition-none"
                >
                  <span
                    aria-hidden
                    className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold ${
                      isNext ? 'bg-brand-blue text-white' : 'ring-1 ring-gray-300 text-gray-600 dark:ring-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100" title={step.title}>{step.title}</span>
                    <span className="block tf-hint truncate" title={step.hint}>{step.hint}</span>
                  </span>
                  <span className={`shrink-0 inline-flex items-center gap-1 text-sm font-medium ${isNext ? 'text-brand-blue' : 'text-gray-500 max-sm:sr-only'}`}>
                    Start
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                  </span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
