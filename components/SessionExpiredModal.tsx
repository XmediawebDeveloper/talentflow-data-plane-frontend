'use client';

import { useEffect } from 'react';
import { SESSION_EXPIRED_EVENT, ACCESS_RESTRICTED_EVENT, performSessionLogout } from '@/lib/services/api';

// How long a session-expired sign-out waits for an access-restricted signal
// raised by the same burst of failing requests.
const ACCESS_RESTRICTED_GRACE_MS = 300;

/**
 * Handles an ended session (idle timeout, revoked device, logout elsewhere):
 * signs this tab out and goes straight to the login page, which shows the
 * "session expired" message. There is no confirmation popup.
 *
 * An account restriction is the more specific reason for the same 401 — then
 * AccessRestrictedModal takes over and this does nothing.
 */
export default function SessionExpiredModal() {
  useEffect(() => {
    let restricted = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleSessionExpired = () => {
      if (timer || restricted) return;
      timer = setTimeout(() => {
        if (!restricted) performSessionLogout();
      }, ACCESS_RESTRICTED_GRACE_MS);
    };

    const handleAccessRestricted = () => {
      restricted = true;
      if (timer) clearTimeout(timer);
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    window.addEventListener(ACCESS_RESTRICTED_EVENT, handleAccessRestricted);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
      window.removeEventListener(ACCESS_RESTRICTED_EVENT, handleAccessRestricted);
    };
  }, []);

  return null;
}
