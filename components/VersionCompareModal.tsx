'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X, History, FileText, Check, Plus, Minus, Pencil, ChevronUp, ChevronDown, ArrowUpDown, Info, AlertTriangle } from 'lucide-react';
import { buildUnifiedDiff, buildWordDiff, buildWordMatchLines, buildDiffSidePairs, buildWordCompareRows, diffLineWords, type DiffLine, type CompareRow, type CompareRowType } from '@/lib/utils/textDiff';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

export interface CompareVersion {
  /** Version number as shown to the user ("Version 2"). */
  version?: number;
  /** File name, printed under the version heading. */
  name?: string;
  /** Extracted text of the document — what actually gets diffed. */
  text?: string;
  /** Heading for this side. Defaults to "Version {version}" — set it where the
   *  two sides aren't versions of one record, e.g. a resume on file against an
   *  upload that was refused. */
  label?: string;
  /**
   * A card describing this side, shown above the diff.
   *
   * Opt-in and supplied whole by the host, so this modal needs to know nothing
   * about what is being compared: the JD version history passes its own version
   * header card, and the résumé surfaces pass nothing and render exactly as
   * before. Give both sides a card or neither — one alone reads as a missing
   * half rather than a deliberate asymmetry.
   */
  card?: ReactNode;
  /**
   * This side's text could not be read (an upload the browser can't open: a
   * scanned PDF, an old .doc …): shown in its pane instead of a document,
   * with whatever the host offers (Preview, Try again). The other side shows
   * its text untinted, and the match / change counts are left out — with
   * one side missing they would claim a comparison that never happened.
   */
  unavailable?: ReactNode;
}

interface VersionCompareModalProps {
  older: CompareVersion;
  newer: CompareVersion;
  onClose: () => void;
  /** Dialog title. Defaults to "Version Comparison". */
  title?: string;
  /** Line under the title. Defaults to "Version X vs Version Y". */
  subtitle?: string;
  /** JD descriptions are markdown; render them with the same markdown path as the individual version view. */
  contentFormat?: 'plain' | 'markdown';
  /**
   * What the tint on each line means.
   * - 'changes' (default): the version-history reading — removed lines tint
   *   red on the older side, added lines tint green on the newer side,
   *   identical lines are plain. Answers "what changed between these two".
   * - 'matches': tints identical lines green on BOTH sides and differing
   *   lines amber, independently per side (no red/green edit framing).
   *   Answers "how much of this is the same resume, and what's different"
   *   — the question that matters when comparing an upload against the
   *   record already on file, where the two are different documents by
   *   definition, not two edits of one.
   */
  highlightMode?: 'changes' | 'matches';
  /** Lets a comparison opened from another modal stack above its parent. */
  zIndexClassName?: string;
}

/** Lines we treat as résumé section headings, so the diff keeps the document's
 *  shape instead of reading as a wall of text. */
const SECTION_HEADERS = [
  'experience', 'work experience', 'employment', 'professional experience',
  'education', 'academic', 'qualifications',
  'skills', 'technical skills', 'core competencies', 'expertise', 'key skills',
  'summary', 'professional summary', 'objective', 'profile', 'about',
  'certifications', 'certificates', 'licenses',
  'projects', 'key projects',
  'achievements', 'accomplishments', 'awards',
  'languages', 'contact', 'personal', 'references', 'hobbies', 'interests',
];

const isSectionHeader = (trimmed: string) => {
  const lower = trimmed.toLowerCase().replace(/[:\-_]/g, ' ').trim();
  return (
    SECTION_HEADERS.some((h) => lower === h || lower.startsWith(h + ' ') || lower.endsWith(' ' + h)) &&
    trimmed.length < 50
  );
};

type ChangeType = Exclude<CompareRowType, 'unchanged'>;

/** How each kind of change reads in the résumé version comparison: a tinted
 *  line, a small marker (so the meaning never rests on colour alone) and a
 *  label for the legend, the count pills and screen readers. */
const CHANGE_STYLE: Record<ChangeType, { box: string; mark: string; tag: string; pill: string; label: string; Icon: typeof Plus }> = {
  added: { box: 'bg-green-50 border-green-500 text-green-900', mark: 'bg-green-600', tag: 'bg-green-100 text-green-800', pill: 'bg-green-700', label: 'Added', Icon: Plus },
  removed: { box: 'bg-red-50 border-red-400 text-red-800', mark: 'bg-red-600', tag: 'bg-red-100 text-red-800', pill: 'bg-red-700', label: 'Removed', Icon: Minus },
  modified: { box: 'bg-amber-50 border-amber-400 text-gray-800', mark: 'bg-amber-500', tag: 'bg-amber-100 text-amber-800', pill: 'bg-amber-700', label: 'Changed', Icon: Pencil },
  moved: { box: 'bg-blue-50 border-blue-400 text-gray-800', mark: 'bg-blue-600', tag: 'bg-blue-100 text-blue-800', pill: 'bg-blue-700', label: 'Moved', Icon: ArrowUpDown },
};

/** Summary view: plain-language meaning of each change type, for first-time readers. */
const SUMMARY_MEANING: Record<ChangeType, string> = {
  added: 'only in the newer version',
  removed: 'was in the older version, now gone',
  modified: 'still there, but reworded',
  moved: 'same text, in a different place',
};

const TOP_SECTION_TITLE = 'Name & contact';

const niceTitle = (t: string) =>
  t.toLowerCase().replace(/[:\-_]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

const joinList = (xs: string[]) =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

type SummaryItem = { row: CompareRow; changeId: number };
type SummarySection = { title: string; status: 'same' | 'added' | 'removed'; items: SummaryItem[] };

/** What each kind of change means, in a few words, for the colour key. */
const CHANGE_MEANING: Record<ChangeType, ReactNode> = {
  added: 'new text',
  removed: 'taken out',
  modified: <>words changed <del className="bg-red-200 !text-red-900 rounded px-0.5">old</del> → <ins className="no-underline bg-green-200 !text-green-900 rounded px-0.5">new</ins></>,
  moved: 'same text, new place',
};

/** A moved line at its old place: shown for reference, not counted — the
 *  move is counted once, where the line is now. */
const isMovedFrom = (row: CompareRow) => row.type === 'moved' && row.right === null;

/** The slot opposite a line that exists on one side only: striped, so it reads
 *  as "nothing here" rather than as a blank line of the document. */
const GAP_STRIPES = 'bg-[repeating-linear-gradient(135deg,transparent_0_6px,color-mix(in_srgb,var(--color-gray-500)_10%,transparent)_6px_12px)]';

function ChangeMark({ type }: { type?: ChangeType }) {
  if (!type) return <span aria-hidden="true" className="w-4 h-4 shrink-0" />;
  const { mark, Icon } = CHANGE_STYLE[type];
  return (
    <span aria-hidden="true" className={`mt-0.5 w-4 h-4 shrink-0 rounded flex items-center justify-center text-white ${mark}`}>
      <Icon className="w-3 h-3" strokeWidth={3} />
    </span>
  );
}

/** An edited line with only its changed words marked: the older side shows the
 *  words taken out, the newer side the words put in, unified shows both. */
function EditedWords({ older, newer, show }: { older: string; newer: string; show: 'older' | 'newer' | 'both' }) {
  const runs: { op: 'same' | 'removed' | 'added'; words: string[] }[] = [];
  for (const { text, op, older: olderWord } of diffLineWords(older, newer)) {
    if (op === 'removed' && show === 'newer') continue;
    if (op === 'added' && show === 'older') continue;
    const last = runs[runs.length - 1];
    const word = op === 'same' && show === 'older' && olderWord ? olderWord : text;
    if (last && last.op === op) last.words.push(word);
    else runs.push({ op, words: [word] });
  }
  return (
    <>
      {runs.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {r.op === 'same' ? r.words.join(' ')
            : r.op === 'removed' ? <del className="bg-red-200 !text-red-900 rounded px-0.5">{r.words.join(' ')}</del>
            : <ins className="no-underline bg-green-200 !text-green-900 rounded px-0.5">{r.words.join(' ')}</ins>}
        </Fragment>
      ))}
    </>
  );
}

