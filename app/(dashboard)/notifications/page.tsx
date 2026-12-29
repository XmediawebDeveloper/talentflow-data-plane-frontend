'use client';

import { PageHelp } from '@/components/help/PageHelp';
import { useState, useEffect, useCallback, useRef, Fragment, type ReactNode, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  Bell,
  CheckCircle,
  AlertCircle,
  Info,
  Loader2,
  Check,
  CheckCheck,
  Trash2,
  Filter,
  RefreshCw,
  Search,
  X,
  ArrowUp,
} from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import notificationService, { Notification, NotificationListResponse } from '@/lib/services/notificationService';
import { canOpenActionUrl } from '@/lib/navigation/routeAccess';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useDebounce } from '@/lib/hooks/useDebounce';
import FilterSelect from '@/components/ui/filter-select';
import ListPagination from '@/components/ListPagination';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { showErrorToast } from '@/lib/utils/errorToast';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import { formatISTAgo, toISODateIST } from '@/lib/utils/dateUtils';
import { Skeleton } from '@/components/ui/skeleton';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const DAY_MS = 86400000;

const categories = [
  { value: undefined, label: 'All Categories' },
  { value: 'resume', label: 'Resumes' },
  { value: 'assessment', label: 'Assessments' },
  { value: 'candidate', label: 'Candidates' },
  { value: 'team', label: 'Team' },
  { value: 'chat', label: 'Chat' },
  { value: 'system', label: 'System' },
  { value: 'billing', label: 'Billing' },
];

type DayGroup = 'Today' | 'Yesterday' | 'This week' | 'Earlier';

/** Which section a notification sits in, by its IST calendar day. */
function dayGroupOf(createdAt: string): DayGroup {
  const day = toISODateIST(createdAt);
  const now = Date.now();
  if (!day || day >= toISODateIST(new Date(now))) return 'Today';
  if (day >= toISODateIST(new Date(now - DAY_MS))) return 'Yesterday';
  if (day >= toISODateIST(new Date(now - 6 * DAY_MS))) return 'This week';
  return 'Earlier';
}

