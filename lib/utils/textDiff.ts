/**
 * Line-level text diffing for the version-comparison views.
 *
 * Lifted out of the resume-view page so the JD History comparison runs the same
 * algorithm rather than a second, subtly-different copy — the two views sit a
 * click apart and users read them as the same feature.
 */

export type DiffLineType = 'added' | 'removed' | 'unchanged';

export interface DiffLine {
  text: string;
  type: DiffLineType;
}

export interface UnifiedDiff {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
}

/**
 * Build a unified diff: added/removed/unchanged lines interleaved in reading
 * order. Uses an LCS table rather than a naive set difference so a line that
 * merely moved doesn't read as one deletion plus one insertion, and so the
 * surviving text stays in the order the document had it.
 *
 * Blank lines and surrounding whitespace are dropped before comparing —
 * reflowing a paragraph shouldn't register as a change.
 */
export function buildUnifiedDiff(olderText: string, newerText: string): UnifiedDiff {
  const normalize = (text: string) =>
    text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  const olderLines = normalize(olderText || '');
  const newerLines = normalize(newerText || '');

  if (!olderText && !newerText) {
    return { lines: [], addedCount: 0, removedCount: 0, unchangedCount: 0 };
  }

  const olderLen = olderLines.length;
  const newerLen = newerLines.length;

  const dp: number[][] = Array.from({ length: olderLen + 1 }, () => Array(newerLen + 1).fill(0));
  for (let i = 1; i <= olderLen; i++) {
    for (let j = 1; j <= newerLen; j++) {
      if (olderLines[i - 1] === newerLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = olderLen, j = newerLen;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && olderLines[i - 1] === newerLines[j - 1]) {
      result.unshift({ text: olderLines[i - 1], type: 'unchanged' });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.unshift({ text: newerLines[j - 1], type: 'added' });
      j--;
    } else {
      result.unshift({ text: olderLines[i - 1], type: 'removed' });
      i--;
    }
  }

  return {
    lines: result,
    addedCount: result.filter(l => l.type === 'added').length,
    removedCount: result.filter(l => l.type === 'removed').length,
    unchangedCount: result.filter(l => l.type === 'unchanged').length,
  };
}

/** One row of the side-by-side view. A null side is the blank spacer that keeps
 *  the two columns vertically aligned across an uneven edit. */
export interface DiffSidePair {
  left: DiffLine | null;
  right: DiffLine | null;
}

/**
 * Fold a unified diff into aligned left/right rows.
 *
 * Removals and additions are collected per run and zipped, so an edit that
 * replaces two lines with three shows as three rows rather than five — the
 * changed text lands beside what it replaced instead of below it.
 */
export function buildDiffSidePairs(lines: DiffLine[]): DiffSidePair[] {
  const pairs: DiffSidePair[] = [];
  let i = 0;

  while (i < lines.length) {
    if (lines[i].type === 'unchanged') {
      pairs.push({ left: lines[i], right: lines[i] });
      i++;
      continue;
    }

    const removed: DiffLine[] = [];
    const added: DiffLine[] = [];
    while (i < lines.length && lines[i].type === 'removed') {
      removed.push(lines[i]);
      i++;
    }
    while (i < lines.length && lines[i].type === 'added') {
      added.push(lines[i]);
      i++;
    }

    const maxLen = Math.max(removed.length, added.length);
    for (let j = 0; j < maxLen; j++) {
      pairs.push({
        left: j < removed.length ? removed[j] : null,
        right: j < added.length ? added[j] : null,
      });
    }
  }

  return pairs;
}

/* ── Word-level comparison ────────────────────────────────────────────────
 *
 * The line diff above treats a line break as content. That is right for text
 * people type (JDs), but wrong for text extracted from a file: the same résumé
 * saved as DOCX extracts one line per paragraph, while as PDF it extracts one
 * line per printed line, with spacing that differs around separators like "|".
 * Compared line by line, a DOCX and a PDF of the same unedited résumé came out
 * with 17+ "different" lines.
 *
 * Here each side becomes one stream of words (lowercase, edge punctuation and
 * bullets dropped), the two streams are aligned with an LCS, and a line counts
 * as the same only when every one of its words is part of that alignment.
 * Line breaks and spacing stop mattering; a word that was added, removed or
 * changed still flags its line, and it must match in order, so a short line
 * like "AWS" doesn't pass just because the word appears somewhere else.
 */

const EDGE_PUNCT = /^[|•·▪●○◦■□►▸➢✓*,;:.!?()[\]{}"'“”‘’\-–—]+|[|•·▪●○◦■□►▸➢✓*,;:.!?()[\]{}"'“”‘’\-–—]+$/g;

/** The comparable words of one line. Exported for tests. */
export function wordTokens(line: string): string[] {
  return line
    .normalize('NFKC')
    .toLowerCase()
    .split(/\s+/)
    .map(w => w.replace(EDGE_PUNCT, ''))
    .filter(w => w.length > 0);
}

interface TokenizedText {
  lines: string[];
  tokens: string[];
  /** Index into `tokens` of each line's first word; a line's words are
   *  tokens[start[i] .. start[i + 1]). */
  start: number[];
}

const tokenizeText = (text: string): TokenizedText => {
  const lines = (text || '').split('\n');
  const tokens: string[] = [];
  const start: number[] = [];
  for (const line of lines) {
    start.push(tokens.length);
    tokens.push(...wordTokens(line));
  }
  start.push(tokens.length);
  return { lines, tokens, start };
};

/* Above this many DP cells (~8 MB as Uint16) fall back to order-free
   matching rather than stall the browser on a very long document. */
const MAX_LCS_CELLS = 4_000_000;

/** For each token, the index of its partner on the other side, or -1. */
const alignTokens = (a: string[], b: string[]): { aToB: Int32Array; bToA: Int32Array } => {
  const aToB = new Int32Array(a.length).fill(-1);
  const bToA = new Int32Array(b.length).fill(-1);
  const pair = (i: number, j: number) => { aToB[i] = j; bToA[j] = i; };

  // Common head and tail first — usually most of the document.
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) { pair(s, s); s++; }
  let ea = a.length, eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; pair(ea, eb); }

  const n = ea - s, m = eb - s;
  if (n === 0 || m === 0) return { aToB, bToA };

  if (n * m > MAX_LCS_CELLS) {
    const pending = new Map<string, number[]>();
    for (let j = s; j < eb; j++) {
      const q = pending.get(b[j]);
      if (q) q.push(j); else pending.set(b[j], [j]);
    }
    for (let i = s; i < ea; i++) {
      const j = pending.get(a[i])?.shift();
      if (j !== undefined) pair(i, j);
    }
    return { aToB, bToA };
  }

  // dp[i][j] = LCS length of a[s+i..ea) and b[s+j..eb).
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[s + i] === b[s + j]
        ? dp[(i + 1) * w + j + 1] + 1
        : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[s + i] === b[s + j]) { pair(s + i, s + j); i++; j++; }
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return { aToB, bToA };
};

