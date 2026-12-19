'use client';

import { useEffect } from 'react';
import { SLIDING_ATTR, measure as measureShell } from '@/components/TableRowCap';

/* ── Table row motion ─────────────────────────────────────────────────
   Gives every data table (`.tf-table-shell`) three small movements, found by
   class like TableRowCap, so no table has to opt in:

     - a row ADDED to a list (a new candidate arrives) flashes a soft blue;
     - a row REMOVED (deleted, filtered out) fades out where it was;
     - a list that is largely REPLACED or RE-ORDERED (sort, filter, next page)
       fades its rows in, instead of snapping;
     - an EXPANDED detail row (one wide cell, e.g. a job's candidates or a
       candidate's versions) grows open, and shrinks shut when collapsed.
       The row itself stays a plain table row; what is inside its cell grows.

   It looks at what changed, not at what mounted. Polling and paging often
   re-mount every row with the same data, which must not flicker (the reason the
   control plane's mount-time row animation was left out here), so each pass
   compares the rows' identity text with the pass before and only acts on a real
   difference. A row's identity is its first two non-empty cells (name / title),
   so a ticking "5 min ago" or a status change does not count.

   Left alone: tables over MAX_ROWS rows, and reduced motion (checked on every
   pass). Detail rows only move while the list itself is unchanged, so a page
   change never animates the old page's detail row. */

const TBODY_SELECTOR = '.tf-table-shell table > tbody';
const MAX_ROWS = 200;
const FEW = 5; // up to this many added / removed rows get the highlight / fade-out
const GHOST_MS = 260;
const FLASH_MS = 1700;
const SWAP_MS = 260;
const SWAP_RATIO = 0.6; // this share of rows replaced, or out of place, is a swap
const SLIDE_MS = 360;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const MAX_DETAILS = 8;

type Row = HTMLTableRowElement;
type State = {
  observer: MutationObserver;
  prev: string[];
  removed: { row: Row; anchor: Node | null }[];
  detailsAdded: Row[];
  detailsGone: { row: Row; anchor: Node | null }[];
  holding: boolean; // an animation owns the shell's SLIDING_ATTR right now
  capBefore: number | null; // the shell's max-height as a detail row appeared / left
  frame: number;
};

const isGhost = (n: Element) => n.classList.contains('tf-row-ghost') || n.classList.contains('tf-row-collapsing');
const isDetail = (n: Node): n is Row =>
  n instanceof HTMLTableRowElement && !isGhost(n) && n.cells.length === 1 && n.cells[0].colSpan > 1;

const isDataRow = (n: Node): n is Row => {
  if (!(n instanceof HTMLTableRowElement) || isGhost(n)) return false;
  // A detail row or the empty state is a single wide cell, not a record.
  return !(n.cells.length === 1 && n.cells[0].colSpan > 1);
};

const identity = (row: Row): string => {
  const parts: string[] = [];
  for (const cell of Array.from(row.cells)) {
    const text = (cell.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) parts.push(text);
    if (parts.length === 2) break;
  }
  return parts.join('|');
};

const snapshot = (tbody: HTMLElement) => {
  const rows = Array.from(tbody.children).filter(isDataRow);
  return { rows, ids: rows.map(identity) };
};

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function restart(el: HTMLElement, cls: string, ms: number) {
  el.classList.remove(cls);
  void el.offsetWidth; // let the same animation play again
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms);
}

function ghost(tbody: HTMLElement, row: Row, anchor: Node | null) {
  const copy = row.cloneNode(true) as Row;
  copy.classList.add('tf-row-ghost');
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  tbody.insertBefore(copy, anchor && anchor.parentNode === tbody ? anchor : null);
  window.setTimeout(() => copy.remove(), GHOST_MS);
}

/* Opens or closes a detail row by animating what is IN its cell (height, margins
   and the cell's own padding), not the row. The row stays a real table row the
   whole time, so the table's columns never re-flow (pulling the row out of the
   table layout made them jump) and the page sees an ordinary, steadily
   growing row. The content is clipped while it moves; its inline overflow is
   removed at the end. A cell with more than one child just fades. */
