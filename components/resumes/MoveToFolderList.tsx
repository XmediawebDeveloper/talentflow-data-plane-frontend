'use client';

import { useState } from 'react';
import { Archive, Check, FolderInput, FolderPlus, FolderRoot, Loader2, Plus, X } from 'lucide-react';
import { FOLDER_NAME_MAX_LENGTH } from '@/components/FolderTree';
import { IconButton } from '@/components/ui/icon-button';

export interface MoveFolderTarget {
  id: string;
  name: string;
  count: number;
  /** Nesting level, for the indent (0 = top level). */
  depth: number;
  isRoot?: boolean;
  isArchived?: boolean;
}

/**
 * The folder list under an Actions menu's "Move to Folder" — the Resume
 * Database page (BulkActionsBar) and its popups (Resume Scoring's Select
 * Applicants) both render this. A row moves the selection there. With
 * `onCreate`: "New folder" at the top, and a "+" on each of the recruiter's
 * folders (shown on hover / keyboard focus; always on touch screens) for a
 * subfolder — the folder is made, then the selection moved into it.
 */
export default function MoveToFolderList({
  targets,
  onMove,
  onCreate,
  canCreateIn,
  onCreated,
  emptyText = 'No folders available',
}: {
  targets: MoveFolderTarget[];
  onMove: (folderId: string) => void;
  /** Make the folder and move the selection in. Resolves true when done
   *  (false: a toast said why, and the name stays to fix). */
  onCreate?: (name: string, parentId?: string) => Promise<boolean>;
  /** Whether a subfolder can go inside this folder (depth limit). */
  canCreateIn?: (folderId: string) => boolean;
  /** After a create-and-move: close the menu. */
  onCreated?: () => void;
  emptyText?: string;
}) {
  /* undefined = no name box; null = a new top-level folder; id = inside it. */
  const [newIn, setNewIn] = useState<string | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const indent = (depth: number) => ({ paddingLeft: `${1.75 + Math.min(depth, 3) * 0.75}rem` });

  const open = (parentId: string | null) => {
    if (busy) return;
    setName('');
    setNewIn(parentId);
  };
  const close = () => {
    if (busy) return;
    setNewIn(undefined);
    setName('');
  };
  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy || newIn === undefined || !onCreate) return;
    setBusy(true);
    const done = await onCreate(trimmed, newIn ?? undefined);
    setBusy(false);
    if (!done) return;
    setNewIn(undefined);
    setName('');
    onCreated?.();
  };

  /* The name box, where the folder will appear: at the top for a new folder,
     under its parent (one step in) for a subfolder. Enter makes it; Esc
     cancels the box only, not the menu around it. */
  const nameRow = (parent: MoveFolderTarget | null) => (
    <div className="flex items-center gap-1.5 py-1.5 pr-2" style={indent(parent ? parent.depth + 1 : 0)}>
      <FolderPlus className="w-4 h-4 shrink-0 text-brand-orange" aria-hidden="true" />
      <input
        autoFocus
        type="text"
        value={name}
        maxLength={FOLDER_NAME_MAX_LENGTH}
        disabled={busy}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); void submit(); }
          if (e.key === 'Escape') { e.preventDefault(); close(); }
        }}
        placeholder={parent ? 'Subfolder name' : 'New folder name'}
        aria-label={parent ? `New subfolder in ${parent.name}` : 'New folder name'}
        className="tf-input h-8 min-w-0 flex-1 px-2 !text-sm"
      />
      <IconButton bare label={parent ? 'Create subfolder and move here' : 'Create folder and move here'}
        type="button"
        onClick={() => void submit()}
        disabled={!name.trim() || busy}
        className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md bg-brand-blue text-white hover:bg-brand-blue-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <Check className="w-4 h-4" />}
      </IconButton>
      <IconButton bare label="Cancel"
        type="button"
        onClick={close}
        disabled={busy}
        className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700"
      >
        <X className="w-4 h-4" />
      </IconButton>
    </div>
  );

  return (
    <div className="max-h-72 overflow-y-auto border-y border-gray-100 dark:border-slate-700/60 bg-gray-50/60 dark:bg-slate-800/40 py-1">
      {onCreate && (newIn === null ? nameRow(null) : (
        <button
          type="button"
          onClick={() => open(null)}
          className="w-full py-1.5 pr-3 pl-7 text-left text-sm font-medium text-brand-blue hover:bg-brand-blue/5 transition-colors flex items-center gap-2"
        >
          <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          New folder
        </button>
      ))}
      {targets.length === 0 ? (
        <p className="px-3 py-2 tf-meta">{emptyText}</p>
      ) : targets.map((f) => {
        /* A subfolder goes in the recruiter's own folders only (not Root /
           Archived Resumes), within the depth limit. */
        const subOk = !!onCreate && !f.isRoot && !f.isArchived && (canCreateIn?.(f.id) ?? true);
        const boxHere = newIn === f.id;
        return (
          <div key={f.id}>
            <div className="group flex items-center hover:bg-accent/50 transition-colors">
              <button
                type="button"
                onClick={() => onMove(f.id)}
                className="min-w-0 flex-1 py-1.5 pr-2 text-left text-sm text-foreground flex items-center gap-2"
                style={indent(f.depth)}
                title={f.name}
              >
                {f.isRoot
                  ? <FolderRoot className="w-4 h-4 shrink-0 text-brand-cyan" />
                  : f.isArchived
                    ? <Archive className="w-4 h-4 shrink-0 text-amber-600" />
                    : <FolderInput className="w-4 h-4 shrink-0 text-brand-orange" />}
                <span className="truncate flex-1">{f.isRoot ? 'Root (Default)' : f.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">({f.count})</span>
              </button>
              {subOk && (
                /* Shown on the row's hover or keyboard focus with a mouse;
                   always on touch screens, which have no hover. */
                <IconButton bare label={`New subfolder in ${f.name}`}
                  type="button"
                  onClick={() => open(f.id)}
                  className={`mr-1.5 h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-md text-brand-blue hover:bg-brand-blue/10 transition-opacity motion-reduce:transition-none ${
                    boxHere ? '' : 'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                </IconButton>
              )}
            </div>
            {boxHere && nameRow(f)}
          </div>
        );
      })}
    </div>
  );
}
