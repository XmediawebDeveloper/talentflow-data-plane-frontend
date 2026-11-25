'use client';

import { useRef, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { Upload, Download, FileSpreadsheet, FileText, CheckCircle2, AlertCircle, RotateCcw } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import api from '@/lib/services/api';
import { exportRowsToCSV } from '@/lib/utils/exportUtils';
import { toast } from '@/components/ui/enhanced-toast';

type AnswerType = 'text' | 'yes_no';
interface ParsedRow { question: string; answerType: AnswerType }

/** Most rows one import takes. */
const MAX_ROWS = 200;
/** Questions sent at once while importing. */
const PARALLEL = 4;

export const ANSWER_TYPE_LABEL: Record<AnswerType, string> = { text: 'Text Answer', yes_no: 'Yes / No' };

/** "Yes / No", "yes_no", "Y/N", "Yes or No" … → yes_no; anything else (blank, "Text") → text. */
const toAnswerType = (raw: unknown): AnswerType => {
  const v = String(raw ?? '').toLowerCase().replace(/[\s_/\-]+/g, '');
  return /^(yesno|yesorno|yn|yesnoneedtoexplainmore|boolean)$/.test(v) || (v.includes('yes') && v.includes('no')) ? 'yes_no' : 'text';
};

/* A minimal CSV reader (quoted fields, doubled quotes) — as ExtraCandidatesInput's. */
const parseCsvRows = (text: string): string[][] => {
  const parseRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
      } else if (ch === ',' && !quoted) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  return text.replace(/^﻿/, '').trim().split(/\r?\n/).filter((l) => l.trim()).map(parseRow);
};

/** Question + Answer Type columns found by their header (any order); without a header
 *  row, column 1 is the question and column 2 the answer type. */
const rowsToQuestions = (rows: unknown[][]): { parsed: ParsedRow[]; empty: number } => {
  const cells = rows.map((r) => (r ?? []).map((c) => String(c ?? '').trim()));
  const header = cells[0]?.map((c) => c.toLowerCase()) ?? [];
  let qCol = header.findIndex((h) => h.includes('question'));
  let tCol = header.findIndex((h) => h.includes('type') || h.includes('answer') || h.includes('category'));
  const hasHeader = qCol >= 0;
  if (!hasHeader) { qCol = 0; tCol = 1; }
  const parsed: ParsedRow[] = [];
  let empty = 0;
  for (const row of hasHeader ? cells.slice(1) : cells) {
    const question = (row[qCol] ?? '').replace(/\s+/g, ' ').trim();
    if (!question) { empty += 1; continue; }
    parsed.push({ question, answerType: toAnswerType(tCol >= 0 ? row[tCol] : '') });
  }
  return { parsed, empty };
};

interface Preview {
  fileName: string;
  ready: ParsedRow[];
  duplicates: number;
  empty: number;
  overLimit: number;
}

/**
 * Import HR questions from a CSV / Excel sheet (Question, Answer Type). Rows already in
 * the bank (same text) or repeated in the file are skipped; the rest are added one by
 * one through the same endpoint Add Question uses.
 */
