import * as React from 'react';
import { cn } from './utils';

/**
 * A From / To (or Min / Max) pair in a filter panel or the More Filters popup,
 * kept on ONE row at every width: the pair takes the grid's whole row and lays
 * its two fields side by side, half each.
 *
 * As two separate grid cells the pair split up — on phones (one column) To
 * always sat under From, and in a two-column grid a pair that started in the
 * right-hand column wrapped To onto the next row.
 *
 *   <FilterRangeRow>
 *     <div><label …>Posted From</label><DateField … /></div>
 *     <div><label …>Posted To</label><DateField … /></div>
 *   </FilterRangeRow>
 */
export function FilterRangeRow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('col-span-full grid grid-cols-2 gap-3 [&>*]:min-w-0', className)}>
      {children}
    </div>
  );
}
