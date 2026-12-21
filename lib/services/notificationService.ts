/**
 * Notification Service
 * Handles notification API calls
 */

import api from './api';

export interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  category: string;
  title: string;
  message: string;
  action_label: string | null;
  action_url: string | null;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  read_at: string | null;
  extra_data: Record<string, any> | null;
  created_at: string;
  time_ago: string;
}

export interface NotificationListResponse {
  notifications: Notification[];
  total: number;
  unread_count: number;
  has_more: boolean;
  /** Unread rows matching the category/search filter (newer backends). */
  filter_unread_count?: number | null;
  /** Unread chat rows — unread_count minus this is the bell's count (newer backends). */
  chat_unread_count?: number | null;
}

export interface NotificationCountResponse {
  total: number;
  unread: number;
  by_category: Record<string, number>;
  /** true when the server honoured `exclude_chat` (absent on older backends). */
  excludes_chat?: boolean | null;
}

export interface MarkReadResponse {
  marked_count: number;
  unread_remaining: number;
}

class NotificationService {
  /**
   * Get notifications for the current user
   */
  async getNotifications(
    limit: number = 20,
    offset: number = 0,
    unreadOnly: boolean = false,
    category?: string,
    /** The Notifications page passes true so a failed load can say so; the
     *  header bell keeps the soft empty-list fallback. `search` matches the
     *  title or message. */
    { throwOnError = false, search }: { throwOnError?: boolean; search?: string } = {}
  ): Promise<NotificationListResponse> {
    try {
      const params: any = { limit, offset };
      if (unreadOnly) params.unread_only = true;
      if (category) params.category = category;
      if (search?.trim()) params.search = search.trim();

      const response = await api.get('/notifications', { params });
      return response.data;
    } catch (error) {
      if (throwOnError) throw error;
      /* warn, not error: this read fails soft (empty list) and the caller
         refetches — a transient network drop here is routine, and
         console.error made Next.js dev raise its overlay on every one. */
      console.warn('Could not load notifications (will retry):', error);
      return {
        notifications: [],
        total: 0,
        unread_count: 0,
        has_more: false,
      };
    }
  }

  /**
   * Get notification counts. `excludeChat` leaves chat rows out (check
   * `excludes_chat` on the result: older backends ignore the flag).
   */
  async getNotificationCounts(options?: { excludeChat?: boolean }): Promise<NotificationCountResponse> {
    try {
      const response = await api.get('/notifications/count',
        options?.excludeChat ? { params: { exclude_chat: true } } : undefined);
      return response.data;
    } catch (error) {
      /* warn, not error: the badge count is polled and fails soft to zeros —
         the next poll heals it, so a dropped request is not overlay-worthy. */
      console.warn('Could not load notification counts (will retry):', error);
      return { total: 0, unread: 0, by_category: {} };
    }
  }

  /**
   * Mark specific notifications as read
   */
  async markAsRead(notificationIds: string[]): Promise<MarkReadResponse> {
    try {
      const response = await api.post('/notifications/mark-read', {
        notification_ids: notificationIds,
      });
      return response.data;
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(options?: { category?: string; search?: string; excludeChat?: boolean }): Promise<{ marked_count: number; message: string }> {
    try {
      const params: Record<string, string | boolean> = {};
      if (options?.category) params.category = options.category;
      if (options?.search?.trim()) params.search = options.search.trim();
      if (options?.excludeChat) params.exclude_chat = true;
      const response = await api.post('/notifications/mark-all-read', undefined, { params });
      return response.data;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      throw error;
    }
  }

  /**
   * Ensure welcome notification exists (idempotent, called on first dashboard login)
   */
  async ensureWelcomeNotification(params: {
    plan_name?: string;
    is_trial: boolean;
    days_remaining?: number;
    plan_tier?: string;
    billing_period?: string;
  }): Promise<{ status: 'created' | 'already_exists' }> {
    try {
      // Notifications only — no listed data changes (see `invalidatesLists`).
      const response = await api.post('/notifications/welcome', params, { invalidatesLists: false });
      return response.data;
    } catch (error) {
      console.error('Error ensuring welcome notification:', error);
      return { status: 'already_exists' };
    }
  }

  /**
   * Check subscription/quota status and create notifications as needed (idempotent)
   */
  async checkStatusNotifications(params: {
    plan_name?: string;
    is_trial: boolean;
    subscription_status?: string;
    plan_expiry_date?: string;
    trial_end_date?: string;
    quotas?: Record<string, { total_remaining: number; total_limit: number; is_unlimited: boolean }>;
  }): Promise<{ status: string; created: any[]; count: number }> {
    try {
      const response = await api.post('/notifications/check-status', params, { invalidatesLists: false });
      return response.data;
    } catch (error: any) {
      console.error('Error checking status notifications:', error?.response?.status, error?.response?.data?.detail || error?.response?.data, 'payload:', JSON.stringify(params));
      return { status: 'error', created: [], count: 0 };
    }
  }

  /**
   * Delete all notifications, optionally only those matching the
   * list's unread/category filter.
   */
  async deleteAllNotifications(options?: { unreadOnly?: boolean; category?: string; search?: string }): Promise<{ deleted_count: number }> {
    try {
      const params: any = {};
      if (options?.unreadOnly) params.unread_only = true;
      if (options?.category) params.category = options.category;
      if (options?.search?.trim()) params.search = options.search.trim();
      const response = await api.delete('/notifications', { params });
      return response.data;
    } catch (error) {
      console.error('Error deleting all notifications:', error);
      throw error;
    }
  }

  /**
   * Delete the selected notifications (max 200, the current user's own only).
   */
  async deleteNotificationsBulk(ids: string[]): Promise<{ deleted_count: number }> {
    try {
      const response = await api.post('/notifications/bulk/delete', { ids });
      return response.data;
    } catch (error) {
      console.error('Error deleting notifications:', error);
      throw error;
    }
  }

  /**
   * Delete a notification
   */
  async deleteNotification(notificationId: string): Promise<void> {
    try {
      await api.delete(`/notifications/${notificationId}`);
    } catch (error) {
      console.error('Error deleting notification:', error);
      throw error;
    }
  }
}

const notificationService = new NotificationService();
export default notificationService;