function reveal(row: Row, opening: boolean, done?: () => void) {
  const cell = row.cells[0];
  const kids = Array.from(cell.children) as HTMLElement[];
  const target = kids.length === 1 ? kids[0] : null;
  const finish = (fn?: () => void) => () => fn?.();
  const height = target ? target.getBoundingClientRect().height : 0;
  if (!target || height <= 0) {
    const fade = cell.animate([{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: SLIDE_MS, easing: EASE });
    fade.onfinish = fade.oncancel = finish(done);
    return;
  }
  const t = getComputedStyle(target);
  const c = getComputedStyle(cell);
  const full = { height: `${height}px`, marginTop: t.marginTop, marginBottom: t.marginBottom };
  const none = { height: '0px', marginTop: '0px', marginBottom: '0px' };
  const padded = { paddingTop: c.paddingTop, paddingBottom: c.paddingBottom };
  const flat = { paddingTop: '0px', paddingBottom: '0px' };
  const order = <T,>(from: T, to: T) => (opening ? [from, to] : [to, from]);
  target.style.overflow = 'hidden';
  const opts = { duration: SLIDE_MS, easing: EASE };
  const running = [
    target.animate(order(none, full), opts),
    cell.animate(order(flat, padded), opts),
    // The content fades a little behind the growth (and a little ahead of the shrink).
    target.animate(order({ opacity: 0 }, { opacity: 1 }), opening
      ? { duration: SLIDE_MS * 0.8, delay: SLIDE_MS * 0.2, easing: EASE, fill: 'backwards' }
      : { duration: SLIDE_MS * 0.7, easing: EASE, fill: 'forwards' }),
  ];
  let left = running.length;
  const one = () => {
    if (--left > 0) return;
    target.style.removeProperty('overflow');
    done?.();
  };
  running.forEach((a) => { a.onfinish = one; a.oncancel = one; });
}

function openDetail(row: Row, done: () => void) {
  reveal(row, true, done);
}

function closeDetail(tbody: HTMLElement, row: Row, anchor: Node | null, done: () => void) {
  const copy = row.cloneNode(true) as Row;
  copy.classList.add('tf-row-collapsing');
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  tbody.insertBefore(copy, anchor && anchor.parentNode === tbody ? anchor : null);
  reveal(copy, false, () => { copy.remove(); done(); });
}

/* While a detail row moves, the table's ten-row height cap is measured once at the
   final layout and held (see SLIDING_ATTR) instead of chasing the row every frame
   (which made the table dip and bounce). The cap is then eased from its old value
   to the new one over the same time as the row, so the table box grows or shrinks
   in step with it. Call this while the layout is the FINAL one (before a closing
   row's copy goes in). */
function hold(tbody: HTMLElement, state: State) {
  const shell = tbody.closest<HTMLElement>('.tf-table-shell');
  if (!shell) return () => {};
  const from = state.capBefore ?? parseFloat(getComputedStyle(shell).maxHeight);
  state.capBefore = null;
  measureShell(shell);
  const to = parseFloat(getComputedStyle(shell).maxHeight);
  shell.setAttribute(SLIDING_ATTR, '');
  state.holding = true;
  const ease = Number.isFinite(from) && Number.isFinite(to) && Math.abs(from - to) > 1
    ? shell.animate([{ maxHeight: `${from}px` }, { maxHeight: `${to}px` }], { duration: SLIDE_MS, easing: EASE })
    : null;
  return () => {
    ease?.cancel();
    state.holding = false;
    shell.removeAttribute(SLIDING_ATTR);
    window.dispatchEvent(new Event('resize')); // TableRowCap re-measures on it
  };
}

/* A detail row has just appeared or left: note the cap as it was and freeze it, from
   this moment (before any frame), so TableRowCap can't jump to the new height ahead
   of the animation. */
function hold0(tbody: HTMLElement, state: State) {
  const shell = tbody.closest<HTMLElement>('.tf-table-shell');
  if (!shell || reduced() || shell.hasAttribute(SLIDING_ATTR)) return;
  state.capBefore = parseFloat(getComputedStyle(shell).maxHeight);
  shell.setAttribute(SLIDING_ATTR, '');
}

function run(tbody: HTMLElement, state: State) {
  state.frame = 0;
  plan(tbody, state);
  // The cap was held at the moment a detail row left, but nothing ended up moving
  // (the list changed too, reduced motion, ...): let it measure again.
  if (!state.holding) {
    const shell = tbody.closest<HTMLElement>('.tf-table-shell');
    if (shell?.hasAttribute(SLIDING_ATTR)) {
      shell.removeAttribute(SLIDING_ATTR);
      window.dispatchEvent(new Event('resize'));
    }
  }
}

function plan(tbody: HTMLElement, state: State) {
  const removed = state.removed;
  state.removed = [];
  const opened = state.detailsAdded.filter((r) => r.isConnected);
  const closed = state.detailsGone.filter(({ row }) => !row.isConnected);
  state.detailsAdded = [];
  state.detailsGone = [];
  const { rows, ids } = snapshot(tbody);
  const prev = state.prev;
  state.prev = ids;
  const n = Math.max(ids.length, prev.length);
  if (reduced() || prev.length === 0 || ids.length === 0 || n > MAX_ROWS) return;

  // Which rows are new, which are gone: a multiset diff of identities.
  const left = new Map<string, number>();
  prev.forEach((id) => left.set(id, (left.get(id) ?? 0) + 1));
  const added: Row[] = [];
  ids.forEach((id, i) => {
    const c = left.get(id) ?? 0;
    if (c > 0) left.set(id, c - 1);
    else added.push(rows[i]);
  });
  let gone = 0;
  left.forEach((c) => { gone += c; });

  if (added.length === 0 && gone === 0) {
    // Same rows: only worth a fade if most of them changed place (a sort).
    const inPlace = ids.filter((id, i) => id === prev[i]).length;
    if (n >= 2 && inPlace / n < SWAP_RATIO) restart(tbody, 'tf-rows-swap', SWAP_MS);
    else {
      // The list itself is unchanged: a detail row opened or closed.
      const toOpen = opened.slice(0, MAX_DETAILS);
      const toClose = closed.slice(0, MAX_DETAILS);
      if (toOpen.length + toClose.length) {
        const release = hold(tbody, state);
        let pending = toOpen.length + toClose.length;
        const one = () => { if (--pending === 0) release(); };
        toOpen.forEach((row) => openDetail(row, one));
        toClose.forEach(({ row, anchor }) => closeDetail(tbody, row, anchor, one));
      }
    }
    return;
  }
  if (n >= 3 && Math.max(added.length, gone) / n >= SWAP_RATIO) {
    restart(tbody, 'tf-rows-swap', SWAP_MS);
    return;
  }
  if (gone === 0 && added.length <= FEW) {
    added.forEach((row) => restart(row, 'tf-row-new', FLASH_MS));
    return;
  }
  if (added.length === 0 && gone <= FEW) {
    removed
      .filter(({ row }) => !row.isConnected && isDataRow(row))
      .slice(0, FEW)
      .forEach(({ row, anchor }) => ghost(tbody, row, anchor));
  }
}

export default function TableMotion() {
  useEffect(() => {
    const tracked = new Map<HTMLElement, State>();
    let scan = 0;

    const attach = (tbody: HTMLElement) => {
      const state: State = {
        observer: null as unknown as MutationObserver,
        prev: snapshot(tbody).ids,
        removed: [],
        detailsAdded: [],
        detailsGone: [],
        holding: false,
        capBefore: null,
        frame: 0,
      };
      state.observer = new MutationObserver((records) => {
        let real = false;
        for (const r of records) {
          // Our own ghost rows going in and out are not a change.
          const target = r.target instanceof Element ? r.target.closest('tr') : null;
          if (target && isGhost(target)) continue;
          const touched = [...Array.from(r.addedNodes), ...Array.from(r.removedNodes)];
          if (touched.length && touched.every((x) => x instanceof HTMLElement && isGhost(x))) continue;
          real = true;
          if (r.target === tbody) {
            r.addedNodes.forEach((node) => {
              if (!isDetail(node)) return;
              state.detailsAdded.push(node);
              hold0(tbody, state);
            });
            r.removedNodes.forEach((node) => {
              if (isDetail(node)) {
                state.detailsGone.push({ row: node, anchor: r.nextSibling });
                hold0(tbody, state);
              } else if (node instanceof HTMLTableRowElement) state.removed.push({ row: node, anchor: r.nextSibling });
            });
          }
        }
        if (real && !state.frame) state.frame = requestAnimationFrame(() => run(tbody, state));
      });
      state.observer.observe(tbody, { childList: true, subtree: true, characterData: true });
      tracked.set(tbody, state);
    };

    const sync = () => {
      scan = 0;
      const found = new Set(document.querySelectorAll<HTMLElement>(TBODY_SELECTOR));
      tracked.forEach((state, tbody) => {
        if (found.has(tbody) && tbody.isConnected) return;
        state.observer.disconnect();
        if (state.frame) cancelAnimationFrame(state.frame);
        tracked.delete(tbody);
      });
      found.forEach((tbody) => { if (!tracked.has(tbody)) attach(tbody); });
    };

    // New tables mount with route changes; look for them (not for their rows).
    const finder = new MutationObserver(() => { if (!scan) scan = requestAnimationFrame(sync); });
    finder.observe(document.body, { childList: true, subtree: true });
    sync();

    return () => {
      if (scan) cancelAnimationFrame(scan);
      finder.disconnect();
      tracked.forEach((state) => {
        state.observer.disconnect();
        if (state.frame) cancelAnimationFrame(state.frame);
      });
      tracked.clear();
    };
  }, []);

  return null;
}
