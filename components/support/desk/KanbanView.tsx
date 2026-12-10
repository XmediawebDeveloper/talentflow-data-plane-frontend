'use client';

/* Support desk — Kanban view: one column per status (Open → In progress →
   Resolved → Closed), the first 100 tickets by last update. Each card shows
   priority, category, requester / assignee and who owes a reply; its menu
   has the actions this area allows. A card opens the ticket in the drawer. */

import { useState } from 'react';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { MoreVertical, Paperclip, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ListToolbar from '@/components/ui/list-toolbar';
import NameAvatar from '@/components/ui/name-avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { STATUSES, can, type Scope, type Status, type Ticket } from './model';
import type { Desk } from './useDesk';
import {
  CategoryTag, EmptyState, ErrorState, FilterFields, ForwardedTag, LoadingRows, PriorityBadge, STATUS_STYLE, StatusGlyph, UnassignedTag, WaitingTag, timeAgo,
  clearedFilters, countActiveFilters, useConfirmedActions,
} from './ui';

const COLUMN_HINT: Record<Status, string> = {
  'open': 'New — waiting to be picked up',
  'in-progress': 'Being worked on',
  'resolved': 'Fixed — waiting for confirmation',
  'closed': 'Done',
};

const CARD_DRAG_TYPE = 'support-ticket-card';
interface CardDragItem { id: string; status: Status }
type MenuItem = { key: string; label: string; run: () => unknown };

export default function KanbanView({ desk, scope, onNew, onForward }: { desk: Desk; scope: Scope; onNew: () => void; onForward: (t: Ticket) => void }) {
  const { filters: f, setFilters, stats } = desk;
  const [hideClosed, setHideClosed] = useState(false);
  const activeCount = countActiveFilters(scope, f, true);
  const columns = STATUSES.filter(s => !(hideClosed && s.value === 'closed'));
  const busy = !!desk.actions.busy;
  const dragEnabled = can.dragStatus(scope);
  const confirmed = useConfirmedActions(desk);
  const filtered = f.q || f.status !== 'all' || f.priority !== 'all' || f.category !== 'all' || f.assignment !== 'all';
  // No tickets at all (whole-scope count, nothing narrowing): no toolbar and no
  // empty columns — one board-level empty state instead.
  const noTicketsYet = desk.statsReady && stats.total === 0 && !filtered && desk.state === 'ready';

  const menuItems = (t: Ticket): MenuItem[] => {
    const done = t.status === 'resolved' || t.status === 'closed';
    return [
      can.assign(scope) && !t.assignee && !done && { key: 'assign', label: 'Assign to me', run: () => desk.actions.assign(t) },
      can.resolve(scope) && !done && { key: 'resolve', label: 'Resolve', run: () => confirmed.resolve(t) },
      can.forward(scope) && !t.forwarded && { key: 'forward', label: 'Forward to support', run: () => onForward(t) },
      can.close(scope) && t.status !== 'closed' && { key: 'close', label: 'Close ticket', run: () => confirmed.close(t) },
      can.reopenFrom(scope, t.status) && { key: 'reopen', label: 'Reopen', run: () => desk.actions.reopen(t) },
    ].filter(Boolean) as MenuItem[];
  };

  const moveCard = (id: string, status: Status) => {
    const t = desk.rows.find(r => r.id === id);
    // The card stays in its column until the server accepts the move (a refused move shows the server's reason).
    if (t && can.moveStatus(scope, t.status, status)) void desk.actions.setStatus(t, status);
  };

  return (
    <div className="space-y-3">
      {/* Search, Filters (priority / category / assignment in the panel — the
          columns already split by status), Reset, Hide closed. */}
      {!noTicketsYet && (
      <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <ListToolbar
          // Fixed-width search: stop the controls stretching into its spare width (uneven gaps) from sm.
          className="mb-0 sm:[&_.tf-tb-controls>*]:!flex-none"
          searchValue={f.q}
          onSearchChange={q => setFilters({ ...f, q })}
          searchDebounceMs={0}
          searchPlaceholder="Filter cards…"
          searchClassName="sm:flex-none sm:w-80 xl:w-[28rem]"
          controlsFollowSearch
          activeFilterCount={activeCount}
          filtersApplied={activeCount > 0}
          onClearFilters={() => setFilters(clearedFilters(f))}
        >
          <FilterFields scope={scope} f={f} onChange={setFilters} hideStatus />
          <label className="flex h-9 items-center gap-2 whitespace-nowrap text-xs text-gray-600 dark:text-slate-300">
            <input type="checkbox" checked={hideClosed} onChange={e => setHideClosed(e.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-[var(--brand-blue)]" />Hide closed
          </label>
          {/* From lg the button sits here; below lg it moves to the bottom bar (thumb reach). */}
          {can.create(scope) && <Button size="sm" className="max-lg:hidden h-9" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button>}
        </ListToolbar>
      </div>
      )}
      {dragEnabled && scope === 'support' && desk.state === 'ready' && !noTicketsYet && (
        <p className="text-xs text-gray-500">Drag a card to Closed to close it, or from Resolved / Closed back to Open to reopen it. In Progress and Resolved are set by the Talent72 support team.</p>
      )}
      {desk.state === 'ready' && desk.total > desk.rows.length && (
        <p className="text-xs text-gray-500">Showing the {desk.rows.length} most recently updated of {desk.total} tickets — use the Table view or the filters to reach the rest.</p>
      )}

      {desk.state === 'loading' ? <div className="rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900"><LoadingRows /></div>
        : desk.state === 'error' ? <div className="rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900"><ErrorState message={desk.error} onRetry={desk.retry} /></div>
        : noTicketsYet ? (
          <div className="rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <EmptyState
              title="No tickets yet"
              hint={scope === 'team' ? 'Requests your team raises show up here.' : 'Tickets you raise show up here.'}
              action={can.create(scope) ? <Button size="sm" className="mt-2" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button> : undefined}
            />
          </div>
        ) : (
          <DndProvider backend={HTML5Backend}>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {columns.map(col => (
                <KanbanColumn
                  key={col.value}
                  status={col.value}
                  label={col.label}
                  cards={desk.rows.filter(t => t.status === col.value)}
                  scope={scope}
                  busy={busy}
                  dragEnabled={dragEnabled}
                  menuItems={menuItems}
                  onOpen={(id, t) => void desk.open(id, t)}
                  onDrop={moveCard}
                />
              ))}
            </div>
          </DndProvider>
        )}

      {/* Phones/tablets: primary action pinned to the bottom, in thumb reach. */}
      {can.create(scope) && (
        <div className="sticky bottom-0 z-10 rounded-xl border border-gray-200 bg-white/95 p-3 backdrop-blur lg:hidden dark:border-slate-700 dark:bg-slate-900/95">
          <Button className="h-11 w-full" icon={<Plus className="h-4 w-4" />} onClick={onNew}>{scope === 'requests' ? 'New request' : 'New ticket'}</Button>
        </div>
      )}
    </div>
  );
}

function KanbanColumn({ status, label, cards, scope, busy, dragEnabled, menuItems, onOpen, onDrop }: {
  status: Status; label: string; cards: Ticket[]; scope: Scope; busy: boolean; dragEnabled: boolean;
  menuItems: (t: Ticket) => MenuItem[]; onOpen: (id: string, t: Ticket) => void; onDrop: (id: string, status: Status) => void;
}) {
  const [{ isOver, canDrop, blocked }, drop] = useDrop<CardDragItem, void, { isOver: boolean; canDrop: boolean; blocked: boolean }>({
    accept: CARD_DRAG_TYPE,
    canDrop: item => can.moveStatus(scope, item.status, status),
    drop: item => onDrop(item.id, status),
    collect: monitor => ({
      isOver: monitor.isOver(),
      canDrop: monitor.canDrop(),
      // Dragging a card from another column over one it can't move to — say why.
      blocked: monitor.isOver() && !monitor.canDrop() && monitor.getItem()?.status !== status,
    }),
  });

  return (
    <section aria-label={label} className="flex w-[290px] shrink-0 flex-col rounded-xl bg-gray-100/70 dark:bg-slate-800/40 xl:w-auto xl:flex-1">
      <span aria-hidden className={`block h-1 rounded-t-xl ${STATUS_STYLE[status].bar}`} />
      <header className="px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-2">
          <StatusGlyph status={status} />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">{label}</h3>
          <span className="rounded-full bg-white px-2 text-[11px] font-semibold tabular-nums text-gray-600 ring-1 ring-gray-200 dark:bg-slate-900 dark:ring-slate-700">{cards.length}</span>
        </div>
        <p className="mt-0.5 text-[11px] text-gray-500">{COLUMN_HINT[status]}</p>
      </header>
      <div ref={(node: HTMLDivElement | null) => { if (dragEnabled) drop(node); }}
        className={`max-h-[620px] min-h-[120px] space-y-2 overflow-y-auto rounded-b-xl px-2 pb-2 transition-colors ${
          isOver && canDrop ? 'bg-brand-blue/10 ring-2 ring-inset ring-brand-blue/40' : ''
        }`}>
        {blocked && (
          <p role="status" className="rounded-lg border border-dashed border-warning-line bg-warning-subtle px-3 py-2 text-center text-xs text-warning-strong">
            {scope === 'support' ? 'You can only close this ticket or reopen it. In Progress and Resolved are set by the Talent72 support team.' : `Can't move this ticket to ${label}.`}
          </p>
        )}
        {cards.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-xs text-gray-500 dark:border-slate-600">No tickets</p>}
        {cards.map(t => (
          <KanbanCard key={t.id} t={t} scope={scope} busy={busy} dragEnabled={dragEnabled} items={menuItems(t)} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function KanbanCard({ t, scope, busy, dragEnabled, items, onOpen }: {
  t: Ticket; scope: Scope; busy: boolean; dragEnabled: boolean; items: MenuItem[]; onOpen: (id: string, t: Ticket) => void;
}) {
  const [{ isDragging }, drag] = useDrag<CardDragItem, void, { isDragging: boolean }>({
    type: CARD_DRAG_TYPE,
    canDrag: dragEnabled && !busy,
    item: { id: t.id, status: t.status },
    collect: monitor => ({ isDragging: monitor.isDragging() }),
  });
  const who = scope === 'team' ? t.requester?.name : t.assignee;

  return (
    <article ref={(node: HTMLElement | null) => { if (dragEnabled) drag(node); }}
      className={`group rounded-lg border border-gray-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900 ${
        dragEnabled ? 'cursor-grab active:cursor-grabbing' : ''} ${isDragging ? 'opacity-40' : ''}`}>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] font-semibold text-brand-blue">#{t.number}</span>
        <PriorityBadge priority={t.priority} />
        {items.length > 0 && (
          <DropdownMenu modal={false} mobileSheet>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={`Actions for #${t.number}`} disabled={busy}
                className="tf-kebab-btn ml-auto opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100">
                <MoreVertical className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="text-xs text-gray-500">Actions</DropdownMenuLabel>
              {items.map(i => <DropdownMenuItem key={i.key} onSelect={() => void i.run()}>{i.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <button type="button" onClick={() => onOpen(t.id, t)} className="mt-1.5 block w-full text-left">
        <span className="line-clamp-2 text-sm font-semibold text-gray-900 hover:text-brand-blue dark:text-slate-100">{t.title}</span>
      </button>
      <div className="mt-2"><CategoryTag scope={t.scope} category={t.category} /></div>
      <div className="mt-2 flex flex-wrap gap-1"><WaitingTag t={t} /><UnassignedTag t={t} /><ForwardedTag t={t} /></div>
      <footer className="mt-2.5 flex items-center gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-500 dark:border-slate-800">
        {who && <NameAvatar name={who} size="xs" />}
        <span className="truncate">{who ?? (scope === 'support' ? 'Talent72 Support' : 'Not assigned')}</span>
        {t.attachments.length > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="h-3 w-3" />{t.attachments.length}</span>}
        <span className="ml-auto shrink-0">{timeAgo(t.updatedAt)}</span>
      </footer>
    </article>
  );
}
