'use client';

import { Suspense } from 'react';
import Login from '@/components/auth/Login';
import { useRouter } from 'next/navigation';
import AuthCardSkeleton from '@/components/auth/AuthCardSkeleton';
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
      // Painted with the same tokens as the page it precedes, so the swap from
      // fallback to form is a single flat surface with no colour shift.
      <div className={`tf-auth tf-auth--login ${AUTH_ROOT_RESPONSIVE} ${AUTH_PAGE_PADDING_RESPONSIVE}`}>
        <style>{AUTH_THEME_CSS}</style>
        <AuthCardSkeleton label="Loading sign in" />
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