/** The searched words, marked inside a title/message. */
function highlight(text: string, term: string): ReactNode {
  if (!term || !text) return text;
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(needle);
  while (at !== -1) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className="rounded-[2px] bg-brand-blue/15 px-0.5 text-inherit">
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
    at = lower.indexOf(needle, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

function getNotificationStyle(type: string) {
  switch (type) {
    case 'success':
      return { icon: CheckCircle, bgColor: 'bg-success-subtle', iconColor: 'text-success-strong' };
    case 'warning':
      return { icon: AlertCircle, bgColor: 'bg-warning-subtle', iconColor: 'text-warning-strong' };
    case 'error':
      return { icon: AlertCircle, bgColor: 'bg-destructive-subtle', iconColor: 'text-destructive-strong' };
    default:
      return { icon: Info, bgColor: 'bg-gray-100', iconColor: 'text-gray-600' };
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const { isTenantAdmin, hasPermission } = useAuth();
  const canOpen = (n: Notification) => canOpenActionUrl(n.action_url, { isTenantAdmin, hasPermission });
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  /** Rows matching the current tab + category + search (drives pagination). */
  const [total, setTotal] = useState(0);
  /** Every notification (All tab, no filter) — null until such a response lands. */
  const [allTotal, setAllTotal] = useState<number | null>(null);
  const [unreadCount, setUnreadCount] = useState(0); // all unread, chat included
  const [chatUnread, setChatUnread] = useState(0);
  const [filterUnread, setFilterUnread] = useState(0); // unread matching category + search
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(undefined);
  const [searchInput, setSearchInput] = useState('');
  /* Set when the search must apply at once (restore, clear, Enter) instead of
     after the debounce; typing hands control back to the debounced value. */
  const [instantSearch, setInstantSearch] = useState<string | null>(null);
  const debouncedSearch = useDebounce(searchInput, 350);
  const search = (instantSearch ?? debouncedSearch).trim();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rangeStart, setRangeStart] = useState(0); // offset the shown page was fetched at
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pendingNew, setPendingNew] = useState(0);
  const [confirm, setConfirm] = useState<null | 'clear' | 'bulk'>(null);
  const [busy, setBusy] = useState(false);
  // Bumped by the load-failure toast's Retry to re-run the page load.
  const [reloadKey, setReloadKey] = useState(0);
  const hasFilters = !!categoryFilter || !!search;

  // Re-render once a minute so "5m ago" (and Today/Yesterday) stays current.
  const [, setAgoTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setAgoTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  /* The toolbar and day headers pin under the sticky breadcrumb; its real
     height (it can wrap) is published as --crumb-h, as on Resume Database. */
  const [crumbHeight, setCrumbHeight] = useState(0);
  const crumbObserver = useRef<ResizeObserver | null>(null);
  const crumbRef = useCallback((el: HTMLElement | null) => {
    crumbObserver.current?.disconnect();
    crumbObserver.current = null;
    if (!el) return;
    const measure = () => setCrumbHeight(el.getBoundingClientRect().height);
    measure();
    crumbObserver.current = new ResizeObserver(measure);
    crumbObserver.current.observe(el);
  }, []);

  // Persist scroll + filter state so returning to this page restores it exactly.
  const rootRef = useScrollRestoration<HTMLElement>('notifications', !loading);
  const restored = useListStatePersistence(
    'notifications',
    { filter, categoryFilter, search: searchInput, page, pageSize },
    (s) => {
      if (s.filter === 'all' || s.filter === 'unread') setFilter(s.filter);
      if (typeof s.categoryFilter === 'string') setCategoryFilter(s.categoryFilter);
      if (typeof s.search === 'string' && s.search.length <= 100) {
        setSearchInput(s.search);
        setInstantSearch(s.search);
      }
      if (typeof s.pageSize === 'number' && PAGE_SIZE_OPTIONS.includes(s.pageSize)) setPageSize(s.pageSize);
      if (typeof s.page === 'number' && s.page >= 1) setPage(Math.floor(s.page));
    },
  );

  /* Unread tab: rows marked read stay on screen (no jump), but the server's
     unread list has already lost them — so the next pages start that many rows
     earlier, or they would skip rows. One entry per page the marks were made on. */
  const markedRef = useRef<{ page: number; count: number }[]>([]);
  const offsetFor = useCallback((p: number) => {
    const shift = filter === 'unread'
      ? markedRef.current.reduce((sum, m) => (m.page < p ? sum + m.count : sum), 0)
      : 0;
    return Math.max(0, (p - 1) * pageSize - shift);
  }, [filter, pageSize]);

  /* Bumped by every fetch and on unmount, so a response from an older request
     (previous filter/page) is dropped instead of replacing the newer list. */
  const fetchSeqRef = useRef(0);
  useEffect(() => () => { fetchSeqRef.current += 1; }, []);

  const applyCounts = useCallback((r: NotificationListResponse) => {
    setUnreadCount(r.unread_count);
    setChatUnread(r.chat_unread_count ?? 0);
    setFilterUnread(r.filter_unread_count ?? r.unread_count);
  }, []);

  /** Loads the current page. `silent` keeps the rows on screen (no skeleton, no error toast). */
  const fetchPage = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    const seq = ++fetchSeqRef.current;
    const isStale = () => seq !== fetchSeqRef.current;
    if (!silent) setLoading(true);
    const offset = offsetFor(page);
    try {
      const response = await notificationService.getNotifications(
        pageSize, offset, filter === 'unread', categoryFilter, { throwOnError: true, search },
      );
      if (isStale()) return;
      // A page emptied by deletes (or a shorter list on return): go to the last real page.
      if (response.notifications.length === 0 && page > 1 && response.total > 0) {
        setPage(Math.max(1, Math.ceil(response.total / pageSize)));
        return;
      }
      setNotifications(response.notifications);
      setLoadError(null);
      setRangeStart(offset);
      setTotal(response.total);
      applyCounts(response);
      if (filter === 'all' && !categoryFilter && !search) setAllTotal(response.total);
      setSelected((prev) => {
        if (prev.size === 0) return prev;
        const ids = new Set(response.notifications.map((n) => n.id));
        return new Set([...prev].filter((id) => ids.has(id)));
      });
    } catch (error) {
      if (isStale()) return;
      if (silent) {
        console.warn('Could not refresh notifications:', error);
      } else {
        console.error('Error fetching notifications:', error);
        setLoadError(error);
        showErrorToast(error, "Couldn't load notifications", {
          id: 'notifications-load',
          retry: () => setReloadKey((k) => k + 1),
        });
      }
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [filter, categoryFilter, search, page, pageSize, offsetFor, applyCounts]);

  useEffect(() => {
    if (!restored) return;
    void fetchPage();
  }, [restored, fetchPage, reloadKey]);

  /** Counts only (after a read), so the header and buttons match the server. */
  const refreshCounts = useCallback(async () => {
    try {
      const r = await notificationService.getNotifications(1, 0, false, categoryFilter, { throwOnError: true, search });
      applyCounts(r);
    } catch { /* the next page load corrects them */ }
  }, [categoryFilter, search, applyCounts]);

  /* Any change of what the list shows starts again at page 1 with nothing
     selected. Done in the handlers (not an effect) so a restored page survives. */
  const resetView = () => {
    setPage(1);
    setSelected(new Set());
    setPendingNew(0);
    markedRef.current = [];
  };
  const changeFilter = (f: 'all' | 'unread') => { if (f !== filter) { setFilter(f); resetView(); } };
  const changeCategory = (c: string | undefined) => { setCategoryFilter(c); resetView(); };
  const changeSearch = (v: string) => { setSearchInput(v); setInstantSearch(null); resetView(); };
  const applySearchNow = (v: string) => { setSearchInput(v); setInstantSearch(v); resetView(); };
  const changePage = useCallback((p: number) => { setPage(p); setSelected(new Set()); }, []);

  /* Live: the header bell's WebSocket handler re-broadcasts each new
     (non-chat) notification and every read made in the bell. Kept in a ref so
     the listeners are added once and always see the current view. */
  const liveRef = useRef({ page, filter, hasFilters, selectedCount: selected.size, loading, fetchPage, refreshCounts, ids: notifications.map((n) => n.id) });
  useEffect(() => {
    liveRef.current = { page, filter, hasFilters, selectedCount: selected.size, loading, fetchPage, refreshCounts, ids: notifications.map((n) => n.id) };
  });
  useEffect(() => {
    const onNew = () => {
      const v = liveRef.current;
      const scroller = document.getElementById('main-content');
      const atTop = !scroller || scroller.scrollTop < 120;
      // At the top of an unfiltered list nothing moves under the reader: show it straight away.
      if (v.page === 1 && v.filter === 'all' && !v.hasFilters && atTop && v.selectedCount === 0 && !v.loading) {
        void v.fetchPage({ silent: true });
      } else {
        setPendingNew((n) => n + 1);
        void v.refreshCounts();
      }
    };
    const onRead = (e: Event) => {
      const detail = (e as CustomEvent<{ ids?: string[]; all?: boolean }>).detail ?? {};
      const v = liveRef.current;
      if (Array.isArray(detail.ids)) {
        const ids = new Set(detail.ids);
        setNotifications((prev) => {
          const newlyRead = prev.filter((n) => ids.has(n.id) && !n.is_read).length;
          if (newlyRead && v.filter === 'unread') markedRef.current.push({ page: v.page, count: newlyRead });
          return newlyRead ? prev.map((n) => (ids.has(n.id) ? { ...n, is_read: true } : n)) : prev;
        });
        void v.refreshCounts();
      } else {
        void v.fetchPage({ silent: true });
      }
    };
    window.addEventListener('wsNotificationReceived', onNew);
    window.addEventListener('tf:notifications-read', onRead);
    return () => {
      window.removeEventListener('wsNotificationReceived', onNew);
      window.removeEventListener('tf:notifications-read', onRead);
    };
  }, []);

  const showNewNotifications = () => {
    resetView();
    document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 1) void fetchPage();
  };

  /** Marks rows read on screen; in the Unread tab they stay until the page changes. */
  const markReadLocally = (ids: string[]) => {
    const idSet = new Set(ids);
    const newlyRead = notifications.filter((n) => idSet.has(n.id) && !n.is_read).length;
    if (!newlyRead) return;
    setNotifications((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - newlyRead));
    setFilterUnread((c) => Math.max(0, c - newlyRead));
    if (filter === 'unread') markedRef.current.push({ page, count: newlyRead });
  };

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await notificationService.markAsRead([notificationId]);
      markReadLocally([notificationId]);
      // The header bell keeps its own count — tell it to refresh.
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      void refreshCounts();
    } catch (error) {
      console.error('Error marking as read:', error);
      showErrorToast(error, "Couldn't mark notification as read");
    }
  };

  // Marks everything the current category/search shows (both tabs).
  const handleMarkAllAsRead = async () => {
    setBusy(true);
    try {
      await notificationService.markAllAsRead({ category: categoryFilter, search });
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      if (filter === 'unread') {
        markedRef.current = [];
        setPage(1);
        await fetchPage({ silent: true });
      } else {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        await refreshCounts();
      }
    } catch (error) {
      console.error('Error marking all as read:', error);
      showErrorToast(error, "Couldn't mark notifications as read");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (notificationId: string) => {
    try {
      await notificationService.deleteNotification(notificationId);
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      setSelected((prev) => { const next = new Set(prev); next.delete(notificationId); return next; });
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      void fetchPage({ silent: true }); // pull the next row up into this page
    } catch (error) {
      console.error('Error deleting notification:', error);
      showErrorToast(error, "Couldn't delete notification");
    }
  };

  const selectedIds = notifications.filter((n) => selected.has(n.id)).map((n) => n.id);
  const selectedUnread = notifications.filter((n) => selected.has(n.id) && !n.is_read).length;
  const allOnPageSelected = notifications.length > 0 && selectedIds.length === notifications.length;
  const someOnPageSelected = selectedIds.length > 0 && !allOnPageSelected;
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someOnPageSelected;
  }, [someOnPageSelected]);

  const toggleOne = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleAllOnPage = () => setSelected(allOnPageSelected ? new Set() : new Set(notifications.map((n) => n.id)));

  const handleBulkMarkRead = async () => {
    const ids = notifications.filter((n) => selected.has(n.id) && !n.is_read).map((n) => n.id);
    if (!ids.length) return;
    setBusy(true);
    try {
      await notificationService.markAsRead(ids);
      markReadLocally(ids);
      setSelected(new Set());
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      void refreshCounts();
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      showErrorToast(error, "Couldn't mark notifications as read");
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    setConfirm(null);
    const ids = selectedIds;
    if (!ids.length) return;
    setBusy(true);
    try {
      const { deleted_count } = await notificationService.deleteNotificationsBulk(ids);
      const gone = new Set(ids);
      setNotifications((prev) => prev.filter((n) => !gone.has(n.id)));
      setSelected(new Set());
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      toast.success(`Deleted ${deleted_count} notification${deleted_count === 1 ? '' : 's'}`);
      await fetchPage({ silent: true });
    } catch (error) {
      console.error('Error deleting notifications:', error);
      showErrorToast(error, "Couldn't delete the selected notifications");
    } finally {
      setBusy(false);
    }
  };

  // Clears everything the current view shows (tab + category + search).
  const handleClearAll = async () => {
    setConfirm(null);
    setBusy(true);
    try {
      await notificationService.deleteAllNotifications({
        unreadOnly: filter === 'unread',
        category: categoryFilter,
        search,
      });
      window.dispatchEvent(new CustomEvent('notificationTrigger'));
      resetView();
      if (filter === 'all' && !hasFilters) setAllTotal(0);
      if (page === 1) await fetchPage({ silent: true });
    } catch (error) {
      console.error('Error clearing notifications:', error);
      showErrorToast(error, "Couldn't clear notifications");
    } finally {
      setBusy(false);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      await handleMarkAsRead(notification.id);
    }
    router.push(notification.action_url as string);
  };

  const categoryLabel = (value: string | undefined) => categories.find((c) => c.value === value)?.label ?? value;
  const bellUnread = Math.max(0, unreadCount - chatUnread);
  const markAllCount = hasFilters ? filterUnread : unreadCount;
  const rangeEnd = rangeStart + notifications.length;
  const showFilterBar = !(filter === 'all' && !categoryFilter && !search && !searchInput && !loading && total === 0);

  const headerSummary = hasFilters
    ? `${filterUnread} unread in this view`
    : `${bellUnread > 0 ? `${bellUnread} unread` : 'All caught up!'}${chatUnread > 0 ? ` · ${chatUnread} unread chat` : ''}${allTotal !== null ? ` · ${allTotal} total` : ''}`;

  const clearDescription = (() => {
    if (filter === 'all' && !hasFilters) return 'This will permanently delete all your notifications. This cannot be undone.';
    const parts = [
      filter === 'unread' ? 'unread' : '',
      categoryFilter ? categoryLabel(categoryFilter) : '',
    ].filter(Boolean).join(' ');
    return `This will permanently delete all ${parts ? `${parts} ` : ''}notifications${search ? ` matching “${search}”` : ''} in the current view. This cannot be undone.`;
  })();

  const tabClass = (active: boolean) =>
    `flex-1 sm:flex-none px-3 py-1.5 text-sm font-medium rounded-md transition-colors motion-reduce:transition-none ${
      active
        ? 'bg-white text-gray-900 shadow-sm dark:!bg-slate-700 dark:!text-slate-100'
        : 'text-gray-600 hover:text-gray-900 dark:text-slate-300 dark:hover:text-slate-100'
    }`;

  // Section header before the first row of each day group on this page.
  const dayGroups = notifications.map((n) => dayGroupOf(n.created_at));

  return (
    <main ref={rootRef} className="tf-page" style={{ '--crumb-h': `${crumbHeight}px` } as CSSProperties}>
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
      <PageBreadcrumb className="mb-4 md:mb-6" barRef={crumbRef} items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Notifications' }]} />
      <PageHelp id="notifications" summary="All your alerts in one place: billing, units, invites, results and messages." tips={["Click a notification to open the related page. Mark items read to clear the bell count.", "You get alerts when units are running low or used up, so you can top up in time.", "Choose which alerts you get in Profile Settings."]} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
            <Bell className="w-4 h-4 text-brand-blue" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="tf-page-title">Notifications</h1>
            {loading && allTotal === null && notifications.length === 0
              ? <Skeleton aria-busy="true" aria-label="Loading notification count" className="mt-1 h-3.5 w-36" />
              : <p className="tf-body-muted" aria-live="polite">{headerSummary}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
          <IconButton bare label="Refresh"
            onClick={() => { setPendingNew(0); void fetchPage(); }}
            className="p-2 text-gray-600 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </IconButton>
          {markAllCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={busy}
              title={hasFilters ? 'Marks every unread notification in this view as read' : 'Marks every notification as read'}
              className="tf-btn tf-btn-primary px-4 py-2 text-sm bg-brand-blue shadow-md shadow-brand-blue/25 ring-1 ring-white/10 hover:bg-brand-blue-2 transition-colors flex gap-1.5 whitespace-normal justify-start disabled:opacity-60"
            >
              <CheckCheck className="w-4 h-4" aria-hidden="true" />
              {hasFilters ? `Mark ${markAllCount} read` : 'Mark all read'}
            </button>
          )}
          {total > 0 && (
            <button
              type="button"
              onClick={() => setConfirm('clear')}
              disabled={busy}
              className="tf-btn px-4 py-2 text-sm text-red-600 bg-white border border-red-200 hover:bg-red-50 dark:hover:bg-red-500/10 hover:border-red-300 dark:border-red-500/40 transition-colors flex gap-1.5 items-center disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              {filter === 'all' && !hasFilters ? 'Clear all' : 'Clear view'}
            </button>
          )}
        </div>
      </div>

      {/* No notifications at all (All tab, no filter): nothing to narrow, so only the empty state shows. */}
      {showFilterBar && (
      <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3 mb-4">
        <div role="tablist" aria-label="Notification filter" className="flex bg-gray-100 dark:!bg-slate-800 ring-1 ring-inset ring-gray-200/70 dark:ring-slate-700 rounded-lg p-1 shrink-0">
          <button type="button" role="tab" aria-selected={filter === 'all'} onClick={() => changeFilter('all')} className={tabClass(filter === 'all')}>
            All
          </button>
          <button type="button" role="tab" aria-selected={filter === 'unread'} onClick={() => changeFilter('unread')} className={tabClass(filter === 'unread')}>
            Unread
          </button>
        </div>

        <div className="relative flex-1 min-w-0 md:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            maxLength={100}
            onChange={(e) => changeSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applySearchNow(searchInput);
              if (e.key === 'Escape' && searchInput) { e.preventDefault(); applySearchNow(''); }
            }}
            placeholder="Search title or message"
            aria-label="Search notifications"
            className="tf-input pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {searchInput && (
            <IconButton bare label="Clear search"
              onClick={() => applySearchNow('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:hover:text-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </IconButton>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500 flex-shrink-0" aria-hidden="true" />
          <FilterSelect
            value={categoryFilter || ''}
            onChange={(v) => changeCategory(v || undefined)}
            ariaLabel="Category"
            options={categories.map(cat => ({ value: cat.value || '', label: cat.label }))}
            className="w-full md:w-auto px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg"
          />
        </div>
      </div>
      )}

      <div className="tf-card-soft overflow-clip">
        {/* Toolbar: select-all on this page, or the bulk actions once something is picked. */}
        {!loading && notifications.length > 0 && (
          <div className="sticky top-[var(--crumb-h,0px)] z-20 flex h-11 items-center gap-2 sm:gap-3 border-b border-gray-200 bg-gray-50 px-3 sm:px-4 dark:border-slate-700">
            <input
              ref={selectAllRef}
              type="checkbox"
              className="tf-checkbox accent-brand-blue focus-visible:ring-2 focus-visible:ring-brand-blue/40"
              checked={allOnPageSelected}
              onChange={toggleAllOnPage}
              aria-label="Select all on this page"
            />
            {selectedIds.length === 0 ? (
              <>
                <button type="button" onClick={toggleAllOnPage} className="tf-meta hover:text-gray-900 dark:hover:text-slate-100">
                  Select all on this page
                </button>
                <span className="ml-auto tf-meta hidden sm:inline">
                  Showing {rangeStart + 1}–{rangeEnd} of {total}
                </span>
              </>
            ) : (
              <div role="toolbar" aria-label="Bulk actions" className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2 animate-in fade-in duration-150 motion-reduce:animate-none">
                <span className="text-sm font-semibold text-gray-900 whitespace-nowrap" aria-live="polite">
                  {selectedIds.length} selected
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-gray-500">·</span>
                <button
                  type="button"
                  onClick={handleBulkMarkRead}
                  disabled={busy || selectedUnread === 0}
                  title={selectedUnread === 0 ? 'All selected notifications are already read' : undefined}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-brand-blue hover:bg-brand-blue/10 disabled:opacity-50 disabled:hover:bg-transparent transition-colors whitespace-nowrap"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Mark read
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm('bulk')}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Delete
                </button>
                {busy && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-gray-500" aria-label="Working" />}
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="ml-auto hidden sm:inline rounded-md px-2 py-1 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
                >
                  Clear selection
                </button>
                <IconButton bare label="Clear selection"
                  onClick={() => setSelected(new Set())}
                  className="ml-auto sm:hidden p-1.5 rounded-md text-gray-600 hover:bg-gray-100"
                >
                  <X className="w-4 h-4" />
                </IconButton>
              </div>
            )}
          </div>
        )}

        {/* New notifications arrived while reading: a pill instead of moving the list. */}
        {pendingNew > 0 && (
          <div className="sticky top-[calc(var(--crumb-h,0px)+3.5rem)] z-20 flex h-0 items-start justify-center overflow-visible">
            <button
              type="button"
              onClick={showNewNotifications}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-4 py-1.5 text-sm font-medium text-white shadow-lg shadow-brand-blue/30 ring-1 ring-white/20 hover:bg-brand-blue-2 transition-colors animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
              {pendingNew} new notification{pendingNew === 1 ? '' : 's'} · Show
            </button>
          </div>
        )}

        {loading ? (
          <div aria-busy="true" aria-label="Loading notifications" className="divide-y divide-gray-100">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="p-3 sm:p-4">
                <div className="flex gap-2.5 sm:gap-4">
                  <Skeleton className="w-4 h-4 mt-1 rounded shrink-0" />
                  <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-full shrink-0" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2 sm:gap-4">
                      <Skeleton className="h-4 w-48 max-w-[60%]" />
                      <Skeleton className="h-3 w-16 shrink-0" />
                    </div>
                    <Skeleton className="h-3.5 w-full max-w-xl" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : loadError && notifications.length === 0 ? (
          <LoadErrorState what="notifications" error={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 sm:py-16 text-center px-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 mb-3 sm:mb-4 rounded-full bg-muted/50 border border-border flex items-center justify-center">
              {search
                ? <Search className="w-6 h-6 sm:w-7 sm:h-7 text-muted-foreground" aria-hidden="true" />
                : <Bell className="w-6 h-6 sm:w-7 sm:h-7 text-muted-foreground" aria-hidden="true" />}
            </div>
            {search ? (
              <>
                <p className="text-base sm:text-lg font-semibold text-foreground mb-1 break-words max-w-full">
                  No notifications match “{search}”
                </p>
                <p className="text-sm text-muted-foreground">
                  {categoryFilter || filter === 'unread'
                    ? 'Try another word, or widen the filters.'
                    : 'Try another word from the title or message.'}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => applySearchNow('')}
                    className="tf-btn px-4 py-2 text-sm bg-white border border-gray-200 hover:bg-gray-50 transition-colors">
                    Clear search
                  </button>
                  {categoryFilter && (
                    <button type="button" onClick={() => changeCategory(undefined)}
                      className="tf-btn px-4 py-2 text-sm bg-white border border-gray-200 hover:bg-gray-50 transition-colors">
                      Clear category
                    </button>
                  )}
                </div>
              </>
            ) : categoryFilter ? (
              <>
                <p className="text-base sm:text-lg font-semibold text-foreground mb-1">
                  No {filter === 'unread' ? 'unread ' : ''}notifications in {categoryLabel(categoryFilter)}
                </p>
                <button
                  type="button"
                  onClick={() => changeCategory(undefined)}
                  className="tf-btn mt-3 px-4 py-2 text-sm bg-white border border-gray-200 hover:bg-gray-50 transition-colors"
                >
                  Clear category
                </button>
              </>
            ) : (
              <>
                <p className="text-base sm:text-lg font-semibold text-foreground mb-1">No notifications</p>
                <p className="text-sm text-muted-foreground">
                  {filter === 'unread' ? 'All notifications have been read' : "You're all caught up!"}
                </p>
              </>
            )}
          </div>
        ) : (
          <ul aria-label="Notifications" data-list-anchor>
            {notifications.map((notification, index) => {
              const style = getNotificationStyle(notification.type);
              const IconComponent = style.icon;
              const openable = canOpen(notification);
              const isSelected = selected.has(notification.id);
              const group = dayGroups[index];
              const showHeader = index === 0 || group !== dayGroups[index - 1];

              return (
                <Fragment key={notification.id}>
                  {showHeader && (
                    <li
                      role="presentation"
                      className="sticky top-[calc(var(--crumb-h,0px)+2.75rem)] z-10 border-b border-gray-100 bg-gray-50/95 px-3 sm:px-4 py-1.5 text-2xs font-semibold uppercase tracking-wider text-gray-500 backdrop-blur-sm dark:border-slate-700"
                    >
                      {group}
                    </li>
                  )}
                  <li
                    className={`group relative border-b border-gray-100 last:border-b-0 dark:border-slate-800 p-3 sm:p-4 transition-colors motion-reduce:transition-none ${
                      isSelected
                        ? 'bg-brand-blue/[0.08]'
                        : !notification.is_read ? 'bg-brand-blue/[0.04]' : ''
                    } ${openable ? 'hover:bg-brand-blue/[0.06]' : ''}`}
                  >
                    {!notification.is_read && (
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-brand-blue" />
                    )}
                    <div className="flex gap-2.5 sm:gap-4">
                      <input
                        type="checkbox"
                        className="tf-checkbox mt-2 sm:mt-3 accent-brand-blue focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                        checked={isSelected}
                        onChange={() => toggleOne(notification.id)}
                        aria-label={`Select “${notification.title}”`}
                      />
                      <div className={`w-8 h-8 sm:w-10 sm:h-10 ${style.bgColor} rounded-full flex items-center justify-center flex-shrink-0`}>
                        <IconComponent className={`w-4 h-4 sm:w-5 sm:h-5 ${style.iconColor}`} aria-hidden="true" />
                      </div>

                      <div
                        {...(openable ? clickableProps : {})}
                        onClick={openable ? () => handleNotificationClick(notification) : undefined}
                        className={`flex-1 min-w-0 ${openable ? 'cursor-pointer' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2 sm:gap-4 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p title={notification.title} className={`text-sm truncate ${notification.is_read ? 'text-gray-700' : 'text-gray-900 font-semibold'}`}>
                              {highlight(notification.title, search)}
                            </p>
                            {!notification.is_read && (
                              <span className="w-2 h-2 bg-brand-blue rounded-full flex-shrink-0" aria-label="Unread" role="img"></span>
                            )}
                          </div>
                          <span className="tf-meta whitespace-nowrap flex-shrink-0">{formatISTAgo(notification.created_at, notification.time_ago)}</span>
                        </div>
                        <p title={notification.message} className="tf-body-secondary mb-2 line-clamp-2">{highlight(notification.message, search)}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tf-badge !text-2xs bg-gray-100 text-gray-600">{categoryLabel(notification.category)}</span>
                          {notification.action_label && openable && (
                            <span className="text-xs text-brand-blue font-medium group-hover:underline">
                              {notification.action_label} →
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-start gap-1 flex-shrink-0">
                        {!notification.is_read && (
                          <IconButton bare label="Mark as read"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkAsRead(notification.id);
                            }}
                            className="p-1 sm:p-1.5 text-gray-500 hover:text-brand-blue hover:bg-brand-blue/5 rounded transition-colors"
                          >
                            <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </IconButton>
                        )}
                        <IconButton bare label="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(notification.id);
                          }}
                          className="p-1 sm:p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </IconButton>
                      </div>
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        )}

        {total > 0 && (
          <ListPagination
            attached
            alwaysShow
            minimalOnMobile
            currentPage={page}
            itemsPerPage={pageSize}
            totalItems={total}
            onPageChange={changePage}
            onItemsPerPageChange={(n) => { setPageSize(n); resetView(); }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            itemLabel="notifications"
          />
        )}
      </div>
      </div>
      </div>
      <ConfirmationDialog
        isOpen={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={confirm === 'bulk' ? handleBulkDelete : handleClearAll}
        title={confirm === 'bulk'
          ? `Delete ${selectedIds.length} notification${selectedIds.length === 1 ? '' : 's'}?`
          : 'Clear notifications?'}
        description={confirm === 'bulk'
          ? 'The selected notifications will be permanently deleted. This cannot be undone.'
          : clearDescription}
        confirmText="Delete"
        variant="danger"
      />
    </main>
  );
}
