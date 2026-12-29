import { ArrowRight, ArrowUpRight, Bell, CheckCheck, Calendar, ChevronDown, ChevronRight, ClipboardList, Coins, Copy, Crown, FileSearch, FolderOpen, HelpCircle, LogOut, ShoppingCart, User, Users, Shield, Video, Zap, CreditCard, Book, FileText, CheckCircle, AlertCircle, Info, Activity, Command, Lock, X, Building2, Menu, MessageCircle, BarChart3 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { User as UserType } from '@/lib/types/tenant';
import NotificationCenter from './NotificationCenter';
import QuickActions from './QuickActions';
import GlobalSearch from './GlobalSearch';
// FIX-010: Import Tooltip for icon buttons
import { Tooltip } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import brandLogo from '@/assets/brand/talent-flow-logo-header.webp';
import { useQuota } from '@/contexts/QuotaContext';
import notificationService, { Notification } from '@/lib/services/notificationService';
import { usePathname, useRouter } from 'next/navigation';
import chatService, { MUTED_STORAGE_KEY, getMutedChannelIds } from '@/lib/services/chatService';
import HeaderChatMenu from '@/components/HeaderChatMenu';
import { BellAnimatedIcon, ThemeAnimatedIcon } from '@/components/icons/HeaderAnimatedIcons';
import { useNotificationWebSocket } from '@/hooks/useNotificationWebSocket';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { PERMISSION_DENIED_MESSAGE } from '@/components/shared/PermissionLockedOverlay';
import { isRouteAuthorized, canOpenActionUrl } from '@/lib/navigation/routeAccess';
import NameAvatar from '@/components/ui/name-avatar';
import { clearRbacSessionCache } from '@/lib/utils/rbacSessionCache';
import { focusRefreshDue, markRefreshed } from '@/lib/utils/focusRefresh';
import { formatISTAgo } from '@/lib/utils/dateUtils';
import { takeBootstrapPart } from '@/lib/services/shellBootstrap';
import { getAccessToken } from '@/lib/services/api';
import { IconButton } from '@/components/ui/icon-button';
import { unitState } from '@/components/ui/units';
import { MENU_EXIT_CLASS, useMenuPresence } from '@/lib/hooks/useMenuPresence';
import { withBillingOrigin } from '@/lib/navigation/billingOrigin';

/* Highest unread count the bell badge spells out. 1-9 show as themselves;
   anything from 10 up reads "9+" — the count keeps growing behind the scenes
   (the popup header and the Unread tab both show the real number), the badge
   just stops widening the header. */
const MAX_BADGE_COUNT = 9;

/* How many notifications the popup shows before it starts scrolling. The list
   is measured against the rows actually rendered rather than given a pixel
   height: a row is as tall as its message wraps, and that differs between the
   phone-width sheet and the desktop dropdown. */
const VISIBLE_NOTIFICATIONS = 4;

/* Header theme button cycles Light → Dark → Auto (follows the OS setting). */
const THEME_CYCLE = ['light', 'dark', 'system'] as const;
const THEME_LABEL: Record<string, string> = { light: 'Light', dark: 'Dark', system: 'Auto (system)' };
const nextTheme = (current?: string) =>
  THEME_CYCLE[(THEME_CYCLE.indexOf((current ?? 'light') as (typeof THEME_CYCLE)[number]) + 1) % THEME_CYCLE.length];

/* Chat messages have their own unread badges in Team Chat, so they're kept out
   of the header popup. The backend has no dedicated chat category (they come in
   under e.g. "team"), so match on anything that marks the row as chat. */
const isChatNotification = (n: Pick<Notification, 'category' | 'entity_type' | 'action_url'> | null | undefined) =>
  !!n && (
    /chat/i.test(n.category || '') ||
    /chat|channel/i.test(n.entity_type || '') ||
    /team-chat|\/chat(\/|\?|$)/i.test(n.action_url || '')
  );

/* The API can't exclude a category, so the popup reads a full page (the API's
   max) and drops chat rows itself. Counts are exact while the user has no more
   than this many notifications; past that the badge reads "9+" anyway. */
const NOTIFICATION_FETCH_LIMIT = 100;
const NOTIFICATION_DISPLAY_LIMIT = 20;

interface HeaderProps {
  onLogout: () => void;
  user: UserType | null;
  tenant?: any;
  onOpenTour?: () => void;
  onOpenShortcuts?: () => void;
  onOpenSettings?: () => void;
  onMenuClick?: () => void;
  isMobileMenuOpen?: boolean;
  subscriptionExpired?: boolean;
}

/* The "no user yet" check lives in this thin wrapper, NOT at the top of the
   body below. As `if (!user) return null;` ahead of ~40 hooks it made the
   hook count change the moment the user loaded (0 → 40), which React
   rejects with "Rendered more hooks than during the previous render"
   (minified error #310) — on every page, since the header is everywhere. */
export default function Header(props: HeaderProps) {
  if (!props.user) return null;
  return <HeaderBody {...props} user={props.user} />;
}

const UNIT_VIEW_CODES = [
  'usage:read', 'billing:read', 'current_plan:read',   // Subscription & Billing
  'my_resumes:upload',                                  // Resume Upload (storage)
  'scoring:score',                                      // Resume Scoring
  'assessments:create',                                 // Assessments
  'ai_interview:create',                                // AI Interviews
];
const UNITS_BLOCKED_MESSAGE = "Your role doesn't use units. Ask the account owner if you need Subscription & Billing access.";

function HeaderBody({ onLogout, user, tenant, onOpenTour, onOpenShortcuts, onOpenSettings, onMenuClick, isMobileMenuOpen, subscriptionExpired }: HeaderProps & { user: UserType }) {
  const router = useRouter();
  const { refreshUser, isTenantAdmin, hasPermission, hasPermissionCode } = useAuth();
  // The plan / units pill is for roles that use units (Resume Upload, Resume
  // Scoring, Assessments, AI Interviews) or see Subscription & Billing. Anyone
  // else (e.g. a role with every area at No access) gets it greyed with a
  // tooltip - never the unit balances (2026-11-13).
  const canSeeUnits = isTenantAdmin || UNIT_VIEW_CODES.some((c) => hasPermissionCode(c));
  // Plan upgrade and add-on purchase need Subscription & Billing Access
  // (Upgrade Plan) — same as the Current Plan page and the add-on API (2026-11-10).
  const canBuyForPlan = isTenantAdmin || hasPermission('canUpgradePlan');
  // Plan / trial expiry notices go to the owner + users who can open Current Plan
  // (backend check-status uses the same rule), so they may trigger the check too.
  const canCheckPlanStatus = isTenantAdmin || hasPermissionCode('current_plan:read');
  const BUY_BLOCKED_MESSAGE = "Your role can't upgrade the plan or buy add-ons. Ask the account owner or a Billing Manager.";
  const { theme: storedTheme, setTheme } = useTheme();
  // The saved theme only exists in the browser; until mount, render as Light so
  // the server and first client render agree (no hydration mismatch on the icon).
  const [themeMounted, setThemeMounted] = useState(false);
  useEffect(() => setThemeMounted(true), []);
  const theme = themeMounted ? storedTheme : 'light';
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPlanMenu, setShowPlanMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const planMenu = useMenuPresence(showPlanMenu);
  const notificationsMenu = useMenuPresence(showNotifications);
  // Re-render once a minute while the popup is open so "5m ago" stays current.
  const [, setAgoTick] = useState(0);
  useEffect(() => {
    if (!showNotifications) return;
    const id = setInterval(() => setAgoTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, [showNotifications]);
  const userMenu = useMenuPresence(showUserMenu);
  // Escape closes the Units, Notifications and Profile menus (Quick actions and
  // Chat handle their own) and puts focus back on the button that opened them.
  useEffect(() => {
    if (!showPlanMenu && !showNotifications && !showUserMenu) return;
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setShowPlanMenu(false);
      setShowNotifications(false);
      setShowUserMenu(false);
      opener?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showPlanMenu, showNotifications, showUserMenu]);
  const [tenantStatus, setTenantStatus] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  /* Every notification the user has, read or not. Kept apart from
     `notifications.length`, which is only what the open tab last loaded — the
     All tab used to label itself with the Unread tab's row count the moment you
     switched over. */
  const [totalCount, setTotalCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  /* The tab whose list has come back at least once. Until it matches the
     open tab the popup shows row skeletons — never "No notifications" for a
     list that simply hasn't arrived yet (first open, or a tab switch). */
  const [notificationsLoadedTab, setNotificationsLoadedTab] = useState<'all' | 'unread' | null>(null);
  const [activeNotificationTab, setActiveNotificationTab] = useState<'all' | 'unread'>('all');
  /* Height of exactly VISIBLE_NOTIFICATIONS rows, measured off the rendered
     list (see the layout effect). Undefined until measured, and whenever the
     list is short enough not to need capping. */
  const [notificationListHeight, setNotificationListHeight] = useState<number | undefined>(undefined);
  const notificationListRef = useRef<HTMLDivElement | null>(null);

  // Use shared quota context instead of separate API call
  const { quotaData, loading: loadingQuota, error: quotaError, hasPermission: hasQuotaPermission, refetch: fetchQuotaStatus } = useQuota();

  // Listen for plan changes and unit consumption to refresh quota data
  useEffect(() => {
    const handlePlanChange = (event: Event) => {
      console.log('[Header] Plan changed, refreshing quota and notifications...');
      fetchQuotaStatus();
      // Refresh notification count after a delay to pick up backend-created notifications
      setTimeout(() => fetchNotificationCount(), 2000);

      // Show toast notification if plan change details are available
      // (dispatched by QuotaContext when it detects a plan change from the API)
      const detail = (event as CustomEvent)?.detail;
      if (detail?.previousPlan && detail?.newPlan) {
        const { previousPlan, newPlan, direction } = detail;
        if (direction === 'downgrade') {
          toast.warning('Plan Downgraded', {
            description: `Your plan has been changed from ${previousPlan} to ${newPlan}. Some features may no longer be available.`,
            duration: 8000,
          });
        } else if (direction === 'upgrade') {
          toast.success('Plan Upgraded', {
            description: `Your plan has been upgraded from ${previousPlan} to ${newPlan}.`,
            duration: 6000,
          });
        } else {
          toast.info('Plan Changed', {
            description: `Your plan has been changed from ${previousPlan} to ${newPlan}.`,
            duration: 6000,
          });
        }
      }
    };

    // No units-consumed listener here: QuotaContext (whose data this header
    // shows) already refreshes on that event, at once, and queues one more
    // fetch for events that land mid-fetch. A second, debounced refresh from
    // here was a duplicate /usage/quota-status 1.5 s after every write.
    window.addEventListener('planChanged', handlePlanChange);
    return () => {
      window.removeEventListener('planChanged', handlePlanChange);
    };
  }, [user]);

  // Get JWT token for WebSocket.
  // IMPORTANT: wsToken must only change when the user's IDENTITY changes (login / logout).
  // If it changed on every user-object update (e.g. after refreshUser() or a permission
  // refresh), the WebSocket hook would see a new token prop, tear down the live connection,
  // and attempt to reconnect — which can exhaust the 5-attempt limit and leave the socket
  // permanently dead.
  const wsUserIdRef = useRef<string | null | undefined>(undefined); // undefined = uninitialized
  const [wsToken, setWsToken] = useState<string | null>(() => {
    // Initialise once from localStorage so the WS can connect immediately on mount.
    if (typeof window === 'undefined') return null;
    const token = getAccessToken();
    console.log('[Header] wsToken initialised from localStorage:', token ? '✅ present' : '❌ null/missing');
    return token;
  });

  useEffect(() => {
    const currentUserId = user?.id ?? null;

    if (wsUserIdRef.current === undefined) {
      // First render — wsToken already initialised in useState above; just record the id.
      wsUserIdRef.current = currentUserId;
      return;
    }

    if (wsUserIdRef.current !== currentUserId) {
      // User identity actually changed (logged in / logged out / switched account).
      wsUserIdRef.current = currentUserId;
      const token = currentUserId ? getAccessToken() : null;
      console.log('[Header] wsToken updated (identity change):', token ? '✅ present' : '❌ null/missing');
      setWsToken(token);
    }
    // Same user → do NOT touch wsToken. A permission refresh (or any other user-object
    // update) must not disconnect a healthy WebSocket.
  }, [user]);

  /* Bumped by every fetchNotifications run, so a response for a tab the user
     has since left (or an older poll) can't overwrite the newer list. */
  const notificationsFetchSeqRef = useRef(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const seq = ++notificationsFetchSeqRef.current;
    const isStale = () => seq !== notificationsFetchSeqRef.current;
    setNotificationsLoading(true);
    try {
      const response = await notificationService.getNotifications(
        NOTIFICATION_FETCH_LIMIT, 0, activeNotificationTab === 'unread'
      );
      if (isStale()) return;
      const chat = response.notifications.filter(isChatNotification);
      const chatUnread = chat.filter((n) => !n.is_read).length;
      setNotifications(response.notifications.filter((n) => !isChatNotification(n)).slice(0, NOTIFICATION_DISPLAY_LIMIT));
      setUnreadCount(Math.max(0, response.unread_count - chatUnread));
      // Only the All tab's response counts everything; the Unread tab's total
      // is the unread subset, and taking it would shrink the All tab's label.
      if (activeNotificationTab === 'all') setTotalCount(Math.max(0, response.total - chat.length));
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      if (!isStale()) {
        setNotificationsLoading(false);
        setNotificationsLoadedTab(activeNotificationTab);
      }
    }
  }, [user, activeNotificationTab]);

  // Fetch notification count only. The first one of the page load comes from
  // the app-shell /bootstrap (one request for the whole header) when it has it.
  const countFromBootstrapRef = useRef(true);
  const fetchNotificationCount = useCallback(async () => {
    if (!user) return;

    try {
      // /notifications/count?exclude_chat=true: chat rows (hidden by the popup)
      // are left out server-side, so the badge needs no list fetch.
      const first = countFromBootstrapRef.current;
      countFromBootstrapRef.current = false;
      const boot = first
        ? await takeBootstrapPart<Awaited<ReturnType<typeof notificationService.getNotificationCounts>>>('notification_counts')
        : { hit: false as const };
      const counts = boot.hit ? boot.data : await notificationService.getNotificationCounts({ excludeChat: true });
      if (counts.excludes_chat === true) {
        setUnreadCount(Math.max(0, counts.unread));
        setTotalCount(Math.max(0, counts.total));
        return;
      }
      // Older backend (flag ignored → totals include chat): count from the
      // list instead, minus the chat rows.
      const response = await notificationService.getNotifications(NOTIFICATION_FETCH_LIMIT, 0, false);
      const chat = response.notifications.filter(isChatNotification);
      setUnreadCount(Math.max(0, response.unread_count - chat.filter((n) => !n.is_read).length));
      setTotalCount(Math.max(0, response.total - chat.length));
    } catch (error) {
      console.error('Error fetching notification count:', error);
    }
  }, [user]);

  // Use ref to track showNotifications for WebSocket callback without causing re-renders
  const showNotificationsRef = useRef(showNotifications);
  useEffect(() => {
    showNotificationsRef.current = showNotifications;
  }, [showNotifications]);

  // Track if initial notification count fetch has been done (to prevent duplicate fetches)
  const initialFetchDoneRef = useRef(false);

  // Track if welcome notification call has been made this session
  const welcomeNotifCalledRef = useRef(false);

  /* Team Chat unread — its own icon next to the bell, since chat stays out of
     the bell's popup. Anyone signed in can use Team Chat, so no permission gate. */
  const pathname = usePathname();
  const onTeamChat = pathname === '/chat' || (pathname?.startsWith('/chat/') ?? false);
  const onTeamChatRef = useRef(onTeamChat);
  useEffect(() => {
    onTeamChatRef.current = onTeamChat;
  }, [onTeamChat]);
  const [chatUnread, setChatUnread] = useState(0);
  const chatFromBootstrapRef = useRef(true);
  const fetchChatUnread = useCallback(async () => {
    markRefreshed('chat-unread');
    try {
      // First read of the page load: the app-shell /bootstrap carries it.
      const first = chatFromBootstrapRef.current;
      chatFromBootstrapRef.current = false;
      // The bootstrap total includes muted conversations — with any muted, count from the list instead.
      const boot = first && getMutedChannelIds().size === 0
        ? await takeBootstrapPart<{ total_unread?: number }>('chat_unread_count')
        : { hit: false as const };
      if (boot.hit && typeof boot.data?.total_unread === 'number') {
        setChatUnread(boot.data.total_unread);
        return;
      }
      const total = await chatService.getUnreadCount();
      setChatUnread(total);
      // Other tabs of this browser follow without their own request.
      try { new BroadcastChannel('tf-chat-unread').postMessage({ total }); } catch { /* unsupported */ }
    } catch (error) {
      console.error('Error fetching chat unread count:', error);
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    fetchChatUnread();
    // The chat page knows its own total; take it from there while it's open.
    const onChatUnread = (e: Event) => {
      const total = Number((e as CustomEvent).detail);
      if (Number.isFinite(total)) setChatUnread(Math.max(0, total));
    };
    // New messages arrive over the notifications socket (handleNewNotification),
    // so the focus re-check only covers a missed push — once a minute is plenty.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && focusRefreshDue('chat-unread')) fetchChatUnread();
    };
    // Another tab changed the count (read, sent, muted) — follow it.
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('tf-chat-unread');
      bc.onmessage = (e: MessageEvent) => {
        const total = Number(e.data?.total);
        if (Number.isFinite(total)) setChatUnread(Math.max(0, total));
      };
    } catch { /* unsupported */ }
    const onStorage = (e: StorageEvent) => {
      if (e.key === MUTED_STORAGE_KEY) fetchChatUnread();
    };
    window.addEventListener('chatUnreadChanged', onChatUnread);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('chatUnreadChanged', onChatUnread);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
      bc?.close();
    };
  }, [user?.id, fetchChatUnread]);

  const handleNewNotification = useCallback((notification: any) => {
    // Chat messages aren't shown in the bell's popup — they go to the chat
    // icon instead, plus a toast unless Team Chat is already on screen (or the
    // conversation is muted on this device).
    if (isChatNotification(notification)) {
      if (onTeamChatRef.current) {
        // Team Chat is open: let it refresh its conversation list (other conversations' unread/previews).
        window.dispatchEvent(new CustomEvent('tf:chat-notification', { detail: notification }));
        return;
      }
      fetchChatUnread();
      const channelId = /[?&]channel=([^&#]+)/.exec(notification?.action_url || '')?.[1];
      if (channelId && getMutedChannelIds().has(decodeURIComponent(channelId))) return;
      toast.info(notification.title || 'New message', {
        id: notification.id ? `chat-${notification.id}` : undefined,
        description: notification.message,
        duration: 6000,
        action: notification.action_url
          ? { label: notification.action_label || 'View Message', onClick: () => router.push(notification.action_url) }
          : undefined,
      });
      return;
    }
    setUnreadCount(prev => prev + 1);
    // Dispatch event to trigger refresh if panel is open (the Notifications page listens too)
    window.dispatchEvent(new CustomEvent('wsNotificationReceived', { detail: notification }));
  }, [fetchChatUnread, router]);

  // Handle count update from WebSocket - stable callback. The pushed count
  // includes chat rows, so recount instead of taking it as-is.
  const handleCountUpdate = useCallback(() => {
    fetchNotificationCount();
  }, [fetchNotificationCount]);

  // Listen for WebSocket notification events to refresh list if panel is open
  useEffect(() => {
    const handleWsNotification = () => {
      if (showNotificationsRef.current) {
        fetchNotifications();
      }
    };
    window.addEventListener('wsNotificationReceived', handleWsNotification);
    return () => window.removeEventListener('wsNotificationReceived', handleWsNotification);
  }, [fetchNotifications]);

  const { isConnected: wsConnected, connectionError: wsError } = useNotificationWebSocket({
    token: wsToken,
    onNewNotification: handleNewNotification,
    onCountUpdate: handleCountUpdate,
    onPermissionsUpdated: () => {
      console.log('[Header] onPermissionsUpdated triggered via WebSocket — calling refreshUser() + fetchQuotaStatus()');
      clearRbacSessionCache(); // cached role counts / permission catalogue must not outlive a permission change
      refreshUser();
      // Also refresh quota data to detect plan changes (e.g., admin-initiated downgrade)
      fetchQuotaStatus();
      // Refresh notification count after a delay to pick up backend-created notifications
      setTimeout(() => fetchNotificationCount(), 2000);
    },
    enabled: !!user && !!wsToken,
  });

  // Log WebSocket connection status changes. Routine connect/reconnect flips
  // are dev-only noise; a real error is worth seeing everywhere.
  useEffect(() => {
    if (wsError) {
      console.warn('[Header] WebSocket error:', wsError);
    } else if (process.env.NODE_ENV !== 'production') {
      console.log('[Header] WebSocket status — connected:', wsConnected);
    }
  }, [wsConnected, wsError]);

  useEffect(() => {
    if (showNotifications) {
      fetchNotifications();
    }
  }, [showNotifications, fetchNotifications]);

  /* Cap the popup's list at VISIBLE_NOTIFICATIONS rows.
     Measured rather than hard-coded: rows are as tall as their message wraps,
     and a fixed pixel height would cut the second row in half on one screen and
     leave a gap on another. Runs before paint (useLayoutEffect) so the popup
     never flashes open at full height and then snaps shorter.
     Re-measured on resize because the popup is a full-width sheet under `sm`
     and a 24rem dropdown above it — the same two rows are not the same height
     in both. */
  useLayoutEffect(() => {
    if (!showNotifications) return;

    const measure = () => {
      /* A tab's first load shows skeleton rows (a refresh keeps the list).
         Holding the last height through a load keeps the popup from
         collapsing and springing back. */
      if (notificationsLoading) return;

      const list = notificationListRef.current;
      const rows = list ? (Array.from(list.children) as HTMLElement[]) : [];
      // Nothing to scroll past — let the popup size to its content instead,
      // so one notification doesn't sit in a two-row well of white space.
      if (!list || rows.length <= VISIBLE_NOTIFICATIONS) {
        setNotificationListHeight(undefined);
        return;
      }
      /* Rows plus the list's own padding. Deliberately offset-based rather
         than getBoundingClientRect: a re-measure that lands while the user has
         the list scrolled would read rects that have already moved up, and the
         popup would shrink by however far they had scrolled. offsetTop is
         measured from a shared ancestor, so the difference holds either way. */
      const lastVisible = rows[VISIBLE_NOTIFICATIONS - 1];
      const style = getComputedStyle(list);
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const height = lastVisible.offsetTop + lastVisible.offsetHeight - rows[0].offsetTop + padding;
      setNotificationListHeight(Math.round(height));
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [showNotifications, notifications, notificationsLoading, activeNotificationTab]);

  // Initial fetch: Only fetch once on mount when user is available
  useEffect(() => {
    if (user && !initialFetchDoneRef.current) {
      initialFetchDoneRef.current = true;
      fetchNotificationCount();
      console.log('[Header] Initial notification count fetch');
    }
  }, [user, fetchNotificationCount]);

  // Welcome notification: Trigger on first quota load for tenant_admin users
  useEffect(() => {
    if (
      !user ||
      !quotaData ||
      welcomeNotifCalledRef.current ||
      user.role !== 'tenant_admin' ||
      !['active', 'trial'].includes(quotaData.subscription_status || '')
    ) {
      return;
    }
    welcomeNotifCalledRef.current = true;
    notificationService.ensureWelcomeNotification({
      plan_name: quotaData.plan_name || quotaData.plan_info?.plan_name,
      is_trial: !!quotaData.is_trial,
      days_remaining: quotaData.trial_info?.days_remaining,
      plan_tier: quotaData.plan_info?.plan_tier,
      billing_period: quotaData.plan_info?.billing_period,
    }).then((result) => {
      if (result.status === 'created') {
        // Refresh notification count to show the new welcome notification
        fetchNotificationCount();
      }
    });
  }, [user, quotaData, fetchNotificationCount]);

  // Status notifications: plan / trial expiry, checked on every quota refresh
  // (fetchQuotaStatus, plan change, WebSocket). Owner + Current Plan viewers only —
  // the backend ignores anyone else, and unit low / used-up notices come from the backend's
  // unit alerts. The endpoint is idempotent; the last-payload key only skips
  // re-sending an unchanged status.
  const lastStatusCheckKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !quotaData || !canCheckPlanStatus) return;
    if (!['active', 'trial', 'expired'].includes(quotaData.subscription_status || '')) return;

    // Build quota payload from quotaData
    // safeInt: coerce any value to a finite integer safe for Pydantic's `int` field.
    // Handles NaN/Infinity (JSON.stringify gives null for these, causing 422), floats, and strings.
    const safeInt = (v: unknown): number => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n) : 0;
    };
    const quotaPayload: Record<string, { total_remaining: number; total_limit: number; is_unlimited: boolean }> = {};
    if (quotaData.quotas) {
      for (const [key, quota] of Object.entries(quotaData.quotas)) {
        if (quota) {
          const isUnlimited = !!(quota as any).is_unlimited;
          const totalRemaining = safeInt(quota.total_remaining);
          const subLimit = safeInt(quota.subscription?.limit);
          const addonPurchased = safeInt(quota.addon?.total_purchased);
          quotaPayload[key] = {
            total_remaining: safeInt(quota.total_remaining),
            total_limit: safeInt(quota.subscription?.limit) + safeInt(quota.addon?.total_purchased),
            is_unlimited: isUnlimited,
          };
        }
      }
    }

    const statusPayload = {
      plan_name: quotaData.plan_name || quotaData.plan_info?.plan_name,
      is_trial: !!quotaData.is_trial,
      subscription_status: quotaData.subscription_status,
      plan_expiry_date: quotaData.plan_expiry_date,
      trial_end_date: quotaData.trial_end_date || quotaData.trial_info?.trial_end_date,
      quotas: quotaPayload,
    };
    const statusKey = `${user.id}:${JSON.stringify(statusPayload)}`;
    if (lastStatusCheckKeyRef.current === statusKey) return;
    lastStatusCheckKeyRef.current = statusKey;

    notificationService.checkStatusNotifications(statusPayload).then((result) => {
      if (result.count > 0) {
        fetchNotificationCount();
      }
    });
  }, [user, quotaData, canCheckPlanStatus, fetchNotificationCount]);

  // Fallback polling: Only when WebSocket is not connected
  useEffect(() => {
    if (!user || wsConnected) {
      if (wsConnected) {
        console.log('[Header] WebSocket connected - polling disabled');
      }
      return;
    }

    console.log('[Header] WebSocket not connected - using fallback polling');
    // Fallback polling: 60 seconds when panel is closed, 10 seconds when open
    const pollInterval = showNotifications ? 10000 : 60000;
    const interval = setInterval(() => {
      if (showNotifications) {
        fetchNotifications();
      } else {
        fetchNotificationCount();
      }
    }, pollInterval);

    return () => clearInterval(interval);
  }, [user, wsConnected, showNotifications, fetchNotifications, fetchNotificationCount]);

  // Instant refresh: Listen for notification trigger events (for local actions)
  useEffect(() => {
    const handleNotificationTrigger = () => {
      console.log('[Header] Notification trigger received, refreshing...');
      fetchNotificationCount();
      if (showNotifications) {
        fetchNotifications();
      }
    };

    window.addEventListener('notificationTrigger', handleNotificationTrigger);
    return () => window.removeEventListener('notificationTrigger', handleNotificationTrigger);
  }, [fetchNotificationCount, fetchNotifications, showNotifications]);

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await notificationService.markAsRead([notificationId]);
      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
      window.dispatchEvent(new CustomEvent('tf:notifications-read', { detail: { ids: [notificationId] } }));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      // The bell hides chat rows, so it leaves them unread too.
      await notificationService.markAllAsRead({ excludeChat: true });
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('tf:notifications-read', { detail: { all: true } }));
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      await handleMarkAsRead(notification.id);
    }
    if (canOpenActionUrl(notification.action_url, { isTenantAdmin, hasPermission })) {
      setShowNotifications(false);
      router.push(notification.action_url);
    }
  };

  const getNotificationStyle = (type: string) => {
    switch (type) {
      case 'success':
        return {
          icon: CheckCircle,
          bgColor: 'bg-success-subtle',
          iconColor: 'text-success-strong',
          borderColor: 'border-success',
          labelColor: 'text-success-strong',
          bgTint: 'bg-success-subtle/30',
        };
      case 'warning':
        return {
          icon: AlertCircle,
          bgColor: 'bg-warning-subtle',
          iconColor: 'text-warning-strong',
          borderColor: 'border-warning',
          labelColor: 'text-warning-strong',
          bgTint: 'bg-warning-subtle/30',
        };
      case 'error':
        return {
          icon: AlertCircle,
          bgColor: 'bg-destructive-subtle',
          iconColor: 'text-destructive-strong',
          borderColor: 'border-destructive',
          labelColor: 'text-destructive-strong',
          bgTint: 'bg-destructive-subtle/30',
        };
      default:
        return {
          icon: Info,
          bgColor: 'bg-gray-100',
          iconColor: 'text-gray-600',
          borderColor: 'border-gray-500',
          labelColor: 'text-gray-700',
          bgTint: 'bg-gray-50/30',
        };
    }
  };
  
  /**
   * One quota's usage, for the dropdown rows and the header pill.
   *
   * - `used` (the "N used" text): `subscription.used` alone. In the unified
   *   pool the API returns, it already counts EVERY unit consumed — plan and
   *   add-on alike — and `addon.total_consumed` is a part of it. Adding the two
   *   counted add-on usage twice. It is a raw counter, so real overage still
   *   shows (it may exceed the limit).
   * - `capacityUsed` (the bar and %): limit − total_remaining, the API's own
   *   "left" figure shown beside the bar. So once add-ons are bought on top
   *   of an exhausted plan, the bar drops to match the units now available,
   *   instead of staying stuck at 100% while "Left 500" says otherwise. When
   *   `total_remaining` isn't a number it falls back to `used`.
   * Same model as the Usage page (UsageDashboard).
   */
  const quotaUsage = (quota: { subscription?: { used?: number }; total_remaining?: number | string }, limit: number) => {
    const used = (quota.subscription?.used as number) ?? 0;
    const remaining = typeof quota.total_remaining === 'number' ? Math.max(0, quota.total_remaining) : null;
    const capacityUsed = remaining != null ? Math.max(0, limit - remaining) : Math.min(used, limit);
    return { used, capacityUsed };
  };

  // Calculate total units across all quota types (RU + RS + AS + AIU) — max_seats excluded
  const calculateTotalUnits = () => {
    if (!quotaData?.quotas) return { remaining: 0, limit: 0, used: 0, capacityUsed: 0 };

    const quotas = quotaData.quotas;
    // Exclude max_seats from totals — it is shown separately in the dropdown
    const unitTypes = ['RU', 'RS', 'AS', 'AIU'];

    let totalRemaining = 0;
    let totalLimit = 0;
    let totalUsed = 0;
    // Capacity used = limit − remaining, so the pill's bar always agrees with
    // its "units left" (see usedShare below).
    let totalCapacityUsed = 0;

    unitTypes.forEach(quotaType => {
      if (quotas[quotaType]) {
        const quota = quotas[quotaType];
        if ((quota as any).is_unlimited) return;

        const limit = (quota.subscription?.limit as number || 0) + (quota.addon?.total_purchased || 0);
        totalRemaining += (quota.total_remaining as number) || 0;
        totalLimit += limit;
        // Same "used" as each row of the breakdown below — see quotaUsage().
        const { used, capacityUsed } = quotaUsage(quota, limit);
        totalUsed += used;
        totalCapacityUsed += capacityUsed;
      }
    });

    return { remaining: totalRemaining, limit: totalLimit, used: totalUsed, capacityUsed: totalCapacityUsed };
  };

  // Label, module icon and brand tint for each quota key shown in the plan
  // dropdown. Icons match the sidebar's modules (FolderOpen = My Resumes,
  // FileSearch = Resume Scoring, ClipboardList = Assessments, Video = AI
  // Interviews); tints come from the brand palette so each row keeps its own
  // identity without leaving the design system.
  const quotaMeta: Record<string, { label: string; icon: LucideIcon; tile: string; bar: string; left: string }> = {
    RU: { label: 'Resume Storage', icon: FolderOpen, tile: 'bg-brand-blue/10 text-brand-blue', bar: 'bg-brand-blue', left: 'text-brand-blue' },
    RS: { label: 'Resume Scoring', icon: FileSearch, tile: 'bg-brand-teal/10 text-brand-teal', bar: 'bg-brand-teal', left: 'text-brand-teal' },
    AS: { label: 'Assessments', icon: ClipboardList, tile: 'bg-brand-orange/10 text-brand-orange-deep', bar: 'bg-brand-orange', left: 'text-brand-orange-deep' },
    AIU: { label: 'AI Interviews', icon: Video, tile: 'bg-brand-cyan/10 text-brand-cyan', bar: 'bg-brand-cyan', left: 'text-brand-cyan' },
  };

  const totalUnits = calculateTotalUnits();

  const getPlanDisplayName = () => {
    if (loadingQuota) return 'Loading...';
    if (tenantStatus === 'PENDING') return 'Account Pending';
    if (tenantStatus === 'SUSPENDED') return 'Account Suspended';
    if (tenantStatus === 'LOCKED') return 'Account Locked';
    if (quotaError) return 'Unable to load';
    const rawName = quotaData?.plan_name || quotaData?.plan_info?.plan_name;
    if (!rawName || rawName.toLowerCase() === 'no plan') {
      return quotaData?.is_trial ? 'Free Trial' : 'No plan data';
    }
    return rawName.replace(/\s*\(.*?\)\s*/g, '').trim() || rawName;
  };

  const planName = getPlanDisplayName();
  const usagePercentage = totalUnits.limit > 0 ? ((totalUnits.capacityUsed / totalUnits.limit) * 100) : 0;
  /* Bar + percentage colour follow the shared units rule (components/ui/units.tsx):
     amber from 90% used, red when no units are left. */
  const unitsSt = unitState(totalUnits.remaining, totalUnits.limit);
  const unitsBarClass = unitsSt === 'out' ? 'bg-red-500' : unitsSt === 'low' ? 'bg-amber-500' : 'bg-brand-blue dark:bg-blue-400';
  const unitsTextClass = unitsSt === 'out' ? 'text-red-700' : unitsSt === 'low' ? 'text-amber-800' : 'text-slate-600 dark:text-slate-300';
  /* Shown beside a usage bar: whole percent, "<1%" for a sliver of use (so a
     little use never reads as 0%), capped at 100%. */
  /* Never "100%" while units are left (e.g. 3,013 of 3,023 is 99.7%, which
     rounded up to a full-looking 100% beside "Left 10"): then it reads 99%.
     Every other figure rounds as before. */
  const percentLabel = (pct: number, unitsLeft = 0) => {
    if (pct > 0 && pct < 1) return '<1%';
    const shown = Math.min(100, Math.round(pct));
    return `${unitsLeft > 0 && shown >= 100 ? 99 : shown}%`;
  };
  const isPendingStatus = tenantStatus === 'PENDING' || tenantStatus === 'SUSPENDED' || tenantStatus === 'LOCKED';
  const isExpiredSubscription = ['expired', 'inactive'].includes((quotaData?.subscription_status || '').toLowerCase());

  // Plan meta line for the dropdown header: billing cadence, renewal date and
  // days left. Every piece is optional — a segment that has no data simply
  // doesn't render rather than showing a placeholder.
  const rawBillingPeriod = quotaData?.plan_info?.billing_period;
  const planPeriodLabel = quotaData?.is_trial
    ? 'Trial plan'
    : rawBillingPeriod
    ? `${rawBillingPeriod.charAt(0).toUpperCase()}${rawBillingPeriod.slice(1).toLowerCase()} plan`
    : null;
  // Trial: only the trial's own end date — billing_period is the monthly usage
  // cycle and would show a 14-day trial as ending at month end.
  const renewalSource = quotaData?.is_trial
    ? (quotaData?.trial_end_date || quotaData?.trial_info?.trial_end_date)
    : (quotaData?.plan_expiry_date || quotaData?.billing_period?.end);
  const renewalDate = renewalSource ? new Date(renewalSource) : null;
  const renewalValid = !!(renewalDate && !isNaN(renewalDate.getTime()));
  const renewalLabel = renewalValid
    ? renewalDate!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;
  const planDaysLeft = renewalValid
    ? Math.max(0, Math.ceil((renewalDate!.getTime() - Date.now()) / 86400000))
    : quotaData?.is_trial
    ? quotaData?.trial_info?.days_remaining ?? null
    : null;

  const roleLabels: Record<string, string> = {
    tenant_admin: 'Owner',
    admin: 'Admin',
    recruiter: 'Recruiter',
    viewer: 'Viewer',
    billing_manager: 'Billing Manager',
  };

  const prettyRole = (r?: string) =>
    (r && roleLabels[r]) ||
    (r ? r.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');

  /* The badge shows the human-readable code ("US-008") and nothing else.
     Deliberately no uuid fallback: a raw uuid is not an id anyone can read out,
     and showing one would only look like the feature is broken. AuthProvider
     backfills the code when `/auth/me` omits it, so the badge is absent only
     for an account that genuinely has none — where an empty pill is the honest
     answer. */
  const userIdBadge = user.userDisplayId;

  const copyUserId = async () => {
    if (!userIdBadge) return;
    try {
      await navigator.clipboard.writeText(userIdBadge);
      /* Confirmed with a toast rather than a tick held in component state.
         This component early-returns on `!user` BEFORE its hooks, so every
         `useState` in it is already a rules-of-hooks violation — adding one
         more for a 1.6s checkmark is not worth it, and a toast is how the rest
         of this file reports what happened anyway. */
      toast.success('User ID copied to clipboard');
    } catch (err) {
      /* Clipboard is blocked on insecure origins and by some browser policies.
         Say so rather than flashing a tick for a copy that did not happen —
         the tooltip still shows the full id to select by hand. */
      showErrorToast(err, "Couldn't copy your user ID", {
        description: 'Your browser blocked clipboard access. Select the ID in the tooltip to copy it by hand.',
      });
    }
  };

  /* ---- The profile dropdown's rows -------------------------------------------
     Held as data rather than seven near-identical <button> blocks. They had
     already drifted as copies do — every row carried the subscription gate
     except User Guide and Support Tickets, which are deliberately ungated, and
     the difference was expressed by writing a whole second variant of the
     className instead of by a flag. One shape, one place to change it.

     `show` is the role/audience gate (hides the row). `permitted: false` is
     the RBAC gate: the row stays visible but greyed, with a hover tooltip and
     a no-op click — permission-gated rows are never hidden. `alwaysEnabled` is the separate
     question of whether a lapsed subscription locks the row: docs and support
     stay reachable precisely because the plan lapsed. */
  const profileMenuItems: {
    id: string;
    icon: LucideIcon;
    title: string;
    subtitle: string;
    href: string;
    /** Runs instead of navigating to `href` (e.g. opens the product tour). */
    action?: () => void;
    show?: boolean;
    permitted?: boolean;
    deniedMessage?: string;
    alwaysEnabled?: boolean;
  }[] = [
    {
      id: 'reports',
      icon: BarChart3,
      title: 'Reports',
      subtitle: 'Your recruitment performance',
      href: '/reports/performance-reports',
      deniedMessage: 'You do not have permission to view reports',
    },
    {
      id: 'profile',
      icon: User,
      title: 'Profile Settings',
      subtitle: 'Update your personal information',
      href: '/settings/general-settings',
    },
    {
      id: 'plan',
      icon: CreditCard,
      title: 'Upgrade Plans',
      subtitle: 'Billing & subscription',
      href: '/subscription/current-plan',
      deniedMessage: 'You do not have permission to view the subscription plan',
    },
    {
      id: 'company',
      icon: Building2,
      title: 'Company Profile',
      subtitle: 'Organization details',
      href: '/organization/company-profile',
      deniedMessage: 'You do not have permission to manage the company profile',
    },
    {
      id: 'audit-log',
      icon: Activity,
      title: 'Audit Log',
      subtitle: 'View your recent activity',
      href: '/audits/activity',
      deniedMessage: 'You do not have permission to view the audit log',
    },
    {
      id: 'audit-trail',
      icon: FileText,
      title: 'Audit Trail',
      subtitle: 'Detailed system audit logs',
      href: '/audits/trail',
      show: !!user.is_tenant_admin,
    },
    /* User Guide — the header's own guide button is hidden below sm, so this is
       the only way to it on a phone. It goes straight to /help rather than
       opening that dropdown, which would render nothing at mobile widths. */
    {
      id: 'guide',
      icon: Book,
      title: 'User Guide',
      subtitle: 'Guides, articles and how-tos',
      href: '/help',
      alwaysEnabled: true,
    },
    /* Product tour — replay only; it never opens on its own. */
    {
      id: 'tour',
      icon: Zap,
      title: 'Take a Tour',
      subtitle: 'Quick walkthrough of the key features',
      href: '/help',
      action: onOpenTour,
      alwaysEnabled: true,
      show: !!onOpenTour,
    },
    /* Chat — its own page (/chat), open to everyone; listed here rather than
       as a dashboard tile. The header's chat icon opens the quick-reply box. */
    {
      id: 'chat',
      icon: MessageCircle,
      title: 'Team Chats',
      subtitle: 'Messages & channels',
      href: '/chat',
    },
    {
      id: 'support',
      icon: HelpCircle,
      title: 'Support Tickets',
      subtitle: 'Help & support requests',
      href: '/support-tickets',
      alwaysEnabled: true,
      deniedMessage: 'You do not have permission to view support tickets',
    },
  ];
  // Every row is greyed by the SAME rule the page guard (RouteGuard) uses, so a
  // row is never clickable when its page would refuse the user, and never greyed
  // when the page would open. An explicit `permitted` still wins.
  profileMenuItems.forEach((item) => {
    if (item.permitted === undefined) {
      item.permitted = isRouteAuthorized(item.href, { isTenantAdmin, hasPermission });
    }
  });

  return (
    <header className="h-14 sm:h-16 lg:h-[72px] short:h-14 bg-white border-b border-gray-200">
      {/* px-4 / md:px-8: the same 16px / 32px gutter as every page panel, so
          the header's edges line up with the content under it. */}
      <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-4 md:px-8">
      {onMenuClick && (
        <IconButton bare label={isMobileMenuOpen ? "Close menu" : "Open menu"}
          onClick={onMenuClick}
          className="lg:hidden p-2 text-gray-500 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors mr-2"
        >
          {isMobileMenuOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </IconButton>
      )}

      {/* Brand logo — shown in the header so the dashboard route (where the sidebar is hidden) still has a brand mark. */}
      <Link href="/dashboard" aria-label="Talent72 home" className="flex items-center mr-1 2xs:mr-2 sm:mr-4 lg:mr-6 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brandLogo.src}
          alt="Talent72"
          width={brandLogo.width}
          height={brandLogo.height}
          // Smaller below 360px so the icon row (with search) fits at 320.
          className="h-[22px] 2xs:h-7 sm:h-10 lg:h-12 w-auto"
        />
      </Link>

      {/* Global Search Bar - Hidden on mobile, visible on desktop */}
      <GlobalSearch className="hidden lg:flex items-center flex-1 max-w-sm" />

      {/* Spacer for mobile to push icons to the right — with the search
          button (phones / tablets) at its right end, before the icons.
          Under 360px (2xs) the gaps tighten so it still fits. */}
      <div className="flex-1 lg:hidden flex justify-end">
        <GlobalSearch variant="icon" />
      </div>

      <div className="flex items-center gap-0.5 2xs:gap-1 sm:gap-2 lg:gap-3 lg:ml-8">
        {/* FIX-010: Keyboard Shortcuts Button with Tooltip - Hidden on mobile */}
        {onOpenShortcuts && (
          <Tooltip content="Keyboard Shortcuts (Cmd/Ctrl + /)" position="bottom">
            <button
              onClick={onOpenShortcuts}
              className="hidden sm:block p-2 text-gray-700 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors border border-gray-200 hover:border-brand-blue/30"
              aria-label="Keyboard Shortcuts"
              data-tour="shortcuts"
            >
              <Command className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </Tooltip>
        )}

        {/* Plan & Unit Balance Display - Clickable to show breakdown dropdown */}
        {hasQuotaPermission && !canSeeUnits && (
          /* Phones / tablets: icon only, like the other header icons. */
          <div
            title={UNITS_BLOCKED_MESSAGE}
            aria-disabled="true"
            className="lg:hidden p-1.5 sm:p-2 rounded-lg text-gray-500 opacity-60 cursor-not-allowed"
          >
            <CreditCard className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        )}
        {hasQuotaPermission && !canSeeUnits && (
          <div
            title={UNITS_BLOCKED_MESSAGE}
            aria-disabled="true"
            className="liquid-glass-card hidden lg:flex min-h-[36px] sm:min-h-[44px] cursor-not-allowed items-center gap-1.5 lg:gap-2 rounded-lg px-1.5 py-1 sm:px-2 sm:py-1.5 lg:px-2.5 opacity-60"
          >
            <div className="w-6 h-6 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center dark:border-slate-700 dark:bg-slate-800">
              <CreditCard className="w-3.5 h-3.5 text-slate-500" strokeWidth={2.15} />
            </div>
            {loadingQuota ? (
              <Skeleton className="hidden sm:block h-3 w-20" />
            ) : (
              <span className="hidden sm:block text-2xs lg:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate max-w-[90px] md:max-w-[130px] lg:max-w-[170px]">
                {planName}
              </span>
            )}
            <Lock className="w-3 h-3 text-slate-500" />
          </div>
        )}
        {hasQuotaPermission && canSeeUnits && (
          <div className="relative">
            {/* Phones / tablets: icon only, like the other header icons; the
                units preview (bar + %) shows at the top of the opened panel. */}
            <div className="lg:hidden">
            <Tooltip content={`${planName} — units`} position="bottom">
              <button
                onClick={() => {
                  setShowPlanMenu(!showPlanMenu);
                  setShowNotifications(false);
                  setShowUserMenu(false);
                }}
                data-active={showPlanMenu || undefined}
                className={`tf-hbtn relative p-1.5 sm:p-2 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                  showPlanMenu ? 'bg-brand-blue/5 text-brand-blue' : 'text-gray-500'
                }`}
                aria-label={`${planName}, units`}
                aria-expanded={showPlanMenu}
              >
                <CreditCard className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </Tooltip>
            </div>
            <button
              onClick={() => {
                setShowPlanMenu(!showPlanMenu);
                setShowNotifications(false);
                setShowUserMenu(false);
              }}
              className="liquid-glass-card group hidden lg:flex min-h-[36px] sm:min-h-[44px] items-center gap-1.5 lg:gap-2 rounded-lg px-1.5 py-1 sm:px-2 sm:py-1.5 lg:px-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
            >
              <div className="w-6 h-6 rounded-lg border border-brand-blue/10 bg-brand-blue/[0.07] shadow-sm shadow-brand-blue/5 flex items-center justify-center">
                <CreditCard className="w-3.5 h-3.5 text-brand-blue" strokeWidth={2.15} />
              </div>
              {/* Name + units hide on the smallest screens — the pill collapses
                  to icon + chevron so the header row still fits. */}
              <div className="hidden sm:flex flex-col min-w-0 text-left">
                {loadingQuota ? (
                  /* Plan name + "N units left", as bars until the quota lands. */
                  <span className="flex flex-col gap-1 py-0.5" role="status" aria-label="Loading plan">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-2.5 w-14" />
                  </span>
                ) : (
                  <span className="text-2xs lg:text-xs font-semibold text-slate-950 dark:text-slate-50 truncate max-w-[90px] md:max-w-[130px] lg:max-w-[170px] leading-tight" title={planName}>
                    {planName}
                  </span>
                )}
                {!loadingQuota && !quotaError && !isPendingStatus && !isExpiredSubscription && (
                  <div className="flex items-center gap-1 leading-tight">
                    <span className="text-2xs lg:text-xs font-bold text-brand-blue tabular-nums">{totalUnits.remaining.toLocaleString()}</span>
                    <span className="tf-micro-hint lg:text-2xs">units left</span>
                  </div>
                )}
                {isPendingStatus && (
                  <span className="text-2xs lg:text-2xs text-warning-strong font-medium">
                    {tenantStatus}
                  </span>
                )}
              </div>
              {!loadingQuota && !quotaError && !isPendingStatus && !isExpiredSubscription && totalUnits.limit > 0 && (
                /* Units used, as a bar and its percentage (same colour). From
                   lg only: on tablets the header row overflowed (the plan
                   dropdown shows the same figures). */
                <div
                  className="hidden lg:flex items-center gap-1"
                  title={`${percentLabel(usagePercentage, totalUnits.remaining)} of units used`}
                >
                  <div
                    role="progressbar"
                    aria-label="Units used"
                    aria-valuenow={Math.min(100, Math.round(usagePercentage))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="w-10 lg:w-12 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${unitsBarClass}`}
                      style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                    />
                  </div>
                  <span
                    className={`min-w-[2.1rem] text-right text-2xs font-semibold tabular-nums leading-none ${unitsTextClass}`}
                  >
                    {percentLabel(usagePercentage, totalUnits.remaining)}
                  </span>
                </div>
              )}
              <ChevronDown className={`w-3 h-3 text-slate-500 transition-transform group-hover:text-slate-500 dark:text-slate-500 ${showPlanMenu ? 'rotate-180' : ''}`} />
            </button>

            {planMenu.mounted && !isExpiredSubscription && (
              <>
                {/* Header dropdowns all sit in one band: z-[60] backdrop,
                    z-[70] panel. <header> itself is static with no z-index, so
                    these compete directly with page chrome rather than being
                    scoped inside a header stacking context — at the old z-10 /
                    z-20 the sticky breadcrumb (z-30) and content cards painted
                    straight over them. The band clears every in-page layer
                    (page dropdowns peak at z-50) and stays under the layout's
                    global modals, which start at z-[88]. */}
                {!planMenu.closing && <div className="fixed inset-0 z-[80]" onClick={() => setShowPlanMenu(false)} />}
                {/* Compact panel (22rem). Phones and small tablets: centred under
                    the header (left-3 right-3 + mx-auto), since the pill sits
                    too far in from the edge to anchor a panel to it; md+:
                    anchored to the pill. Opens like Quick actions — scales up
                    from its corner with a fade (tailwindcss-animate). */}
                <div inert={planMenu.closing} className={`${planMenu.closing ? MENU_EXIT_CLASS : 'animate-in fade-in zoom-in-90 slide-in-from-top-1 duration-200 ease-[cubic-bezier(.22,1,.36,1)]'} motion-reduce:animate-none origin-top md:origin-top-right fixed left-3 right-3 mx-auto w-[min(22rem,calc(100vw-1.5rem))] top-[4.25rem] md:absolute md:left-auto md:right-0 md:mx-0 md:top-full md:mt-2 md:w-[22rem] max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white rounded-xl shadow-xl shadow-slate-900/10 border border-gray-200 z-[85]`}>
                  {/* Plan header — name, cadence/renewal meta, Upgrade plan.
                      flex-wrap lets the button drop below the meta line on
                      narrow phones instead of crushing the plan name. */}
                  {/* No flex-wrap here: the meta line wraps INSIDE the left
                      block, so the Upgrade button stays pinned to the right
                      corner instead of dropping below the plan name. */}
                  <div className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border-b border-gray-100">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-brand-blue text-white ring-1 ring-white/10 shadow-sm shadow-brand-blue/25 flex items-center justify-center flex-shrink-0">
                        <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                      <div className="min-w-0">
                        {/* Plan name, then its billing cadence in small brackets:
                            "Apps starter (Annual plan)". The brackets never shrink, so
                            they always show in full; only a very long plan name
                            would end in "…". */}
                        <h3 className="flex min-w-0 items-baseline gap-1 text-[0.8125rem] font-bold text-gray-900">
                          {loadingQuota ? <Skeleton className="h-4 w-28" /> : <span className="truncate">{planName}</span>}
                          {planPeriodLabel && (
                            <span className="shrink-0 whitespace-nowrap text-2xs font-medium text-gray-500 dark:text-slate-400">({planPeriodLabel})</span>
                          )}
                        </h3>
                        <div className="flex items-center gap-1 flex-wrap tf-micro-hint mt-0.5">
                          {renewalLabel && (
                            <>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-gray-500" />
                                {quotaData?.is_trial ? 'Ends on' : 'Renews on'} {renewalLabel}
                              </span>
                            </>
                          )}
                          {planDaysLeft != null && (
                            <>
                              {renewalLabel && <span className="text-gray-300 dark:text-slate-600">•</span>}
                              <span className="text-success-strong font-medium">{planDaysLeft} days left</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!canBuyForPlan) return;
                        setShowPlanMenu(false);
                        router.push(withBillingOrigin('/subscription/current-plan', window.location.pathname));
                      }}
                      aria-disabled={!canBuyForPlan}
                      title={canBuyForPlan ? undefined : BUY_BLOCKED_MESSAGE}
                      className={`w-full sm:w-auto flex-shrink-0 ${!canBuyForPlan ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      Upgrade plan
                      <ArrowUpRight className="w-3 h-3" />
                    </Button>
                  </div>

                  {/* Phones / tablets: the header shows only an icon, so the
                      collapsed pill's preview (units left, bar, %) sits here. */}
                  {!loadingQuota && !quotaError && (isPendingStatus || totalUnits.limit > 0) && (
                    <div className="lg:hidden px-3 py-2 flex items-center gap-2 border-b border-gray-100">
                      {isPendingStatus ? (
                        <span className="text-2xs text-warning-strong font-medium">{tenantStatus}</span>
                      ) : (
                        <>
                          <span className="shrink-0 flex items-baseline gap-1">
                            <span className="text-xs font-bold text-brand-blue tabular-nums">{totalUnits.remaining.toLocaleString()}</span>
                            <span className="tf-micro-hint">units left</span>
                          </span>
                          <div
                            role="progressbar"
                            aria-label="Units used"
                            aria-valuenow={Math.min(100, Math.round(usagePercentage))}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${unitsBarClass}`}
                              style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                            />
                          </div>
                          <span
                            className={`shrink-0 text-2xs font-semibold tabular-nums ${unitsTextClass}`}
                          >
                            {percentLabel(usagePercentage, totalUnits.remaining)} used
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="px-3 pt-1.5 text-2xs font-semibold tracking-wider text-gray-500 uppercase">
                    Unit Balance Breakdown
                  </div>
                  <div className="px-3 divide-y divide-gray-100">
                    {loadingQuota && !quotaData?.quotas && (['RU', 'RS', 'AS', 'AIU'] as const).map(key => (
                      /* Same row as below: tile, label + bar, used | left. */
                      <div key={key} className="py-1.5 flex items-center gap-2" aria-hidden>
                        <Skeleton className="w-6 h-6 rounded-md flex-shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1">
                          <Skeleton className="h-3.5 w-28" />
                          <Skeleton className="h-1 w-[88px] rounded-full" />
                        </div>
                        <Skeleton className="h-3 w-11" />
                        <Skeleton className="h-3 w-12" />
                      </div>
                    ))}
                    {quotaData?.quotas && (['RU', 'RS', 'AS', 'AIU'] as const).map(key => {
                      const quota = quotaData.quotas![key];
                      if (!quota) return null;
                      const meta = quotaMeta[key];
                      const RowIcon = meta.icon;
                      const isUnlimited = !!(quota as any).is_unlimited;
                      const remaining = isUnlimited ? null : ((quota.total_remaining as number) || 0);
                      const limit = isUnlimited ? null : ((quota.subscription?.limit as number || 0) + (quota.addon?.total_purchased || 0));
                      // "N used" = true consumption (may exceed the limit); the bar and
                      // % = limit − left, so they always agree with "Left". See quotaUsage().
                      const { used: usedRaw, capacityUsed } = isUnlimited || limit == null
                        ? { used: 0, capacityUsed: 0 }
                        : quotaUsage(quota, limit);
                      const used = usedRaw;
                      const pct = limit && limit > 0 ? Math.min((capacityUsed / limit) * 100, 100) : 0;
                      const addonPurchased = (quota.addon?.total_purchased as number) || 0;
                      const addonLeft = Math.min(
                        Math.max(0, addonPurchased - ((quota.addon?.total_consumed as number) || 0)),
                        remaining ?? 0,
                      );
                      return (
                        <div key={key} className="py-1.5 flex items-center gap-2">
                          <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${meta.tile}`}>
                            <RowIcon className="w-3 h-3" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="tf-row-title !text-[0.8125rem] truncate">{meta.label}</div>
                            {!isUnlimited && limit != null && limit > 0 && (
                              <div className="mt-0.5 flex items-center gap-1.5" title={`${percentLabel(pct, remaining ?? 0)} of ${meta.label} used`}>
                                <div
                                  role="progressbar"
                                  aria-label={`${meta.label} used`}
                                  aria-valuenow={Math.round(pct)}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  className="h-1 w-full max-w-[88px] bg-gray-100 dark:bg-slate-700/80 rounded-full overflow-hidden"
                                >
                                  <div
                                    className={`h-full rounded-full transition-[width] ${meta.bar}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className={`shrink-0 text-2xs font-semibold tabular-nums ${meta.left}`}>
                                  {percentLabel(pct, remaining ?? 0)}
                                </span>
                              </div>
                            )}
                            {/* Add-on units bought for this quota: shows the add-on was
                                applied and how much of it is left (capped by the row's
                                total "Left"), e.g. after topping up a used-up plan. */}
                            {!isUnlimited && addonPurchased > 0 && (
                              <div className="mt-0.5 text-2xs tabular-nums text-gray-500 dark:text-slate-400">
                                Add-on: {addonLeft.toLocaleString()} of {addonPurchased.toLocaleString()} left
                              </div>
                            )}
                          </div>
                          {isUnlimited ? (
                            <span className="text-[0.6875rem] font-semibold text-success-strong">Unlimited</span>
                          ) : (
                            <>
                              <span className="tf-meta !text-[0.6875rem] tabular-nums whitespace-nowrap min-w-[44px] text-right">
                                {used.toLocaleString()} used
                              </span>
                              <span className="w-px h-4 bg-gray-200 flex-shrink-0" />
                              <span className={`text-[0.6875rem] font-bold tabular-nums whitespace-nowrap min-w-[52px] text-right ${meta.left}`}>
                                Left {(remaining ?? 0).toLocaleString()}
                              </span>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Users limit — seats are not units, so they sit in their own
                      card below the breakdown rather than among the unit rows. */}
                  {quotaData?.quotas?.max_seats && (() => {
                    const seats = quotaData.quotas!.max_seats!;
                    const isUnlimited = !!(seats as any).is_unlimited;
                    const remaining = isUnlimited ? null : ((seats.total_remaining as number) || 0);
                    const limit = isUnlimited ? null : ((seats.subscription?.limit as number || 0) + (seats.addon?.total_purchased || 0));
                    const used = (limit != null && remaining != null) ? limit - remaining : 0;
                    return (
                      <div className="mx-3 mt-1 rounded-lg bg-brand-blue/5 border border-brand-blue/10 px-2 py-1.5">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-md bg-gray-200/70 text-gray-600 dark:bg-slate-700/70 dark:text-slate-300 flex items-center justify-center flex-shrink-0">
                            <Users className="w-3 h-3" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="tf-row-title !text-[0.8125rem]">Users</div>
                          </div>
                          {isUnlimited ? (
                            <span className="text-[0.6875rem] font-semibold text-success-strong">Unlimited</span>
                          ) : (
                            <>
                              <span className="tf-meta !text-[0.6875rem] tabular-nums whitespace-nowrap min-w-[44px] text-right">
                                {used.toLocaleString()} used
                              </span>
                              <span className="w-px h-4 bg-gray-300 flex-shrink-0" />
                              <span className="text-[0.6875rem] font-bold text-gray-900 tabular-nums whitespace-nowrap min-w-[52px] text-right">
                                Left {(remaining ?? 0).toLocaleString()}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Add-ons banner — deep-links to Usage & Quotas, where the
                      add-on purchase flow lives. */}
                  <div className="mx-3 my-2 rounded-lg bg-gray-50 border border-gray-100 px-2 py-1.5 flex flex-wrap items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-brand-blue/10 text-brand-blue flex items-center justify-center flex-shrink-0">
                      <Info className="w-3 h-3" />
                    </div>
                    <span className="flex-1 min-w-0 tf-row-name !text-[0.8125rem]">Need extra units right away?</span>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        if (!canBuyForPlan) return;
                        setShowPlanMenu(false);
                        router.push(withBillingOrigin('/subscription/current-plan?section=usage-quotas', window.location.pathname));
                      }}
                      aria-disabled={!canBuyForPlan}
                      title={canBuyForPlan ? undefined : BUY_BLOCKED_MESSAGE}
                      className={`w-full sm:w-auto flex-shrink-0 ${!canBuyForPlan ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      Purchase Add-ons
                      <ShoppingCart className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Quick actions (UI/UX guidelines §1) — start a main workflow from any page. */}
        <QuickActions
          open={showQuickActions}
          onOpenChange={(open) => {
            setShowQuickActions(open);
            if (open) {
              setShowNotifications(false);
              setShowPlanMenu(false);
              setShowUserMenu(false);
            }
          }}
          subscriptionExpired={subscriptionExpired}
        />

        {/* Chat — click opens the Chat page; hover shows the unread
            conversations with quick reply / open / mark as read. */}
        <HeaderChatMenu
          unread={chatUnread}
          onUnreadChanged={fetchChatUnread}
          currentUserId={user?.id}
          onActivate={() => {
            setShowNotifications(false);
            setShowPlanMenu(false);
            setShowUserMenu(false);
          }}
        />

        {/* FIX-010: Notifications with Tooltip */}
        <div className="relative">
          <Tooltip content="Notifications" position="bottom">
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowPlanMenu(false);
                setShowUserMenu(false);
              }}
              data-active={showNotifications || undefined}
              data-tour="notifications"
              className={`tf-hbtn relative p-1.5 sm:p-2 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors ${
                showNotifications ? 'bg-brand-blue/5 text-brand-blue' : 'text-gray-500'
              }`}
              aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            >
              <BellAnimatedIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadCount > 0 && (
                /* Pinned to the button's very corner and kept small, so the
                   bell reads as a bell: at the previous size (h-4/h-5 plus a
                   2px white ring, inset from the corner) the badge sat over the
                   top-right quarter of the glyph. min-w + px rather than a
                   fixed width, because "9+" is twice as wide as "3" and a fixed
                   circle clipped it. */
                <span className="absolute top-0 right-0 flex items-center justify-center">
                  {/* The pulse. A halo expanding out from under the badge, not
                      the badge itself blinking — the number stays still and
                      legible, and nothing shifts the header's layout. Dropped
                      entirely for anyone who asked for less motion. */}
                  <span
                    className="absolute inset-0 rounded-full bg-destructive/60 animate-ping motion-reduce:hidden"
                    aria-hidden="true"
                  />
                  <span
                    key={unreadCount}
                    className="animate-[tf-pop_.4s_ease-out] motion-reduce:animate-none relative flex items-center justify-center min-w-[0.875rem] sm:min-w-[1rem] h-3.5 sm:h-4 px-0.5 sm:px-1 bg-destructive text-white rounded-full ring-1 ring-white dark:ring-slate-900 font-semibold text-2xs sm:text-2xs leading-none tabular-nums"
                    aria-hidden="true"
                  >
                    {unreadCount > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : unreadCount}
                  </span>
                </span>
              )}
            </button>
          </Tooltip>

          {notificationsMenu.mounted && (
            <>
              {!notificationsMenu.closing && <div
                className="fixed inset-0 z-[80]"
                onClick={() => setShowNotifications(false)}
              ></div>}
              <div inert={notificationsMenu.closing} className={`${notificationsMenu.closing ? MENU_EXIT_CLASS : 'animate-in fade-in zoom-in-90 slide-in-from-top-1 duration-200 ease-[cubic-bezier(.22,1,.36,1)]'} motion-reduce:animate-none origin-top sm:origin-top-right fixed inset-x-3 top-[60px] sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-[23rem] bg-white dark:bg-slate-900 rounded-xl shadow-xl shadow-slate-900/10 ring-1 ring-gray-200/80 dark:ring-slate-700 overflow-hidden z-[85]`}>
                {/* Header: title + live dot + new count, "Mark all read" on the
                    right, then an All / Unread segmented toggle. */}
                <div className="px-3.5 pt-3 pb-2.5 border-b border-gray-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      Notifications
                      <Tooltip content={wsConnected ? 'Real-time connected' : 'Using polling'} position="bottom">
                        <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-success' : 'bg-warning'}`} aria-label={wsConnected ? 'Real-time connected' : 'Using polling'} />
                      </Tooltip>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-brand-blue/10 px-1.5 py-px text-2xs font-semibold text-brand-blue dark:bg-blue-400/15 dark:text-blue-300">
                          {unreadCount} new
                        </span>
                      )}
                    </h3>
                    <button
                      onClick={handleMarkAllAsRead}
                      disabled={unreadCount === 0}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-brand-blue hover:bg-brand-blue/[0.08] disabled:cursor-not-allowed disabled:text-gray-500 disabled:hover:bg-transparent dark:text-blue-300 dark:hover:bg-blue-400/15 dark:disabled:text-slate-500 transition-colors"
                    >
                      <CheckCheck className="w-3.5 h-3.5" aria-hidden />
                      Mark all read
                    </button>
                  </div>

                  <div role="tablist" aria-label="Filter notifications" className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-slate-800">
                    {([
                      ['all', 'All', totalCount],
                      ['unread', 'Unread', unreadCount],
                    ] as const).map(([tab, label, count]) => {
                      const active = activeNotificationTab === tab;
                      return (
                        <button
                          key={tab}
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveNotificationTab(tab)}
                          className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                              : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          {label}
                          <span className={`rounded-full px-1.5 text-2xs tabular-nums ${
                            active ? 'bg-brand-blue/10 text-brand-blue dark:bg-blue-400/15 dark:text-blue-300' : 'bg-gray-200/70 dark:bg-slate-700'
                          }`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fixed to VISIBLE_NOTIFICATIONS rows once there are more than
                    that (see the layout effect) — the popup keeps its height and
                    the list scrolls inside it. `overscroll-contain` stops a
                    flick past the end from scrolling the page behind the popup;
                    the thin rounded scrollbar is the app-wide one from
                    globals.css. */}
                <div
                  className="overflow-y-auto scroll-smooth overscroll-contain max-h-[60dvh] sm:max-h-96"
                  style={notificationListHeight ? { height: notificationListHeight } : undefined}
                >
                  {notificationsLoadedTab !== activeNotificationTab ? (
                    /* Row skeletons in the list's own shape: icon tile, title
                       with its time, a message line. */
                    <div className="p-1.5 space-y-0.5" role="status" aria-label="Loading notifications">
                      {Array.from({ length: VISIBLE_NOTIFICATIONS }).map((_, i) => (
                        <div key={i} className="flex gap-2.5 px-2.5 py-2">
                          <Skeleton className="mt-0.5 h-8 w-8 shrink-0 rounded-lg" />
                          <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                            <div className="flex items-center gap-2">
                              <Skeleton className={`h-3.5 ${i % 2 ? 'w-2/3' : 'w-1/2'}`} />
                              <Skeleton className="ml-auto h-2.5 w-10 shrink-0" />
                            </div>
                            <Skeleton className="h-3 w-full" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-gray-500">
                      <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 dark:bg-slate-800">
                        <Bell className="w-5 h-5" aria-hidden />
                      </span>
                      <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                        {activeNotificationTab === 'unread' ? 'No unread notifications' : 'No notifications'}
                      </p>
                      <p className="tf-hint mt-0.5">You're all caught up!</p>
                    </div>
                  ) : (
                    <div ref={notificationListRef} className="p-1.5 space-y-0.5">
                      {notifications.map((notification) => {
                        const style = getNotificationStyle(notification.type);
                        const IconComponent = style.icon;
                        const unread = !notification.is_read;
                        return (
                          <button
                            key={notification.id}
                            onClick={() => handleNotificationClick(notification)}
                            className={`group/n relative flex w-full gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-brand-blue/[0.06] dark:hover:bg-blue-400/10 ${
                              unread ? 'bg-brand-blue/[0.03] dark:bg-blue-400/[0.05]' : ''
                            }`}
                          >
                            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.bgColor}`}>
                              <IconComponent className={`w-4 h-4 ${style.iconColor}`} aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-start gap-2">
                                <span title={notification.title} className={`min-w-0 flex-1 text-[0.8125rem] leading-snug line-clamp-2 ${
                                  unread ? 'font-semibold text-gray-900 dark:text-slate-100' : 'font-medium text-gray-700 dark:text-slate-300'
                                }`}>
                                  {notification.title}
                                </span>
                                <span className="mt-px shrink-0 text-2xs text-gray-500 whitespace-nowrap">{formatISTAgo(notification.created_at, notification.time_ago)}</span>
                              </span>
                              <span title={notification.message} className="mt-0.5 block tf-meta !text-xs leading-snug line-clamp-2">{notification.message}</span>
                              {notification.action_label && canOpenActionUrl(notification.action_url, { isTenantAdmin, hasPermission }) && (
                                <span className={`mt-1 inline-flex items-center gap-0.5 text-xs font-medium ${style.labelColor}`}>
                                  {notification.action_label}
                                  <ChevronRight className="w-3 h-3 transition-transform group-hover/n:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                                </span>
                              )}
                            </span>
                            {unread && (
                              <span className="absolute right-2 bottom-2.5 h-1.5 w-1.5 rounded-full bg-brand-blue dark:bg-blue-400" aria-label="Unread" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Footer — one link to the full page (Mark all read is in the head). */}
                <button
                  onClick={() => {
                    setShowNotifications(false);
                    router.push('/notifications');
                  }}
                  className="flex w-full items-center justify-center gap-1 border-t border-gray-100 py-2.5 text-xs font-semibold text-brand-blue transition-colors hover:bg-brand-blue/[0.06] dark:border-slate-800 dark:text-blue-300 dark:hover:bg-blue-400/10"
                >
                  View all notifications
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Theme: Light → Dark → Auto. The icon shows the current mode. */}
        <Tooltip content={`Theme: ${THEME_LABEL[theme ?? 'light'] ?? 'Light'} — click for ${THEME_LABEL[nextTheme(theme)]}`} position="bottom">
          <button
            onClick={() => setTheme(nextTheme(theme))}
            className="tf-hbtn p-1.5 sm:p-2 text-gray-500 hover:bg-brand-blue/5 hover:text-brand-blue rounded-lg transition-colors"
            aria-label={`Theme: ${THEME_LABEL[theme ?? 'light'] ?? 'Light'}. Switch to ${THEME_LABEL[nextTheme(theme)]}`}
          >
            <ThemeAnimatedIcon
              mode={theme === 'system' ? 'system' : theme === 'dark' ? 'dark' : 'light'}
              className="w-4 h-4 sm:w-5 sm:h-5"
            />
          </button>
        </Tooltip>

        <div className="hidden sm:block h-6 sm:h-8 w-px bg-gray-200 mx-1 sm:mx-2" />

        <div className="relative">
          <button
            onClick={() => {
              setShowUserMenu(!showUserMenu);
              setShowPlanMenu(false);
            }}
            data-tour="profile"
            className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 hover:bg-brand-blue/5 rounded-lg px-0.5 2xs:px-1.5 sm:px-3 py-1 sm:py-2 transition-colors"
          >
            <NameAvatar name={user.name} fallback={user.email} src={user.avatarUrl} size="md" />
            {/* Name + role from xl: on tablets and small laptops the header
                row ran ~100px past the screen edge (name cut, and the page
                column scrolled sideways when a menu took focus). The menu
                itself shows the name. */}
            <div className="hidden xl:block text-left">
              <div className="text-xs lg:text-sm text-gray-900 truncate max-w-[80px] lg:max-w-none">{user.name || user.email || 'User'}</div>
              <div className="tf-micro-hint lg:text-xs">{user.roleDisplay || prettyRole(user.role)}</div>
            </div>
            <ChevronDown className="hidden md:block w-3 h-3 lg:w-4 lg:h-4 text-gray-500" />
          </button>

          {userMenu.mounted && (
            <>
              {!userMenu.closing && <div
                className="fixed inset-0 z-[80]"
                onClick={() => setShowUserMenu(false)}
              ></div>}
              {/* The panel bounds, the menu list scrolls — one bar, not two.
                  This carried `overflow-hidden` AND `overflow-y-auto`, so it
                  scrolled alongside the max-h menu list inside it and the
                  dropdown showed two vertical bars side by side. The `shrink-0`
                  markers on the header, org and sign-out rows are what hold
                  their size so the menu list is the part that gives way on a
                  short viewport, keeping Sign Out reachable instead of clipped
                  by the overflow-hidden. */}
              <div inert={userMenu.closing} className={`${userMenu.closing ? MENU_EXIT_CLASS : 'animate-in fade-in zoom-in-90 slide-in-from-top-1 duration-200 ease-[cubic-bezier(.22,1,.36,1)]'} motion-reduce:animate-none origin-top sm:origin-top-right fixed inset-x-3 top-[60px] sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-white rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-200 ring-1 ring-black/[0.02] overflow-hidden z-[85] max-h-[calc(100dvh-80px)] flex flex-col`}>
                {/* Identity banner. The gradient and the two blurred discs are
                    the same treatment the page heroes use, so the dropdown
                    reads as part of the product rather than a stray panel. */}
                <div className="relative overflow-hidden bg-gradient-to-br from-brand-blue via-brand-blue-2 to-brand-blue px-5 py-4 shrink-0">
                  <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
                  <div className="pointer-events-none absolute -bottom-16 left-16 h-36 w-36 rounded-full bg-white/[0.07] blur-2xl" />
                  <div className="relative flex items-center gap-4">
                    <div className="relative shrink-0">
                      <NameAvatar name={user.name} fallback={user.email} src={user.avatarUrl} size="xl" className="bg-white dark:!bg-white dark:text-brand-blue" />
                      {/* Presence dot, ringed in the banner's own blue rather
                          than white, so it reads as cut out of the avatar
                          instead of floating over it. */}
                      <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-success ring-2 ring-brand-blue" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-semibold truncate">{user.name || 'User'}</p>
                      <p className="text-white/80 text-sm truncate">{user.email}</p>
                      {/* Role and id sit on one wrapping row — at 320px the two
                          pills fit side by side for most names, and drop to a
                          second line rather than squashing when they do not. */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className="tf-badge bg-white/15 text-white ring-1 ring-white/15">
                          {/* A crown for the account owner, a shield for everyone
                              else. The role is spelled out beside it, so the icon
                              only has to mark the one role that outranks the
                              rest.

                              Tested against `tenant_admin`, which is the role
                              `roleLabels` renders as "Owner" — there is no
                              'owner' member on `UserRole`, so comparing to that
                              string would have been permanently false. */}
                          {user.role === 'tenant_admin'
                            ? <Crown className="w-3 h-3" />
                            : <Shield className="w-3 h-3" />}
                          {user.roleDisplay || prettyRole(user.role)}
                        </span>

                        {/* User id — click to copy the FULL uuid. Shown short
                            because the full value is 36 characters; the title
                            carries it in full for anyone who would rather
                            select it by hand. */}
                        {userIdBadge && (
                          <button
                            type="button"
                            onClick={copyUserId}
                            title={`User ID: ${userIdBadge} (click to copy)`}
                            aria-label={`Copy user ID ${userIdBadge}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-white/15 text-white ring-1 ring-white/15 transition-colors hover:bg-white/25"
                          >
                            <Copy className="w-3 h-3" />
                            {/* Monospace so the id reads as an identifier and
                                its characters line up rather than kerning like
                                a word. */}
                            <span className="font-mono">{userIdBadge}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Organization — a card, but deliberately NOT a link and with
                    no chevron. It states which tenant you are signed in to;
                    "Company Profile" below is the row that goes somewhere, and
                    a chevron here would promise the same destination twice. */}
                {tenant && (
                  <div className="px-4 pt-3 pb-2.5 shrink-0">
                    <div className="flex items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50/80 px-2.5 py-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="tf-micro-hint leading-tight">Organization</p>
                        <p className="tf-row-title truncate">{tenant.name || 'N/A'}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* The rows. Divided by hairlines rather than by spacing, so a
                    long list stays readable as it scrolls. */}
                <div className="max-h-[216px] flex-1 min-h-0 overflow-y-auto border-t border-gray-100 divide-y divide-gray-100">
                  {profileMenuItems
                    .filter(item => item.show !== false)
                    .map(({ id, icon: ItemIcon, title, subtitle, href, action, alwaysEnabled, permitted, deniedMessage }) => {
                      const subscriptionLocked = subscriptionExpired && !alwaysEnabled;
                      const permissionLocked = permitted === false;
                      const locked = subscriptionLocked || permissionLocked;
                      return (
                        <button
                          key={id}
                          onClick={() => {
                            if (locked) return;
                            setShowUserMenu(false);
                            if (action) action();
                            else router.push(href);
                          }}
                          disabled={subscriptionLocked}
                          aria-disabled={locked}
                          title={!subscriptionLocked && permissionLocked ? (deniedMessage || PERMISSION_DENIED_MESSAGE) : undefined}
                          className={`w-full px-4 py-2.5 text-left flex items-center gap-2.5 transition-colors ${locked ? '' : 'group'} ${
                            subscriptionLocked ? 'opacity-40 cursor-not-allowed' : permissionLocked ? 'opacity-60 cursor-not-allowed' : 'hover:bg-brand-blue/[0.04]'
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 transition-colors group-hover:bg-brand-blue/15">
                            <ItemIcon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block tf-row-name truncate">{title}</span>
                            <span className="block tf-meta truncate">{subtitle}</span>
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground dark:text-gray-300 transition-colors group-hover:text-brand-blue" />
                        </button>
                      );
                    })}
                </div>

                {/* Sign Out — its own tinted panel rather than another row,
                    because it is the one action here that ends the session. The
                    subtitle says what will happen, so it is never a mystery
                    click. */}
                <div className="border-t border-gray-100 p-2.5 shrink-0">
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg border border-destructive-line bg-destructive-subtle/70 px-2.5 py-2 text-left transition-colors hover:bg-destructive-subtle hover:border-destructive/40"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-destructive">
                      <LogOut className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-destructive">Sign Out</span>
                      <span className="block text-2xs leading-tight text-destructive/80 dark:text-destructive">You will be signed out of your account</span>
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      </div>
    </header>
  );
}
