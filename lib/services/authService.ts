/**
 * Authentication Service
 */

import api, { setTokens, clearTokens, handleApiError, hasStoredSession } from './api';

const BASE_DOMAIN = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'talentflow.data.mo.vc';

/**
 * Returns the correct login URL preserving org context.
 * - Localhost: /login?org=<subdomain>
 * - Production subdomain (myorg.talentflow.data.mo.vc): https://myorg.talentflow.data.mo.vc/login
 */
export const getLoginUrl = (): string => {
  if (typeof window === 'undefined') return '/login';

  const hostname = window.location.hostname;
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';

  if (isLocalhost) {
    // Priority 1: tenantSubdomain from stored user (populated by /auth/me on every load)
    try {
      const storedUser = localStorage.getItem('talentflow_user');
      if (storedUser) {
        const user = JSON.parse(storedUser);
        if (user?.tenantSubdomain) return `/login?org=${user.tenantSubdomain}`;
      }
    } catch {}
    // Priority 2: subdomain stored at login time via ?org= param
    try {
      const sub = localStorage.getItem('talentflow_subdomain');
      if (sub) return `/login?org=${sub}`;
    } catch {}
    // Priority 3: ?org= still in current URL
    const org = new URLSearchParams(window.location.search).get('org');
    if (org) return `/login?org=${org}`;
    return '/login';
  }

  // ── Production subdomain (myorg.talentflow.data.mo.vc) ─────────────────────────────────
  // Extract subdomain from hostname: myorg.talentflow.data.mo.vc → myorg
  if (hostname.endsWith(`.${BASE_DOMAIN}`)) {
    const subdomain = hostname.slice(0, -(BASE_DOMAIN.length + 1));
    if (subdomain) return `https://${subdomain}.${BASE_DOMAIN}/login`;
  }

  return '/login';
};

export interface LoginRequest {
  email: string;
  password: string;
  subdomain?: string;  // Optional subdomain for multi-tenant login
}

// RBAC01-07: Extended role types
export type UserRole =
  | 'tenant_admin'
  | 'recruiter'
  | 'viewer'
  | 'billing_manager'   // RBAC03;

// RBAC06: Feature flags for user-level permissions
export interface FeatureFlags {
  resume_upload: boolean;
  resume_database_access: boolean;
  resume_scoring: boolean;
  assessment: boolean;
  ai_interview: boolean;
  api_access: boolean;
  reporting: boolean;
  jd_create: boolean;
  jd_manage: boolean;
  ai_talent_match: boolean;
  bulk_operations: boolean;
  export_data: boolean;
}

