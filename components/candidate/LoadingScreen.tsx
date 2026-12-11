'use client';

import { useEffect, useRef, useState } from 'react';
import { loadDotlottieWc, loadLottieData, usePrefersReducedMotion } from '@/components/ui/success-animation';

interface LoadingScreenProps {
  message: string;
  subMessage?: string;
  /** Optional stage labels shown under the text ("Setting up", …). The screen
   *  has no real progress signal, so the active stage advances on a timer and
   *  holds on the last one until the host swaps this screen out. */
  steps?: string[];
}

/** How long each stage stays active before the next one lights up. */
const STEP_ADVANCE_MS = 5000;

const LOADING_ANIMATION_URL = '/animations/loading.json';

/**
 * `loading.json` is drawn on a 16:9 canvas, and its three dots only ever move
 * within the middle quarter of it (measured across a full playback: x 39–62%,
 * y 21–56%). So the player is rendered larger than the disc and centred on that
 * region, and the disc clips the empty canvas around it.
 */
const LOTTIE_BOX = { width: 368, height: 207 };
const LOTTIE_FOCUS = 'translate(-50.25%, -40%)';

/** What shows while the player's script loads, and for reduced motion: the same
 *  three dots, still. */
function StaticDots() {
  return (
    <div className="flex items-center gap-1.5" aria-hidden>
      <span className="w-2.5 h-2.5 rounded-full bg-brand-blue" />
      <span className="w-2.5 h-2.5 rounded-full bg-brand-blue/60" />
      <span className="w-2.5 h-2.5 rounded-full bg-brand-blue/30" />
    </div>
  );
}

function LoadingAnimation() {
  const reducedMotion = usePrefersReducedMotion();
  const [animationData, setAnimationData] = useState<string | null>(null);

  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    // The player gets the JSON itself (see loadLottieData): given a `src` it
    // fetches on its own and logs an AbortError whenever this screen is
    // swapped out before that fetch finishes.
    Promise.all([loadDotlottieWc(), loadLottieData(LOADING_ANIMATION_URL)])
      .then(([, data]) => {
        if (!cancelled) setAnimationData(data);
      })
      .catch(() => {
        /* CDN or animation fetch failed — stay on the static dots. */
      });
    return () => {
      cancelled = true;
    };
  }, [reducedMotion]);

  if (reducedMotion || !animationData) return <StaticDots />;

  const DotlottieWc = 'dotlottie-wc' as unknown as React.ElementType<{
    data: string;
    autoplay?: boolean;
    loop?: boolean;
    class?: string;
    style?: React.CSSProperties;
  }>;

  return (
    <div className="absolute left-1/2 top-1/2" style={{ ...LOTTIE_BOX, transform: LOTTIE_FOCUS }} aria-hidden>
      <DotlottieWc data={animationData} autoplay loop class="block h-full w-full" />
    </div>
  );
}

const SCRAMBLE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
/* Slow and calm: the whole swap takes 1.1s, and the unsettled letters change
   about 12 times a second rather than every frame. */
const SCRAMBLE_MS = 1100;
const SCRAMBLE_STEP_MS = 80;

/** Shows `text`; when it changes, the letters flicker through random ones and
 *  settle left to right into the new text. Reduced motion swaps it at once. */
function ScrambleText({ text }: { text: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const [display, setDisplay] = useState(text);
  const current = useRef(text);

  useEffect(() => {
    if (current.current === text) return;
    const from = current.current;
    current.current = text;
    if (reducedMotion) {
      setDisplay(text);
      return;
    }
    const len = Math.max(from.length, text.length);
    const start = performance.now();
    let frame = 0;
    let lastStep = -1;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / SCRAMBLE_MS);
      const progress = 1 - Math.pow(1 - t, 2); // eases out: letters settle gently at the end
      const step = Math.floor((now - start) / SCRAMBLE_STEP_MS);
      if (t >= 1) {
        setDisplay(text);
        return;
      }
      if (step !== lastStep) {
        lastStep = step;
        // Letters settle one after another; the ones still waiting flicker.
        const settled = Math.floor(progress * len);
        let out = '';
        for (let i = 0; i < len; i++) {
          const target = text[i] ?? '';
          if (i < settled || target === ' ') out += target;
          else if (i < text.length) out += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        }
        setDisplay(out);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, reducedMotion]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{display}</span>
    </>
  );
}

function LoadingSteps({ steps }: { steps: string[] }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (active >= steps.length - 1) return;
    const t = setTimeout(() => setActive((i) => i + 1), STEP_ADVANCE_MS);
    return () => clearTimeout(t);
  }, [active, steps.length]);

  return (
    <div className="mt-8 flex flex-col items-center" role="group" aria-label="Progress">
      <ol className="flex items-center justify-center max-w-full">
        {steps.map((label, i) => {
          const done = i < active;
          const current = i === active;
          return (
            <li key={label} className="flex items-center" aria-current={current ? 'step' : undefined}>
              {i > 0 && (
                <span
                  aria-hidden
                  className={`h-px w-10 sm:w-16 transition-colors duration-500 ${
                    i <= active ? 'bg-brand-blue/40' : 'bg-gray-200'
                  }`}
                />
              )}
              <span className="relative w-6 h-6 flex items-center justify-center">
                <span
                  className={`relative rounded-full transition-all duration-500 ${
                    current
                      ? 'w-3 h-3 bg-brand-blue'
                      : done
                        ? 'w-2.5 h-2.5 bg-brand-blue'
                        : 'w-2.5 h-2.5 bg-gray-300'
                  }`}
                >
                  {current && (
                    <>
                      <span aria-hidden className="tf-invite-step-ripple" />
                      <span aria-hidden className="tf-invite-step-ripple tf-invite-step-ripple--late" />
                    </>
                  )}
                </span>

                <span className="sr-only">{label}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {/* One label, centred under the dots; when the stage changes the old
          text scrambles into the new one. */}
      <p className="mt-3 h-6 w-48 text-center text-sm font-medium text-gray-900" aria-live="off">
        <ScrambleText text={steps[active]} />
      </p>
    </div>
  );
}

export function LoadingScreen({ message, subMessage, steps }: LoadingScreenProps) {
  return (
    <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center px-4" role="status" aria-live="polite">
      <div className="text-center max-w-lg">
        {/* The animation on its own — this box only crops the Lottie's empty
            16:9 canvas down to where its dots move. */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 mx-auto mb-6 overflow-hidden flex items-center justify-center">
          <LoadingAnimation />
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight">{message}</h2>
        {subMessage && (
          <p className="mt-2 tf-body-secondary sm:text-base max-w-md mx-auto">{subMessage}</p>
        )}

        {steps && steps.length > 0 && <LoadingSteps steps={steps} />}
      </div>
    </div>
  );
}
