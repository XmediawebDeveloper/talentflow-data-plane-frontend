'use client';

import { useEffect, useState, type ElementType, type ReactNode } from 'react';
import { loadDotlottieWc, loadLottieData, usePrefersReducedMotion } from '@/components/ui/success-animation';

// ?v= : bump when the file changes, so a browser never keeps the old copy.
const PROCTOR_ANIMATION_URL = '/animations/assessment-proctor.json?v=2';

/** The pre-start screens' illustration (assessment and AI interview): a
 *  looping Lottie — monitor with floating camera / microphone / shield badges.
 *  `fallback` is the still drawing: it shows while the player's script loads,
 *  if it cannot load, and for reduced motion. `className` sizes the box. */
export function ProctorIllustration({ fallback, className = 'mx-auto my-3 sm:my-4 w-full max-w-[180px] sm:max-w-[200px] aspect-[4/3]' }: { fallback: ReactNode; className?: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const [animationData, setAnimationData] = useState<string | null>(null);

  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    Promise.all([loadDotlottieWc(), loadLottieData(PROCTOR_ANIMATION_URL)])
      .then(([, data]) => {
        if (!cancelled) setAnimationData(data);
      })
      .catch(() => {
        /* CDN or file unavailable: the still illustration stays. */
      });
    return () => {
      cancelled = true;
    };
  }, [reducedMotion]);

  if (reducedMotion || !animationData) return <>{fallback}</>;

  const DotlottieWc = 'dotlottie-wc' as unknown as ElementType<{
    data: string;
    autoplay?: boolean;
    loop?: boolean;
    class?: string;
  }>;

  return (
    <div aria-hidden className={className}>
      <DotlottieWc data={animationData} autoplay loop class="block h-full w-full" />
    </div>
  );
}
