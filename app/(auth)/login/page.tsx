'use client';

import { Suspense } from 'react';
import Login from '@/components/auth/Login';
import { useRouter } from 'next/navigation';
import { AUTH_PAGE_PADDING_RESPONSIVE, AUTH_ROOT_RESPONSIVE, AUTH_THEME_CSS } from '@/components/auth/authTheme';

function LoginContent() {
  const router = useRouter();

  return (
    <Login
      onBackToPublic={() => router.push('/')}
    />
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      // No skeleton on sign in: just the page's own flat surface (same tokens as
      // the form), so nothing flashes in the middle while it loads.
      <div className={`tf-auth tf-auth--login ${AUTH_ROOT_RESPONSIVE} ${AUTH_PAGE_PADDING_RESPONSIVE}`}>
        <style>{AUTH_THEME_CSS}</style>
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