export interface User {
  id: string;
  /**
   * Human-readable user id, e.g. "US-008" — the same field the Users list and
   * the Audit Trail already display. Optional because it is backfilled: older
   * accounts may not have one, and the auth endpoints are not guaranteed to
   * return it even where the user-management endpoints do.
   */
  user_display_id?: string;
  tenant_id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Display name of the assigned role — the custom role's name if one is set in User Management. */
  role_display?: string;
  phone?: string;
  avatar_url?: string;
  is_active: boolean;
  permissions: {
    can_create_jd: boolean;
    can_manage_jd: boolean;
    can_upload_resumes: boolean;
    can_view_resumes: boolean;
    can_access_internal_db: boolean;
    can_create_assessments: boolean;
    can_view_analytics: boolean;
    can_manage_settings: boolean;
    can_manage_users: boolean;
    // RBAC03: Billing permissions
    can_view_billing?: boolean;
    can_view_invoices?: boolean;
    can_view_usage?: boolean;
    can_view_teams?: boolean;
    can_create_teams?: boolean;
    can_update_teams?: boolean;
    can_delete_teams?: boolean;
    can_view_team_usage?: boolean;
    // RBAC06: Feature flags permissions - GRANULAR (VIEW + RUN)
    can_view_scoring?: boolean;      // NEW: View resume scoring page/results
    can_run_scoring?: boolean;       // Run scoring operations
    can_run_ai_interviews?: boolean;
    can_view_ai_match?: boolean;     // NEW: View AI talent match page/results
    can_run_ai_match?: boolean;      // Run AI match operations
    can_bulk_operations?: boolean;
    can_export?: boolean;
    can_api_access?: boolean;
    can_view_jd?: boolean;
    can_update_jd?: boolean;
    can_delete_jd?: boolean;
    can_archive_jd?: boolean;
    can_disable_jd?: boolean;
    can_update_resumes?: boolean;
    can_delete_resumes?: boolean;
    can_view_internal_db?: boolean;
    can_create_internal_db?: boolean;
    can_update_internal_db?: boolean;
    can_delete_internal_db?: boolean;
    can_view_assessments?: boolean;
    can_update_assessments?: boolean;
    can_delete_assessments?: boolean;
    can_download_assessment_pdf?: boolean;
    can_view_hr_question_bank?: boolean;
    can_create_hr_question_bank?: boolean;
    can_update_hr_question_bank?: boolean;
    can_delete_hr_question_bank?: boolean;
    can_view_ai_interviews?: boolean;
    can_create_ai_interviews?: boolean;
    can_update_ai_interviews?: boolean;
    can_share_ai_interviews?: boolean;
    can_invite_ai_interviews?: boolean;
    can_publish_ai_interviews?: boolean;
    can_archive_ai_interviews?: boolean;
    can_delete_ai_interviews?: boolean;
    can_view_current_plan?: boolean;
    can_view_payment_methods?: boolean;
    can_view_billing_history?: boolean;
    can_view_refund_history?: boolean;
    can_view_dispute_history?: boolean;
    can_view_general_settings?: boolean;
    can_view_permissions_roles?: boolean;
    can_view_roles?: boolean;
    can_view_api_management?: boolean;
    can_view_branding?: boolean;
    can_view_security_settings?: boolean;
    can_view_support?: boolean;
    can_upgrade_plan?: boolean;
    can_export_usage?: boolean;
    can_add_payment_method?: boolean;
    can_edit_payment_method?: boolean;
    can_delete_payment_method?: boolean;
    can_manage_permissions_roles?: boolean;
    can_manage_api_management?: boolean;
    can_manage_branding?: boolean;
    can_manage_security_settings?: boolean;
  };
  // RBAC06: Feature flags
  feature_flags?: FeatureFlags;
  enabled_features?: string[];
  last_login?: string;
  created_at: string;
  tenant_name?: string;
  tenant_status?: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'PENDING_ACTIVATION' | 'PROVISIONING' | 'DELETED';
  suspension_reason?: string;
  suspension_notes?: string;
  suspended_at?: string;
  // Tenant subdomain - used to build org-aware login URL on logout
  tenant_subdomain?: string;
  tenant_admin_email?: string;
  // Invite flow: if true, user must set a permanent password before accessing the dashboard
  must_reset_password?: boolean;
  // RBAC: flat permission codes the API returns alongside the `permissions` object.
  // Read by mapApiUserToUser in AuthProvider.
  permission_codes?: string[];
  // Pending-payment redirect fields the API returns; AuthProvider and Login both branch
  // on these to send the user to /complete-payment. Declared here because they were
  // already being read off this object at runtime.
  pending_payment?: boolean;
  pending_payment_redirect?: string;
}

export interface LoginResponse {
  user: User;
  tenant_name: string;
  tokens: {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
  };
  // Pending payment info - if set, frontend should redirect to payment page
  pending_payment?: boolean;
  pending_payment_redirect?: string;
  // Invite flow: if true, user must set a new password before accessing the dashboard
  must_reset_password?: boolean;
}

// 2FA Required Response - returned when user has 2FA enabled
export interface TwoFactorRequiredResponse {
  requires_2fa: true;
  temp_token: string;
  message: string;
  user_email: string;
}

export type LoginResult = LoginResponse | TwoFactorRequiredResponse;

// Type guard to check if response requires 2FA
export function isTwoFactorRequired(response: LoginResult): response is TwoFactorRequiredResponse {
  return 'requires_2fa' in response && response.requires_2fa === true;
}

/** The one message for a wrong email or a wrong password (login form and API alike). */
export const INVALID_CREDENTIALS_MESSAGE = 'Please enter a valid email or password.';

