'use client';

import { useEffect } from 'react';

/**
 * Starts `animate-bar-grow` bars (app/globals.css) when they scroll into view —
 * until then they wait, paused at empty. It watches each bar's parent (the
 * track), not the bar: a bar scaled to zero width has no area for the observer
 * to measure, and inside scrolling tables that left bars never starting. A
 * MutationObserver picks up bars added later (tab switches, loaded data).
 * Without IntersectionObserver the bars just play straight away. Under reduced
 * motion the bars carry `motion-reduce:animate-none`, so they are simply full.
 * Mounted once in the root layout; renders nothing.
 */
export default function ScrollGrow() {
  useEffect(() => {
    const play = (el: Element) => { (el as HTMLElement).style.animationPlayState = 'running'; };
    const mutationOpts = { childList: true, subtree: true };
    if (typeof IntersectionObserver === 'undefined') {
      const all = () => document.querySelectorAll('.animate-bar-grow').forEach(play);
      all();
      const mo = new MutationObserver(all);
      mo.observe(document.body, mutationOpts);
      return () => mo.disconnect();
    }
    const bars = new Map<Element, Set<Element>>(); // track -> its bars still waiting
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        bars.get(e.target)?.forEach(play);
        bars.delete(e.target);
        io.unobserve(e.target);
      }
    });
    const seen = new WeakSet<Element>();
    const add = (bar: Element) => {
      if (seen.has(bar)) return;
      seen.add(bar);
      const track = bar.parentElement ?? bar;
      const set = bars.get(track);
      if (set) set.add(bar);
      else { bars.set(track, new Set([bar])); io.observe(track); }
    };
    const watch = (root: ParentNode) => root.querySelectorAll('.animate-bar-grow').forEach(add);
    watch(document);
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          const el = n as Element;
          if (el.matches('.animate-bar-grow')) add(el);
          watch(el);
        });
      }
    });
    mo.observe(document.body, mutationOpts);
    return () => { mo.disconnect(); io.disconnect(); };
  }, []);
  return null;
}
