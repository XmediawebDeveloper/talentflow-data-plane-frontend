'use client';

/* Team Chat — the message list: own right / others left, sender name +
   avatar in teams, date separators, replies, edits, forwards, @mentions,
   attachments, reactions and the per-message actions. Text shows the
   composer's formatting (**bold**, _italic_, lists, links). */

import { Fragment, forwardRef, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle, Check, CheckCheck, ChevronDown, Clock, Copy, CornerUpLeft, Download, Forward, ImageOff, Pencil, Pin, PinOff, Plus,
  Smile, SquareCheck, Trash2,
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { Attachment, Conversation, Message, Person } from './types';
import { AttachmentIcon, Avatar, IconBtn, MIN, dayKey, dayLabel, kindLabel, timeOf } from './ui';
import { allPeople, personById } from './people';
import { can } from './permissions';
import { FormattedMessage, plainText } from '@/components/support/desk/format';

export const QUICK_EMOJIS = ['👍', '❤️', '😄', '🎉', '👀', '✅'];
/** Everything else on offer under "+". */
export const MORE_EMOJIS = ['😂', '😊', '😍', '🙏', '🔥', '💯', '🚀', '👏', '🤔', '😮', '😢', '🙌', '💡', '📌', '☕', '⭐'];
/** When this list opened — messages after it are "new" and flash once. */
const openedNow = () => Date.now();

/* The name map and mention pattern, built once per people list (not per message part):
   reused while the same array is registered, and while its ids/names are unchanged. */
let mentionCache: { people: Person[]; key: string; byName: Map<string, Person>; re: RegExp | null } | null = null;
function mentionsFor(people: Person[]) {
  if (mentionCache?.people === people) return mentionCache;
  const key = people.map(p => `${p.id}\u0000${p.name}`).join('\u0001');
  if (mentionCache?.key === key) { mentionCache = { ...mentionCache, people }; return mentionCache; }
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const byName = new Map<string, Person>();
  people.forEach(p => { const n = p.name.trim().toLowerCase(); if (n && !byName.has(n)) byName.set(n, p); });
  const firstOf = (p: Person) => p.name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const firstCount = new Map<string, number>();
  people.forEach(p => { const f = firstOf(p); if (f) firstCount.set(f, (firstCount.get(f) ?? 0) + 1); });
  people.forEach(p => { const f = firstOf(p); if (f && firstCount.get(f) === 1 && !byName.has(f)) byName.set(f, p); });
  const names = [...byName.keys()].map(esc).sort((x, y) => y.length - x.length);
  const re = names.length ? new RegExp(`((?<![\\p{L}\\p{N}_])@(?:${names.join('|')})(?![\\p{L}\\p{N}_]))`, 'giu') : null;
  mentionCache = { people, key, byName, re };
  return mentionCache;
}

/** @Mentions (and a search match) inside a message. Names are matched whole
    (full name first; a first name alone only when it is unambiguous) and with a
    Unicode-aware boundary, so accented and non-Latin names work. */
function renderText(text: string, meId: string, find: string): ReactNode {
  const { byName, re } = mentionsFor(allPeople());
  if (!re) return text;
  // split() with one capture group: odd entries are the mentions.
  return text.split(re).map((part, i) => {
    if (i % 2 === 1) {
      const mentioned = byName.get(part.slice(1).toLowerCase());
      const isMe = mentioned?.id === meId;
      return <span key={i} className={`rounded px-0.5 font-semibold ${isMe ? 'bg-amber-200/80 dark:bg-amber-500/25 text-amber-900' : 'bg-brand-blue/10 text-brand-blue'}`}>{part}</span>;
    }
    const q = find.trim().toLowerCase();
    const at = q ? part.toLowerCase().indexOf(q) : -1;
    if (at < 0) return <span key={i}>{part}</span>;
    return <span key={i}>{part.slice(0, at)}<mark className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-500/40 dark:text-slate-50">{part.slice(at, at + q.length)}</mark>{part.slice(at + q.length)}</span>;
  });
}

function AttachmentCard({ a, mine, onOpen, uploading }: { a: Attachment; mine: boolean; onOpen: (a: Attachment) => void; uploading?: number }) {
  const [broken, setBroken] = useState(false);
  if (a.kind === 'image') {
    return (
      <button type="button" onClick={() => { if (!broken && uploading == null) onOpen(a); }} className="relative block w-60 max-w-full overflow-hidden rounded-xl border border-gray-200 bg-white text-left dark:border-slate-700 dark:bg-slate-900">
        {a.url && !broken
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={a.url} alt={a.name} onError={() => setBroken(true)} className="h-36 w-full object-cover" />
          : broken
            ? <span className="flex h-36 w-full flex-col items-center justify-center gap-1 bg-gray-100 text-xs text-gray-500 dark:bg-slate-800 dark:text-slate-400"><ImageOff className="h-5 w-5" />Image unavailable</span>
            : <span className={`block h-36 bg-gradient-to-br ${a.tint ?? 'from-sky-200 to-indigo-200'}`} />}
        {uploading != null && (
          <span className="absolute inset-x-0 top-0 block h-1 bg-black/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploading} aria-label="Upload progress">
            <span className="block h-full bg-brand-blue transition-[width]" style={{ width: `${uploading}%` }} />
          </span>
        )}
        <span className="flex items-center gap-2 px-3 py-2"><span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-800 dark:text-slate-200">{a.name}</span><span className="shrink-0 text-[11px] text-gray-500">{a.size}</span></span>
      </button>
    );
  }
  return (
    <div className={`flex w-64 max-w-full items-center gap-3 rounded-xl border px-3 py-2.5 ${mine ? 'border-brand-blue/20 bg-white' : 'border-gray-200 bg-white'} dark:border-slate-700 dark:bg-slate-900`}>
      <AttachmentIcon kind={a.kind} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100">{a.name}</span>
        <span className="block text-[11px] text-gray-500">{kindLabel(a.kind)} · {a.size}</span>
      </span>
      <IconBtn label={`Download ${a.name}`} onClick={() => onOpen(a)}><Download className="h-4 w-4" /></IconBtn>
    </div>
  );
}

export interface MessageActions {
  onReact: (m: Message, emoji: string) => void;
  onReply: (m: Message) => void;
  onEdit: (m: Message) => void;
  onForward: (m: Message) => void;
  onPin: (m: Message, value: boolean) => void;
  onCopy: (m: Message) => void;
  onDelete: (m: Message) => void;
  onToggleSelect: (m: Message) => void;
  /** A message that failed to send: send it again (same client id, so no duplicate). */
  onRetry: (m: Message) => void;
  /** A message that failed to send: drop it. */
  onDiscard?: (m: Message) => void;
  /** An image still uploading: stop and drop it. */
  onCancelSend?: (m: Message) => void;
  onOpenAttachment: (a: Attachment) => void;
  onJumpTo: (id: string) => void;
}

const MessageList = forwardRef<HTMLDivElement, {
  c: Conversation;
  me: Person;
  messages: Message[];
  find: string;
  selected: Set<string>;
  /** First unread message (the "New messages" divider). */
  unreadStartId?: string | null;
  reactFor: string | null;
  /** Your favourite emojis (most used first). */
  favEmojis: string[];
  setReactFor: (id: string | null) => void;
  copiedId: string | null;
  highlightId: string | null;
  onScroll: (atBottom: boolean) => void;
  actions: MessageActions;
  /** Who may delete a message (default: the rules in permissions.ts). */
  canDelete?: (m: Message) => boolean;
  /** Whether "Delete" removes it for everyone (else it is "Delete for me"). */
  canDeleteEveryone?: (m: Message) => boolean;
  /** Older messages: still more on the server / being fetched / fetch them. */
  hasMore?: boolean | null;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
}>(function MessageList({ c, me, messages, find, selected, unreadStartId, reactFor, setReactFor, favEmojis, copiedId, highlightId, onScroll, actions, canDelete, canDeleteEveryone, hasMore, loadingOlder, onLoadOlder }, ref) {
  const deletable = (m: Message) => (canDelete ? canDelete(m) : can.delete(me, c, m));
  const [openedAt] = useState(openedNow);
  const [moreEmoji, setMoreEmoji] = useState(false);
  // Long press (touch) opens this message's action sheet.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Roving tabindex: one message row is in the tab order (default: the newest); arrows move between rows.
  const [rowFocus, setRowFocus] = useState<string | null>(null);
  const tabStopId = rowFocus && messages.some(m => m.id === rowFocus) ? rowFocus : messages[messages.length - 1]?.id;
  // New incoming messages are announced through this hidden region — the list itself is not a live region.
  const lastMsg = messages[messages.length - 1];
  const [announced, setAnnounced] = useState<{ id?: string; text: string }>({ id: lastMsg?.id, text: '' });
  if (lastMsg && lastMsg.id !== announced.id) {
    // Derived during render (not an effect): only a NEW last message from someone else is announced.
    const incoming = lastMsg.authorId !== me.id && !lastMsg.deleted && !lastMsg.status;
    const who = lastMsg.authorId === 'system' ? 'System' : personById(lastMsg.authorId).name;
    setAnnounced({
      id: lastMsg.id,
      text: incoming ? `${who}: ${plainText(lastMsg.text) || (lastMsg.attachments?.length ? 'sent an image' : 'new message')}` : announced.text,
    });
  }
  const announcement = announced.text;
  const selecting = selected.size > 0;
  const byId = new Map(c.messages.map(m => [m.id, m]));
  const othersCount = c.memberIds.filter(id => id !== me.id).length;
  const lastOwnId = [...messages].reverse().find(m => m.authorId === me.id && !m.deleted)?.id;

  /* Touch and hold a message (phones / tablets) to select it. A move of more
     than 10px (scrolling) or lifting the finger early cancels it; the tap that
     ends a long press doesn't toggle the selection back. */
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const cancelPress = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };
  const pressProps = (m: Message) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch' || m.deleted || m.status === 'sending' || m.status === 'failed') return;
      cancelPress();
      longPressed.current = false;
      const { clientX: x, clientY: y } = e;
      press.current = {
        x, y,
        timer: setTimeout(() => {
          press.current = null;
          longPressed.current = true;
          navigator.vibrate?.(15);
          // While selecting, a hold toggles the row; otherwise it opens the action sheet.
          if (selected.size > 0) { if (!selected.has(m.id)) actions.onToggleSelect(m); } else setMenuFor(m.id);
        }, 450),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) cancelPress();
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    // No browser "copy / share" menu on the hold.
    onContextMenu: (e: React.MouseEvent) => { if (longPressed.current || press.current) e.preventDefault(); },
  });

  return (
    <div ref={ref} data-msg-scroll onScroll={e => { const el = e.currentTarget; onScroll(el.scrollHeight - el.scrollTop - el.clientHeight < 80); if (el.scrollTop < 80) onLoadOlder?.(); }}
      className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 @min-[768px]:px-5">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
      <style>{'@keyframes chat-fresh{0%{background-color:color-mix(in srgb,var(--brand-blue) 16%,transparent)}100%{background-color:transparent}}.chat-fresh{animation:chat-fresh 3.5s ease-out 1}@media (prefers-reduced-motion: reduce){.chat-fresh{animation:none}}'}</style>
      {messages.length === 0 && (
        <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">
          <span className="text-3xl">💬</span>
          <p className="text-sm font-medium text-gray-700 dark:text-slate-200">{find ? 'No messages match your search' : 'No messages yet'}</p>
          {!find && <p className="tf-meta">Say hello 👋</p>}
        </div>
      )}

      {messages.length > 0 && !find && (
        loadingOlder
          ? <p role="status" className="mb-2 flex items-center justify-center gap-1.5 py-1 text-xs text-gray-500 dark:text-slate-400"><span className="h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-brand-blue" aria-hidden />Loading older…</p>
          : hasMore
            ? <p className="mb-2 text-center"><button type="button" onClick={onLoadOlder} className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">Load older messages</button></p>
            : hasMore === false
              ? <p className="mb-2 py-1 text-center text-[11px] text-gray-500 dark:text-slate-400">Beginning of conversation</p>
              : null
      )}

      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const newDay = !prev || dayKey(prev.at) !== dayKey(m.at);
        const sep = newDay && (
          <div className="my-4 flex items-center gap-3" role="separator">
            <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
            <span className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-900">{dayLabel(m.at)}</span>
            <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
          </div>
        );
        const unreadDivider = m.id === unreadStartId && !find && (
          <div className="my-3 flex items-center gap-3" role="separator" aria-label="New messages">
            <span className="h-px flex-1 bg-brand-blue/50" />
            <span className="rounded-full bg-brand-blue px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">New messages</span>
            <span className="h-px flex-1 bg-brand-blue/50" />
          </div>
        );

        if (m.authorId === 'system') {
          return (
            <div key={m.id}>
              {sep}{unreadDivider}
              <p className="my-3 text-center"><span className="inline-block max-w-full rounded-full bg-gray-100 px-3 py-1 text-[11px] text-gray-600 dark:bg-slate-800 dark:text-slate-300">{m.text} · {timeOf(m.at)}</span></p>
            </div>
          );
        }

        const mine = m.authorId === me.id;
        const author = personById(m.authorId);
        const runPrev = !!prev && !newDay && prev.authorId === m.authorId && m.at - prev.at < 5 * MIN && m.id !== unreadStartId;
        const runNext = !!next && dayKey(next.at) === dayKey(m.at) && next.authorId === m.authorId && next.at - m.at < 5 * MIN && next.id !== unreadStartId;
        const first = !runPrev;
        const last = !runNext;
        const sel = selected.has(m.id);
        const reply = m.replyToId ? byId.get(m.replyToId) : undefined;
        // Original not loaded (older than the latest 50): quote from the server's preview.
        const quote = !reply && m.replyQuote ? m.replyQuote : undefined;
        const readers = m.readBy ?? [];
        const readAll = readers.length >= othersCount && othersCount > 0;
        const pending = m.status === 'sending' || m.status === 'failed';

        const receipt = mine && (
          m.status === 'sending' ? (
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />
              {m.attachments?.length ? `Uploading${m.progress != null ? ` ${m.progress}%` : '…'}` : 'Sending…'}
              {m.attachments?.length && actions.onCancelSend ? <>{' · '}<button type="button" className="font-medium underline" onClick={() => actions.onCancelSend?.(m)}>Cancel</button></> : null}
            </span>
          )
            : m.status === 'failed' ? (
              <span className="inline-flex items-center gap-1 text-destructive"><AlertCircle className="h-3 w-3" />Not sent ·
                <button type="button" className="font-medium underline" onClick={() => actions.onRetry(m)}>Retry</button>
                {actions.onDiscard && <>{' · '}<button type="button" className="font-medium underline" onClick={() => actions.onDiscard?.(m)}>Delete</button></>}</span>
            ) : readers.length === 0 ? <Check className="h-3.5 w-3.5" aria-label="Sent" />
              : <CheckCheck className={`h-3.5 w-3.5 ${readAll ? 'text-brand-blue' : ''}`} aria-label={readAll ? 'Read' : 'Delivered'} />
        );

        return (
          <div key={m.id} id={`msg-${m.id}`}>
            {sep}{unreadDivider}
            <div
              data-msg-row
              tabIndex={m.id === tabStopId ? 0 : -1}
              onFocus={e => { if (e.target === e.currentTarget) setRowFocus(m.id); }}
              onKeyDown={e => {
                if (e.target !== e.currentTarget) return;
                const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0;
                if (!move) return;
                const rows = Array.from(e.currentTarget.closest('[data-msg-scroll]')?.querySelectorAll<HTMLElement>('[data-msg-row]') ?? []);
                const at = rows.indexOf(e.currentTarget);
                const target = rows[Math.max(0, Math.min(rows.length - 1, Number.isFinite(move) ? at + move : move < 0 ? 0 : rows.length - 1))];
                if (target) { e.preventDefault(); target.focus(); }
              }}
              {...pressProps(m)}
              onClick={() => {
                if (longPressed.current) { longPressed.current = false; return; }
                if (selecting && !m.deleted && !pending) actions.onToggleSelect(m);
              }}
              className={`group relative flex gap-2.5 rounded-lg px-1 outline-none transition-colors pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none] ${!mine && m.at > openedAt ? 'chat-fresh' : ''} ${first ? 'mt-3' : 'mt-0.5'} ${mine ? 'flex-row-reverse' : ''} ${selecting && !m.deleted ? 'cursor-pointer' : ''} ${sel ? 'bg-brand-blue/[0.06]' : ''} ${highlightId === m.id ? 'bg-amber-100/70 dark:bg-amber-500/15' : ''}`}
            >
              {selecting && (
                <span className={`mt-2 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${sel ? 'border-brand-blue bg-brand-blue text-white' : 'border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{sel && <Check className="h-3 w-3" />}</span>
              )}
              {!mine && <span className="w-8 shrink-0">{first && <Avatar person={author} size="sm" />}</span>}

              <div className={`flex min-w-0 max-w-[82%] flex-col @min-[768px]:max-w-[72%] ${mine ? 'items-end' : 'items-start'}`}>
                {first && !mine && (
                  <span className="mb-1 flex flex-wrap items-baseline gap-x-1.5 text-xs">
                    {c.kind === 'team' && <span className="font-semibold text-gray-900 dark:text-slate-100">{author.name}</span>}
                    <span className="text-gray-500">{c.kind === 'team' ? '· ' : ''}{timeOf(m.at)}</span>
                  </span>
                )}

                {m.forwardedFrom && <span className="mb-0.5 inline-flex items-center gap-1 text-[11px] italic text-gray-500"><Forward className="h-3 w-3" />Forwarded from {m.forwardedFrom}</span>}

                {m.deleted ? (
                  <span className="rounded-2xl border border-dashed border-gray-300 px-3 py-2 text-sm italic text-gray-500 dark:border-slate-600 dark:text-slate-400">This message was deleted</span>
                ) : (
                  <div className={`group/msg relative flex max-w-full flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    {(m.text || reply) && (
                      <div className={`max-w-full break-words px-3.5 py-2 text-sm leading-relaxed ${
                        mine ? `bg-brand-blue text-white ${first ? 'rounded-2xl rounded-tr-md' : 'rounded-2xl rounded-r-md'}`
                          : `border border-gray-200 bg-white text-gray-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${first ? 'rounded-2xl rounded-tl-md' : 'rounded-2xl rounded-l-md'}`
                      } ${m.pinned ? 'ring-2 ring-amber-300/70' : ''} ${m.status === 'sending' ? 'opacity-70' : ''} ${m.status === 'failed' ? 'ring-2 ring-destructive/50' : ''}`}>
                        {reply && (
                          <button type="button" onClick={e => { e.stopPropagation(); actions.onJumpTo(reply.id); }}
                            className={`mb-1.5 block w-full rounded-lg border-l-2 px-2 py-1 text-left text-xs ${mine ? 'border-white/70 bg-white/15 text-white/90' : 'border-brand-blue bg-brand-blue/5 text-gray-600 dark:text-slate-300'}`}>
                            <span className="block font-semibold">{reply.authorId === me.id ? 'You' : reply.authorId === 'system' ? 'System' : personById(reply.authorId).name}</span>
                            <span className="line-clamp-2">{reply.deleted ? 'Message deleted' : plainText(reply.text) || reply.attachments?.[0]?.name}</span>
                          </button>
                        )}
                        {quote && (
                          <div className={`mb-1.5 block w-full rounded-lg border-l-2 px-2 py-1 text-left text-xs ${mine ? 'border-white/70 bg-white/15 text-white/90' : 'border-brand-blue bg-brand-blue/5 text-gray-600 dark:text-slate-300'}`}>
                            <span className="block font-semibold">{quote.authorId === me.id ? 'You' : quote.authorName}</span>
                            <span className="line-clamp-2">{plainText(quote.text)}</span>
                          </div>
                        )}
                        {m.text && <FormattedMessage text={m.text} renderText={(part, key) => <Fragment key={key}>{renderText(part, me.id, find)}</Fragment>} />}
                      </div>
                    )}
                    {m.attachments?.length ? (
                      <div className={`mt-1 flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
                        {m.attachments.map(a => <AttachmentCard key={a.id} a={a} mine={mine} onOpen={actions.onOpenAttachment} uploading={m.status === 'sending' ? m.progress ?? 0 : undefined} />)}
                      </div>
                    ) : null}

                    {/* ⌄ — shown only while the message is hovered (or the menu is open) */}
                    {!selecting && !pending && (
                      <DropdownMenu modal={false} mobileSheet open={menuFor === m.id} onOpenChange={o => setMenuFor(cur => (o ? m.id : cur === m.id ? null : cur))}>
                        <DropdownMenuTrigger asChild>
                          <button type="button" aria-label="Message options" title="Message options"
                            className={`absolute top-1 z-10 inline-flex h-4.5 w-4.5 items-center justify-center rounded-full opacity-0 shadow-sm transition-opacity motion-reduce:transition-none focus-visible:opacity-100 group-hover/msg:opacity-100 data-[state=open]:opacity-100 pointer-coarse:h-8 pointer-coarse:w-8 pointer-coarse:opacity-100 ${mine ? 'right-1' : 'left-1'} ${
                              mine && m.text ? 'bg-brand-blue text-white ring-1 ring-white/30 hover:brightness-110' : 'border border-gray-200 bg-white text-gray-600 hover:text-gray-900 dark:border-slate-700 dark:bg-slate-900'
                            }`}>
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align={mine ? 'end' : 'start'} className="w-48">
                          {can.send(me, c) && <DropdownMenuItem onSelect={() => actions.onReply(m)}><CornerUpLeft className="h-4 w-4 text-menu-icon-share" />Reply</DropdownMenuItem>}
                          {can.forward() && <DropdownMenuItem onSelect={() => actions.onForward(m)}><Forward className="h-4 w-4 text-menu-icon-share" />Forward</DropdownMenuItem>}
                          {can.edit(me, m) && !c.archived && m.text && <DropdownMenuItem onSelect={() => actions.onEdit(m)}><Pencil className="h-4 w-4 text-menu-icon-edit" />Edit</DropdownMenuItem>}
                          {m.text && <DropdownMenuItem onSelect={() => actions.onCopy(m)}>{copiedId === m.id ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-menu-icon-download" />}{copiedId === m.id ? 'Copied' : 'Copy text'}</DropdownMenuItem>}
                          {can.pin(me, c) && <DropdownMenuItem onSelect={() => actions.onPin(m, !m.pinned)}>{m.pinned ? <PinOff className="h-4 w-4 text-menu-icon-archive" /> : <Pin className="h-4 w-4 text-menu-icon-archive" />}{m.pinned ? 'Unpin' : 'Pin'}</DropdownMenuItem>}
                          <DropdownMenuItem onSelect={() => actions.onToggleSelect(m)}><SquareCheck className="h-4 w-4 text-menu-icon-secondary" />Select</DropdownMenuItem>
                          {deletable(m) && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-destructive" onSelect={() => actions.onDelete(m)}><Trash2 className="h-4 w-4" />{canDeleteEveryone ? (canDeleteEveryone(m) ? 'Delete' : 'Delete for me') : 'Delete'}</DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                )}

                {m.reactions.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {m.reactions.map(r => {
                      const minePick = r.userIds.includes(me.id);
                      return (
                        <button key={r.emoji} type="button" onClick={e => { e.stopPropagation(); actions.onReact(m, r.emoji); }}
                          title={r.userIds.map(id => (id === me.id ? 'You' : personById(id).name)).join(', ')}
                          className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs ${minePick ? 'border-brand-blue/40 bg-brand-blue/10 text-brand-blue' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-500'}`}>
                          <span>{r.emoji}</span><span className="tabular-nums">{r.userIds.length}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Meta on the last of a run: You · time ✓✓, edited, pinned */}
                {(last || pending) && !m.deleted && (
                  <span className={`mt-1 flex flex-wrap items-center gap-1 text-[11px] text-gray-500 ${mine ? 'justify-end' : ''}`}>
                    {mine && <span>You · {timeOf(m.at)}</span>}
                    {!mine && !first && <span>{timeOf(m.at)}</span>}
                    {m.editedAt && <span>· edited</span>}
                    {m.pinned && <Pin className="h-3 w-3 text-amber-500" aria-label="Pinned" />}
                    {receipt}
                    {mine && m.id === lastOwnId && c.kind === 'team' && readers.length > 0 && (
                      <span title={readers.map(id => personById(id).name).join(', ')}>· Seen by {readAll ? 'everyone' : readers.length}</span>
                    )}
                  </span>
                )}
              </div>

              {/* 😊 — beside the message, only while it is hovered: your favourite emojis */}
              {!selecting && !m.deleted && !pending && (
                <div className={`relative self-center ${reactFor === m.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100'} transition-opacity`}>
                  <IconBtn label="React" className="pointer-coarse:h-8 pointer-coarse:w-8" active={reactFor === m.id} onClick={() => { setReactFor(reactFor === m.id ? null : m.id); setMoreEmoji(false); }}><Smile className="h-4 w-4" /></IconBtn>
                  {reactFor === m.id && (
                    <div className={`absolute bottom-9 z-20 w-max max-w-[16rem] rounded-2xl border border-gray-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900 ${mine ? 'right-0' : 'left-0'}`}>
                      <div className="flex items-center gap-0.5">
                        {favEmojis.map(e => (
                          <button key={e} type="button" onClick={() => { actions.onReact(m, e); setReactFor(null); }} title={`React ${e}`}
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-lg hover:scale-110 hover:bg-gray-100 dark:hover:bg-slate-800 ${m.reactions.some(r => r.emoji === e && r.userIds.includes(me.id)) ? 'bg-brand-blue/10' : ''}`}>{e}</button>
                        ))}
                        <button type="button" onClick={() => setMoreEmoji(v => !v)} aria-expanded={moreEmoji} aria-label="More emojis" title="More emojis"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"><Plus className="h-4 w-4" /></button>
                      </div>
                      {moreEmoji && (
                        <div className="mt-1 grid grid-cols-8 gap-0.5 border-t border-gray-100 pt-1 dark:border-slate-700">
                          {MORE_EMOJIS.map(e => (
                            <button key={e} type="button" onClick={() => { actions.onReact(m, e); setReactFor(null); }} className="flex h-7 w-7 items-center justify-center rounded-md text-base hover:bg-gray-100 dark:hover:bg-slate-800">{e}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {(c.typingIds ?? []).filter(id => id !== me.id).length > 0 && !find && (() => {
        const who = personById(c.typingIds!.find(id => id !== me.id)!);
        return (
          <div className="mt-3 flex items-center gap-2.5 px-1">
            <span className="w-8 shrink-0"><Avatar person={who} size="sm" /></span>
            <span className="inline-flex items-center gap-1 rounded-2xl border border-gray-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
              {[0, 150, 300].map(d => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
            </span>
            <span className="text-xs text-gray-500 dark:text-slate-400">{who.name.split(' ')[0]} is typing…</span>
          </div>
        );
      })()}
    </div>
  );
});

export default MessageList;
