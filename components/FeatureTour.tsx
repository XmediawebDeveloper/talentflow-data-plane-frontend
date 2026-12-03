'use client';

/* Product tour — a spotlight walkthrough of the real screen. Opened only from
   the profile menu ("Take a Tour"); it never starts on its own. Each step dims
   the page and cuts a hole around a live element ([data-tour="<id>"]) with a
   short card beside it. A step whose element is not on screen (the user's
   role or plan hides that tool) is skipped, so nobody is shown something they
   cannot use. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, ChevronRight, ChevronLeft } from 'lucide-react';

interface TourStep {
  title: string;
  description: string;
  /** data-tour id of the element to highlight; none = centred welcome card. */
  target?: string;
}

const ALL_STEPS: TourStep[] = [
  { title: 'Welcome to Talent72',
    description: 'Your AI-powered recruitment platform. This 1-minute tour shows where everything lives. You can leave any time.' },
  { target: 'dashboard-tools', title: 'Your workspace',
    description: 'Every tool you can use is a tile here. Tools your role or plan does not include are greyed out.' },
  { target: 'tile-job-openings', title: 'Jobs',
    description: 'Create job descriptions, publish them, and manage applicants in one place.' },
  { target: 'tile-resume-scoring', title: 'Resume Scoring',
    description: 'Upload resumes in bulk and let AI score each one against a job, with a clear reason for every score.' },
  { target: 'tile-ai-talent-match', title: 'AI Talent Match',
    description: 'Let AI find the best-fit candidates for a job from your resume database.' },
  { target: 'tile-assessments', title: 'AI Assessments',
    description: 'Send assessments to candidates and track completion and scores in real time.' },
  { target: 'tile-ai-interviews', title: 'AI Interviews',
    description: 'Invite candidates to an AI-led video interview and review the results.' },
  { target: 'notifications', title: 'Notifications',
    description: 'Updates on your jobs, scoring runs and assessments show up here as they happen.' },
  { target: 'shortcuts', title: 'Keyboard shortcuts',
    description: 'Work faster with the keyboard. Press Cmd/Ctrl + / any time to see them all.' },
  { target: 'profile', title: 'Your account',
    description: 'Settings, billing, the User Guide and Support are in this menu. Come back to "Take a Tour" here whenever you like.' },
];

const PAD = 8;
const CARD_W = 340;
const GAP = 14;

const findTarget = (id?: string): HTMLElement | null => {
  if (!id) return null;
  const el = document.querySelector<HTMLElement>(`[data-tour="${id}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

interface FeatureTourProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FeatureTour({ isOpen, onClose }: FeatureTourProps) {
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => { onClose(); setI(0); setSteps([]); setRect(null); }, [onClose]);

  // On open, wait a beat (the dashboard may still be loading after navigation),
  // then keep only the steps whose element is really on screen.
  useEffect(() => {
    if (!isOpen) return;
    let tries = 0;
    const resolve = () => {
      const list = ALL_STEPS.filter(s => !s.target || findTarget(s.target));
      // Dashboard still loading → retry briefly before settling for what exists.
      if (!findTarget('dashboard-tools') && tries++ < 8) { timer = window.setTimeout(resolve, 250); return; }
      setSteps(list);
      setI(0);
    };
    let timer = window.setTimeout(resolve, 250);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const step = steps[i];

  // Scroll the target into view, then follow it (resize / scroll / layout shifts).
  useLayoutEffect(() => {
    if (!isOpen || !step) return;
    const el = findTarget(step.target);
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const measure = () => {
      setVw(window.innerWidth); setVh(window.innerHeight);
      const live = findTarget(step.target);
      setRect(live ? live.getBoundingClientRect() : null);
    };
    measure();
    const t = window.setTimeout(measure, 350); // after smooth/scroll settles
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen || !step) return;
    nextRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') setI(n => Math.min(n + 1, steps.length - 1));
      else if (e.key === 'ArrowLeft') setI(n => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, step, steps.length, close]);

  if (!isOpen || !step) return null;

  const last = i === steps.length - 1;
  const mobile = vw > 0 && vw < 640;

  // Card position: below the target if it fits, else above; clamped on screen.
  let cardStyle: React.CSSProperties;
  if (!rect || mobile) {
    cardStyle = mobile
      ? { left: 12, right: 12, bottom: 12 }
      : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: CARD_W + 60 };
  } else {
    const below = rect.bottom + PAD + GAP + 220 <= vh;
    const top = below ? rect.bottom + PAD + GAP : Math.max(12, rect.top - PAD - GAP - 220);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - CARD_W / 2), vw - CARD_W - 12);
    cardStyle = { top, left, width: CARD_W };
  }

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Product tour">
      {/* Click-blocker so the page underneath cannot be used mid-tour. */}
      <div className="absolute inset-0" onClick={close} aria-hidden />
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-xl ring-2 ring-white/90 transition-all duration-300 ease-out motion-reduce:transition-none"
          style={{
            top: rect.top - PAD, left: rect.left - PAD,
            width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(8, 19, 46, 0.62)',
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-[#08132e]/60 backdrop-blur-[2px]" />
      )}

      <div
        className="fixed rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 animate-in fade-in zoom-in-95 duration-200"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{step.title}</h2>
          <button onClick={close} aria-label="Close tour"
            className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{step.description}</p>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-1" aria-label={`Step ${i + 1} of ${steps.length}`}>
            {steps.map((_, n) => (
              <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-4 bg-brand-blue' : 'w-1.5 bg-slate-300 dark:bg-slate-600'}`} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {i === 0 ? (
              <button onClick={close} className="px-2 py-1.5 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Skip</button>
            ) : (
              <button onClick={() => setI(i - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
                <ChevronLeft className="h-4 w-4" />Back
              </button>
            )}
            <button ref={nextRef} onClick={() => (last ? close() : setI(i + 1))}
              className="flex items-center gap-1 rounded-lg bg-brand-blue px-3.5 py-1.5 text-sm font-medium text-white hover:opacity-90">
              {last ? 'Finish' : i === 0 ? 'Start tour' : 'Next'}
              {!last && <ChevronRight className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