/** True when every word of line `li` has a partner. Lines with no words
 *  (blank, or only a bullet / separator) count as matching. */
const lineFullyMatched = (t: TokenizedText, li: number, partner: Int32Array) => {
  for (let k = t.start[li]; k < t.start[li + 1]; k++) if (partner[k] < 0) return false;
  return true;
};

/**
 * Each side's own lines, in their own order and wrapping, flagged
 * 'unchanged' when all their words appear (in order) on the other side and
 * 'added' otherwise. For the duplicate-upload comparison ('matches' mode).
 */
export function buildWordMatchLines(olderText: string, newerText: string): { older: DiffLine[]; newer: DiffLine[] } {
  const o = tokenizeText(olderText);
  const n = tokenizeText(newerText);
  const { aToB, bToA } = alignTokens(o.tokens, n.tokens);
  const mark = (t: TokenizedText, partner: Int32Array): DiffLine[] =>
    t.lines.map((text, li) => ({ text, type: lineFullyMatched(t, li, partner) ? 'unchanged' : 'added' }));
  return { older: mark(o, aToB), newer: mark(n, bToA) };
}

/**
 * A unified diff like `buildUnifiedDiff`, but blind to line wrapping and
 * spacing: for résumé versions whose text was extracted from files that may
 * differ in format (v1 DOCX, v2 PDF).
 *
 * Reads in the newer version's lines. A newer line is 'unchanged' when all its
 * words match the older text, else 'added'. An older line with any unmatched
 * word is 'removed', placed just before the newer text that follows the last
 * word it shares with it. Older lines that matched in full are not repeated —
 * the newer lines already carry that text.
 */
