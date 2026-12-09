'use client';

import type { ReactNode } from 'react';
import { Columns3 } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';

export interface AttemptCompareColumn {
  number: number;
  isLatest?: boolean;
  isCurrent?: boolean;
}

export interface AttemptCompareRow {
  label: string;
  /** One value per column, in the columns' order; null shows as "—". */
  values: Array<ReactNode | null>;
}

/**
 * Side-by-side view of a re-shared candidate's attempts — shared by AI Assessments
 * and AI Interviews. Each module builds the rows (score, rounds/skills, proctoring,
 * duration, how it ended) from its own attempt data.
 */
export default function AttemptCompareModal({
  open,
  onClose,
  columns,
  rows,
  note,
}: {
  open: boolean;
  onClose: () => void;
  columns: AttemptCompareColumn[];
  rows: AttemptCompareRow[];
  /** e.g. why an attempt is missing from the comparison. */
  note?: string;
}) {
  if (!open) return null;
  return (
    <AppModal
      open
      size="lg"
      mobileSheet
      icon={<Columns3 className="h-5 w-5" />}
      title="Compare attempts"
      onCancel={onClose}
      cancelLabel="Close"
      actions={[]}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="py-2 pr-3 text-left tf-th">&nbsp;</th>
              {columns.map((c) => (
                <th key={c.number} className={`py-2 px-3 text-left tf-th ${c.isCurrent ? 'text-brand-blue' : ''}`}>
                  Attempt {c.number}
                  {c.isLatest ? ' · Latest' : ''}
                  {c.isCurrent ? ' (on screen)' : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-gray-100 align-top">
                <th scope="row" className="py-2 pr-3 text-left font-medium text-gray-700 whitespace-nowrap">{r.label}</th>
                {r.values.map((v, i) => (
                  <td key={i} className={`py-2 px-3 text-gray-900 ${columns[i]?.isCurrent ? 'bg-brand-blue/5' : ''}`}>{v ?? <span className="text-gray-500">—</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-3 tf-hint">{note}</p>}
    </AppModal>
  );
}