// Every way the API says "wrong email" or "wrong password".
const WRONG_CREDENTIALS_RE =
  /\b(invalid|incorrect|wrong)\b.*\b(user ?name|email|password|credentials?)\b|\b(user|account|email)\b.*\b(not found|not registered|does(n't| not) exist)\b|\bno (user|account)\b/i;
// These say something the user must know (locked out, account disabled), so they show as sent.
const KEEP_LOGIN_MESSAGE_RE = /lock|attempt|too many|restrict|inactive|deactivat|disabled|not active/i;

export const authService = {
  /**
   * Login with email and password
   * Returns LoginResponse on success, or TwoFactorRequiredResponse if 2FA is required
   */
  async login(data: LoginRequest): Promise<LoginResult> {
    try {
      // No console output here: the response carries the session tokens.
      const response = await api.post<LoginResult>('/auth/login', data);

      // Check if 2FA is required
      if (isTwoFactorRequired(response.data)) {
        return response.data;
      }

      const loginResponse = response.data as LoginResponse;
      const { tokens } = loginResponse;
      await setTokens(tokens.access_token, tokens.refresh_token);
      return loginResponse;
    } catch (error: any) {
      // One wording for every credentials failure, so it never says which of
      // the two was wrong: the backend words them differently, and a 422 (e.g.
      // a password under 6 characters) would show its raw validation text.
      const status = error.response?.status;
      const detail = error.response?.data?.detail;
      const text = typeof detail === 'string' ? detail : String(detail?.message ?? '');
      if (status === 422 || ([400, 401, 404].includes(status) && WRONG_CREDENTIALS_RE.test(text) && !KEEP_LOGIN_MESSAGE_RE.test(text))) {
        throw new Error(INVALID_CREDENTIALS_MESSAGE);
      }
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Verify 2FA code during login
   */
  async verify2FALogin(tempToken: string, otpCode: string): Promise<LoginResponse> {
    try {
      const response = await api.post<LoginResponse>('/auth/verify-2fa-login', {
        temp_token: tempToken,
        otp_code: otpCode,
      });
      const { tokens } = response.data;
      await setTokens(tokens.access_token, tokens.refresh_token);
      return response.data;
    } catch (error: any) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Logout current user
   */
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } finally {
      clearTokens();
      // Clear the per-user upload history cache (holds candidate names) so it
      // doesn't linger in localStorage on a shared machine after logout.
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith('tf:upload-local:'))
          .forEach((k) => localStorage.removeItem(k));
      } catch {
        /* private mode / storage disabled — nothing to clear */
      }
    }
  },

  /**
   * Get current user info
   */
  async getCurrentUser(): Promise<User> {
    try {
      const response = await api.get<User>('/auth/me');
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },


  /**
   * Set first password for invited users (must_reset_password flow).
   * Requires a valid Bearer token (user is already authenticated with temp password).
   */
  async setPassword(newPassword: string, confirmPassword: string): Promise<{ message: string }> {
    try {
      const response = await api.post('/auth/set-password', {
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Change password
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    // The access token is in memory and the refresh token in an httpOnly
    // cookie; this is the non-secret "signed in on this browser" flag.
    return hasStoredSession();
  },

  /**
   * Request password reset OTP.
   * `subdomain` scopes the reset to one tenant (the org whose login page the user is on).
   * If the email belongs to an invited user who hasn't set their own password yet, the
   * backend returns requires_temp_password_login=true and does NOT send an OTP.
   */
  async forgotPassword(
    email: string,
    subdomain?: string | null,
  ): Promise<{ message: string; email: string; expires_in_minutes?: number; requires_temp_password_login?: boolean; account_suspended?: boolean; user_deactivated?: boolean }> {
    try {
      const response = await api.post('/auth/forgot-password', { email, subdomain: subdomain || undefined });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Verify password reset OTP (scoped to the same tenant the OTP was issued for).
   */
  async verifyResetOTP(
    email: string,
    otpCode: string,
    subdomain?: string | null,
  ): Promise<{ success: boolean; message: string; reset_token: string }> {
    try {
      const response = await api.post('/auth/verify-reset-otp', {
        email,
        otp_code: otpCode,
        subdomain: subdomain || undefined,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Resend a fresh temporary password to a first-time-login user (tenant-scoped).
   * Invalidates the previous temp password and re-sends the branded invite email.
   */
  async resendTempPassword(
    email: string,
    subdomain?: string | null,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post('/auth/resend-temp-password', {
        email,
        subdomain: subdomain || undefined,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  /**
   * Reset password with token
   */
  async resetPassword(resetToken: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post('/auth/reset-password', {
        reset_token: resetToken,
        new_password: newPassword,
      });
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },

  // ❌ REMOVED: checkPermissionVersion() - endpoint was removed from backend
  // Permission updates now use event-driven approach via window.dispatchEvent('permissions-updated')

  /**
   * ✅ NEW: Refresh access token using refresh token
   * Returns new access and refresh tokens
   */
  async refreshToken(refreshTokenValue: string): Promise<{ access_token: string; refresh_token: string }> {
    try {
      const response = await api.post<{ access_token: string; refresh_token: string }>('/auth/refresh', {
        refresh_token: refreshTokenValue,
      });
      await setTokens(response.data.access_token, response.data.refresh_token);
      return response.data;
    } catch (error) {
      throw new Error(handleApiError(error));
    }
  },
};

export default authService;