export function buildWordDiff(olderText: string, newerText: string): UnifiedDiff {
  if (!olderText && !newerText) {
    return { lines: [], addedCount: 0, removedCount: 0, unchangedCount: 0 };
  }
  const o = tokenizeText(olderText);
  const n = tokenizeText(newerText);
  const { aToB, bToA } = alignTokens(o.tokens, n.tokens);

  // Removed older lines, each with the newer-token position it belongs before.
  const removed: { text: string; anchor: number }[] = [];
  let lastPartner = -1;
  for (let li = 0; li < o.lines.length; li++) {
    const text = o.lines[li].trim();
    if (text && !lineFullyMatched(o, li, aToB)) {
      removed.push({ text, anchor: lastPartner + 1 });
    }
    for (let k = o.start[li]; k < o.start[li + 1]; k++) {
      if (aToB[k] >= 0) lastPartner = aToB[k];
    }
  }

  const result: DiffLine[] = [];
  let r = 0;
  for (let li = 0; li < n.lines.length; li++) {
    const text = n.lines[li].trim();
    if (!text) continue;
    const pos = n.start[li];
    while (r < removed.length && removed[r].anchor <= pos) {
      result.push({ text: removed[r].text, type: 'removed' });
      r++;
    }
    result.push({ text, type: lineFullyMatched(n, li, bToA) ? 'unchanged' : 'added' });
  }
  while (r < removed.length) result.push({ text: removed[r++].text, type: 'removed' });

  return {
    lines: result,
    addedCount: result.filter(l => l.type === 'added').length,
    removedCount: result.filter(l => l.type === 'removed').length,
    unchangedCount: result.filter(l => l.type === 'unchanged').length,
  };
}

/* ── Edited lines ─────────────────────────────────────────────────────────
 *
 * The diffs above only know 'added' and 'removed', so a reworded line reads
 * as one line deleted plus another inserted, and the reader has to spot for
 * themselves that the two are the same line. The résumé version comparison
 * pairs them up here: a newer line that took most of its words from an older
 * line is one 'modified' row, shown with only the words that changed marked.
 */

export type CompareRowType = 'unchanged' | 'added' | 'removed' | 'modified' | 'moved';

/** One row of the version comparison: both sides of one line. A null side is
 *  the slot opposite a line that exists on the other side only. A 'moved'
 *  line appears twice: where it was (right null) and where it is now (left null). */
export interface CompareRow {
  type: CompareRowType;
  left: string | null;
  right: string | null;
}

/** One word of an edited line: kept on both sides ('same', with the older
 *  spelling in `older`), or only in the older ('removed') / newer ('added') line. */
export interface WordOp {
  text: string;
  op: 'same' | 'removed' | 'added';
  older?: string;
}

const wordKey = (w: string) => w.normalize('NFKC').toLowerCase().replace(EDGE_PUNCT, '');

/** Word-by-word diff of two versions of one line, in reading order. Words are
 *  compared case- and edge-punctuation-blind, like the document diff. */
export function diffLineWords(older: string, newer: string): WordOp[] {
  const a = older.split(/\s+/).filter(Boolean);
  const b = newer.split(/\s+/).filter(Boolean);
  const ka = a.map(wordKey), kb = b.map(wordKey);
  const n = a.length, m = b.length, w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = ka[i] === kb[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const ops: WordOp[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (ka[i] === kb[j]) { ops.push({ text: b[j], op: 'same', older: a[i] }); i++; j++; }
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) ops.push({ text: a[i++], op: 'removed' });
    else ops.push({ text: b[j++], op: 'added' });
  }
  while (i < n) ops.push({ text: a[i++], op: 'removed' });
  while (j < m) ops.push({ text: b[j++], op: 'added' });
  return ops;
}

/** Share of words two lines have in common (0–1), by word LCS. */
const lineSimilarity = (older: string, newer: string) => {
  const ops = diffLineWords(older, newer).filter(o => wordKey(o.text));
  const same = ops.filter(o => o.op === 'same').length;
  const total = ops.length + same; // kept words count once per side
  return total ? (2 * same) / total : 0;
};

/** Lines sharing at least this share of their words count as one edited line. */
const EDIT_SIMILARITY = 0.4;

/** Pair each removed line of a run of changes with the most similar added
 *  line as one 'modified' row, keeping reading order on both sides. */
const pairChangeRun = (removed: string[], added: string[], rows: CompareRow[]) => {
  let next = 0; // first added line not yet placed
  for (const r of removed) {
    let best = -1, bestScore = EDIT_SIMILARITY;
    for (let k = next; k < added.length; k++) {
      const score = lineSimilarity(r, added[k]);
      if (score >= bestScore) { best = k; bestScore = score; }
    }
    if (best < 0) { rows.push({ type: 'removed', left: r, right: null }); continue; }
    for (; next < best; next++) rows.push({ type: 'added', left: null, right: added[next] });
    rows.push({ type: 'modified', left: r, right: added[best] });
    next = best + 1;
  }
  for (; next < added.length; next++) rows.push({ type: 'added', left: null, right: added[next] });
};

