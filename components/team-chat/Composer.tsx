'use client';

/* Team Chat — the composer: reply / edit banners, @mentions, emoji (grouped,
   inserted at the cursor), attachments (`imagesOnly` in live chat; the picked
   File is handed over for upload; a pasted screenshot is attached too), the
   formatting bar shared with the Support reply box (Bold, Italic, lists, link
   — Ctrl/⌘ + B / I), Enter to send, Shift+Enter for a new line. */

import { forwardRef, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AtSign, Bold, CornerUpLeft, Italic, Link2, List, ListOrdered, Lock, Paperclip, Pencil, Send, Smile, Type, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_PANEL_BORDER_CLASS } from '@/lib/constants/menuAnimation';
import { EMOJI_FONT, EMOJI_GROUPS } from '@/components/support/desk/ReplyBox';
import { plainText } from '@/components/support/desk/format';
import type { Attachment, Message, Person } from './types';
import { AttachmentIcon, Avatar, IconBtn, fileSize, kindOf } from './ui';
import { personById } from './people';

/* The formatting bar, once opened, stays open in this browser. */
const FORMAT_BAR_KEY = 'team-chat:format-bar';
const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.csv';
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_FILE = 10 * 1024 * 1024;
/** Longest message the box takes; a counter shows from MAX_TEXT_WARN on. */
const MAX_TEXT = 10000;
const MAX_TEXT_WARN = 9000;
/** Touch screens: Enter adds a new line and the Send button sends (no Shift key to reach for). */
const isCoarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
/** Browsers without CSS `field-sizing: content` (Firefox) grow the box from JS instead. */
const fieldSizingSupported = () => typeof CSS !== 'undefined' && !!CSS.supports?.('field-sizing', 'content');

export interface ComposerHandle { addFiles: (files: FileList | File[]) => void; focus: () => void }