/** Next / previous change, wrapping round; -1 (nothing picked yet) starts at
 *  the first or the last. */
const stepChange = (current: number, delta: 1 | -1, total: number) =>
  total === 0 ? -1 : current < 0 ? (delta > 0 ? 0 : total - 1) : (current + delta + total) % total;

/**
 * The résumé version diff — extracted from the resume detail page so the same
 * comparison opens from anywhere a version list is shown (the detail page, and
 * the version history popup on the resume lists).
 *
 * Two readings of one diff: side by side, older left / newer right with only
 * that side's changes tinted; or unified, one column with additions and
 * removals inline.
 */
export default function VersionCompareModal({ older, newer, onClose, title, subtitle, contentFormat = 'plain', highlightMode = 'changes', zIndexClassName = 'z-50' }: VersionCompareModalProps) {
  const olderLabel = older.label || `Version ${older.version || '?'}`;
  const newerLabel = newer.label || `Version ${newer.version || '?'}`;
  /* Phones open on Unified: two side-by-side columns are ~140px each at 320px,
     too narrow to read a line. Side by Side stays one tap away (and stacks
     the two versions on a phone — see the panes below). */
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'unified' : 'side-by-side',
  );
  /* And whenever the window narrows to phone width while it is open (a
     rotated phone, a resized window) — back to Unified. Widening leaves the
     reader's choice alone. */
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639.98px)');
    if (mq.matches) setViewMode('unified');
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) setViewMode('unified'); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const shouldRenderMarkdown = contentFormat === 'markdown';
  /* One side unreadable: side by side only (a unified diff against nothing
     is the whole document marked as removed or added). */
  const unreadable = !!(older.unavailable || newer.unavailable);
  const view = unreadable ? 'side-by-side' : viewMode;

  /* Side-by-side reads as one document split in two, so scrolling one pane
     scrolls both — otherwise lining a change up against its counterpart on
     the other side means scrolling each column separately to find it. The
     `syncing` ref is the re-entrancy guard: setting scrollTop on the other
     pane fires ITS onScroll, which would otherwise bounce back and forth. */
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);
  const handlePaneScroll = (source: 'left' | 'right') => (e: React.UIEvent<HTMLDivElement>) => {
    if (syncingScroll.current) return;
    const other = (source === 'left' ? rightPaneRef : leftPaneRef).current;
    if (!other) return;
    syncingScroll.current = true;
    other.scrollTop = e.currentTarget.scrollTop;
    syncingScroll.current = false;
  };

  const olderText = older.text || '';
  const newerText = newer.text || '';
  /* Plain text here is extracted from résumé files, and the same résumé reads
     with different line breaks and spacing as DOCX vs PDF — so it is compared
     word by word (textDiff.ts buildWordDiff). Markdown (JDs) is typed text
     where a line is a real unit: line diff. */
  const diff = shouldRenderMarkdown ? buildUnifiedDiff(olderText, newerText) : buildWordDiff(olderText, newerText);
  const sidePairs = buildDiffSidePairs(diff.lines);
  const isMatchesMode = highlightMode === 'matches';
  /* 'matches' mode (an upload vs the record on file): each side renders its
     own text top to bottom exactly as extracted — no LCS spacer rows, the two
     résumés rarely line up — and only the highlight is informed by the other
     side: a line is matching when all its words appear, in order, there. */
  const matchLines = isMatchesMode ? buildWordMatchLines(olderText, newerText) : null;
  const olderMatchLines = matchLines?.older ?? [];
  const newerMatchLines = matchLines?.newer ?? [];
  const matchedCount = isMatchesMode
    ? olderMatchLines.filter(l => l.type === 'unchanged' && l.text.trim().length > 0).length
    : diff.unchangedCount;
  const countDiffering = (lines: DiffLine[]) =>
    lines.filter(l => l.type !== 'unchanged' && l.text.trim().length > 0).length;
  const differingCount = isMatchesMode
    ? countDiffering(olderMatchLines) + countDiffering(newerMatchLines)
    : 0;

  /* Identical versions still have a document to read, and it is the same
     document either way — every line unchanged, so the panes below render it
     with no tint on either side. "No changes" is therefore a NOTE ABOUT the
     comparison, not a replacement for it: it says so in a banner above the
     document rather than standing in place of it, which is what left a
     recruiter who opened v1 against v2 with nothing to read.

     Only meaningful where there is text at all — with neither side carrying
     any, the empty state below is the honest answer and a "no changes" banner
     over it would be a claim about content that was never there. */
  const hasContent = unreadable || !!(olderText || newerText);
  const isUnchanged = !unreadable && hasContent && diff.addedCount === 0 && diff.removedCount === 0;

  /* ── Résumé version history: the "what changed" reading ──────────────────
     Plain résumé text compared as versions ('changes' mode, both sides
     readable). A reworded line is one EDITED row with its changed words
     marked, rather than a removal plus an addition; every changed line
     carries a marker and label; the two sides sit in paired rows so a line
     and its counterpart are always level; changes can be stepped through
     and unchanged text folded away. JD history (markdown), the duplicate-
     upload check ('matches') and an unreadable side keep the reading below. */
  const enhanced = !shouldRenderMarkdown && !isMatchesMode && !unreadable;
  const [showChangesOnly, setShowChangesOnly] = useState(false);
  const [openedFolds, setOpenedFolds] = useState<Set<number>>(() => new Set());
  const [cursor, setCursor] = useState(-1);
  const contentRef = useRef<HTMLDivElement>(null);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [summaryFilter, setSummaryFilter] = useState<ChangeType | 'all'>('all');
  const showSummary = enhanced && summaryOpen;
  const compareRows = useMemo(
    () => (enhanced ? buildWordCompareRows(olderText, newerText) : []),
    [enhanced, olderText, newerText],
  );

  type HeaderRow = { kind: 'header'; row: CompareRow; changes: number };
  type ViewRow =
    | HeaderRow
    | { kind: 'line'; row: CompareRow; changeId: number | null }
    | { kind: 'fold'; key: number; count: number };
  /* Change ids number the changed lines in reading order (headings are
     structure, never counted — they are never tinted either). */
  const changeTypes: ChangeType[] = [];
  const viewRows: ViewRow[] = [];
  if (enhanced) {
    let header: HeaderRow | null = null;
    let run: { row: CompareRow; idx: number }[] = [];
    const flush = () => {
      if (!run.length) return;
      if (showChangesOnly && !openedFolds.has(run[0].idx)) viewRows.push({ kind: 'fold', key: run[0].idx, count: run.length });
      else run.forEach(({ row }) => viewRows.push({ kind: 'line', row, changeId: null }));
      run = [];
    };
    compareRows.forEach((row, idx) => {
      if (row.type !== 'modified' && isSectionHeader((row.right ?? row.left ?? '').trim())) {
        flush();
        header = { kind: 'header', row, changes: 0 };
        viewRows.push(header);
      } else if (row.type === 'unchanged') {
        run.push({ row, idx });
      } else if (isMovedFrom(row)) {
        flush();
        viewRows.push({ kind: 'line', row, changeId: null });
      } else {
        flush();
        if (header) header.changes++;
        viewRows.push({ kind: 'line', row, changeId: changeTypes.length });
        changeTypes.push(row.type);
      }
    });
    flush();
  }
  const totalChanges = changeTypes.length;
  const changeCount = (t: ChangeType) => changeTypes.filter(c => c === t).length;
  /* Moves are rare — only listed (count, key) when there is one. */
  const shownChangeTypes: ChangeType[] = changeCount('moved') ? ['added', 'removed', 'modified', 'moved'] : ['added', 'removed', 'modified'];
  const showChangeBar = enhanced && hasContent && totalChanges > 0 && !showSummary;

  /* Summary view: the same rows grouped by resume section; change ids follow the viewRows numbering. */
  const summarySections: SummarySection[] = [];
  if (enhanced) {
    let current: SummarySection = { title: TOP_SECTION_TITLE, status: 'same', items: [] };
    let hasLines = false;
    let nextId = 0;
    compareRows.forEach((row) => {
      const text = (row.right ?? row.left ?? '').trim();
      if (row.type !== 'modified' && isSectionHeader(text)) {
        if (hasLines || current.items.length || current.title !== TOP_SECTION_TITLE) summarySections.push(current);
        current = { title: niceTitle(text), status: row.type === 'added' ? 'added' : row.type === 'removed' ? 'removed' : 'same', items: [] };
        hasLines = false;
      } else {
        if (text) hasLines = true;
        if (row.type !== 'unchanged' && !isMovedFrom(row)) current.items.push({ row, changeId: nextId++ });
      }
    });
    if (hasLines || current.items.length || current.title !== TOP_SECTION_TITLE) summarySections.push(current);
  }
  const changedSections = summarySections.filter((s) => s.items.length > 0 || s.status !== 'same');
  const unchangedSections = summarySections.filter((s) => s.items.length === 0 && s.status === 'same');
  const summarySentence = (() => {
    if (totalChanges === 0 && changedSections.length === 0) return `${newerLabel} has the same text as ${olderLabel}. Nothing was added, removed or changed.`;
    const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;
    const verbs = [
      changeCount('added') && `adds ${lines(changeCount('added'))}`,
      changeCount('removed') && `removes ${lines(changeCount('removed'))}`,
      changeCount('modified') && `changes ${lines(changeCount('modified'))}`,
    ].filter(Boolean) as string[];
    const parts = [verbs.length ? `Compared with ${olderLabel}, ${newerLabel} ${joinList(verbs)}.` : ''];
    const added = changedSections.filter((s) => s.status === 'added').map((s) => s.title);
    const removed = changedSections.filter((s) => s.status === 'removed').map((s) => s.title);
    const edited = changedSections.filter((s) => s.status === 'same').map((s) => s.title);
    if (edited.length) parts.push(`The changes are in ${joinList(edited)}.`);
    if (added.length) parts.push(`New ${added.length === 1 ? 'section' : 'sections'}: ${joinList(added)}.`);
    if (removed.length) parts.push(`${removed.length === 1 ? 'Section' : 'Sections'} taken out: ${joinList(removed)}.`);
    if (unchangedSections.length) parts.push(`Nothing changed in ${joinList(unchangedSections.map((s) => s.title))}.`);
    return parts.filter(Boolean).join(' ');
  })();
  const openInDocument = (changeId: number) => {
    setSummaryOpen(false);
    setViewMode(window.matchMedia('(max-width: 639.98px)').matches ? 'unified' : 'side-by-side');
    setShowChangesOnly(false);
    setCursor(changeId);
  };
  /* Little of the text in common: more likely a rewritten or a different
     résumé than a few edits — worth saying before the reader works through
     a document that is colour from top to bottom. */
  const keptLines = compareRows.filter(r => r.type === 'unchanged').length;
  const mostlyDifferent = showChangeBar && compareRows.length >= 5 && keptLines / compareRows.length < 0.3;

  /* Bring the picked change into view (Prev / Next, a count pill, J / K). */
  useEffect(() => {
    if (cursor < 0) return;
    const el = contentRef.current?.querySelector(`[data-change-id="${cursor}"]`);
    el?.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [cursor, view, showSummary]);

  /* J / K step through the changes, unless the reader is typing somewhere. */
  useEffect(() => {
    if (!showChangeBar) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'k') return;
      e.preventDefault();
      setCursor(c => stepChange(c, key === 'j' ? 1 : -1, totalChanges));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showChangeBar, totalChanges]);

  const diffHighlightClass = (line: DiffLine, side: 'left' | 'right' | 'unified') => {
    if (highlightMode === 'matches') {
      // Two different documents by definition (an upload vs. the record on
      // file), so what the recruiter wants is "how much of this is the same
      // resume, and what changed" — tint matching lines green and differing
      // lines amber, on both sides, rather than a red/green edit framing
      // that implies one side is the "old" and the other the "new" edit.
      return line.type === 'unchanged'
        ? 'bg-green-50 border-l-4 border-green-400 pl-3 rounded'
        : 'bg-amber-50 border-l-4 border-amber-400 pl-3 rounded';
    }
    if (line.type === 'removed' && (side === 'left' || side === 'unified')) {
      return 'bg-red-50 border-l-4 border-red-400 pl-3 rounded';
    }
    if (line.type === 'added' && (side === 'right' || side === 'unified')) {
      return 'bg-green-50 border-l-4 border-green-500 pl-3 rounded';
    }
    return '';
  };

  const renderMarkdownDiffLine = (
    line: DiffLine | null,
    idx: number,
    side: 'left' | 'right' | 'unified',
  ) => {
    if (!line) {
      return <div key={idx} className="h-7 bg-gray-50" />;
    }

    const trimmed = line.text.trim();
    if (!trimmed) return <div key={idx} className="h-3" />;

    return (
      <div
        key={idx}
        /* Phones: markdown headings one step down — a JD's "# Title" at full
           h1 size broke into a word per line in a phone-width column. */
        className={`markdown-content prose prose-sm max-w-none text-gray-700 leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 max-sm:[overflow-wrap:anywhere] max-sm:[&_h1]:text-lg max-sm:[&_h2]:text-base max-sm:[&_h3]:text-sm max-sm:[&_h4]:text-sm ${diffHighlightClass(line, side)}`}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
          {trimmed}
        </ReactMarkdown>
      </div>
    );
  };

  const renderDiffLine = (line: DiffLine | null, idx: number, side: 'left' | 'right', plain = false) => {
    if (shouldRenderMarkdown) {
      return renderMarkdownDiffLine(line, idx, side);
    }

    // A gap opposite an inserted/removed line, so both columns stay in step.
    if (!line) {
      return <div key={idx} className="h-7 bg-gray-50" />;
    }
    const trimmed = line.text.trim();
    if (!trimmed) return <div key={idx} className="h-3" />;

    // A heading is structure, not data — never tinted, even when it reads
    // identically (or not) on the other side, so the colour stays a signal
    // about content and doesn't fire on every "SKILLS"/"EXPERIENCE" label.
    if (isSectionHeader(trimmed)) {
      return (
        <h3 key={idx} className="text-xs font-bold mt-4 mb-1.5 pb-1 border-b border-gray-300 uppercase tracking-wide text-gray-900">
          {trimmed}
        </h3>
      );
    }

    let bgClass = '';
    let textColor = 'text-gray-800';
    let borderClass = '';

    if (plain) {
      // Nothing to compare against: the text as it reads, untinted.
    } else if (highlightMode === 'matches') {
      if (line.type === 'unchanged') {
        bgClass = 'bg-green-50';
        textColor = 'text-green-800';
        borderClass = 'border-l-4 border-green-400 pl-2';
      } else {
        bgClass = 'bg-amber-50';
        textColor = 'text-amber-800';
        borderClass = 'border-l-4 border-amber-400 pl-2';
      }
    } else if (line.type === 'removed' && side === 'left') {
      bgClass = 'bg-red-50';
      textColor = 'text-red-800';
      borderClass = 'border-l-4 border-red-400 pl-2';
    } else if (line.type === 'added' && side === 'right') {
      bgClass = 'bg-green-50';
      textColor = 'text-green-800';
      borderClass = 'border-l-4 border-green-400 pl-2';
    }

    if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
      return (
        <p key={idx} className={`text-xs leading-relaxed pl-3 mb-0.5 ${bgClass} ${borderClass} ${textColor}`}>
          {trimmed}
        </p>
      );
    }

    return (
      <p key={idx} className={`text-xs leading-relaxed mb-0.5 py-0.5 ${bgClass} ${borderClass} ${textColor}`}>
        {trimmed}
      </p>
    );
  };

  /* ── Enhanced reading: renderers ── */
  const focusRing = (changeId: number | null) => (changeId !== null && changeId === cursor ? ' ring-2 ring-brand-blue' : '');
  const changeAttr = (changeId: number | null) => (changeId !== null ? { 'data-change-id': changeId } : {});
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const sectionCount = (n: number) => (
    <span className="normal-case tracking-normal font-medium text-gray-500">· {n ? plural(n, 'change') : 'no changes'}</span>
  );
  /* A whole section that is new, or gone — say so at its heading. */
  const sectionTag = (row: CompareRow) => (row.type === 'added' || row.type === 'removed') && (
    <span className={`shrink-0 self-center px-1.5 rounded text-2xs font-bold tracking-wide ${CHANGE_STYLE[row.type].tag}`}>
      {row.type === 'added' ? 'New section' : 'Section removed'}
    </span>
  );
  const foldButton = (key: number, count: number) => (
    <button
      type="button"
      onClick={() => setOpenedFolds(s => new Set(s).add(key))}
      className="w-full my-0.5 px-2 py-1 text-xs text-left text-gray-500 bg-gray-50 border border-dashed border-gray-300 rounded hover:text-brand-blue hover:border-brand-blue transition-colors motion-reduce:transition-none"
    >
      ⋯ {plural(count, 'unchanged line')} hidden — show
    </button>
  );

  /** One side of a line in the side-by-side view. */
  const renderSideCell = (row: CompareRow, changeId: number | null, side: 'left' | 'right') => {
    const text = side === 'left' ? row.left : row.right;
    if (text === null) {
      return (
        <div {...changeAttr(changeId)} className={`flex-1 flex items-center gap-2 px-2 py-0.5 my-0.5 rounded border-l-4 border-transparent text-xs italic text-gray-500 ${GAP_STRIPES}${focusRing(changeId)}`}>
          <ChangeMark />
          {row.type === 'moved'
            ? (side === 'left' ? 'Was in a different place' : 'Moved to a different place')
            : row.type === 'added' ? 'Not in this version' : 'Removed in this version'}
        </div>
      );
    }
    const type = row.type === 'unchanged' ? undefined : row.type;
    const bullet = /^[•\-*]/.test(text);
    return (
      <div {...changeAttr(changeId)} className={`flex-1 flex items-start gap-2 px-2 py-0.5 my-0.5 rounded border-l-4 text-xs leading-relaxed [overflow-wrap:anywhere] ${type ? CHANGE_STYLE[type].box : 'border-transparent text-gray-800'}${isMovedFrom(row) ? ' opacity-70' : ''}${focusRing(changeId)}`}>
        <ChangeMark type={type} />
        <span className={`flex-1 min-w-0${bullet ? ' pl-3' : ''}${type === 'removed' ? ' line-through decoration-red-400' : ''}`}>
          {type && <span className="sr-only">{CHANGE_STYLE[type].label}: </span>}
          {type === 'modified'
            ? <EditedWords older={row.left ?? ''} newer={row.right ?? ''} show={side === 'left' ? 'older' : 'newer'} />
            : text}
        </span>
      </div>
    );
  };

  /** Both sides in paired rows — one scroller, so a line and its counterpart
   *  always sit level, however either side wraps. Phones stack the two
   *  versions (older first) by ordering the right-hand cells after the left. */
  const paneHeader = (side: 'left' | 'right', className = '') => {
    const isOld = side === 'left';
    return (
      /* Neutral: red / green here read as "this whole side was removed /
         added", and green on the version already on file confused people —
         colour is kept for the lines that changed. */
      <div className={`px-4 max-sm:px-3 py-2.5 max-sm:py-2 border-b border-gray-200 bg-gray-50 ${className}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isOld ? 'bg-gray-400' : 'bg-brand-blue'}`}></span>
          <span className="text-sm max-sm:text-xs font-semibold text-gray-900 truncate">{isOld ? olderLabel : newerLabel}</span>
          <span className="tf-badge shrink-0 bg-white border border-gray-200 text-gray-600">{isOld ? 'Before' : 'After'}</span>
        </div>
        <p className="tf-meta mt-0.5 truncate" title={(isOld ? older.name : newer.name) || undefined}>{isOld ? older.name : newer.name}</p>
      </div>
    );
  };
  const renderEnhancedSideBySide = () => {
    const last = viewRows.length - 1;
    const cell = (i: number, side: 'left' | 'right', children: ReactNode) => (
      <div className={`flex flex-col min-w-0 px-5 max-sm:px-3 bg-white border-x border-gray-200${i === 0 ? ' pt-4 border-t sm:rounded-t-xl' : ''}${i === last ? ' pb-5 border-b sm:rounded-b-xl' : ''}${side === 'right' ? ' max-sm:order-1' : ''}`}>
        {children}
      </div>
    );
    return (
      <div className="flex flex-col h-full max-sm:h-auto">
        <div className="grid grid-cols-2 flex-shrink-0 max-sm:hidden">
          {paneHeader('left', 'border-r border-gray-300')}
          {paneHeader('right')}
        </div>
        <div ref={contentRef} className="flex-1 min-h-0 overflow-y-auto max-sm:overflow-visible">
          <div className="grid grid-cols-2 gap-x-4 p-4 max-sm:flex max-sm:flex-col max-sm:p-2">
            {paneHeader('left', 'hidden max-sm:block rounded-t-xl border border-gray-200')}
            {paneHeader('right', 'hidden max-sm:block max-sm:order-1 mt-3 rounded-t-xl border border-gray-200')}
            {viewRows.map((vr, i) => {
              if (vr.kind === 'fold') {
                return (
                  <Fragment key={`f${vr.key}`}>
                    {cell(i, 'left', foldButton(vr.key, vr.count))}
                    {cell(i, 'right', foldButton(vr.key, vr.count))}
                  </Fragment>
                );
              }
              if (vr.kind === 'header') {
                const heading = (text: string | null) => text !== null && (
                  <h3 className="flex flex-wrap items-baseline gap-2 text-xs font-bold mt-4 mb-1.5 pb-1 border-b border-gray-300 uppercase tracking-wide text-gray-900">
                    {text}{sectionCount(vr.changes)}{sectionTag(vr.row)}
                  </h3>
                );
                return (
                  <Fragment key={i}>
                    {cell(i, 'left', heading(vr.row.left))}
                    {cell(i, 'right', heading(vr.row.right))}
                  </Fragment>
                );
              }
              return (
                <Fragment key={i}>
                  {cell(i, 'left', renderSideCell(vr.row, vr.changeId, 'left'))}
                  {cell(i, 'right', renderSideCell(vr.row, vr.changeId, 'right'))}
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  /** One column: removals struck through, additions, and edits with the old
   *  and new words inline — each labelled. */
  const renderEnhancedUnified = () => (
    <div ref={contentRef} className="h-full max-sm:h-auto overflow-y-auto max-sm:overflow-visible p-6 max-sm:p-2">
      <div className="tf-card-soft p-8 max-sm:p-3 max-w-3xl mx-auto">
        {viewRows.map((vr, i) => {
          if (vr.kind === 'fold') return <Fragment key={`f${vr.key}`}>{foldButton(vr.key, vr.count)}</Fragment>;
          if (vr.kind === 'header') {
            return (
              <h3 key={i} className="flex flex-wrap items-baseline gap-2 tf-section-title mt-5 mb-2 pb-1 border-b border-gray-300 uppercase tracking-wide">
                {(vr.row.right ?? vr.row.left ?? '').trim()}{sectionCount(vr.changes)}{sectionTag(vr.row)}
              </h3>
            );
          }
          const { row, changeId } = vr;
          const text = row.right ?? row.left ?? '';
          const bullet = /^[•\-*]/.test(text);
          if (row.type === 'unchanged') {
            return (
              <p key={i} className={`flex items-start gap-2 px-2 py-0.5 mb-0.5 border-l-4 border-transparent text-sm leading-relaxed text-gray-800 [overflow-wrap:anywhere]`}>
                <ChangeMark /><span className={`flex-1 min-w-0${bullet ? ' pl-4' : ''}`}>{text}</span>
              </p>
            );
          }
          const style = CHANGE_STYLE[row.type];
          const movedFrom = isMovedFrom(row);
          return (
            <div key={i} {...changeAttr(changeId)} className={`flex items-start gap-2 px-2 py-0.5 my-0.5 rounded border-l-4 text-sm leading-relaxed [overflow-wrap:anywhere] ${style.box}${movedFrom ? ' opacity-70' : ''}${focusRing(changeId)}`}>
              <ChangeMark type={row.type} />
              <span className={`flex-1 min-w-0${bullet ? ' pl-4' : ''}${row.type === 'removed' ? ' line-through decoration-red-400' : ''}`}>
                <span className="sr-only">{row.type === 'moved' ? (movedFrom ? 'Moved from here' : 'Moved here') : style.label}: </span>
                {row.type === 'modified' ? <EditedWords older={row.left ?? ''} newer={row.right ?? ''} show="both" /> : text}
              </span>
              <span aria-hidden="true" className={`shrink-0 mt-0.5 px-1.5 rounded text-2xs font-bold uppercase tracking-wide ${style.tag}`}>
                {row.type === 'moved' ? (movedFrom ? 'Moved from here' : 'Moved here') : style.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  /** Summary: a plain-language answer first, then each section's changes as Before / After. */
  const renderSummary = () => {
    const visible = (s: SummarySection) => s.items.filter((it) => summaryFilter === 'all' || it.row.type === summaryFilter);
    const sections = changedSections.filter((s) => summaryFilter === 'all' || visible(s).length > 0);
    const versionLine = (label: string, name: string | undefined, isOld: boolean) => (
      <div className={`flex-1 min-w-0 rounded-xl border bg-white px-4 py-3 ${isOld ? 'border-gray-200' : 'border-brand-blue'}`}>
        <p className={`text-2xs font-bold uppercase tracking-wide ${isOld ? 'text-gray-500' : 'text-brand-blue'}`}>{isOld ? 'Before (older)' : 'After (newer)'}</p>
        <p className="tf-row-title truncate" title={label}>{label}</p>
        {name && <p className="tf-meta truncate" title={name}>{name}</p>}
      </div>
    );
    const card = (key: ChangeType | 'same', count: number, label: string, hint: string) => {
      const active = key !== 'same' && summaryFilter === key;
      const style = key === 'same' ? null : CHANGE_STYLE[key];
      const Icon = style?.Icon ?? Check;
      return (
        <button
          key={key}
          type="button"
          aria-pressed={key === 'same' ? undefined : active}
          disabled={key !== 'same' && count === 0}
          onClick={() => setSummaryFilter(key === 'same' || active ? 'all' : key)}
          className={`flex items-center gap-3 rounded-xl border-2 bg-white px-4 py-3 text-left transition-colors motion-reduce:transition-none disabled:opacity-60 ${active ? 'border-brand-blue bg-blue-50' : 'border-gray-200 enabled:hover:border-gray-300'}`}
        >
          <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${style ? style.pill : 'bg-gray-500'}`}>
            <Icon className="h-4 w-4" strokeWidth={3} />
          </span>
          <span className="min-w-0">
            <span className="block text-xl font-bold leading-none text-gray-900">{count}</span>
            <span className="block text-sm font-semibold text-gray-700">{label}</span>
            <span className="block text-xs text-gray-500">{hint}</span>
          </span>
        </button>
      );
    };
    const tag = (t: ChangeType) => {
      const { pill, label, Icon } = CHANGE_STYLE[t];
      return (
        <span className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full px-2 py-0.5 text-2xs font-bold uppercase tracking-wide text-white ${pill}`}>
          <Icon aria-hidden="true" className="h-3 w-3" strokeWidth={3} />{label}
        </span>
      );
    };
    return (
      <div className="h-full max-sm:h-auto overflow-y-auto max-sm:overflow-visible p-4 sm:p-6 max-sm:p-2">
        <div className="mx-auto flex max-w-4xl flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
            {versionLine(olderLabel, older.name, true)}
            {versionLine(newerLabel, newer.name, false)}
          </div>

          <section className="tf-card-soft flex flex-col gap-4 p-5 max-sm:p-3" aria-labelledby="compare-summary-title">
            <div>
              <h3 id="compare-summary-title" className="tf-section-title">What changed, in short</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">{summarySentence}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {card('added', changeCount('added'), 'Added', `New in ${newerLabel}`)}
              {card('removed', changeCount('removed'), 'Removed', `No longer in ${newerLabel}`)}
              {card('modified', changeCount('modified'), 'Changed', 'Reworded or updated')}
              {card('same', unchangedSections.length, unchangedSections.length === 1 ? 'Section unchanged' : 'Sections unchanged', 'Same in both versions')}
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-gray-700" aria-label="How to read this">
            <span className="font-semibold">How to read this:</span>
            {(['added', 'removed', 'modified'] as const).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">{tag(t)}{SUMMARY_MEANING[t]}</span>
            ))}
          </div>

          {summaryFilter !== 'all' && (
            <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-gray-700">
              <span>Showing only <strong>{CHANGE_STYLE[summaryFilter].label.toLowerCase()}</strong> lines.</span>
              <button type="button" onClick={() => setSummaryFilter('all')} className="font-semibold text-brand-blue hover:underline">Show all changes</button>
            </div>
          )}

          {sections.map((s) => {
            const items = visible(s);
            const n = s.items.length;
            return (
              <section key={s.title + (s.items[0]?.changeId ?? s.status)} className="tf-card-soft overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-4 py-3">
                  <h4 className="tf-row-title">{s.title}</h4>
                  <div className="flex items-center gap-2">
                    {s.status === 'added' && <span className="tf-badge bg-green-50 text-green-800">New section</span>}
                    {s.status === 'removed' && <span className="tf-badge bg-red-50 text-red-800">Section taken out</span>}
                    <span className="tf-badge bg-blue-50 text-brand-blue">{n} {n === 1 ? 'change' : 'changes'}</span>
                    {n > 0 && (
                      <button type="button" onClick={() => openInDocument(s.items[0].changeId)} className="text-xs font-semibold text-brand-blue hover:underline whitespace-nowrap">
                        See in full resume
                      </button>
                    )}
                  </div>
                </div>
                <ul>
                  {items.map(({ row, changeId }) => {
                    const t = row.type as ChangeType;
                    return (
                      <li key={changeId} className="flex items-start gap-3 border-t border-gray-100 px-4 py-3 first:border-t-0 max-sm:flex-col max-sm:gap-1.5">
                        <span className="w-24 shrink-0 max-sm:w-auto">{tag(t)}</span>
                        <div className="min-w-0 flex-1 text-sm leading-relaxed [overflow-wrap:anywhere]">
                          {t === 'modified' ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div className="rounded-lg border border-red-200 bg-red-50/40 px-3 py-2">
                                <p className="mb-0.5 text-2xs font-bold uppercase tracking-wide text-red-800">Before</p>
                                <EditedWords older={row.left ?? ''} newer={row.right ?? ''} show="older" />
                              </div>
                              <div className="rounded-lg border border-green-200 bg-green-50/40 px-3 py-2">
                                <p className="mb-0.5 text-2xs font-bold uppercase tracking-wide text-green-800">After</p>
                                <EditedWords older={row.left ?? ''} newer={row.right ?? ''} show="newer" />
                              </div>
                            </div>
                          ) : t === 'added' ? (
                            <p className="font-medium text-green-900">{row.right}</p>
                          ) : (
                            <p className="text-red-800 line-through decoration-red-400">{row.left}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {summaryFilter === 'all' && unchangedSections.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
              <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
              <p><span className="font-semibold">No changes in:</span> {joinList(unchangedSections.map((s) => s.title))}</p>
            </div>
          )}

          <p className="px-1 text-xs text-gray-500">Compares the text read from each file. Fonts, layout and formatting are not compared.</p>
        </div>
      </div>
    );
  };

  return (
    <ModalA11y><div className={`fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center max-sm:items-end max-sm:p-0 ${zIndexClassName} p-3 sm:p-4`}>
      <div className={`max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none bg-white rounded-2xl shadow-2xl w-full ${showSummary ? 'max-w-5xl' : view === 'side-by-side' ? 'max-w-7xl' : 'max-w-4xl'} h-[85dvh] max-sm:h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden transition-all duration-300`}>
        {/* Stacks below sm: title + view toggle + diff counts in one row
            pushed the close button off a phone screen. On phones the close
            button is pinned to the top-right corner (`relative` here). */}
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 bg-gray-50 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0 max-sm:pr-10">
            <div className="w-10 h-10 rounded-xl bg-brand-blue hidden sm:flex items-center justify-center shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
              <History className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="tf-section-title sm:text-lg tracking-tight">{title || 'Version Comparison'}</h2>
              <p className="tf-meta sm:text-sm">
                {subtitle || `${olderLabel} vs ${newerLabel}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 max-sm:gap-2">
            {!unreadable && (<>
            <div className="flex bg-slate-100 rounded-lg p-0.5">
              {enhanced && (
                <button
                  onClick={() => setSummaryOpen(true)}
                  className={`px-3 max-sm:px-2.5 py-1.5 text-xs rounded-md transition-colors font-medium whitespace-nowrap ${
                    showSummary
                      ? 'bg-white text-brand-blue shadow-sm shadow-brand-blue/10 ring-1 ring-brand-blue/15'
                      : 'text-gray-500 hover:text-brand-blue'
                  }`}
                >
                  Summary
                </button>
              )}
              <button
                onClick={() => { setViewMode('side-by-side'); setSummaryOpen(false); }}
                className={`px-3 max-sm:px-2.5 py-1.5 text-xs rounded-md transition-colors font-medium whitespace-nowrap ${
                  viewMode === 'side-by-side' && !showSummary
                    ? 'bg-white text-brand-blue shadow-sm shadow-brand-blue/10 ring-1 ring-brand-blue/15'
                    : 'text-gray-500 hover:text-brand-blue'
                }`}
              >
                Side by Side
              </button>
              <button
                onClick={() => { setViewMode('unified'); setSummaryOpen(false); }}
                className={`px-3 max-sm:px-2.5 py-1.5 text-xs rounded-md transition-colors font-medium whitespace-nowrap ${
                  viewMode === 'unified' && !showSummary
                    ? 'bg-white text-brand-blue shadow-sm shadow-brand-blue/10 ring-1 ring-brand-blue/15'
                    : 'text-gray-500 hover:text-brand-blue'
                }`}
              >
                Unified
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {highlightMode === 'matches' ? (
                <>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-200 rounded-full text-green-700">
                    <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                    {matchedCount} matching
                  </span>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-full text-amber-700">
                    <span className="w-2 h-2 bg-amber-500 rounded-full"></span>
                    {differingCount} different
                  </span>
                </>
              ) : showSummary ? null : enhanced ? (
                /* Say what each number counts, count edits on their own, and
                   jump to the first change of that kind. */
                shownChangeTypes.map((t) => {
                  const n = changeCount(t);
                  const [tone, dot] = t === 'added' ? ['bg-green-50 border-green-200 text-green-700', 'bg-green-500']
                    : t === 'removed' ? ['bg-red-50 border-red-200 text-red-700', 'bg-red-500']
                    : t === 'moved' ? ['bg-blue-50 border-blue-200 text-blue-700', 'bg-blue-500']
                    : ['bg-amber-50 border-amber-200 text-amber-700', 'bg-amber-500'];
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={n === 0}
                      onClick={() => setCursor(changeTypes.indexOf(t))}
                      title={n ? `Jump to the first ${CHANGE_STYLE[t].label.toLowerCase()} line` : undefined}
                      className={`flex items-center gap-1.5 px-2.5 py-1 border rounded-full whitespace-nowrap enabled:hover:shadow-[inset_0_0_0_1px_currentColor] transition-shadow motion-reduce:transition-none ${tone}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${dot}`}></span>
                      {t === 'added' ? '+' : t === 'removed' ? '−' : ''}{n} {CHANGE_STYLE[t].label.toLowerCase()}
                    </button>
                  );
                })
              ) : (
                <>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-200 rounded-full text-green-700">
                    <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                    +{diff.addedCount}
                  </span>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-50 border border-red-200 rounded-full text-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    −{diff.removedCount}
                  </span>
                </>
              )}
            </div>
            </>)}
            <IconButton bare label="Close"
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors max-sm:absolute max-sm:top-2 max-sm:right-2"
            >
              <X className="w-5 h-5 text-gray-500" />
            </IconButton>
          </div>
        </div>

        {/* What is being compared and what the colours mean, plus the ways
            through the changes: fold the unchanged text away, or step from
            one change to the next. */}
        {showChangeBar && (
          <div className="flex flex-col gap-1.5 px-6 max-sm:px-3 py-2 border-b border-gray-200 bg-white text-xs text-gray-700 flex-shrink-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="flex items-center gap-1.5 min-w-0">
                <Info className="w-4 h-4 shrink-0 text-brand-blue" aria-hidden="true" />
                <span>
                  Changes from <span className="font-semibold">{olderLabel}</span> to <span className="font-semibold">{newerLabel}</span>
                </span>
              </p>
              <div className="flex-1" />
              <label className="inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  className="tf-checkbox"
                  checked={showChangesOnly}
                  onChange={(e) => { setShowChangesOnly(e.target.checked); setOpenedFolds(new Set()); }}
                />
                Show changes only
              </label>
              <div className="inline-flex items-center gap-1 whitespace-nowrap">
                <IconButton bare label="Previous change (K)" onClick={() => setCursor(c => stepChange(c, -1, totalChanges))}
                  className="h-7 w-7 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:border-brand-blue hover:text-brand-blue">
                  <ChevronUp className="w-4 h-4" />
                </IconButton>
                <span className="min-w-[6.5rem] text-center font-medium" aria-live="polite">
                  {cursor < 0 ? plural(totalChanges, 'change') : `Change ${cursor + 1} of ${totalChanges}`}
                </span>
                <IconButton bare label="Next change (J)" onClick={() => setCursor(c => stepChange(c, 1, totalChanges))}
                  className="h-7 w-7 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:border-brand-blue hover:text-brand-blue">
                  <ChevronDown className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Colour key">
              {shownChangeTypes.map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <ChangeMark type={t} />
                  <span className="font-semibold">{CHANGE_STYLE[t].label}</span>
                  <span className="text-gray-500">{CHANGE_MEANING[t]}</span>
                </span>
              ))}
              <span className="text-gray-500">No colour = unchanged</span>
            </div>
          </div>
        )}

        {/* Phones: ONE scroll for the whole body. With the cards, the banner and
            the pane headers each in fixed slices of a phone-height popup, the
            document was left a strip a few lines tall. Below sm the body
            scrolls as a page instead — cards, banner, then the full document —
            and every inner scroller is released (`max-sm:overflow-visible`,
            `max-sm:h-auto`). From sm the panes scroll on their own as before. */}
        <div className="flex-1 overflow-hidden max-sm:overflow-y-auto bg-gray-100 flex flex-col min-h-0">
          {/* The two versions being compared, described in full — same cards the
              host shows when a single version is opened on its own. Older left,
              newer right, matching the diff panes below. */}
          {(older.card || newer.card) && (
            <div className="tf-grid-split flex-shrink-0 p-3 max-sm:p-2 border-b border-gray-200 bg-gray-50 dark:bg-slate-950 dark:border-slate-700 max-h-[35%] max-sm:max-h-none overflow-y-auto max-sm:overflow-visible">
              {older.card}
              {newer.card}
            </div>
          )}
          {/* Sits with the description cards, above the document and outside
              its scroller, so it stays in view while the document is read. */}
          {isUnchanged && (
            <div className="flex-shrink-0 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-4 py-2.5 max-sm:px-3 max-sm:py-2 max-sm:text-center border-b border-green-200 bg-green-50">
              <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
              <p className="text-sm font-medium text-green-800">No changes detected</p>
              <p className="text-xs text-green-700">
                {shouldRenderMarkdown
                  ? 'Content is identical between these versions.'
                  : 'The text is the same. File type, layout, spacing, capital letters and punctuation are not compared.'}
              </p>
            </div>
          )}
          {mostlyDifferent && (
            <div role="status" className="flex-shrink-0 flex items-start justify-center gap-2 px-4 py-2.5 max-sm:px-3 max-sm:py-2 border-b border-amber-200 bg-amber-50">
              <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-600 flex-shrink-0" aria-hidden="true" />
              <p className="text-xs text-amber-800">
                <span className="font-semibold">Most of the text is different.</span>
                {' '}This looks like a rewritten or a different resume rather than a few edits — check that both belong to the same candidate.
              </p>
            </div>
          )}
          <div className="flex-1 overflow-hidden max-sm:flex-none max-sm:overflow-visible">
          {!hasContent ? (
            <div className="text-center text-gray-500 py-12">
              <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p>Extracted text not available for comparison.</p>
            </div>
          ) : enhanced ? (
            showSummary ? renderSummary() : view === 'side-by-side' ? renderEnhancedSideBySide() : renderEnhancedUnified()
          ) : view === 'side-by-side' ? (
            /* Phones: the two versions stack (older above, newer below), each
               at full width, instead of two unreadably narrow columns. */
            <div className="flex max-sm:flex-col h-full max-sm:h-auto gap-0">
              <div className="flex-1 max-sm:flex-none flex flex-col border-r max-sm:border-r-0 max-sm:border-b border-gray-300 min-w-0 min-h-0">
                <div className="px-4 max-sm:px-3 py-2.5 max-sm:py-2 bg-red-50 border-b border-gray-200 flex-shrink-0">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span className="w-2 h-2 bg-red-400 rounded-full flex-shrink-0"></span>
                    <span className="text-sm max-sm:text-xs font-semibold text-red-800">{olderLabel}</span>
                    <span className="text-xs text-red-600 ml-1">(older)</span>
                  </div>
                  <p className="text-xs text-red-600 mt-0.5 truncate">{older.name}</p>
                </div>
                <div ref={leftPaneRef} onScroll={handlePaneScroll('left')} className="flex-1 overflow-y-auto max-sm:overflow-visible p-4 max-sm:p-2">
                  {older.unavailable ?? (
                  <div className="tf-panel p-5 max-sm:p-3">
                    {unreadable
                      ? olderText.split('\n').map((text, idx) => renderDiffLine({ text, type: 'unchanged' }, idx, 'left', true))
                      : isMatchesMode
                      ? olderMatchLines.map((line, idx) => renderDiffLine(line, idx, 'left'))
                      : sidePairs.map((pair, idx) => renderDiffLine(pair.left, idx, 'left'))}
                  </div>
                  )}
                </div>
              </div>
              <div className="flex-1 max-sm:flex-none flex flex-col min-w-0 min-h-0">
                <div className="px-4 max-sm:px-3 py-2.5 max-sm:py-2 bg-green-50 border-b border-gray-200 flex-shrink-0">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span className="w-2 h-2 bg-green-400 rounded-full flex-shrink-0"></span>
                    <span className="text-sm max-sm:text-xs font-semibold text-green-800">{newerLabel}</span>
                    <span className="text-xs text-green-600 ml-1">(newer)</span>
                  </div>
                  <p className="text-xs text-green-600 mt-0.5 truncate">{newer.name}</p>
                </div>
                <div ref={rightPaneRef} onScroll={handlePaneScroll('right')} className="flex-1 overflow-y-auto max-sm:overflow-visible p-4 max-sm:p-2">
                  {newer.unavailable ?? (
                  <div className="tf-panel p-5 max-sm:p-3">
                    {unreadable
                      ? newerText.split('\n').map((text, idx) => renderDiffLine({ text, type: 'unchanged' }, idx, 'right', true))
                      : isMatchesMode
                      ? newerMatchLines.map((line, idx) => renderDiffLine(line, idx, 'right'))
                      : sidePairs.map((pair, idx) => renderDiffLine(pair.right, idx, 'right'))}
                  </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full max-sm:h-auto overflow-y-auto max-sm:overflow-visible p-6 max-sm:p-2">
              <div className="tf-card-soft p-8 max-sm:p-3 max-w-3xl mx-auto">
                {shouldRenderMarkdown ? diff.lines.map((line, idx) => (
                  renderMarkdownDiffLine(line, idx, 'unified')
                )) : diff.lines.map((line, idx) => {
                  const trimmed = line.text.trim();
                  if (!trimmed) return <div key={idx} className="h-3" />;

                  if (isSectionHeader(trimmed)) {
                    return (
                      <h3 key={idx} className="tf-section-title mt-5 mb-2 pb-1 border-b border-gray-300 uppercase tracking-wide">
                        {trimmed}
                      </h3>
                    );
                  }

                  const highlightClass = highlightMode === 'matches'
                    ? (line.type === 'unchanged' ? 'bg-green-100 border-l-4 border-green-500 pl-3' : 'bg-amber-50 border-l-4 border-amber-400 pl-3')
                    : line.type === 'added'
                      ? 'bg-green-100 border-l-4 border-green-500 pl-3'
                      : line.type === 'removed'
                        ? 'bg-red-50 border-l-4 border-red-400 pl-3 line-through opacity-70'
                        : '';

                  const textColor = highlightMode === 'matches'
                    ? (line.type === 'unchanged' ? 'text-green-900' : 'text-amber-900')
                    : line.type === 'added'
                      ? 'text-green-900'
                      : line.type === 'removed'
                        ? 'text-red-700'
                        : 'text-gray-800';

                  if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
                    return (
                      <p key={idx} className={`text-sm leading-relaxed pl-4 mb-0.5 rounded ${highlightClass} ${textColor}`}>
                        {trimmed}
                      </p>
                    );
                  }

                  return (
                    <p key={idx} className={`text-sm leading-relaxed mb-0.5 rounded ${highlightClass} ${textColor}`}>
                      {trimmed}
                    </p>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div></ModalA11y>
  );
}