/**
 * The résumé version comparison as side-by-side rows: `buildWordDiff`'s
 * reading (blind to line wrapping and spacing), plus edits.
 *
 * A newer line with new words is 'modified' when the older lines whose words
 * mostly went into it share enough of its words: "Improved API response
 * times." → "Improved API response times by 40%" is one edited line, where
 * the word diff alone reads it as a pure addition (every older word survives,
 * so the older line is never marked removed). What is left is paired within
 * each run of changes; anything still unpaired is 'removed' / 'added'.
 */
export function buildWordCompareRows(olderText: string, newerText: string): CompareRow[] {
  if (!olderText && !newerText) return [];
  const o = tokenizeText(olderText);
  const n = tokenizeText(newerText);
  const { aToB, bToA } = alignTokens(o.tokens, n.tokens);

  const newerLineOf = new Int32Array(n.tokens.length);
  for (let li = 0; li < n.lines.length; li++) {
    for (let k = n.start[li]; k < n.start[li + 1]; k++) newerLineOf[k] = li;
  }

  // Older lines grouped under the changed newer line most of their words went into.
  const sources = new Map<number, number[]>();
  for (let li = 0; li < o.lines.length; li++) {
    if (!o.lines[li].trim()) continue;
    const tally = new Map<number, number>();
    for (let k = o.start[li]; k < o.start[li + 1]; k++) {
      if (aToB[k] >= 0) tally.set(newerLineOf[aToB[k]], (tally.get(newerLineOf[aToB[k]]) ?? 0) + 1);
    }
    let target = -1, most = 0;
    for (const [nl, c] of tally) if (c > most) { target = nl; most = c; }
    if (target < 0 || lineFullyMatched(n, target, bToA)) continue;
    const list = sources.get(target);
    if (list) list.push(li); else sources.set(target, [li]);
  }
  const editedFrom = new Map<number, string>();
  const consumed = new Set<number>();
  for (const [nl, lis] of sources) {
    const before = lis.map(li => o.lines[li].trim()).join(' ');
    if (lineSimilarity(before, n.lines[nl].trim()) < EDIT_SIMILARITY) continue;
    editedFrom.set(nl, before);
    lis.forEach(li => consumed.add(li));
  }

  // As buildWordDiff: removed older lines, each placed before the newer text
  // that follows the last word it shares with it.
  const removed: { text: string; anchor: number }[] = [];
  let lastPartner = -1;
  for (let li = 0; li < o.lines.length; li++) {
    const text = o.lines[li].trim();
    if (text && !consumed.has(li) && !lineFullyMatched(o, li, aToB)) removed.push({ text, anchor: lastPartner + 1 });
    for (let k = o.start[li]; k < o.start[li + 1]; k++) if (aToB[k] >= 0) lastPartner = aToB[k];
  }

  const lines: CompareRow[] = [];
  let r = 0;
  for (let li = 0; li < n.lines.length; li++) {
    const text = n.lines[li].trim();
    if (!text) continue;
    while (r < removed.length && removed[r].anchor <= n.start[li]) lines.push({ type: 'removed', left: removed[r++].text, right: null });
    const before = editedFrom.get(li);
    if (before !== undefined) lines.push({ type: 'modified', left: before, right: text });
    else if (lineFullyMatched(n, li, bToA)) lines.push({ type: 'unchanged', left: text, right: text });
    else lines.push({ type: 'added', left: null, right: text });
  }
  while (r < removed.length) lines.push({ type: 'removed', left: removed[r++].text, right: null });

  // A removed line whose words come back word for word as an added line was
  // moved, not deleted and retyped: mark both places as 'moved'.
  const removedByWords = new Map<string, CompareRow[]>();
  for (const row of lines) {
    if (row.type !== 'removed') continue;
    const key = wordTokens(row.left ?? '').join(' ');
    if (!key) continue;
    const list = removedByWords.get(key);
    if (list) list.push(row); else removedByWords.set(key, [row]);
  }
  for (const row of lines) {
    if (row.type !== 'added') continue;
    const from = removedByWords.get(wordTokens(row.right ?? '').join(' '))?.shift();
    if (from) { from.type = 'moved'; row.type = 'moved'; }
  }

  // Pair what is left within each run of plain additions / removals.
  const rows: CompareRow[] = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i].type === 'unchanged' || lines[i].type === 'modified' || lines[i].type === 'moved') { rows.push(lines[i++]); continue; }
    const rem: string[] = [], add: string[] = [];
    for (; i < lines.length && (lines[i].type === 'removed' || lines[i].type === 'added'); i++) {
      if (lines[i].type === 'removed') rem.push(lines[i].left ?? ''); else add.push(lines[i].right ?? '');
    }
    pairChangeRun(rem, add, rows);
  }
  return rows;
}
