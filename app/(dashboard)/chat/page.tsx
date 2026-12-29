'use client';

/* Team Chat — the ChatNav sidebar, ConversationList, ChatHeader,
   MessageList, Composer and popups from components/team-chat, driven by the
   live chat API
   (lib/services/chatService) and its websocket.

   Live data → the UI's shapes: a Channel becomes a Conversation (channel =
   team, direct = direct), a Message becomes the UI Message, people are the
   active users from User Management plus every chat member.

   Kept from the previous page: per-conversation drafts, typing signal,
   reconnect + polling catch-up, refresh on tab return, unread badge
   (`chatUnreadChanged`), muted chats (this browser), 24-hour "delete for
   everyone", image attachments (5 MB), pin / unpin, selection.
   Not in the API, so not shown here: archive, team icons, team admins,
   read receipts. */

import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { ArrowDown, Loader2, LogOut, MessageSquareText, RefreshCw, Search, Trash2, X } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import chatService, {
  getMutedChannelIds,
  saveMutedChannelIds,
  MUTED_STORAGE_KEY,
  ChatConnectionStatus,
  Channel,
  Message as LiveMessage,
  MessageListResponse,
  Reaction as LiveReaction,
} from '@/lib/services/chatService';
import { getTokens } from '@/lib/services/api';
import userService, { ApiUser } from '@/lib/services/userService';
import { useAuth } from '@/components/providers/AuthProvider';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { useSearchParams } from 'next/navigation';
import { parseIST } from '@/lib/utils/dateUtils';
import { Skeleton } from '@/components/ui/skeleton';
import AppModal from '@/components/ui/app-modal';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import ChatAttachmentViewer, { type ChatAttachment } from '@/components/organization/ChatAttachmentViewer';
import ChatDoodle from '@/components/organization/ChatDoodle';
import type { Attachment, Conversation, Message, Person } from '@/components/team-chat/types';
import { registerPeople, titleOf } from '@/components/team-chat/people';
import ChatNav, { type NavCounts, type NavSection } from '@/components/team-chat/ChatNav';
import ConversationList from '@/components/team-chat/ConversationList';
import TeamChatIllustration from '@/components/teams/TeamChatIllustration';
import ChatHeader from '@/components/team-chat/ChatHeader';
import MessageList, { QUICK_EMOJIS } from '@/components/team-chat/MessageList';
import Composer, { type ComposerHandle } from '@/components/team-chat/Composer';
import {
  CreateTeamDialog, TeamDetailsDialog, FilesDialog, ForwardDialog, MembersDialog, NewDirectDialog, PinnedDialog, ProfileDialog,
} from '@/components/team-chat/Dialogs';
import { IconBtn } from '@/components/team-chat/ui';
import { CHAT_THEME } from '@/lib/constants/chatTheme';


const SECTION_TITLE: Record<NavSection, string> = {
  all: 'Messages', teams: 'Teams', direct: 'Direct messages', archived: 'Archived',
};
/** The API has no archive. */
const HIDDEN_SECTIONS: NavSection[] = ['archived'];

type DialogKind = null | 'members' | 'details' | 'profile' | 'pinned' | 'files' | 'new-direct' | 'create-team';

/** Own messages can be deleted for everyone within 24 hours of sending. */
const DELETE_FOR_EVERYONE_MS = 24 * 60 * 60 * 1000;
const ALLOWED_ATTACHMENT_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024;

/** How often this browser reacted with each emoji — favourites come first. */
const EMOJI_USE_KEY = 'chat:emoji-use';
const readEmojiUse = (): Record<string, number> => {
  try {
    return typeof window === 'undefined' ? {} : JSON.parse(localStorage.getItem(EMOJI_USE_KEY) || '{}');
  } catch {
    return {};
  }
};
/* Muted chats ("Muted on this device") live in chatService's store, shared with the header. */

/** Unsent text per conversation survives a reload of this tab (sessionStorage, per user). */
const draftsKey = (userId: string) => `tf-chat-drafts:${userId}`;
const readDrafts = (userId: string): Record<string, string> => {
  try { return JSON.parse(sessionStorage.getItem(draftsKey(userId)) || '{}') || {}; } catch { return {}; }
};

/** Server time (IST-aware parse) → ms. */
const ts = (iso?: string | null) => {
  if (!iso) return 0;
  const t = parseIST(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
};
const isLocal = (m: LiveMessage) => m.id.startsWith('local-');
/** One stable order everywhere: by time, then id. */
const byTimeThenId = (a: LiveMessage, b: LiveMessage) =>
  ts(a.created_at) - ts(b.created_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const sortMessages = (list: LiveMessage[]) => [...list].sort(byTimeThenId);
/** Insert one message. A server message replaces its optimistic copy (same client_id) and is never added twice
    (the socket echoes your own sends, and so does the POST response). */
const upsertMessage = (list: LiveMessage[], msg: LiveMessage, clientId?: string): LiveMessage[] => {
  const cid = msg.client_id || clientId;
  const matches = list.filter((m) => m.id === msg.id || (!!cid && m.client_id === cid));
  if (matches.length > 0 && matches.every((m) => !isLocal(m))) return list;
  const server: LiveMessage = { ...msg, client_id: msg.client_id ?? cid ?? null, local_status: undefined, local_progress: undefined };
  return sortMessages([...list.filter((m) => !matches.includes(m)), server]);
};
/** Fold a freshly fetched window of the newest messages into what is loaded: the window's own
    messages are replaced (fresh reactions/edits), anything inside its time range that is missing
    from it was removed, older history and newer socket arrivals stay. */
const mergeWindow = (prev: LiveMessage[], incoming: LiveMessage[]): LiveMessage[] => {
  if (incoming.length === 0) return prev;
  const ids = new Set(incoming.map((m) => m.id));
  const cids = new Set(incoming.map((m) => m.client_id).filter(Boolean));
  const lo = ts(incoming[0].created_at);
  const hi = ts(incoming[incoming.length - 1].created_at);
  const keep = prev.filter((m) => {
    if (ids.has(m.id)) return false;
    if (isLocal(m)) return !(m.client_id && cids.has(m.client_id));
    const t = ts(m.created_at);
    return t < lo || t > hi;
  });
  return sortMessages([...keep, ...incoming]);
};
/** Smooth scrolling only for people who haven't asked for reduced motion. */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const newClientId = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).slice(0, 36);

interface PendingSend {
  clientId: string;
  channelId: string;
  text: string;
  replyToId?: string;
  replyTo?: Message;
  file?: File;
  blobUrl?: string;
  controller?: AbortController;
  cancelled?: boolean;
  /** Earliest time a retry may go out (a 429's Retry-After). */
  notBefore?: number;
}
const retryAfterMs = (error: unknown): number => {
  const h = (error as { response?: { headers?: Record<string, string> } })?.response?.headers?.['retry-after'];
  const n = Number(h);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 60) * 1000 : 0;
};
const statusOf = (error: unknown): number | undefined => (error as { response?: { status?: number } })?.response?.status;