const Composer = forwardRef<ComposerHandle, {
  placeholder: string;
  members: Person[];
  meId: string;
  /** Read-only conversation (archived, or not allowed): why. */
  lockedReason?: string;
  replyTo?: Message | null;
  onCancelReply: () => void;
  /** Editing an own message — the composer starts with its text. */
  editing?: Message | null;
  onCancelEdit: () => void;
  onSend: (input: { text: string; attachments: Attachment[] }) => void;
  onSaveEdit: (text: string) => void;
  /** Starting text (an unsent draft). */
  initialText?: string;
  /** Every change of the (non-edit) text — drafts, typing signal. */
  onTextChange?: (text: string) => void;
  /** Live chat: images only (PNG, JPG, GIF, WebP · 5 MB). */
  imagesOnly?: boolean;
}>(function Composer({ placeholder, members, meId, lockedReason, replyTo, onCancelReply, editing, onCancelEdit, onSend, onSaveEdit, initialText, onTextChange, imagesOnly }, ref) {
  const [text, setTextState] = useState(editing?.text ?? initialText ?? '');
  // Mirror of the text, so a change is computed (and reported) outside the
  // state updater — updaters must stay pure.
  const textRef = useRef(text);
  const setText = (next: string | ((t: string) => string)) => {
    const prev = textRef.current;
    const v = typeof next === 'function' ? next(prev) : next;
    if (v === prev) return;
    textRef.current = v;
    setTextState(v);
    if (!editing) onTextChange?.(v);
  };
  const [files, setFiles] = useState<Attachment[]>([]);
  // Object URLs of picked images are released when removed or when the composer goes away.
  const filesRef = useRef<Attachment[]>([]);
  filesRef.current = files;
  useEffect(() => () => { filesRef.current.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); }); }, []);
  const attSeq = useRef(0);
  const [mention, setMention] = useState<{ q: string; index: number } | null>(null);
  const [showFormat, setShowFormat] = useState(() => { try { return localStorage.getItem(FORMAT_BAR_KEY) === '1'; } catch { return false; } });
  const area = useRef<HTMLTextAreaElement | null>(null);
  const mentionListId = useId();
  // Auto-grow fallback (the box is capped by its max-h-40 class).
  useLayoutEffect(() => {
    const el = area.current;
    if (!el || fieldSizingSupported()) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  const picker = useRef<HTMLInputElement | null>(null);
  // Where the caret / selection was, so toolbar and emoji inserts land there.
  const sel = useRef<{ start: number; end: number } | null>(null);
  // An emoji was picked: focus goes to the message box, not back to the emoji button.
  const picked = useRef(false);

  const toggleFormat = () => {
    const next = !showFormat;
    try { localStorage.setItem(FORMAT_BAR_KEY, next ? '1' : '0'); } catch { /* private mode */ }
    setShowFormat(next);
  };
  /* Same edits as the Support reply box (components/support/desk/ReplyBox.tsx). */
  const edit = (build: (v: string, s: number, e: number) => { text: string; selStart: number; selEnd: number }) => {
    const len = text.length;
    const s = Math.min(sel.current?.start ?? len, len);
    const e = Math.min(Math.max(sel.current?.end ?? len, s), len);
    const r = build(text, s, e);
    setText(r.text);
    sel.current = { start: r.selStart, end: r.selEnd };
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(r.selStart, r.selEnd); });
  };
  const wrap = (before: string, after: string, placeholder: string) =>
    edit((v, s, e) => {
      const chosen = v.slice(s, e) || placeholder;
      return { text: v.slice(0, s) + before + chosen + after + v.slice(e), selStart: s + before.length, selEnd: s + before.length + chosen.length };
    });
  const prefixLines = (prefix: (i: number) => string) =>
    edit((v, s, e) => {
      const lineStart = v.lastIndexOf('\n', s - 1) + 1;
      const updated = v.slice(lineStart, e).split('\n').map((line, i) => prefix(i) + line).join('\n');
      return { text: v.slice(0, lineStart) + updated + v.slice(e), selStart: lineStart + updated.length, selEnd: lineStart + updated.length };
    });
  const insert = (snippet: string) =>
    edit((v, s, e) => ({ text: v.slice(0, s) + snippet + v.slice(e), selStart: s + snippet.length, selEnd: s + snippet.length }));
  const formatTools = [
    { label: 'Bold (Ctrl + B)', icon: <Bold className="h-4 w-4" />, run: () => wrap('**', '**', 'bold text') },
    { label: 'Italic (Ctrl + I)', icon: <Italic className="h-4 w-4" />, run: () => wrap('_', '_', 'italic text') },
    { label: 'Bulleted list', icon: <List className="h-4 w-4" />, run: () => prefixLines(() => '- ') },
    { label: 'Numbered list', icon: <ListOrdered className="h-4 w-4" />, run: () => prefixLines(i => `${i + 1}. `) },
    { label: 'Insert link', icon: <Link2 className="h-4 w-4" />, run: () => wrap('[', '](https://)', 'link text') },
  ];
  // A pasted screenshot arrives as "image.png" — give it a readable, unique name.
  const onPaste = (e: React.ClipboardEvent) => {
    if (editing) return;
    const images = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'));
    if (!images.length) return;
    e.preventDefault();
    addFiles(images.map((f, i) => new File([f], `screenshot-${new Date().toISOString().replace(/[:.]/g, '-')}${i ? `-${i}` : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type, lastModified: f.lastModified })));
  };

  const addFiles = (list: FileList | File[]) => {
    if (editing) { toast.error('Finish editing the message before attaching images'); return; }
    const next: Attachment[] = [];
    Array.from(list).forEach(f => {
      const kind = kindOf(f.name, f.type);
      if (imagesOnly && !/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { toast.error(`${f.name}: only images (PNG, JPG, GIF, WebP) can be attached`); return; }
      if (!/\.(png|jpe?g|gif|webp|pdf|docx?|xlsx?|csv)$/i.test(f.name)) { toast.error(`${f.name}: only images, PDF, Word or Excel files`); return; }
      if (kind === 'image' ? f.size > MAX_IMAGE : f.size > MAX_FILE) { toast.error(`${f.name} is over ${kind === 'image' ? '5' : '10'} MB`); return; }
      next.push({ id: `att-${Date.now().toString(36)}-${attSeq.current++}`, kind, name: f.name, size: fileSize(f.size), url: kind === 'image' ? URL.createObjectURL(f) : undefined, file: f });
    });
    if (next.length) {
      const room = Math.max(0, 5 - filesRef.current.length);
      const kept = next.slice(0, room);
      next.slice(room).forEach(a => { if (a.url) URL.revokeObjectURL(a.url); });
      if (kept.length < next.length) toast.error(`You can attach up to 5 files at once — ${next.length - kept.length} not added`);
      if (kept.length) setFiles(prev => [...prev, ...kept]);
    }
    area.current?.focus();
  };
  useImperativeHandle(ref, () => ({ addFiles, focus: () => area.current?.focus() }));

  const suggestions = mention
    ? members.filter(p => p.id !== meId && p.name.toLowerCase().includes(mention.q.toLowerCase())).slice(0, 6)
    : [];
  // "@" + any-script letters (accents, non-Latin names) and up to two more words of a full name.
  const MENTION_TAIL = /@([^\s@]*(?: [^\s@]*){0,2})$/u;

  const onChange = (v: string) => {
    setText(v);
    const caret = area.current?.selectionStart ?? v.length;
    const before = v.slice(0, caret);
    const m = /(^|\s)@([^\s@]*(?: [^\s@]*){0,2})$/u.exec(before);
    setMention(m ? { q: m[2], index: 0 } : null);
  };
  const pickMention = (p: Person) => {
    const caret = area.current?.selectionStart ?? text.length;
    // The full name: a first name alone is ambiguous (and breaks for non-Latin names).
    const before = text.slice(0, caret).replace(MENTION_TAIL, () => `@${p.name} `);
    setText(before + text.slice(caret));
    setMention(null);
    area.current?.focus();
  };

  const submit = () => {
    if (editing) {
      if (!text.trim() || text.length > MAX_TEXT) return;
      onSaveEdit(text);
      return;
    }
    if (!text.trim() && !files.length) return;
    if (text.length > MAX_TEXT) return;
    onSend({ text, attachments: files });
    setText('');
    setFiles([]);
  };

  if (lockedReason) {
    return (
      <div className="flex shrink-0 items-center justify-center gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-900">
        <Lock className="h-4 w-4 text-gray-400" />{lockedReason}
      </div>
    );
  }

  return (
    <div className="shrink-0 bg-white px-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-1.5 dark:bg-slate-900 @min-[768px]:px-4 @min-[768px]:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="relative rounded-3xl border border-gray-200 bg-gray-50 shadow-sm transition-[background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none focus-within:border-brand-blue/40 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-blue/10 dark:border-slate-700 dark:bg-slate-800/60 dark:focus-within:bg-slate-900">
        {(replyTo || editing) && (
          <div className="mx-3 flex items-start gap-2 border-b border-gray-200 px-1 pb-2 pt-2.5 dark:border-slate-700">
            {editing ? <Pencil className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" /> : <CornerUpLeft className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />}
            <span className="min-w-0 flex-1 text-xs">
              <span className="block font-semibold text-gray-800 dark:text-slate-100">{editing ? 'Editing message' : `Replying to ${replyTo!.authorId === meId ? 'yourself' : personById(replyTo!.authorId).name}`}</span>
              <span className="block truncate text-gray-500 dark:text-slate-400">{plainText((editing ?? replyTo)!.text) ||(editing ?? replyTo)!.attachments?.[0]?.name}</span>
            </span>
            <IconBtn label={editing ? 'Cancel edit' : 'Cancel reply'} onClick={editing ? onCancelEdit : onCancelReply}><X className="h-4 w-4" /></IconBtn>
          </div>
        )}

        {files.length > 0 && (
          <div className="mx-3 flex flex-wrap gap-2 border-b border-gray-200 px-1 pb-2 pt-2.5 dark:border-slate-700">
            {files.map(f => (
              <span key={f.id} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 py-1 pl-1 pr-1.5 dark:border-slate-700 dark:bg-slate-800">
                {f.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={f.url} alt="" className="h-8 w-8 rounded object-cover" />
                  : <AttachmentIcon kind={f.kind} className="h-8 w-8" />}
                <span className="min-w-0"><span className="block max-w-[9rem] truncate text-xs font-medium text-gray-800 dark:text-slate-200">{f.name}</span><span className="block text-[10px] text-gray-500 dark:text-slate-400">{f.size}</span></span>
                <button type="button" onClick={() => { if (f.url) URL.revokeObjectURL(f.url); setFiles(prev => prev.filter(x => x.id !== f.id)); }} aria-label={`Remove ${f.name}`} className="rounded p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-slate-200"><X className="h-3.5 w-3.5" /></button>
              </span>
            ))}
          </div>
        )}

        {mention && suggestions.length > 0 && (
          <ul id={mentionListId} role="listbox" aria-label="Mention someone" className="absolute bottom-full left-2 z-20 mb-1 w-64 max-w-[calc(100%-1rem)] rounded-lg border border-gray-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {suggestions.map((p, i) => (
              <li key={p.id} role="none">
                <button type="button" id={`${mentionListId}-opt-${i}`} role="option" aria-selected={i === mention.index} tabIndex={-1} onMouseDown={e => { e.preventDefault(); pickMention(p); }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${i === mention.index ? 'bg-brand-blue/10' : 'hover:bg-gray-50 dark:hover:bg-slate-800'}`}>
                  <Avatar person={p} size="xs" presence={false} />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="shrink-0 text-[11px] text-gray-500">{p.roleName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Formatting bar (Aa) — the same tools as the Support reply box */}
        {showFormat && (
          <div role="toolbar" aria-label="Formatting" className="mx-3 flex flex-wrap items-center gap-0.5 border-b border-gray-200 py-1 dark:border-slate-700">
            {formatTools.map(t => <IconBtn key={t.label} label={t.label} onClick={t.run} className="!rounded-full">{t.icon}</IconBtn>)}
          </div>
        )}

        <div className="flex items-end gap-1 py-1.5 pl-2 pr-1.5">
          <div className="flex shrink-0 items-center gap-0.5 pb-0.5">
            <DropdownMenu>
              <Tooltip position="top" content="Insert emoji">
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Insert emoji"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30 data-[state=open]:bg-brand-blue/10 data-[state=open]:text-brand-blue dark:text-slate-400 dark:hover:bg-slate-800">
                    <Smile className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent align="start" side="top" className={`max-h-64 w-[17.5rem] overflow-y-auto overscroll-contain p-2 ${MENU_PANEL_BORDER_CLASS}`}
                onCloseAutoFocus={e => { if (!picked.current) return; picked.current = false; e.preventDefault(); area.current?.focus(); }}>
                {EMOJI_GROUPS.map(g => (
                  <div key={g.group} className="mb-1.5 last:mb-0">
                    <DropdownMenuLabel className="px-1 pb-1 pt-0 text-2xs font-semibold uppercase tracking-wider text-gray-500">{g.group}</DropdownMenuLabel>
                    <div className="grid grid-cols-8 gap-0.5">
                      {g.items.map(em => (
                        <DropdownMenuItem key={em} aria-label={`Insert ${em}`} onSelect={() => { picked.current = true; insert(em); }}
                          style={{ fontFamily: EMOJI_FONT }} className="flex h-8 w-8 items-center justify-center rounded-md p-0 text-xl leading-none">{em}</DropdownMenuItem>
                      ))}
                    </div>
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {!editing && <IconBtn label={imagesOnly ? 'Attach image (PNG, JPG, GIF, WebP · up to 5 MB)' : 'Attach image, PDF, Word or Excel (images 5 MB, files 10 MB)'} onClick={() => picker.current?.click()} className="!rounded-full"><Paperclip className="h-4 w-4" /></IconBtn>}
            <IconBtn label={showFormat ? 'Hide formatting' : 'Show formatting'} active={showFormat} onClick={toggleFormat} className="!rounded-full"><Type className="h-4 w-4" /></IconBtn>
            <Tooltip position="top" content={<span className="whitespace-nowrap">Enter to send · Shift + Enter for a new line · @ to mention</span>}>
              <button type="button" aria-label="Mention someone" onClick={() => { onChange(`${text}${text && !text.endsWith(' ') ? ' ' : ''}@`); area.current?.focus(); }}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30 dark:text-slate-400 dark:hover:bg-slate-800">
                <AtSign className="h-4 w-4" />
              </button>
            </Tooltip>
            <input ref={picker} type="file" multiple accept={imagesOnly ? 'image/png,image/jpeg,image/gif,image/webp' : ACCEPT} className="hidden" onChange={e => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
          </div>
          <textarea
            ref={area}
            value={text}
            onChange={e => onChange(e.target.value)}
            onSelect={e => { sel.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
            onPaste={onPaste}
            onKeyDown={e => {
              if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'b' || e.key === 'i')) {
                e.preventDefault();
                if (e.key === 'b') wrap('**', '**', 'bold text'); else wrap('_', '_', 'italic text');
                return;
              }
              // An IME (Japanese, Chinese, Korean…) uses Enter to confirm a candidate — not to send or pick.
              const composing = e.nativeEvent.isComposing || e.keyCode === 229;
              if (mention && suggestions.length) {
                if (e.key === 'ArrowDown') { e.preventDefault(); setMention(m => m && { ...m, index: (m.index + 1) % suggestions.length }); return; }
                if (e.key === 'ArrowUp') { e.preventDefault(); setMention(m => m && { ...m, index: (m.index - 1 + suggestions.length) % suggestions.length }); return; }
                if (composing) return;
                if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(suggestions[mention.index]); return; }
                // Esc closes only the topmost thing: the picker, then the edit — never also the page's own Esc handler.
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMention(null); return; }
              }
              if (e.key === 'Escape' && editing) { e.preventDefault(); e.stopPropagation(); onCancelEdit(); return; }
              if (e.key === 'Enter' && !e.shiftKey) {
                if (composing || isCoarsePointer()) return;
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={MAX_TEXT}
            placeholder={editing ? 'Edit your message' : placeholder}
            aria-label="Message"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={!!mention && suggestions.length > 0}
            aria-controls={mention && suggestions.length > 0 ? mentionListId : undefined}
            aria-activedescendant={mention && suggestions.length > 0 ? `${mentionListId}-opt-${mention.index}` : undefined}
            className="block max-h-40 min-h-[36px] min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm placeholder:text-gray-500 !outline-none [field-sizing:content]"
          />
          <div className="flex shrink-0 items-center gap-1 pb-0.5">
            {text.length >= MAX_TEXT_WARN && (
              <span className={`tf-micro-hint tabular-nums ${text.length >= MAX_TEXT ? '!text-destructive' : ''}`}>
                {text.length.toLocaleString()}/{MAX_TEXT.toLocaleString()}
              </span>
            )}
            {editing && <Button variant="secondary" size="sm" className="h-9 !rounded-full px-3.5 text-xs" onClick={onCancelEdit}>Cancel</Button>}
            <Button variant="primary" size="sm" className="h-9 min-w-9 !rounded-full px-2.5 text-xs shadow-sm @min-[480px]:px-4" disabled={text.length > MAX_TEXT || (editing ? !text.trim() : !text.trim() && !files.length)} onClick={submit}
              aria-label={editing ? 'Save' : 'Send'} icon={editing ? undefined : <Send className="h-3.5 w-3.5" />}>
              {editing ? 'Save' : <span className="hidden @min-[480px]:inline">Send</span>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default Composer;