export default function HRQuestionImportDialog({
  open,
  onClose,
  existingQuestions,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  /** Question texts already in the bank — for skipping duplicates. */
  existingQuestions: string[];
  /** After at least one question was added (reload the list). */
  onImported: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const importing = progress !== null;

  const reset = () => { setPreview(null); if (fileRef.current) fileRef.current.value = ''; };
  const close = () => { if (importing) return; reset(); onClose(); };

  const downloadTemplate = () => {
    exportRowsToCSV(
      ['Question', 'Answer Type'],
      [
        ['Tell me about yourself.', 'Text Answer'],
        ['Are you willing to relocate?', 'Yes / No'],
        ['Why do you want to join our company?', 'Text Answer'],
      ],
      'hr-questions-template',
    );
  };

  const readFile = async (file: File) => {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      toast.error({ title: 'Use a .csv, .xlsx or .xls file', description: 'With a Question column, and optionally an Answer Type column.' });
      return;
    }
    setReading(true);
    try {
      let rows: unknown[][];
      if (file.name.toLowerCase().endsWith('.csv')) {
        rows = parseCsvRows(await file.text());
      } else {
        // Either [{ sheet, data }] (every sheet) or Row[][] (one sheet) — first sheet only.
        const raw = (await readXlsxFile(file)) as unknown;
        rows = Array.isArray(raw) && raw.length && !Array.isArray(raw[0]) && typeof raw[0] === 'object' && raw[0] !== null && 'data' in (raw[0] as object)
          ? ((raw as { data: unknown[][] }[])[0]?.data ?? [])
          : (raw as unknown[][]);
      }
      const { parsed, empty } = rowsToQuestions(rows);
      const seen = new Set(existingQuestions.map((q) => q.trim().toLowerCase()));
      const fresh: ParsedRow[] = [];
      let duplicates = 0;
      for (const r of parsed) {
        const key = r.question.toLowerCase();
        if (seen.has(key)) { duplicates += 1; continue; }
        seen.add(key);
        fresh.push(r);
      }
      setPreview({
        fileName: file.name,
        ready: fresh.slice(0, MAX_ROWS),
        duplicates,
        empty,
        overLimit: Math.max(0, fresh.length - MAX_ROWS),
      });
    } catch {
      toast.error({ title: "Couldn't read that file", description: 'Check it is a valid CSV or Excel sheet and try again.' });
    } finally {
      setReading(false);
    }
  };

  const runImport = async () => {
    if (!preview || preview.ready.length === 0) return;
    const queue = [...preview.ready];
    let added = 0;
    let failed = 0;
    setProgress({ done: 0, total: queue.length });
    const worker = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        try {
          await api.post('/hr-question-bank', { question_text: r.question, answer_type: r.answerType, correct_answer: null });
          added += 1;
        } catch {
          failed += 1;
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
    setProgress(null);
    if (added > 0) {
      toast.success({ title: `Imported ${added} question${added === 1 ? '' : 's'}`, description: failed ? `${failed} couldn't be added — try those again.` : undefined });
      onImported();
    } else {
      toast.error({ title: "Couldn't import the questions", description: 'Please try again.' });
    }
    reset();
    onClose();
  };

  const readyCount = preview?.ready.length ?? 0;
  const textCount = preview?.ready.filter((r) => r.answerType === 'text').length ?? 0;

  return (
    <AppModal
      open={open}
      onCancel={close}
      cancelDisabled={importing}
      size="md"
      mobileSheet
      tone="plain"
      icon={<Upload className="h-5 w-5 text-brand-blue" />}
      title="Import Questions"
      subtitle="Add many HR questions at once from a CSV or Excel sheet"
      actions={preview ? [
        { label: 'Choose another file', variant: 'secondary', onClick: reset, disabled: importing, icon: <RotateCcw className="h-4 w-4" /> },
        {
          label: importing ? `Importing ${progress?.done ?? 0} / ${progress?.total ?? 0}…` : `Import ${readyCount} question${readyCount === 1 ? '' : 's'}`,
          onClick: runImport,
          disabled: readyCount === 0 || importing,
          loading: importing,
          icon: <Upload className="h-4 w-4" />,
        },
      ] : undefined}
    >
      <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" aria-label="Choose a sheet of questions"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); }} />

      {!preview ? (
        <div className="space-y-3">
          {/* Format */}
          <div className="rounded-lg border border-gray-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
            <p className="tf-label mb-1">Sheet format</p>
            <ul className="space-y-0.5 tf-meta">
              <li><b className="font-semibold text-gray-800 dark:text-slate-200">Question</b> — the question text (required).</li>
              <li><b className="font-semibold text-gray-800 dark:text-slate-200">Answer Type</b> — <i>Text Answer</i> or <i>Yes / No</i>. Blank means Text Answer.</li>
            </ul>
            <p className="mt-1.5 tf-hint">Up to {MAX_ROWS} questions per file. Questions already in the bank are skipped.</p>
            <button type="button" onClick={downloadTemplate}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-brand-blue hover:underline">
              <Download className="h-4 w-4" /> Download template (CSV)
            </button>
          </div>

          {/* Drop / choose */}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void readFile(f); }}
            disabled={reading}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand-blue/25 bg-brand-blue/[0.03] px-4 py-6 text-center transition-colors hover:border-brand-cyan/50 hover:bg-brand-blue/[0.06] disabled:opacity-60 dark:border-slate-700"
          >
            <FileSpreadsheet className="h-7 w-7 text-brand-blue" aria-hidden="true" />
            <span className="tf-row-title">{reading ? 'Reading the file…' : 'Drop your sheet here'}</span>
            <span className="tf-meta">or <span className="font-medium text-brand-blue">click to browse</span> · .csv, .xlsx, .xls</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Summary */}
          <div className="rounded-lg border border-gray-200 p-3 dark:border-slate-700">
            <p className="tf-row-title flex items-center gap-1.5 truncate" title={preview.fileName}>
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden="true" />
              <span className="truncate">{preview.fileName}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 font-medium text-success-strong">
                <CheckCircle2 className="h-3 w-3" /> {readyCount} ready
              </span>
              {readyCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-gray-700 dark:bg-slate-800 dark:text-slate-300">
                  {textCount} Text · {readyCount - textCount} Yes / No
                </span>
              )}
              {preview.duplicates > 0 && (
                <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-warning-strong">{preview.duplicates} already in the bank / repeated — skipped</span>
              )}
              {preview.empty > 0 && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700 dark:bg-slate-800 dark:text-slate-300">{preview.empty} empty row{preview.empty === 1 ? '' : 's'} skipped</span>
              )}
              {preview.overLimit > 0 && (
                <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-warning-strong">{preview.overLimit} over the {MAX_ROWS} limit — not imported</span>
              )}
            </div>
          </div>

          {/* Rows */}
          {readyCount > 0 ? (
            <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
              {preview.ready.map((r, i) => (
                <li key={i} className="flex items-start gap-2 px-3 py-2">
                  {r.answerType === 'yes_no'
                    ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-orange-deep" aria-hidden="true" />
                    : <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-blue" aria-hidden="true" />}
                  <span className="min-w-0 flex-1 break-words text-sm text-gray-800 dark:text-slate-200">{r.question}</span>
                  <span className="shrink-0 tf-hint">{ANSWER_TYPE_LABEL[r.answerType]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-start gap-2 rounded-lg bg-warning-subtle px-3 py-2.5 text-sm text-warning-strong">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Nothing new to import — every question in this file is already in the bank, or the file has no Question column.
            </div>
          )}
        </div>
      )}
    </AppModal>
  );
}