const prettyRole = (role?: string) => (role ?? '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (s) => s.toUpperCase());
const isImageMessage = (m: LiveMessage) => m.message_type === 'file' && !m.is_deleted && !!m.metadata?.file_url;
/** Conversation-list fields for a newly arrived/sent message ("📷 Photo" for images, as the server does). */
const previewFields = (m: LiveMessage) => ({
  last_message: m.message_type === 'file' ? '📷 Photo' : m.content,
  last_message_by: m.user_name,
  last_message_user_id: m.user_id,
  last_message_at: m.created_at,
});

/** A live message in the UI's shape. */
function toUiMessage(m: LiveMessage): Message {
  const image = isImageMessage(m);
  return {
    id: m.id,
    authorId: m.user_id,
    text: m.is_deleted || image ? '' : m.content ?? '',
    at: ts(m.created_at),
    reactions: (m.reactions ?? []).map((r) => ({ emoji: r.emoji, userIds: r.user_ids ?? [] })),
    attachments: image
      ? [{ id: `att-${m.id}`, kind: 'image', name: m.metadata?.file_name || 'Image', size: '', url: m.metadata?.file_url }]
      : undefined,
    replyToId: m.reply_to_id ?? undefined,
    replyQuote: m.reply_to_id && m.reply_to_preview != null
      ? { authorId: m.reply_to_user_id ?? undefined, authorName: m.reply_to_user_name || 'Unknown', text: m.reply_to_preview }
      : undefined,
    editedAt: m.is_edited ? ts(m.updated_at) || 1 : undefined,
    forwardedFrom: m.metadata?.forwarded_from || undefined,
    pinned: m.is_pinned,
    deleted: m.is_deleted,
    status: m.local_status,
    progress: m.local_progress,
  };
}

export default function TeamChatPage() {
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const dialog = useGlobalDialog();

  const [channels, setChannels] = useState<Channel[]>([]);
  const [directMessages, setDirectMessages] = useState<Channel[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  /* The conversation whose messages have loaded. Until it is the open one the
     pane shows bubble skeletons, not "No messages yet" (or the previous
     conversation's messages) in the render before its fetch starts. */
  const [messagesFor, setMessagesFor] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<{ can_create_channel: boolean; role: string }>({
    can_create_channel: false,
    role: '',
  });
  const [availableUsers, setAvailableUsers] = useState<ApiUser[]>([]);
  const [mutedChannels, setMutedChannels] = useState<Set<string>>(getMutedChannelIds);
  const [connectionStatus, setConnectionStatus] = useState<ChatConnectionStatus>('connecting');
  // True after a drop, until the socket is back — "Reconnecting…" only makes sense then.
  const [dropped, setDropped] = useState(false);
  const [wsNonce, setWsNonce] = useState(0);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // Unread across unmuted conversations — derived, so there is no second copy to race.
  const totalUnread = [...channels, ...directMessages].reduce(
    (n, c) => n + (mutedChannels.has(c.id) ? 0 : c.unread_count || 0), 0);
  // Keep the header's chat badge in step (once the list has loaded — the
  // initial 0 isn't a real count), in this tab and in the other tabs.
  useEffect(() => {
    if (isLoading) return;
    window.dispatchEvent(new CustomEvent('chatUnreadChanged', { detail: totalUnread }));
    try {
      const bc = new BroadcastChannel('tf-chat-unread');
      bc.postMessage({ total: totalUnread });
      bc.close();
    } catch { /* unsupported */ }
  }, [totalUnread, isLoading]);
  // Mute changes made in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === MUTED_STORAGE_KEY) setMutedChannels(getMutedChannelIds()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const [section, setSection] = useState<NavSection>('all');
  const [query, setQuery] = useState('');
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [findOpen, setFindOpen] = useState(false);
  const [find, setFind] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reactFor, setReactFor] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  // Set once leaveOpenConversation is defined (the socket handler is declared above it).
  const leaveOpenConversationRef = useRef<(channelId: string) => Promise<void>>(async () => {});
  const [openDialog, setOpenDialog] = useState<DialogKind>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  // First unread message on opening (the "New messages" divider).
  const [newFromId, setNewFromId] = useState<string | null>(null);
  // The composer's starting text (this conversation's draft) and a nonce to
  // remount it (a failed send gives the text back).
  const [composerText, setComposerText] = useState('');
  const [composerNonce, setComposerNonce] = useState(0);
  const [emojiUse, setEmojiUse] = useState<Record<string, number>>(readEmojiUse);
  const favEmojis = [
    ...Object.entries(emojiUse).sort((a, b) => b[1] - a[1]).map(([e]) => e),
    ...QUICK_EMOJIS,
  ].filter((e, i, all) => all.indexOf(e) === i).slice(0, 6);
  const [viewerAttachment, setViewerAttachment] = useState<ChatAttachment | null>(null);
  const closeViewer = useCallback(() => setViewerAttachment(null), []);
  const [deleteTargets, setDeleteTargets] = useState<LiveMessage[] | null>(null);
  const [deletingScope, setDeletingScope] = useState<'everyone' | 'me' | null>(null);
  const [isPinning, setIsPinning] = useState(false);
  // Teams deleted while open here (socket `channel_deleted`): gone from the list, the open one shows why.
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const deletingChannelRef = useRef<string | null>(null);
  const deletedRef = useRef(new Set<string>());
  // The newest message seen while at the bottom — "Jump to latest" counts what came after it.
  const [seenUpToId, setSeenUpToId] = useState<string | null>(null);

  /* ── Refs ── */
  // Unsent text per conversation, so a draft never follows you into another chat.
  const draftsRef = useRef<Record<string, string>>({});
  const persistDrafts = () => {
    if (!currentUser?.id) return;
    try { sessionStorage.setItem(draftsKey(currentUser.id), JSON.stringify(draftsRef.current)); } catch { /* storage unavailable */ }
  };
  // Drafts of this tab's earlier visit (a reload, or coming back to Chat).
  useEffect(() => {
    if (!currentUser?.id) return;
    draftsRef.current = { ...readDrafts(currentUser.id), ...draftsRef.current };
  }, [currentUser?.id]);
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const messagesRef = useRef<LiveMessage[]>([]);
  const hasMoreRef = useRef<boolean | null>(null);
  useEffect(() => {
    messagesRef.current = messages;
    hasMoreRef.current = hasMoreOlder;
  });
  const loadingOlderRef = useRef(false);
  const autoPagesRef = useRef(0);
  const restoreScrollRef = useRef<{ height: number; top: number } | null>(null);
  const pendingRef = useRef(new Map<string, PendingSend>());
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const savingEditRef = useRef(false);
  const peopleMapRef = useRef(new Map<string, Person>());
  const conversationNamesRef = useRef(new Map<string, string>());
  // When a conversation was last read here: a list response requested before that is stale for it.
  const readAtRef = useRef<Record<string, number>>({});
  const refreshSeqRef = useRef(0);
  const permsRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permsAttemptRef = useRef(0);
  const paramHandledRef = useRef(false);
  const isWide = () => (layoutRef.current?.clientWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1024)) >= 768;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<ComposerHandle | null>(null);
  // The open conversation's id for async callbacks (sockets, timers).
  const selectedChannelIdRef = useRef<string | null>(null);
  /* The first conversation's messages, delivered with the channel list on
     landing (GET /chat/channels?include_messages=true) — used once by
     fetchMessages instead of a second round trip. */
  const prefetchedMessagesRef = useRef<{ channelId: string; data: MessageListResponse } | null>(null);
  const connectionStatusRef = useRef<ChatConnectionStatus>('connecting');
  // A message pushed while the tab was hidden stays unread until the reader is back.
  const unreadWhileHiddenRef = useRef(false);
  const channelsRefreshedAtRef = useRef(0);
  // Typing indicator: who else is typing in the open conversation (id → name),
  // plus the timers for our own outgoing typing signal.
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const typingExpiryRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const typingSentAtRef = useRef(0);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const removeTypingUser = (userId: string) => {
    clearTimeout(typingExpiryRef.current[userId]);
    delete typingExpiryRef.current[userId];
    setTypingUsers((prev) => {
      if (!(userId in prev)) return prev;
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  };
  // Our own signal: "typing" at most every 3s while keys are pressed, and
  // "stopped" after 3s idle (or on send / channel switch).
  const stopTyping = () => {
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = null;
    if (typingSentAtRef.current) {
      chatService.sendTyping(false);
      typingSentAtRef.current = 0;
    }
  };
  const notifyTyping = () => {
    const now = Date.now();
    if (now - typingSentAtRef.current > 3000) {
      chatService.sendTyping(true);
      typingSentAtRef.current = now;
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(stopTyping, 3000);
  };

  const clearSelection = () => setSelected(new Set());
  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setReactFor(null);
  };

  // Any unpinned in the selection → pin those; all already pinned → unpin all.
  const handleTogglePinSelected = async () => {
    const chosen = messages.filter((m) => selected.has(m.id) && !m.is_deleted);
    if (chosen.length === 0 || isPinning) return;
    const unpinned = chosen.filter((m) => !m.is_pinned);
    const pin = unpinned.length > 0;
    const targets = pin ? unpinned : chosen;
    setIsPinning(true);
    try {
      const results = await Promise.allSettled(
        targets.map((m) => (pin ? chatService.pinMessage(m.id) : chatService.unpinMessage(m.id))),
      );
      const done = new Set(targets.filter((_, i) => results[i].status === 'fulfilled').map((m) => m.id));
      if (done.size > 0) {
        setMessages((prev) => prev.map((m) => (done.has(m.id) ? { ...m, is_pinned: pin } : m)));
        const noun = done.size === 1 ? 'Message' : `${done.size} messages`;
        toast.success(`${noun} ${pin ? 'pinned' : 'unpinned'}`);
      }
      const failed = targets.length - done.size;
      if (failed > 0) {
        const firstError = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        showErrorToast(firstError?.reason ?? null, `Couldn't ${pin ? 'pin' : 'unpin'} ${failed} message${failed === 1 ? '' : 's'}`);
        // Keep only the failed ones selected so a retry is one tap.
        setSelected(new Set(targets.filter((m) => !done.has(m.id)).map((m) => m.id)));
      } else {
        clearSelection();
      }
    } finally {
      setIsPinning(false);
    }
  };

  const handlePin = async (messageId: string, pin: boolean) => {
    try {
      if (pin) await chatService.pinMessage(messageId);
      else await chatService.unpinMessage(messageId);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, is_pinned: pin } : m)));
      toast.success(pin ? 'Message pinned' : 'Message unpinned');
    } catch (error) {
      showErrorToast(error, pin ? "Couldn't pin message" : "Couldn't unpin message");
    }
  };

  /* Who manages a team (members, delete team, pin, moderation): the server's per-team
     `can_manage`; an older server without it → tenant admin, the creator, or a member
     with the chat 'admin' role. Never a direct chat. */
  const isTenantAdmin = (permissions.role || currentUser?.role) === 'tenant_admin';
  const canManageChannel = (ch: Channel | null | undefined) =>
    !!ch && ch.type !== 'direct' && (ch.can_manage ?? (
      isTenantAdmin || ch.created_by === currentUser?.id
      || ch.members.some((mm) => mm.user_id === currentUser?.id && mm.role === 'admin')));

  /* Delete: "Delete for everyone" (own messages, within 24 hours of sending —
     the text goes for all and an image is deleted from storage; in a team you
     manage, anyone's message at any time) or "Delete for me" (any message, any
     time — only your view). */
  const canDeleteForEveryone = (m: LiveMessage) =>
    !m.is_deleted && (
      (m.user_id === currentUser?.id && Date.now() - ts(m.created_at) < DELETE_FOR_EVERYONE_MS)
      || (m.channel_id === selectedChannel?.id && canManageChannel(selectedChannel)));
  const handleDeleteSelected = () => {
    const chosen = messages.filter((m) => selected.has(m.id));
    if (chosen.length > 0) setDeleteTargets(chosen);
  };
  const performDelete = async (scope: 'everyone' | 'me') => {
    if (!deleteTargets || deletingScope) return;
    const targets = deleteTargets;
    setDeletingScope(scope);
    try {
      const results = await Promise.allSettled(targets.map((m) => chatService.deleteMessage(m.id, scope)));
      const done = new Set(targets.filter((_, i) => results[i].status === 'fulfilled').map((m) => m.id));
      if (done.size > 0) {
        setMessages((prev) =>
          scope === 'me'
            ? prev.filter((m) => !done.has(m.id))
            : prev.map((m) => (done.has(m.id) ? { ...m, is_deleted: true, content: '', metadata: null, is_pinned: false } : m)),
        );
        setSelected((prev) => {
          const next = new Set([...prev].filter((id) => !done.has(id)));
          return next.size === prev.size ? prev : next;
        });
        const noun = done.size === 1 ? 'Message' : `${done.size} messages`;
        toast.success(`${noun} deleted${scope === 'me' ? ' for you' : ' for everyone'}`);
      }
      const firstError = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (firstError) showErrorToast(firstError.reason, "Couldn't delete message");
      setDeleteTargets(null);
    } finally {
      setDeletingScope(null);
    }
  };

  /* Reading as messages arrive: one POST /read per burst (1s trailing), flushed when leaving the conversation. */
  const markReadRef = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const flushMarkRead = () => {
    const pending = markReadRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    markReadRef.current = null;
    readAtRef.current[pending.id] = Date.now();
    void chatService.markAsRead(pending.id);
  };
  const scheduleMarkRead = (channelId: string) => {
    const pending = markReadRef.current;
    if (pending && pending.id !== channelId) flushMarkRead();
    else if (pending) clearTimeout(pending.timer);
    readAtRef.current[channelId] = Date.now();
    markReadRef.current = { id: channelId, timer: setTimeout(flushMarkRead, 1000) };
  };
  // Other conversations changed (a chat notification, the app socket reconnecting): one list refresh per burst.
  const listRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleListRefresh = () => {
    if (listRefreshTimerRef.current) clearTimeout(listRefreshTimerRef.current);
    listRefreshTimerRef.current = setTimeout(() => {
      listRefreshTimerRef.current = null;
      void refreshChannelsSilently();
    }, 1000);
  };

  /* ── Loading ── */
  // Declared first so it's current before the fetch effects below run.
  useEffect(() => {
    selectedChannelIdRef.current = selectedChannel?.id ?? null;
  }, [selectedChannel?.id]);

  // Active users (User Management) — people to chat with, names, avatars, last seen.
  const loadUsers = () => {
    userService.listUsers({ is_active: true }).then(setAvailableUsers).catch((error) => {
      console.error('Error fetching users:', error);
    });
  };
  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (!paramHandledRef.current) {
      paramHandledRef.current = true;
      void fetchChannels();
      void fetchPermissions();
      return;
    }
    // Later changes of ?channel= (the header's "Open"): open that conversation once, then drop the param.
    const target = searchParams.get('channel');
    if (target) void openFromParam(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  useEffect(() => () => { if (permsRetryRef.current) clearTimeout(permsRetryRef.current); }, []);

  /* A conversation always opens at its newest message; older ones are a
     scroll up. While the reader is at the bottom the pane stays there as
     content grows (images loading); scrolling up releases it, so someone
     else's new message doesn't yank the reader away — their own always
     brings them back down. */
  const stickToBottomRef = useRef(true);
  const lastMessageIdRef = useRef<string | undefined>(undefined);
  const jumpToEndRef = useRef(true);
  const scrollPaneToEnd = (smooth = false) => {
    const pane = scrollRef.current;
    if (!pane) return;
    if (smooth && !prefersReducedMotion()) pane.scrollTo({ top: pane.scrollHeight, behavior: 'smooth' });
    else pane.scrollTop = pane.scrollHeight;
  };
  const handlePaneScroll = (bottom: boolean) => {
    stickToBottomRef.current = bottom;
    setAtBottom(bottom);
    if (bottom) {
      const lastId = messagesRef.current[messagesRef.current.length - 1]?.id ?? null;
      setSeenUpToId((cur) => (cur === lastId ? cur : lastId));
    }
  };
  useLayoutEffect(() => {
    if (isLoadingMessages) return;
    const last = messages[messages.length - 1];
    if (jumpToEndRef.current) {
      if (!last) return;
      jumpToEndRef.current = false;
      lastMessageIdRef.current = last.id;
      stickToBottomRef.current = true;
      scrollPaneToEnd();
      return;
    }
    if (!last || last.id === lastMessageIdRef.current) return;
    lastMessageIdRef.current = last.id;
    if (stickToBottomRef.current || last.user_id === currentUser?.id) {
      stickToBottomRef.current = true;
      scrollPaneToEnd(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoadingMessages]);
  // Older messages were added above: keep what the reader was looking at where it was.
  useLayoutEffect(() => {
    const r = restoreScrollRef.current;
    if (!r) return;
    restoreScrollRef.current = null;
    const pane = scrollRef.current;
    if (pane) pane.scrollTop = r.top + (pane.scrollHeight - r.height);
  }, [messages]);
  // Images finishing their load push the bottom down — follow while at the bottom.
  useEffect(() => {
    const pane = scrollRef.current;
    if (!pane) return;
    const onLoad = () => { if (stickToBottomRef.current) scrollPaneToEnd(); };
    pane.addEventListener('load', onLoad, true);
    return () => pane.removeEventListener('load', onLoad, true);
  }, [isLoadingMessages, selectedChannel?.id]);
  // The typing bubble appears at the bottom — keep it in view.
  useEffect(() => {
    if (stickToBottomRef.current) scrollPaneToEnd();
  }, [typingUsers]);

  useEffect(() => {
    if (selectedChannel) {
      fetchMessages(selectedChannel.id, { unread: selectedChannel.unread_count });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChannel?.id]);

  useEffect(() => {
    if (!selectedChannel) return;

    const { accessToken } = getTokens();
    if (!accessToken) return;

    const channelId = selectedChannel.id;
    // After a drop, the socket reconnects on its own — then catch up on
    // whatever was sent while it was down. Starts true: messages sent between
    // the first load and the socket opening would otherwise be missed.
    let wasDisconnected = true;
    const unsubscribeStatus = chatService.onStatus((status) => {
      connectionStatusRef.current = status;
      setConnectionStatus(status);
      if (status === 'closed') { wasDisconnected = true; setDropped(true); }
      if (status === 'open') setDropped(false);
      if (status === 'denied') {
        wasDisconnected = true;
        // A deleted team closes its sockets with 4003 too — that already said "This team was deleted".
        if (!deletedRef.current.has(channelId)) {
          toast.info('You no longer have access to this conversation', { id: `chat-denied-${channelId}` });
          void refreshChannelsSilently();
        }
      }
      if (status === 'open' && wasDisconnected) {
        wasDisconnected = false;
        fetchMessages(channelId, { silent: true });
        refreshChannelsSilently();
      }
    });

    chatService.connectWebSocket(channelId, accessToken);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const unsubscribe = chatService.onMessage((data: any) => {
      if (!data || !data.type) return;

      switch (data.type) {
        case 'message': {
          if (data.message) {
            // Their message landed — they've stopped typing.
            if (data.message.user_id) removeTypingUser(data.message.user_id);
            // Your own sends come back here too (with their client_id) — reconcile, never append twice.
            setMessages((prev) => upsertMessage(prev, data.message, data.client_id));
            const msgChannelId = data.message.channel_id;
            const bump = (list: Channel[]) =>
              list.map((ch) =>
                ch.id === msgChannelId
                  ? { ...ch, ...previewFields(data.message) }
                  : ch,
              );
            setChannels(bump);
            setDirectMessages(bump);
            // Away (tab hidden): leave it unread; returning to the tab marks it read.
            if (document.visibilityState === 'visible') scheduleMarkRead(selectedChannel.id);
            else unreadWhileHiddenRef.current = true;
          }
          break;
        }
        case 'message_update': {
          if (data.message) {
            setMessages((prev) => prev.map((m) => (m.id === data.message.id ? data.message : m)));
          }
          break;
        }
        case 'message_deleted': {
          if (data.message_id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === data.message_id ? { ...m, is_deleted: true, content: '', metadata: null, is_pinned: false } : m,
              ),
            );
          }
          break;
        }
        case 'reaction_add':
        case 'reaction_remove': {
          if (data.message_id && Array.isArray(data.reactions)) {
            setMessages((prev) => prev.map((m) => (m.id === data.message_id ? { ...m, reactions: data.reactions } : m)));
          } else {
            fetchMessages(channelId, { silent: true });
          }
          break;
        }
        case 'member_removed': {
          if (data.user_id && data.user_id === currentUser?.id) {
            toast.info('You were removed from this team');
            // A private team is gone for them; a public one stays readable.
            if (selectedChannel.is_private) void leaveOpenConversationRef.current(channelId);
            else void refreshChannelsSilently();
          } else {
            void refreshChannelsSilently();
          }
          break;
        }
        case 'members_added':
        case 'channel_update': {
          // A full list refresh: it carries this viewer's can_manage (the event itself omits it).
          void refreshChannelsSilently();
          break;
        }
        case 'presence': {
          // { user_id, status: 'online' | 'offline', last_seen_at? } — update that member everywhere.
          const userId: string | undefined = data.user_id;
          if (!userId || (data.status !== 'online' && data.status !== 'offline')) break;
          const online = data.status === 'online';
          const patch = (ch: Channel): Channel => (ch.members.some((mm) => mm.user_id === userId)
            ? {
                ...ch,
                members: ch.members.map((mm) => (mm.user_id === userId
                  ? { ...mm, is_online: online, last_seen_at: data.last_seen_at ?? mm.last_seen_at }
                  : mm)),
              }
            : ch);
          setChannels((list) => list.map(patch));
          setDirectMessages((list) => list.map(patch));
          setSelectedChannel((ch) => (ch ? patch(ch) : ch));
          break;
        }
        case 'channel_deleted': {
          const goneId: string = data.channel_id ?? channelId;
          deletedRef.current.add(goneId);
          setDeletedIds((prev) => new Set(prev).add(goneId));
          setChannels((list) => list.filter((ch) => ch.id !== goneId));
          setDirectMessages((list) => list.filter((ch) => ch.id !== goneId));
          if (deletingChannelRef.current !== goneId) toast.info('This team was deleted', { id: `chat-deleted-${goneId}` });
          break;
        }
        case 'typing': {
          // Accept the common payload shapes: { user_id, user_name, is_typing }
          // or { user: { id, name }, is_typing }. Missing is_typing = typing.
          const userId: string | undefined = data.user_id ?? data.user?.id;
          if (!userId || userId === currentUser?.id) break;
          if (data.is_typing === false) {
            removeTypingUser(userId);
            break;
          }
          const name: string =
            data.user_name ??
            data.user?.name ??
            selectedChannel.members.find((m) => m.user_id === userId)?.name ??
            'Someone';
          setTypingUsers((prev) => (prev[userId] === name ? prev : { ...prev, [userId]: name }));
          // A lost "stopped" signal must not leave the indicator up forever.
          clearTimeout(typingExpiryRef.current[userId]);
          typingExpiryRef.current[userId] = setTimeout(() => removeTypingUser(userId), 6000);
          break;
        }
      }
    });

    return () => {
      // Leaving this conversation: send a pending read, tell others we stopped, forget who was typing here.
      flushMarkRead();
      stopTyping();
      Object.values(typingExpiryRef.current).forEach(clearTimeout);
      typingExpiryRef.current = {};
      setTypingUsers({});
      unsubscribe();
      unsubscribeStatus();
      chatService.disconnectWebSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChannel?.id, wsNonce]);

  // Keep the conversation list fresh (other conversations' unread counts and
  // previews aren't on the open conversation's socket), and catch up whenever
  // the tab comes back into view.
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshChannelsSilently();
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - channelsRefreshedAtRef.current >= 30000) refreshChannelsSilently();
      const openId = selectedChannelIdRef.current;
      if (!openId) return;
      if (connectionStatusRef.current === 'open') {
        if (unreadWhileHiddenRef.current) {
          unreadWhileHiddenRef.current = false;
          readAtRef.current[openId] = Date.now();
          void chatService.markAsRead(openId);
        }
        return;
      }
      fetchMessages(openId, { silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    // Back online: catch up right away instead of waiting for the next poll.
    const onOnline = () => {
      refreshChannelsSilently();
      const openId = selectedChannelIdRef.current;
      if (openId) fetchMessages(openId, { silent: true });
    };
    window.addEventListener('online', onOnline);
    // While Team Chat is on screen the header hands chat notifications here instead of toasting them,
    // and the app socket announces a reconnect: refresh the conversation list (debounced).
    const onListChanged = () => scheduleListRefresh();
    window.addEventListener('tf:chat-notification', onListChanged);
    window.addEventListener('tf:ws-reconnected', onListChanged);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('tf:chat-notification', onListChanged);
      window.removeEventListener('tf:ws-reconnected', onListChanged);
      if (listRefreshTimerRef.current) clearTimeout(listRefreshTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While the live socket is down, poll the open conversation so new messages
  // still appear (every 10s) until it reconnects.
  useEffect(() => {
    // A denied conversation can't be read any more — polling it would only 403.
    if (connectionStatus === 'open' || connectionStatus === 'denied' || !selectedChannel) return;
    const interval = window.setInterval(() => {
      const openId = selectedChannelIdRef.current;
      if (openId && document.visibilityState === 'visible') fetchMessages(openId, { silent: true });
    }, 10000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionStatus, selectedChannel?.id]);

  const fetchPermissions = async () => {
    try {
      const perms = await chatService.getPermissions();
      permsAttemptRef.current = 0;
      setPermissions(perms);
    } catch (error) {
      // Keep the permissions already known (never fall back to "none", which hid the
      // admin UI after one dropped request) and try again with a growing delay.
      console.error('Error fetching permissions:', error);
      if (permsAttemptRef.current < 6) {
        const delay = Math.min(5000 * 3 ** permsAttemptRef.current, 60000);
        permsAttemptRef.current += 1;
        if (permsRetryRef.current) clearTimeout(permsRetryRef.current);
        permsRetryRef.current = setTimeout(() => void fetchPermissions(), delay);
      }
    }
  };

  /** Drops a consumed ?channel= from the address bar, so it can't re-select that conversation later. */
  const clearChannelParam = () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('channel')) return;
    url.searchParams.delete('channel');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };

  /** Opens a conversation chosen from outside the page (?channel=). */
  const openFromParam = async (channelId: string) => {
    let target = [...channels, ...directMessages].find((c) => c.id === channelId);
    if (!target) {
      try {
        const res = await chatService.listChannels();
        setChannels(res.channels);
        setDirectMessages(res.direct_messages);
        target = [...res.channels, ...res.direct_messages].find((c) => c.id === channelId);
      } catch (error) {
        console.error('Error opening conversation:', error);
      }
    }
    if (target) {
      setSection(target.type === 'direct' ? 'direct' : 'teams');
      openChannel(target);
    }
    clearChannelParam();
  };

  // `initial`: the first load. `selectFirst`: pick the first conversation even
  // though one was open (the open one was just left or deleted).
  const fetchChannels = async ({ initial = true, selectFirst = false }: { initial?: boolean; selectFirst?: boolean } = {}) => {
    try {
      if (initial) {
        setIsLoading(true);
        setLoadError(false);
      }
      // ?channel= only counts on the first load — later reloads must not re-select a stale one.
      const channelIdFromUrl = initial ? searchParams.get('channel') : null;
      const wide = isWide();
      // Landing: the first conversation's messages ride along with the list — but the server marks
      // that conversation read, so on a phone (list view, nothing opened yet) don't ask for it.
      const response = await chatService.listChannels(
        initial && (wide || channelIdFromUrl) ? { includeMessages: true, open: channelIdFromUrl } : undefined,
      );
      channelsRefreshedAtRef.current = Date.now();
      prefetchedMessagesRef.current = response.open_channel_id && response.open_messages
        ? { channelId: response.open_channel_id, data: response.open_messages }
        : null;
      setChannels(response.channels);
      setDirectMessages(response.direct_messages);

      if (channelIdFromUrl) {
        const target = [...response.channels, ...response.direct_messages].find((ch) => ch.id === channelIdFromUrl);
        clearChannelParam();
        if (target) {
          selectChannel(target);
          setSection(target.type === 'direct' ? 'direct' : 'teams');
          setMobileView('chat');
          return;
        }
      }

      // Open the most recent conversation (the server lists them newest first) —
      // on a wide layout only: on a phone nothing is opened (or marked read) until the user taps it.
      if (wide && (selectFirst || !selectedChannelIdRef.current)) {
        const first = response.direct_messages[0] ?? response.channels[0];
        if (first) selectChannel(first);
      }
    } catch (error: unknown) {
      console.error('Error fetching channels:', error);
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status !== 404) {
        if (initial) setLoadError(true);
        showErrorToast(error, "Couldn't load conversations", {
          id: 'team-chat-channels',
          retry: () => fetchChannels({ initial, selectFirst }),
        });
      }
    } finally {
      if (initial) setIsLoading(false);
    }
  };

  // `silent`: a background catch-up (reconnect, polling, tab refocus) — no
  // skeleton, no error toast. `unread`: on opening, where the divider goes.
  const fetchMessages = async (
    channelId: string,
    { silent = false, unread = 0 }: { silent?: boolean; unread?: number } = {},
  ) => {
    try {
      if (!silent) {
        setIsLoadingMessages(true);
        // Never show the previous conversation's messages under this one's header.
        setMessages([]);
        setNewFromId(null);
        setHasMoreOlder(null);
        autoPagesRef.current = 0;
        jumpToEndRef.current = true;
      }
      // The newest message we already hold from the server — a catch-up must reach it.
      const knownId = [...messagesRef.current].reverse().find((m) => !isLocal(m))?.id;
      const prefetched = prefetchedMessagesRef.current;
      prefetchedMessagesRef.current = null;
      const response = !silent && prefetched?.channelId === channelId
        ? prefetched.data
        : await chatService.listMessages(channelId);
      // A slow response for a conversation the user has already left must
      // not overwrite the open one.
      if (selectedChannelIdRef.current !== channelId) return;
      let fetched = response.messages;
      if (silent && knownId && fetched.length > 0 && !fetched.some((m) => m.id === knownId)) {
        // More than one page arrived while we were away: page back until we reach what we had.
        let more = response.has_more;
        for (let guard = 0; more && guard < 10; guard++) {
          const oldest = fetched[0];
          const older = await chatService.listMessages(channelId, 100, oldest.created_at, oldest.id);
          if (selectedChannelIdRef.current !== channelId) return;
          if (older.messages.length === 0) break;
          fetched = [...older.messages, ...fetched];
          more = older.has_more;
          if (older.messages.some((m) => m.id === knownId)) break;
        }
      }
      if (silent) setMessages((prev) => mergeWindow(prev, fetched));
      else {
        setMessages(sortMessages(fetched));
        setHasMoreOlder(!!response.has_more);
      }
      /* No separate POST /read: GET /channels/{id}/messages already marks the
         channel and its chat notifications read server-side. */
      unreadWhileHiddenRef.current = false;
      readAtRef.current[channelId] = Date.now();
      if (!silent) {
        const others = response.messages.filter((m) => m.user_id !== currentUser?.id);
        setNewFromId(unread > 0 && others.length > 0 ? others[Math.max(0, others.length - unread)].id : null);
      }

      const clearUnread = (list: Channel[]) => list.map((ch) => (ch.id === channelId ? { ...ch, unread_count: 0 } : ch));
      setChannels(clearUnread);
      setDirectMessages(clearUnread);
    } catch (error) {
      console.error('Error fetching messages:', error);
      if (!silent && selectedChannelIdRef.current === channelId) {
        showErrorToast(error, "Couldn't load messages", {
          id: 'team-chat-messages',
          retry: () => fetchMessages(channelId),
        });
      }
    } finally {
      // A stale request (the user already moved on) must not end the newer one's loading state.
      if (!silent && selectedChannelIdRef.current === channelId) {
        setIsLoadingMessages(false);
        setMessagesFor(channelId);
      }
    }
  };

  // Scrolling up (or "Load older messages"): the page before the oldest message we hold.
  const loadOlder = async () => {
    const channelId = selectedChannelIdRef.current;
    if (!channelId || loadingOlderRef.current || hasMoreRef.current !== true) return;
    const oldest = messagesRef.current.find((m) => !isLocal(m));
    if (!oldest) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const res = await chatService.listMessages(channelId, 50, oldest.created_at, oldest.id);
      if (selectedChannelIdRef.current !== channelId) return;
      const pane = scrollRef.current;
      if (pane) restoreScrollRef.current = { height: pane.scrollHeight, top: pane.scrollTop };
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        return sortMessages([...res.messages.filter((m) => !ids.has(m.id)), ...prev]);
      });
      setHasMoreOlder(!!res.has_more && res.messages.length > 0);
    } catch (error) {
      showErrorToast(error, "Couldn't load older messages", { id: 'team-chat-older', retry: () => loadOlder() });
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  };

  // Background refresh of the conversation list — unread counts and previews
  // of OTHER conversations (the live socket only covers the open one).
  const refreshChannelsSilently = async () => {
    try {
      channelsRefreshedAtRef.current = Date.now();
      const seq = ++refreshSeqRef.current;
      const startedAt = Date.now();
      const response = await chatService.listChannels();
      // A newer refresh was started meanwhile — this answer is out of date.
      if (seq !== refreshSeqRef.current) return;
      const openId = selectedChannelIdRef.current;
      // The open conversation is being read right now, and one read after this request
      // began has no unread even if this (older) snapshot still says so.
      const clearRead = (list: Channel[]) =>
        list.map((ch) => (ch.id === openId || (readAtRef.current[ch.id] ?? 0) >= startedAt ? { ...ch, unread_count: 0 } : ch));
      const nextChannels = clearRead(response.channels);
      const nextDMs = clearRead(response.direct_messages);
      setChannels(nextChannels);
      setDirectMessages(nextDMs);
      // Fresh member/online info for the open conversation (same id, so no refetch).
      const fresh = [...nextChannels, ...nextDMs].find((ch) => ch.id === openId);
      if (fresh) setSelectedChannel(fresh);
    } catch (error) {
      console.error('Error refreshing channels:', error);
    }
  };

  // Manual refresh of the chat only (open conversation + conversation list).
  const handleRefreshChat = async () => {
    const openId = selectedChannelIdRef.current;
    if (!openId) return;
    await Promise.all([fetchMessages(openId, { silent: true }), refreshChannelsSilently()]);
    toast.success('Chat refreshed');
  };

  /** Every way of opening a conversation goes through here, so its own draft is always the one loaded. */
  const selectChannel = (channel: Channel | null) => {
    if (!channel || selectedChannelIdRef.current !== channel.id) {
      setComposerText(channel ? draftsRef.current[channel.id] ?? '' : '');
      // A new conversation starts a new socket: don't carry the old one's state over.
      setConnectionStatus('connecting');
      setDropped(false);
    }
    setSelectedChannel(channel);
  };

  /** Opens a conversation, keeping each one's unsent draft. */
  const openChannel = (channel: Channel) => {
    selectChannel(channel);
    setMobileView('chat');
    setFindOpen(false);
    setFind('');
    setSelected(new Set());
    setReplyTo(null);
    setEditing(null);
    setReactFor(null);
    stickToBottomRef.current = true;
    setAtBottom(true);
    // Focus follows the switch: the message box on a wide layout, the conversation itself on a phone (no keyboard pop-up).
    setTimeout(() => {
      if (isWide()) composerRef.current?.focus();
      else sectionRef.current?.focus({ preventScroll: true });
    }, 60);
  };
  const openById = (id: string) => {
    const channel = [...channels, ...directMessages].find((c) => c.id === id);
    if (channel) openChannel(channel);
  };

  const toggleMute = (id: string) => {
    const next = new Set(mutedChannels);
    const wasMuted = next.has(id);
    if (wasMuted) next.delete(id);
    else next.add(id);
    setMutedChannels(next);
    saveMutedChannelIds(next);
    toast.success(wasMuted ? 'Notifications on' : 'Muted on this device');
  };

  const leaveOpenConversation = async (channelId: string) => {
    delete draftsRef.current[channelId];
    persistDrafts();
    selectChannel(null);
    setMessages([]);
    setMobileView('list');
    setOpenDialog(null);
    await fetchChannels({ initial: false, selectFirst: true });
  };
  useEffect(() => {
    leaveOpenConversationRef.current = leaveOpenConversation;
  });

  const handleLeaveChannel = async () => {
    if (!selectedChannel) return;
    const ok = await dialog.confirm({
      title: 'Leave team',
      message: `Leave "${selectedChannel.name}"? You'll need to be re-added to rejoin.`,
      variant: 'warning',
      confirmText: 'Leave',
    });
    if (!ok) return;
    try {
      await chatService.leaveChannel(selectedChannel.id);
      toast.success('Left team');
      await leaveOpenConversation(selectedChannel.id);
    } catch (e) {
      showErrorToast(e, "Couldn't leave team");
    }
  };

  const handleDeleteChannel = async () => {
    if (!selectedChannel) return;
    const ok = await dialog.confirm({
      title: 'Delete Team',
      message: 'Are you sure you want to delete this team?\nThis action cannot be undone.',
      variant: 'delete',
      confirmText: 'Delete Team',
      item: { label: 'TEAM', name: selectedChannel.name },
      warningNote: 'Deleting this team will permanently remove it and all its messages.',
    });
    if (!ok) return;
    deletingChannelRef.current = selectedChannel.id;
    try {
      await chatService.deleteChannel(selectedChannel.id);
      toast.success('Team deleted');
      await leaveOpenConversation(selectedChannel.id);
    } catch (e) {
      showErrorToast(e, "Couldn't delete team");
    }
  };

  // "Delete chat" on a direct conversation — for this user only; the other
  // person keeps the history and a new message brings the chat back.
  const handleDeleteDirectChat = async () => {
    if (!selectedChannel || selectedChannel.type !== 'direct') return;
    const ok = await dialog.confirm({
      title: 'Delete Chat',
      message: 'Delete this chat and all its messages?\nThis action cannot be undone.',
      variant: 'delete',
      confirmText: 'Delete Chat',
      item: { label: 'CHAT WITH', name: selectedChannel.name },
      warningNote: 'The messages are removed for you only. The other person still sees them, and the chat comes back if either of you sends a new message.',
    });
    if (!ok) return;
    try {
      await chatService.clearDirectChat(selectedChannel.id);
      toast.success('Chat deleted');
      await leaveOpenConversation(selectedChannel.id);
    } catch (e) {
      showErrorToast(e, "Couldn't delete chat");
    }
  };

  /* ── Sending ── */
  // My own message moves its conversation to the top of the list (the socket
  // only tells the others).
  const bumpConversation = (channelId: string, msg: LiveMessage) => {
    const bump = (list: Channel[]) =>
      list.map((c) =>
        c.id === channelId
          ? { ...c, ...previewFields(msg) }
          : c,
      );
    setChannels(bump);
    setDirectMessages(bump);
  };
  const addSent = (channelId: string, msg: LiveMessage, clientId?: string) => {
    // Only into the conversation it was sent to; the socket may already have delivered it.
    if (selectedChannelIdRef.current === channelId) {
      setMessages((prev) => upsertMessage(prev, msg, clientId));
    }
    bumpConversation(channelId, msg);
  };

  /* ── Optimistic sending ──
     Every send shows a local bubble at once ('sending', with its own client_id). The server
     message replaces it (matched by client_id, whether it arrives by the POST response or the
     socket echo). A failure keeps the bubble as "Not sent · Retry · Delete"; Retry reuses the same
     client_id (so a request that actually got through is not duplicated) and the same File. */
  const patchLocal = (clientId: string, patch: Partial<LiveMessage>) =>
    setMessages((prev) => prev.map((m) => (m.client_id === clientId && isLocal(m) ? { ...m, ...patch } : m)));
  const removeLocal = (clientId: string) =>
    setMessages((prev) => prev.filter((m) => !(m.client_id === clientId && isLocal(m))));

  const enqueueSend = (pending: PendingSend) => {
    pendingRef.current.set(pending.clientId, pending);
    const now = new Date().toISOString();
    const reply = pending.replyTo;
    const local: LiveMessage = {
      id: `local-${pending.clientId}`,
      client_id: pending.clientId,
      channel_id: pending.channelId,
      user_id: currentUser?.id ?? '',
      user_name: currentUser?.name ?? 'You',
      user_initials: '',
      content: pending.file ? '' : pending.text,
      message_type: pending.file ? 'file' : 'text',
      reply_to_id: pending.replyToId ?? null,
      reply_to_preview: reply ? reply.text || reply.attachments?.[0]?.name || '' : null,
      reply_to_user_name: reply ? (reply.authorId === currentUser?.id ? currentUser?.name : titleOfAuthor(reply.authorId)) : null,
      reply_to_user_id: reply?.authorId ?? null,
      is_pinned: false,
      is_edited: false,
      is_deleted: false,
      reactions: [],
      metadata: pending.file ? { file_url: pending.blobUrl, file_name: pending.file.name } : null,
      created_at: now,
      updated_at: now,
      local_status: 'sending',
      local_progress: pending.file ? 0 : undefined,
    };
    setMessages((prev) => upsertMessage(prev, local));
    // In order: an image goes out before the text that follows it.
    sendChainRef.current = sendChainRef.current.then(() => runSend(pending));
  };
  const titleOfAuthor = (id: string) => peopleMapRef.current.get(id)?.name ?? null;

  const runSend = async (pending: PendingSend): Promise<void> => {
    if (pending.cancelled) return;
    const controller = new AbortController();
    pending.controller = controller;
    patchLocal(pending.clientId, { local_status: 'sending', local_progress: pending.file ? 0 : undefined });
    const attempt = () => pending.file
      ? chatService.uploadAttachment(pending.channelId, pending.file, {
          clientId: pending.clientId,
          replyToId: pending.replyToId,
          signal: controller.signal,
          onProgress: (pct) => patchLocal(pending.clientId, { local_progress: pct }),
        })
      : chatService.sendMessage(
          pending.channelId,
          { content: pending.text, client_id: pending.clientId, ...(pending.replyToId ? { reply_to_id: pending.replyToId } : {}) },
          { signal: controller.signal },
        );
    try {
      let sent: LiveMessage;
      try {
        sent = await attempt();
      } catch (error) {
        // 409: the same client_id is still being processed — wait ~2s and ask again, same id.
        if (statusOf(error) !== 409 || pending.cancelled) throw error;
        await new Promise((r) => setTimeout(r, 2000));
        if (pending.cancelled) return;
        sent = await attempt();
      }
      pendingRef.current.delete(pending.clientId);
      if (pending.blobUrl) URL.revokeObjectURL(pending.blobUrl);
      addSent(pending.channelId, sent, pending.clientId);
    } catch (error) {
      if (pending.cancelled || axios.isCancel(error)) return;
      console.error('Error sending message:', error);
      const status = statusOf(error);
      if (status === 429) {
        const wait = retryAfterMs(error);
        pending.notBefore = wait ? Date.now() + wait : undefined;
        toast.error('Slow down — you are sending too fast', {
          description: wait ? `Try again in ${Math.ceil(wait / 1000)} seconds.` : 'Wait a moment, then press Retry.',
          id: 'team-chat-rate-limit',
        });
      } else if (!pending.file && !!(error as { response?: unknown })?.response
        && selectedChannelIdRef.current === pending.channelId
        && !(draftsRef.current[pending.channelId] ?? '').trim()) {
        // The server answered with a refusal and the box is empty: give the text back to edit.
        // (Never over text typed since — then it stays as a "Not sent" bubble below.)
        pendingRef.current.delete(pending.clientId);
        removeLocal(pending.clientId);
        showErrorToast(error, "Couldn't send message");
        draftsRef.current[pending.channelId] = pending.text;
        persistDrafts();
        setComposerText(pending.text);
        setComposerNonce((n) => n + 1);
        if (pending.replyTo) setReplyTo((cur) => cur ?? pending.replyTo ?? null);
        return;
      } else {
        showErrorToast(error, pending.file ? `Couldn't upload ${pending.file.name}` : "Couldn't send message", { id: `send-${pending.clientId}` });
      }
      if (selectedChannelIdRef.current !== pending.channelId) {
        // Not on screen any more: keep the text as that chat's draft (if it has none).
        pendingRef.current.delete(pending.clientId);
        if (!pending.file && !(draftsRef.current[pending.channelId] ?? '').trim()) {
          draftsRef.current[pending.channelId] = pending.text;
          persistDrafts();
        }
        return;
      }
      patchLocal(pending.clientId, { local_status: 'failed', local_progress: undefined });
    }
  };

  const clientIdOf = (m: Message) => m.id.replace(/^local-/, '');
  const handleRetry = (m: Message) => {
    const pending = pendingRef.current.get(clientIdOf(m));
    if (!pending) return;
    patchLocal(pending.clientId, { local_status: 'sending', local_progress: pending.file ? 0 : undefined });
    const wait = Math.max(0, (pending.notBefore ?? 0) - Date.now());
    sendChainRef.current = sendChainRef.current.then(async () => {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      await runSend(pending);
    });
  };
  const discardPending = (m: Message, abort: boolean) => {
    const id = clientIdOf(m);
    const pending = pendingRef.current.get(id);
    if (pending) {
      pending.cancelled = true;
      if (abort) pending.controller?.abort();
      if (pending.blobUrl) URL.revokeObjectURL(pending.blobUrl);
      pendingRef.current.delete(id);
    }
    removeLocal(id);
  };

  const handleSend = ({ text, attachments }: { text: string; attachments: Attachment[] }) => {
    if (!selectedChannel || connectionStatus === 'denied' || deletedRef.current.has(selectedChannel.id)) return;
    const channelId = selectedChannel.id;
    const reply = replyTo;
    setReplyTo(null);
    stopTyping();
    delete draftsRef.current[channelId];
    persistDrafts();
    stickToBottomRef.current = true;
    setAtBottom(true);

    // Images first (each its own message), then the text. The reply rides on the text;
    // with no text, on the first image.
    const content = text.trim() ? text : '';
    let replyPending = !content && !!reply;
    let skipped = 0;
    attachments.forEach((a) => {
      if (!a.file || !ALLOWED_ATTACHMENT_TYPES.includes(a.file.type) || a.file.size > MAX_ATTACHMENT_SIZE_BYTES) {
        skipped += 1;
        if (a.url) URL.revokeObjectURL(a.url);
        return;
      }
      const withReply = replyPending ? { replyToId: reply?.id, replyTo: reply ?? undefined } : {};
      replyPending = false;
      enqueueSend({ clientId: newClientId(), channelId, text: '', file: a.file, blobUrl: a.url, ...withReply });
    });
    if (skipped > 0) toast.error(`${skipped} file${skipped === 1 ? '' : 's'} not sent — only PNG, JPG, GIF or WebP up to 5 MB`);
    // Nothing went out (every image refused): keep the reply for the next try.
    if (replyPending && reply) setReplyTo(reply);

    if (content) {
      enqueueSend({ clientId: newClientId(), channelId, text: content, replyToId: reply?.id, replyTo: reply ?? undefined });
    }
  };

  const handleSaveEdit = async (text: string) => {
    const target = editing;
    if (!target || savingEditRef.current) return;
    const content = text.trim();
    if (!content) return;
    const original = messages.find((m) => m.id === target.id);
    if (content === original?.content.trim()) { setEditing(null); return; }
    savingEditRef.current = true;
    try {
      const updated = await chatService.updateMessage(target.id, content);
      setMessages((prev) => prev.map((m) => (m.id === target.id ? { ...m, ...updated, is_edited: true } : m)));
      setEditing(null);
      toast.success('Message edited');
    } catch (error) {
      // Stay in edit mode: the typed text is still in the box.
      showErrorToast(error, "Couldn't edit message — your text is still in the box");
    } finally {
      savingEditRef.current = false;
    }
  };

  const handleAddReaction = async (messageId: string, emoji: string) => {
    const me = currentUser?.id;
    const myName = currentUser?.name || 'You';
    const alreadyMine = !!me && !!messages
      .find((m) => m.id === messageId)
      ?.reactions.find((r) => r.emoji === emoji)
      ?.user_ids?.includes(me);
    const channelId = selectedChannel?.id;
    const before = messages.find((m) => m.id === messageId)?.reactions;
    const setReactions = (reactions: LiveReaction[]) =>
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    if (me) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          let reactions: LiveReaction[];
          if (!existing) {
            reactions = [...m.reactions, { emoji, count: 1, users: [myName], user_ids: [me] }];
          } else if (existing.user_ids?.includes(me)) {
            reactions = m.reactions
              .map((r) =>
                r.emoji === emoji
                  ? {
                      ...r,
                      count: r.count - 1,
                      user_ids: r.user_ids.filter((id) => id !== me),
                      users: r.users.filter((_, i) => r.user_ids[i] !== me),
                    }
                  : r,
              )
              .filter((r) => r.count > 0);
          } else {
            reactions = m.reactions.map((r) =>
              r.emoji === emoji
                ? { ...r, count: r.count + 1, users: [...r.users, myName], user_ids: [...(r.user_ids ?? []), me] }
                : r,
            );
          }
          return { ...m, reactions };
        }),
      );
    }
    try {
      const fresh = alreadyMine
        ? await chatService.removeReaction(messageId, emoji)
        : await chatService.addReaction(messageId, emoji);
      // The server's full reaction list for this message; an older server without it → refetch.
      if (fresh) setReactions(fresh);
      else if (channelId) void fetchMessages(channelId, { silent: true });
    } catch (error) {
      console.error('Error updating reaction:', error);
      showErrorToast(error, alreadyMine ? "Couldn't remove reaction" : "Couldn't add reaction");
      // Undo the optimistic change.
      if (before) setReactions(before);
    }
  };
  const handleReact = (messageId: string, emoji: string) => {
    void handleAddReaction(messageId, emoji);
    const next = { ...emojiUse, [emoji]: (emojiUse[emoji] ?? 0) + 1 };
    setEmojiUse(next);
    try { localStorage.setItem(EMOJI_USE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };

  const handleCopy = async (messageId: string) => {
    const message = messages.find((m) => m.id === messageId);
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message.content ?? '');
      setCopiedId(messageId);
      toast.success('Copied');
      setTimeout(() => setCopiedId((id) => (id === messageId ? null : id)), 1500);
    } catch (error) {
      showErrorToast(error, "Couldn't copy message");
    }
  };

  // Forward a message into other conversations (marked "Forwarded from …").
  // Resolves true when it went through, so the dialog stays open (with its picks) on failure.
  const handleForward = async (targetIds: string[]): Promise<boolean> => {
    const source = forwarding ? messages.find((m) => m.id === forwarding.id) : undefined;
    if (!source) { setForwarding(null); return true; }
    if (targetIds.length === 0) return false;
    // One call for all targets: the server checks access, labels each copy
    // "Forwarded from <original author>" and gives an image its own file copy.
    // 201 = all done; 207 = some failed ({ messages, failed: [{ channel_id, detail }] }).
    try {
      const { sent, failed } = await chatService.forwardMessage(source.id, targetIds);
      sent.forEach((msg) => addSent(msg.channel_id, msg));
      if (sent.length === 0) {
        toast.error("Couldn't forward the message");
        return false;
      }
      toast.success(`Forwarded to ${sent.length}`);
      const sentIds = new Set(sent.map((m) => m.channel_id));
      const failedIds = failed.length > 0
        ? failed.map((f) => String((f as { channel_id?: string })?.channel_id ?? f))
        : targetIds.filter((id) => !sentIds.has(id));
      if (failedIds.length > 0) {
        const nameOf = (id: string) => conversationNamesRef.current.get(id) ?? 'a conversation';
        const firstDetail = (failed[0] as { detail?: unknown } | undefined)?.detail;
        toast.error(`Couldn't forward to ${failedIds.map(nameOf).join(', ')}`, {
          description: typeof firstDetail === 'string' ? firstDetail : undefined,
        });
      }
      setForwarding(null);
      return true;
    } catch (error) {
      showErrorToast(error, "Couldn't forward message");
      return false;
    }
  };

  const handleCreateTeam = async (input: { name: string; description: string; memberIds: string[] }): Promise<boolean | 'name-taken'> => {
    try {
      const channel = await chatService.createChannel({
        name: input.name.trim(),
        description: input.description.trim() || undefined,
        // Teams are private: only their members see them.
        is_private: true,
        member_ids: input.memberIds,
      });
      setOpenDialog(null);
      toast.success(`Team “${input.name.trim()}” created`);
      setSection('teams');
      await fetchChannels({ initial: false });
      openChannel(channel);
      return true;
    } catch (error) {
      console.error('Error creating team:', error);
      if (statusOf(error) === 409) return 'name-taken';
      showErrorToast(error, "Couldn't create team");
      return false;
    }
  };

  const handleUpdateTeam = async (input: { name: string; description: string }): Promise<boolean | 'name-taken'> => {
    if (!selectedChannel) return false;
    const id = selectedChannel.id;
    const name = input.name.trim();
    const description = input.description.trim();
    try {
      const updated = await chatService.updateChannel(id, { name, description });
      const patch = { name: updated?.name ?? name, description: updated?.description ?? (description || null) };
      setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      setSelectedChannel((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
      toast.success('Team updated');
      return true;
    } catch (error) {
      if (statusOf(error) === 409) return 'name-taken';
      showErrorToast(error, "Couldn't update team");
      return false;
    }
  };

  const reloadOpenChannel = async (id: string) => {
    const updated = await chatService.getChannel(id);
    setChannels((prev) => prev.map((c) => (c.id === id ? updated : c)));
    if (selectedChannelIdRef.current === id) setSelectedChannel(updated);
  };
  const handleAddMembers = async (ids: string[]) => {
    if (!selectedChannel || ids.length === 0) return;
    try {
      await chatService.addMembers(selectedChannel.id, ids);
      toast.success(`${ids.length} added`);
      await reloadOpenChannel(selectedChannel.id);
    } catch (error) {
      showErrorToast(error, "Couldn't add members");
    }
  };
  const handleRemoveMember = async (userId: string) => {
    if (!selectedChannel) return;
    const name = selectedChannel.members.find((m) => m.user_id === userId)?.name ?? 'Member';
    try {
      await chatService.removeMember(selectedChannel.id, userId);
      toast.success(`${name} removed`);
      await reloadOpenChannel(selectedChannel.id);
    } catch (error) {
      showErrorToast(error, "Couldn't remove member");
    }
  };

  const handleStartDM = async (userId: string) => {
    setOpenDialog(null);
    const findDm = (list: Channel[]) =>
      list.find((dm) => dm.type === 'direct' && dm.members.some((m) => m.user_id === userId));
    // Already talking to them: just open it.
    const existing = findDm(directMessages);
    if (existing) {
      setSection('direct');
      openChannel(existing);
      return;
    }
    try {
      const channel = await chatService.createChannel({
        name: `dm-${Date.now()}`,
        type: 'direct',
        is_private: true,
        member_ids: [userId],
      });
      setSection('direct');
      await fetchChannels({ initial: false });
      openChannel(channel);
    } catch (error: unknown) {
      console.error('Error creating DM:', error);
      const data = (error as { response?: { data?: { detail?: unknown; channel_id?: string; id?: string } } })?.response?.data;
      const detail = data?.detail;
      const alreadyExists = statusOf(error) === 409 || /already exists/i.test(typeof detail === 'string' ? detail : JSON.stringify(detail ?? data ?? ''));
      if (alreadyExists) {
        // A DM that exists but isn't in the local list (hidden / cleared here): find it on the server.
        try {
          const fresh = await chatService.listChannels();
          setChannels(fresh.channels);
          setDirectMessages(fresh.direct_messages);
          let target = findDm(fresh.direct_messages);
          if (!target) {
            const d = (detail && typeof detail === 'object' ? detail : data) as { channel_id?: string; id?: string } | undefined;
            const id = d?.channel_id ?? d?.id;
            if (id) target = await chatService.getChannel(String(id));
          }
          if (target) {
            setSection('direct');
            openChannel(target);
            return;
          }
        } catch (lookupError) {
          console.error('Error looking up the existing DM:', lookupError);
        }
      }
      showErrorToast(error, "Couldn't start conversation");
    }
  };

  const retryRealtime = () => {
    if (chatService.isTracking()) chatService.retryNow();
    else setWsNonce((n) => n + 1);
  };

  const openUsersDialog = (kind: DialogKind) => {
    setOpenDialog(kind);
    loadUsers();
  };

  const jumpTo = (id: string) => {
    setOpenDialog(null);
    setFind('');
    setFindOpen(false);
    setTimeout(() => {
      document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      setHighlightId(id);
      setTimeout(() => setHighlightId(null), 1600);
    }, 50);
  };

  // One Esc handler, topmost first: only one layer closes per press. Popups own their Esc
  // (AppModal / menus mark it handled), and the composer handles its own edit/mention Esc.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (openDialog || forwarding || deleteTargets) return;
      if (selected.size > 0) { setSelected(new Set()); return; }
      if (reactFor) { setReactFor(null); return; }
      if (editing) { setEditing(null); return; }
      if (replyTo) { setReplyTo(null); return; }
      if (findOpen) { setFindOpen(false); setFind(''); return; }
      if (mobileView === 'chat' && !isWide()) setMobileView('list');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileView, openDialog, forwarding, deleteTargets, selected, reactFor, editing, replyTo, findOpen]);

  /* ── Live data → the UI's shapes ── */
  const meId = currentUser?.id ?? 'me';
  const allChannels = [...directMessages, ...channels];
  const onlineIds = new Set<string>();
  allChannels.forEach((c) => c.members.forEach((m) => { if (m.is_online) onlineIds.add(m.user_id); }));

  const peopleMap = new Map<string, Person>();
  // Only active users from User Management can be picked (new message, teams).
  // last_seen_at comes on channel members (any conversation the person is in).
  const lastSeenById = new Map<string, string>();
  allChannels.forEach((c) =>
    c.members.forEach((m) => {
      if (!m.last_seen_at) return;
      const prev = lastSeenById.get(m.user_id);
      if (!prev || ts(m.last_seen_at) > ts(prev)) lastSeenById.set(m.user_id, m.last_seen_at);
    }),
  );
  const directory: Person[] = availableUsers
    .filter((u) => u.is_active !== false)
    .map((u) => ({
      id: u.id,
      name: u.name || u.email,
      email: u.email,
      roleName: prettyRole(u.role),
      // Tenant admin only (a legacy 'admin' user role is a regular role).
      isAdmin: u.role === 'tenant_admin',
      avatarUrl: u.avatar_url,
      // Real "last seen" (socket heartbeat) when the server has it; else last login.
      lastSeen: ts(lastSeenById.get(u.id)) || ts(u.last_login) || undefined,
      presence: onlineIds.has(u.id) ? 'online' : undefined,
    }));
  directory.forEach((p) => peopleMap.set(p.id, p));
  allChannels.forEach((c) =>
    c.members.forEach((m) => {
      if (!peopleMap.has(m.user_id)) {
        peopleMap.set(m.user_id, {
          id: m.user_id, name: m.name || m.email, email: m.email, roleName: prettyRole(m.role), isAdmin: false,
          presence: m.is_online ? 'online' : undefined,
        });
      }
    }),
  );
  const meBase = peopleMap.get(meId);
  const me: Person = {
    id: meId,
    name: currentUser?.name || meBase?.name || 'You',
    email: meBase?.email ?? '',
    roleName: meBase?.roleName ?? prettyRole(permissions.role),
    avatarUrl: meBase?.avatarUrl,
    // Tenant admins manage every team (creating teams is can_create_channel — team leads too).
    isAdmin: isTenantAdmin,
    presence: 'online',
  };
  peopleMap.set(meId, me);
  messages.forEach((m) => {
    if (!peopleMap.has(m.user_id)) {
      peopleMap.set(m.user_id, { id: m.user_id, name: m.user_name || 'Former user', email: '', roleName: '', isAdmin: false });
    }
  });
  // Who wrote a conversation's last message (for the list preview).
  const authorOf = (c: Channel) => {
    // By id when the server sends it — two people can share a name.
    if (c.last_message_user_id) {
      const id = c.last_message_user_id;
      if (id !== meId && !peopleMap.has(id)) {
        peopleMap.set(id, { id, name: c.last_message_by || 'Former user', email: '', roleName: '', isAdmin: false });
      }
      return id;
    }
    const by = c.last_message_by;
    if (!by) return 'system';
    if (by === currentUser?.name) return meId;
    const member = c.members.find((m) => m.name === by);
    if (member) return member.user_id;
    const pseudo = `name:${by}`;
    if (!peopleMap.has(pseudo)) peopleMap.set(pseudo, { id: pseudo, name: by, email: '', roleName: '', isAdmin: false });
    return pseudo;
  };

  useEffect(() => { peopleMapRef.current = peopleMap; });
  const typingIds = Object.keys(typingUsers);
  const openMessages = messages.map(toUiMessage);
  const toConversation = (c: Channel): Conversation => {
    const isOpen = c.id === selectedChannel?.id;
    const memberIds = c.members.map((m) => m.user_id);
    const other = c.members.find((m) => m.user_id !== meId)?.user_id ?? memberIds[0] ?? '';
    const preview: Message[] = c.last_message
      ? [{ id: `last-${c.id}`, authorId: authorOf(c), text: c.last_message, at: ts(c.last_message_at), reactions: [] }]
      : [];
    return {
      id: c.id,
      kind: c.type === 'direct' ? 'direct' : 'team',
      name: c.name,
      description: c.description ?? undefined,
      createdBy: c.created_by,
      memberIds,
      // Team admins: the creator and members with the chat role 'admin'.
      adminIds: [...new Set([...(c.created_by ? [c.created_by] : []), ...c.members.filter((mm) => mm.role === 'admin').map((mm) => mm.user_id)])],
      canManage: c.type === 'direct' ? false : canManageChannel(c),
      participantIds: c.type === 'direct' ? [meId, other] : undefined,
      mutedBy: mutedChannels.has(c.id) ? [meId] : [],
      unreadFor: { [meId]: isOpen ? 0 : c.unread_count },
      typingIds: isOpen ? typingIds : [],
      messages: isOpen && openMessages.length > 0 ? openMessages : preview,
      createdAt: ts(c.created_at),
    };
  };
  const conversations = allChannels.map(toConversation);
  useEffect(() => { conversationNamesRef.current = new Map(conversations.map((c) => [c.id, titleOf(c, meId)])); });
  const people = [...peopleMap.values()];
  registerPeople(people);

  const openDeleted = !!selectedChannel && deletedIds.has(selectedChannel.id);
  // A team deleted while open is gone from the list but stays on screen, read-only, saying why.
  const active = selectedChannel
    ? conversations.find((c) => c.id === selectedChannel.id) ?? (openDeleted ? toConversation(selectedChannel) : null)
    : null;
  const activeAt = (c: Conversation) => Math.max(c.messages[c.messages.length - 1]?.at ?? 0, c.createdAt);
  const inSection = (s: NavSection) =>
    conversations.filter((c) => (s === 'all' ? true : s === 'teams' ? c.kind === 'team' : s === 'direct' ? c.kind === 'direct' : false));
  const unreadIn = (s: NavSection) =>
    inSection(s).reduce((n, c) => n + (c.mutedBy?.includes(meId) ? 0 : c.unreadFor?.[meId] ?? 0), 0);
  const counts: NavCounts = { all: unreadIn('all'), teams: unreadIn('teams'), direct: unreadIn('direct'), archived: 0 };
  const q = query.trim().toLowerCase();
  const listed = inSection(section)
    .filter((c) => !q
      || titleOf(c, meId).toLowerCase().includes(q)
      || (c.description ?? '').toLowerCase().includes(q))
    .sort((a, b) => activeAt(b) - activeAt(a));

  const shownMessages = (active?.messages ?? []).filter(
    (m) => !find.trim() || m.text.toLowerCase().includes(find.trim().toLowerCase()),
  );
  // Searching: if nothing loaded matches and older history exists, keep paging back (bounded).
  const shownCount = shownMessages.length;
  useEffect(() => {
    if (!findOpen || !find.trim()) { autoPagesRef.current = 0; return; }
    if (shownCount === 0 && hasMoreOlder === true && !loadingOlder && autoPagesRef.current < 10) {
      autoPagesRef.current += 1;
      void loadOlder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, find, shownCount, hasMoreOlder, loadingOlder]);
  const pinnedCount = active?.messages.filter((m) => m.pinned && !m.deleted).length ?? 0;
  const filesCount = active?.messages.reduce((n, m) => n + (m.deleted ? 0 : m.attachments?.length ?? 0), 0) ?? 0;
  const isTeam = active?.kind === 'team';
  const canManageActive = !!active?.canManage && !openDeleted;
  // Messages from others that arrived since the reader scrolled up.
  const seenIdx = seenUpToId ? messages.findIndex((m) => m.id === seenUpToId) : -1;
  const unseenCount = !atBottom && seenIdx >= 0
    ? messages.slice(seenIdx + 1).filter((m) => m.user_id !== currentUser?.id && !isLocal(m)).length
    : 0;

  const deleteModal = deleteTargets && (() => {
    const count = deleteTargets.length;
    const forEveryone = deleteTargets.every(canDeleteForEveryone);
    const allMine = deleteTargets.every((m) => m.user_id === currentUser?.id);
    const hasImage = deleteTargets.some((m) => m.message_type === 'file' && !m.is_deleted);
    const what = count > 1 ? `${count} messages` : hasImage ? 'image' : 'message';
    return (
      <AppModal
        mobileSheet
        open
        onCancel={() => { if (!deletingScope) setDeleteTargets(null); }}
        cancelDisabled={!!deletingScope}
        tone="warning"
        size="sm"
        density="compact"
        icon={<Trash2 className="h-5 w-5" />}
        title={`Delete ${what}?`}
        actions={[
          {
            label: deletingScope === 'me' ? 'Deleting…' : 'Delete for me',
            onClick: () => performDelete('me'),
            variant: forEveryone ? 'secondary' : 'destructive',
            disabled: !!deletingScope,
            loading: deletingScope === 'me',
          },
          ...(forEveryone
            ? [{
                label: deletingScope === 'everyone' ? 'Deleting…' : 'Delete for everyone',
                onClick: () => performDelete('everyone'),
                variant: 'destructive' as const,
                disabled: !!deletingScope,
                loading: deletingScope === 'everyone',
              }]
            : []),
        ]}
      >
        <p className="tf-body-secondary">
          {forEveryone
            ? `“Delete for everyone” leaves “This message was deleted” for all members${hasImage ? ' and removes the image from storage' : ''}. “Delete for me” only hides it for you.`
            : allMine
              ? 'Delete for everyone is only available for 24 hours after sending. You can still remove it from your view; others keep seeing it.'
              : 'It will be removed from your view only. Others in the chat will keep seeing it.'}
        </p>
      </AppModal>
    );
  })();

  // Message bubbles while a conversation (or the whole chat) is loading.
  const messagesSkeleton = (
    <div className="relative flex flex-1 flex-col gap-4 px-3 py-4 @min-[768px]:px-5" aria-busy="true">
      {[false, false, true, false, true, true, false].map((mine, i) => (
        <div key={i} className={`flex gap-2.5 ${mine ? 'justify-end' : ''}`}>
          {!mine && <Skeleton className="h-8 w-8 shrink-0 rounded-full" />}
          <div className={`flex max-w-[70%] flex-col gap-1.5 ${mine ? 'items-end' : 'items-start'}`}>
            {!mine && <Skeleton className="h-3 w-24" />}
            <Skeleton className={`h-10 rounded-2xl ${i % 2 === 0 ? 'w-56' : 'w-40'}`} />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    // Card, breadcrumb and frame come from chat/layout.tsx — this is the chat window.
    <div className="flex flex-1 min-h-0 flex-col [@media(max-height:700px)]:h-[calc(100dvh-4.5rem)] [@media(max-height:700px)]:flex-none">
      {/* A container, so the layout follows the window's width:
            < 768   one panel at a time + bottom navigation
            768+    two panels (list with section tabs · chat)
            1024+   compact three panels (icon rail · list · chat)
            1280+   full three panels (sidebar · list · chat)
          Themed in Info blue (CHAT_THEME). */}
      <div ref={layoutRef} className="@container relative flex min-h-0 flex-1 overflow-hidden bg-white dark:bg-slate-900" style={CHAT_THEME}>

        {/* Sidebar: full (1280+) / icon rail (1024–1279) */}
        <div className="hidden @min-[1280px]:flex"><ChatNav variant="full" section={section} onChange={setSection} unread={counts} hide={HIDDEN_SECTIONS} /></div>
        <div className="hidden @min-[1024px]:flex @min-[1280px]:hidden"><ChatNav variant="rail" section={section} onChange={setSection} unread={counts} hide={HIDDEN_SECTIONS} /></div>

        {/* List — phones: full width while the list is the view */}
        <div className={`${mobileView === 'list' ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col border-r border-gray-200 dark:border-slate-700 @min-[768px]:flex @min-[768px]:w-80 @min-[768px]:flex-none @min-[1024px]:w-72 @min-[1280px]:w-80`}>
          <div className="min-h-0 flex-1">
            <ConversationList
              title={SECTION_TITLE[section]}
              section={section}
              conversations={listed}
              hasAnyConversations={conversations.length > 0}
              me={me}
              activeId={selectedChannel?.id ?? null}
              onOpen={openById}
              query={query}
              onQuery={setQuery}
              state={isLoading ? 'loading' : loadError ? 'error' : 'ready'}
              onRetry={() => fetchChannels()}
              nav={<div className="hidden @min-[768px]:block @min-[1024px]:hidden"><ChatNav variant="tabs" section={section} onChange={setSection} unread={counts} hide={HIDDEN_SECTIONS} /></div>}
              canNew
              canCreateTeam={permissions.can_create_channel}
              onNew={() => openUsersDialog('new-direct')}
              onCreateTeam={() => openUsersDialog('create-team')}
            />
          </div>
          <div className="@min-[768px]:hidden"><ChatNav variant="bottom" section={section} onChange={(s) => { setSection(s); setMobileView('list'); }} unread={counts} hide={HIDDEN_SECTIONS} /></div>
        </div>

        <section
          ref={sectionRef}
          tabIndex={-1}
          aria-label={active ? titleOf(active, meId) : 'Conversation'}
          className={`${mobileView === 'chat' ? 'flex' : 'hidden'} relative min-w-0 flex-1 flex-col bg-slate-50/60 outline-none dark:bg-slate-950/40 @min-[768px]:flex`}
          onDragOver={(e) => { if (active && !editing) { e.preventDefault(); setDragOver(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) composerRef.current?.addFiles(e.dataTransfer.files); /* the composer refuses (with a notice) while editing */ }}
        >
          {loadError && !isLoading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">Chat is offline</p>
              <p className="tf-meta max-w-xs">We couldn’t reach the chat service. Try again in a moment.</p>
            </div>
          ) : isLoading ? (
            <>
              {/* ChatHeader's shape: avatar, name and status line. */}
              <div className="flex min-h-16 shrink-0 items-center gap-2.5 border-b border-gray-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" aria-hidden>
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              {messagesSkeleton}
            </>
          ) : !active || !selectedChannel ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              {conversations.length > 0 ? (
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue"><MessageSquareText className="h-7 w-7" /></span>
              ) : <TeamChatIllustration />}
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-50">{conversations.length > 0 ? 'Select a conversation' : 'Start your first chat'}</h2>
                <p className="mx-auto mt-1 max-w-sm tf-body-secondary">
                  {conversations.length > 0
                    ? 'Choose a team or person from the list to read and send messages.'
                    : permissions.can_create_channel
                      ? 'Create a team or message a teammate to get started.'
                      : 'Message a teammate to get started.'}
                </p>
              </div>
            </div>
          ) : (
            <>
              <ChatHeader
                c={active}
                me={me}
                onBack={() => setMobileView('list')}
                findOpen={findOpen}
                onFind={() => { setFindOpen((v) => !v); setFind(''); }}
                pinnedCount={pinnedCount}
                onPinned={() => setOpenDialog('pinned')}
                filesCount={filesCount}
                onFiles={() => setOpenDialog('files')}
                onDetails={() => setOpenDialog(isTeam ? 'details' : 'profile')}
                onMembers={() => openUsersDialog('members')}
                onMute={() => toggleMute(active.id)}
                onArchive={() => undefined}
                hideArchive
                onSelect={() => {
                  const first = active.messages.find((m) => !m.deleted);
                  if (first) setSelected(new Set([first.id]));
                }}
                selection={{
                  count: selected.size,
                  onClear: clearSelection,
                  onPin: (canManageActive || (active?.kind === 'direct' && !openDeleted)) ? () => void handleTogglePinSelected() : undefined,
                  onDelete: handleDeleteSelected,
                }}
                statusExtra={openDeleted ? (
                  <span className="inline-flex items-center gap-1 text-destructive">This team was deleted ·</span>
                ) : connectionStatus === 'denied' ? (
                  <span className="inline-flex items-center gap-1 text-destructive">No access ·</span>
                ) : connectionStatus === 'closed' ? (
                  <span className="inline-flex items-center gap-1 text-brand-orange-deep" title="Realtime unavailable — using refresh: checking for new messages every few seconds">
                    Offline · realtime unavailable, using refresh ·
                    <button type="button" onClick={retryRealtime} className="font-medium underline">Retry</button> ·
                  </span>
                ) : connectionStatus === 'connecting' && dropped ? (
                  <span className="inline-flex items-center gap-1 text-brand-orange-deep">
                    <Loader2 className="h-3 w-3 animate-spin" />Reconnecting… ·
                  </span>
                ) : null}
                extraMenu={(
                  <>
                    <DropdownMenuItem onSelect={() => void handleRefreshChat()}><RefreshCw className="h-4 w-4 text-menu-icon-share" />Refresh chat</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {isTeam ? (
                      <>
                        <DropdownMenuItem onSelect={() => void handleLeaveChannel()}><LogOut className="h-4 w-4 text-menu-icon-archive" />Leave team</DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          disabled={!canManageActive}
                          onSelect={() => void handleDeleteChannel()}
                        >
                          <Trash2 className="h-4 w-4" />Delete team
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <DropdownMenuItem className="text-destructive" onSelect={() => void handleDeleteDirectChat()}>
                        <Trash2 className="h-4 w-4" />Delete chat
                      </DropdownMenuItem>
                    )}
                  </>
                )}
              />

              {findOpen && (
                <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                  <Search className="h-4 w-4 text-gray-400" />
                  <input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search messages in this chat" aria-label="Search messages" className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30" />
                  {find && <span className="shrink-0 tf-meta tabular-nums">{shownMessages.length} found{hasMoreOlder ? ' in loaded messages' : ''}</span>}
                  {hasMoreOlder && (
                    <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="shrink-0 text-xs font-medium text-brand-blue hover:underline disabled:opacity-50">
                      {loadingOlder ? 'Loading…' : 'Search older'}
                    </button>
                  )}
                  <IconBtn label="Close search" onClick={() => { setFindOpen(false); setFind(''); }}><X className="h-4 w-4" /></IconBtn>
                </div>
              )}

              <div className="relative flex min-h-0 flex-1 flex-col">
                <ChatDoodle />
                {isLoadingMessages || messagesFor !== selectedChannel.id ? messagesSkeleton : (
                  <MessageList
                    key={active.id}
                    ref={scrollRef}
                    c={active}
                    me={me}
                    messages={shownMessages}
                    find={find}
                    selected={selected}
                    unreadStartId={newFromId}
                    reactFor={reactFor}
                    setReactFor={setReactFor}
                    favEmojis={favEmojis}
                    copiedId={copiedId}
                    highlightId={highlightId}
                    onScroll={handlePaneScroll}
                    canDelete={(m) => !m.deleted}
                    canDeleteEveryone={(m) => { const live = messages.find((x) => x.id === m.id); return !!live && canDeleteForEveryone(live); }}
                    hasMore={hasMoreOlder}
                    loadingOlder={loadingOlder}
                    onLoadOlder={() => void loadOlder()}
                    actions={{
                      onReact: (m, e) => handleReact(m.id, e),
                      onReply: (m) => { setEditing(null); setReplyTo(m); composerRef.current?.focus(); },
                      onEdit: (m) => { setReplyTo(null); setComposerText(draftsRef.current[active.id] ?? ''); setEditing(m); },
                      onForward: (m) => setForwarding(m),
                      onPin: (m, v) => void handlePin(m.id, v),
                      onCopy: (m) => void handleCopy(m.id),
                      onDelete: (m) => {
                        const live = messages.find((x) => x.id === m.id);
                        if (live) setDeleteTargets([live]);
                      },
                      onToggleSelect: (m) => toggleSelect(m.id),
                      onRetry: handleRetry,
                      onDiscard: (m) => discardPending(m, false),
                      onCancelSend: (m) => discardPending(m, true),
                      onOpenAttachment: (a) => { if (a.url) setViewerAttachment({ url: a.url, name: a.name }); },
                      onJumpTo: jumpTo,
                    }}
                  />
                )}
                {!atBottom && !isLoadingMessages && (
                  <button
                    type="button"
                    onClick={() => scrollPaneToEnd(true)}
                    className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-md hover:bg-gray-50"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                    {unseenCount > 0 ? `${unseenCount > 99 ? '99+' : unseenCount} new message${unseenCount === 1 ? '' : 's'}` : 'Jump to latest'}
                  </button>
                )}
              </div>

              <Composer
                key={`${active.id}:${editing?.id ?? 'new'}:${composerNonce}`}
                ref={composerRef}
                placeholder={isTeam ? `Message ${titleOf(active, meId)}` : `Message ${titleOf(active, meId).split(' ')[0]}`}
                members={active.memberIds.map((id) => peopleMap.get(id)).filter((p): p is Person => !!p)}
                meId={meId}
                imagesOnly
                initialText={composerText}
                onTextChange={(text) => {
                  // Refs and the socket only — this runs while the composer updates.
                  if (text) draftsRef.current[active.id] = text;
                  else delete draftsRef.current[active.id];
                  persistDrafts();
                  if (text.trim()) notifyTyping();
                  else stopTyping();
                }}
                replyTo={replyTo}
                onCancelReply={() => setReplyTo(null)}
                editing={editing}
                onCancelEdit={() => setEditing(null)}
                lockedReason={openDeleted ? 'This team was deleted' : connectionStatus === 'denied' ? 'You no longer have access to this conversation' : undefined}
                onSend={(input) => handleSend(input)}
                onSaveEdit={(text) => void handleSaveEdit(text)}
              />

              {dragOver && (
                <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-blue bg-brand-blue/5 text-center text-brand-blue">
                  <span className="text-sm font-semibold">Drop images to attach</span>
                  <span className="text-xs">PNG, JPG, GIF, WebP · up to 5 MB</span>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {deleteModal}

      {active && (
        <>
          {active.kind === 'team' && (
            <>
              <MembersDialog
                key={`m-${active.id}`}
                c={active}
                me={me}
                people={directory}
                open={openDialog === 'members'}
                onClose={() => setOpenDialog(null)}
                onAdd={(ids) => void handleAddMembers(ids)}
                onRemove={(id) => void handleRemoveMember(id)}
                onToggleAdmin={() => undefined}
                hideAdminToggle
              />
              <TeamDetailsDialog
                key={`d-${active.id}-${openDialog === 'details'}`}
                c={active}
                me={me}
                open={openDialog === 'details'}
                onClose={() => setOpenDialog(null)}
                showIcon={false}
                hideArchive
                nameTaken={(n) => channels.some((c) => c.id !== active.id && c.name.trim().toLowerCase() === n.trim().toLowerCase())}
                onSave={handleUpdateTeam}
                onMembers={() => openUsersDialog('members')}
                onPinned={() => setOpenDialog('pinned')}
                onFiles={() => setOpenDialog('files')}
                onArchive={() => undefined}
              />
            </>
          )}
          {active.kind !== 'team' && (
            <ProfileDialog c={active} me={me} open={openDialog === 'profile'} onClose={() => setOpenDialog(null)} onFiles={() => setOpenDialog('files')} />
          )}
          <PinnedDialog c={active} me={me} open={openDialog === 'pinned'} onClose={() => setOpenDialog(null)} onJump={jumpTo} onUnpin={(id) => void handlePin(id, false)}
            partial={hasMoreOlder === true} loadingOlder={loadingOlder} onLoadOlder={() => void loadOlder()} />
          <FilesDialog
            c={active}
            me={me}
            open={openDialog === 'files'}
            onClose={() => setOpenDialog(null)}
            onOpenFile={(a) => { if (a.url) setViewerAttachment({ url: a.url, name: a.name }); }}
            partial={hasMoreOlder === true}
            loadingOlder={loadingOlder}
            onLoadOlder={() => void loadOlder()}
          />
          <ForwardDialog
            key={`f-${forwarding?.id ?? 'none'}`}
            open={!!forwarding}
            onClose={() => setForwarding(null)}
            message={forwarding}
            conversations={conversations}
            me={me}
            onForward={handleForward}
          />
        </>
      )}
      <NewDirectDialog
        key={`n-${openDialog}`}
        open={openDialog === 'new-direct'}
        onClose={() => setOpenDialog(null)}
        me={me}
        people={directory}
        subtitle="Start a private chat with an active user from User Management."
        onStart={(pid) => void handleStartDM(pid)}
      />
      <CreateTeamDialog
        key={`t-${openDialog === 'create-team'}`}
        open={openDialog === 'create-team'}
        onClose={() => setOpenDialog(null)}
        me={me}
        people={directory}
        showIcon={false}
        nameTaken={(n) => channels.some((c) => c.name.trim().toLowerCase() === n.trim().toLowerCase())}
        onCreate={handleCreateTeam}
      />

      <ChatAttachmentViewer attachment={viewerAttachment} onClose={closeViewer} />
    </div>
  );
}
