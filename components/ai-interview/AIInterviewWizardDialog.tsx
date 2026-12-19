'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Brain, X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { Button } from '@/components/ui/button';
import AssessmentJobBinding from '@/components/assessments/AssessmentJobBinding';
import AIInterviewConfig from './AIInterviewConfig';
import AIInterviewClusters from './AIInterviewClusters';
import AIInterviewPreview from './AIInterviewPreview';
import { EmbeddedWizardProvider, type EmbeddedWizardNav } from './embeddedWizardNav';
import { ModalA11y } from '@/components/ui/modal-a11y';

const WIZARD_PATH = '/recruitment/ai-interviews/jd-selection/ai-interview-config';
const STEP_BY_PATH: Record<string, 'config' | 'clusters' | 'preview'> = {
  [WIZARD_PATH]: 'config',
  [`${WIZARD_PATH}/clusters`]: 'clusters',
  [`${WIZARD_PATH}/preview`]: 'preview',
};
const stepOf = (href: string) => STEP_BY_PATH[href.split('?')[0]] ?? null;

/**
 * THE AI INTERVIEW WIZARD, AS A POPUP — the AI interview counterpart of the
 * Assessment Configure popup (`AssessmentConfigureModal`).
 *
 * Runs the wizard's own steps (Configure → Clusters → Preview & Publish), the
 * same components its pages render, starting at `startHref` (a wizard page's
 * address: Configure for a new interview, or where a draft left off). A step's
 * navigation to another step stays in here; anything else — Save as Draft,
 * Discard, Publish, leaving for a page — ends the flow: the popup closes and
 * `onClose` lets the host re-read its versions. The page behind never moves.
 */
export default function AIInterviewWizardDialog({
  startHref,
  jdCode,
  jdTitle,
  jobVersion,
  onClose,
}: {
  startHref: string;
  jdCode?: string;
  jdTitle?: string;
  /** The job version this interview belongs to, for the header. */
  jobVersion?: number | null;
  onClose: () => void;
}) {
  /* The steps visited, so a step's Back returns to the one before. */
  const [stack, setStack] = useState<string[]>([startHref]);
  const href = stack[stack.length - 1];
  const step = stepOf(href);

  /* Held in a ref so the navigator — and the steps' `router` — stays the same
     object while the host re-renders with a new `onClose`. */
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  /* The sticky footer's two slots a step portals its actions into. */
  const [footerStartEl, setFooterStartEl] = useState<HTMLElement | null>(null);
  const [footerEndEl, setFooterEndEl] = useState<HTMLElement | null>(null);
  /* A step's own Cancel (e.g. Configure asks to save its changes first). */
  const cancelHandlerRef = useRef<(() => void) | null>(null);
  /* The version Configure's Version switch moved to, over the one it opened on. */
  const [switchedJobVersion, setSwitchedJobVersion] = useState<number | null>(null);
  const shownJobVersion = switchedJobVersion ?? jobVersion;

  const nav = useMemo<EmbeddedWizardNav>(() => {
    const exit = () => onCloseRef.current();
    return {
      href,
      push: (to) => (stepOf(to) ? setStack((s) => [...s, to]) : exit()),
      replace: (to) => (stepOf(to) ? setStack((s) => [...s.slice(0, -1), to]) : exit()),
      back: () => (stack.length > 1 ? setStack((s) => s.slice(0, -1)) : exit()),
      exit,
      footerStartEl,
      footerEndEl,
      setCancelHandler: (handler) => { cancelHandlerRef.current = handler; },
      setJobVersion: setSwitchedJobVersion,
    };
  }, [href, stack.length, footerStartEl, footerEndEl]);

  const handleCancel = () => (cancelHandlerRef.current ?? onCloseRef.current)();
  /* The header names the step on screen and what it is for. */
  const stepHeading = step === 'clusters'
    ? { title: 'Review Question Clusters', purpose: 'Step 3 of 4 · Check the question groups the AI interview will ask' }
    : step === 'preview'
      ? { title: 'Preview & Publish', purpose: 'Step 4 of 4 · Check everything, then publish the interview' }
      : { title: 'Configure AI Interview', purpose: 'Step 2 of 4 · Set up how the interview runs' };

  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] max-w-[95vw] sm:max-w-2xl lg:max-w-6xl w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        {/* The house dialog header, as on the Assessment Configure popup. */}
        <div className="bg-slate-50 dark:bg-slate-950 border-b border-gray-100 dark:border-slate-700/60 px-4 sm:px-6 py-3 sm:py-4 flex items-start sm:items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0 flex-1 flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
              <Brain className="w-5 h-5 text-brand-blue" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="tf-section-title sm:text-xl tracking-tight min-w-0 truncate" title={stepHeading.title}>
                {stepHeading.title}
              </h2>
              <p className="tf-meta font-medium text-brand-blue">{stepHeading.purpose}</p>
              {/* The job as JD ID · role · job version — the Assessment
                  Configure popup's line. Wraps, so the version is never cut. */}
              <p className="tf-body-secondary min-w-0 break-words">
                {jdCode || jdTitle || shownJobVersion != null ? (
                  <AssessmentJobBinding jobId={jdCode} role={jdTitle} version={shownJobVersion} />
                ) : (
                  'this job'
                )}
              </p>
            </div>
          </div>
          {/* Same handler as Cancel, so a step's unsaved-changes prompt still runs. */}
          <IconButton label="Close" variant="secondary" size="sm" onClick={handleCancel} className="h-8 w-8 px-0 shrink-0">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* The step itself. Its page shell (grey page, centred card, shadow,
            full-viewport height) is flattened into this panel, which owns the
            scrolling. Keyed by address: a step remounts on each navigation, as
            it does when its page loads. */}
        <div className="flex-1 min-h-0 overflow-y-auto [&>main]:!bg-white dark:[&>main]:!bg-slate-900 [&>main>div]:!max-w-none [&>main>div>div]:!min-h-0 [&>main>div>div]:!my-0 [&>main>div>div]:!rounded-none [&>main>div>div]:!shadow-none">
          <EmbeddedWizardProvider value={nav}>
            {step === 'config' && <AIInterviewConfig key={href} />}
            {step === 'clusters' && <AIInterviewClusters key={href} />}
            {step === 'preview' && <AIInterviewPreview key={href} />}
          </EmbeddedWizardProvider>
        </div>

        {/* Footer — outside the scrolling body, so it stays in view; the
            Invite popup's footer chrome. A step's leaving actions sit at the
            start; Cancel, then its advancing actions, at the end. Cancel asks
            the step first when it has its own answer (unsaved changes). */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-3 sm:py-4 border-t border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 flex-shrink-0">
          <div ref={setFooterStartEl} className="flex items-center gap-2 empty:hidden" />
          {/* Phones: stacked full width, main action on top (bottom-sheet rule). */}
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 sm:ml-auto max-sm:flex-col-reverse max-sm:items-stretch">
            <Button variant="secondary" type="button" onClick={handleCancel} className="flex-1 sm:flex-none !h-9">
              Cancel
            </Button>
            <div ref={setFooterEndEl} className="contents" />
          </div>
        </div>
      </div>
    </div></ModalA11y>
  );
}
