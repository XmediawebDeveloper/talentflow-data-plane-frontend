/**
 * Fade in / fade out for the hand-rolled modals (`fixed inset-0` overlay +
 * panel), without touching each one. Called by useModalA11y (components/ui/
 * modal-a11y.tsx) and AppModal when the overlay element mounts / unmounts.
 * Radix Dialog / AlertDialog / Sheet animate themselves and don't use this.
 *
 * - In: the overlay fades in (200ms) and its panel fades up from 95% scale.
 *   Skipped when the overlay or panel already has its own CSS animation.
 * - Out: the parent unmounts the overlay at once, so a still copy of it (inert,
 *   hidden from screen readers, no ids or form names) is left in its place
 *   and fades out over 150ms, then removes itself. Skipped for overlays
 *   holding media (iframe, video, canvas …), which a copy would reload or blank.
 * - Nothing runs under reduced motion, or on an overlay marked `data-no-motion`.
 * - Hand-over: a popup that hides its own dimmed backdrop to let another modal
 *   open over it marks that backdrop `data-backdrop-handoff`. The next modal to
 *   enter then skips its backdrop fade (the page was dimmed all along, so a
 *   fade from 0 flashed it undimmed) and takes the mark, so later ones fade
 *   as usual. Its panel still scales in.
 *
 * The `scale` property (not `transform`) composes with a panel centred by
 * translate, so the panel never drifts.
 */

const EXIT_MS = 150;
const MEDIA = 'iframe, video, audio, embed, object, canvas';

const reducedMotion = () =>
  typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const hasOwnAnimation = (el: Element) => getComputedStyle(el).animationName !== 'none';

/** The panel: the overlay's first child that is in the flow (not a backdrop layer). */
function panelOf(overlay: HTMLElement): HTMLElement | null {
  for (const child of Array.from(overlay.children)) {
    const pos = getComputedStyle(child).position;
    if (pos !== 'absolute' && pos !== 'fixed') return child as HTMLElement;
  }
  return null;
}

export function playModalEnter(overlay: HTMLElement): void {
  const handoff = document.querySelector('[data-backdrop-handoff]');
  handoff?.removeAttribute('data-backdrop-handoff');
  if (reducedMotion() || overlay.hasAttribute('data-no-motion') || typeof overlay.animate !== 'function') return;
  const panel = panelOf(overlay);
  if (hasOwnAnimation(overlay) || (panel && hasOwnAnimation(panel))) return;
  if (!handoff) overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  panel?.animate(
    [{ opacity: 0, scale: '0.95' }, { opacity: 1, scale: '1' }],
    { duration: 200, easing: 'cubic-bezier(.22,1,.36,1)' },
  );
}

/**
 * Call while the overlay is still in the page (a ref cleanup). The copy is put
 * in only once the overlay has really gone (a microtask later, before the
 * next paint) — a ref detached and re-attached in the same commit (Strict
 * Mode) leaves no copy.
 */
export function playModalExit(overlay: HTMLElement): void {
  if (reducedMotion() || overlay.hasAttribute('data-no-motion') || typeof overlay.animate !== 'function') return;
  const parent = overlay.parentNode;
  if (!parent || !overlay.isConnected || overlay.getClientRects().length === 0) return;
  if (overlay.querySelector(MEDIA)) return;

  const ghost = overlay.cloneNode(true) as HTMLElement;
  const from = [overlay, ...Array.from(overlay.querySelectorAll<HTMLElement>('*'))];
  const to = [ghost, ...Array.from(ghost.querySelectorAll<HTMLElement>('*'))];
  const scrolled: [number, number, number][] = [];
  from.forEach((src, i) => {
    const dst = to[i];
    if (!dst) return;
    if (src.scrollTop || src.scrollLeft) scrolled.push([i, src.scrollTop, src.scrollLeft]);
    // No ids (duplicates) and no names (a copied radio would join, and could
    // uncheck, a group on the page); typed values and ticks shown as they were.
    dst.removeAttribute('id');
    dst.removeAttribute('name');
    // The copy is a new node, so CSS enter animations on it (`animate-in
    // fade-in zoom-in-95` …) would play again from opacity 0: the popup
    // vanished, then grew back while fading out. Stop them on the copy.
    dst.style.animation = 'none';
    if (src instanceof HTMLInputElement && dst instanceof HTMLInputElement) {
      dst.value = src.value;
      dst.checked = src.checked;
    } else if ((src instanceof HTMLTextAreaElement || src instanceof HTMLSelectElement)
      && (dst instanceof HTMLTextAreaElement || dst instanceof HTMLSelectElement)) {
      dst.value = src.value;
    }
  });
  ghost.removeAttribute('data-modal-a11y');
  ghost.removeAttribute('role');
  ghost.removeAttribute('aria-modal');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  ghost.style.pointerEvents = 'none';
  const next = overlay.nextSibling;

  queueMicrotask(() => {
    if (overlay.isConnected || !(parent as Node).isConnected) return;
    parent.insertBefore(ghost, next && next.parentNode === parent ? next : null);
    const all = [ghost, ...Array.from(ghost.querySelectorAll<HTMLElement>('*'))];
    for (const [i, top, left] of scrolled) {
      const el = all[i];
      if (el) { el.scrollTop = top; el.scrollLeft = left; }
    }
    let removed = false;
    const remove = () => { if (!removed) { removed = true; ghost.remove(); } };
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: EXIT_MS, easing: 'ease-in', fill: 'forwards' });
    panelOf(ghost)?.animate(
      [{ scale: '1' }, { scale: '0.98' }],
      { duration: EXIT_MS, easing: 'ease-in', fill: 'forwards' },
    );
    fade.onfinish = remove;
    window.setTimeout(remove, EXIT_MS + 250); // in case the animation never finishes
  });
}
