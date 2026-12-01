'use client';

import { Suspense } from 'react';
import SignUp from '@/components/auth/SignUp';
import { useRouter } from 'next/navigation';
import AuthCardSkeleton from '@/components/auth/AuthCardSkeleton';
import { AUTH_PAGE_PADDING_RESPONSIVE, AUTH_ROOT_RESPONSIVE, AUTH_THEME_CSS } from '@/components/auth/authTheme';

function SignUpContent() {
  const router = useRouter();

  return (
    <SignUp
      onSwitchToLogin={() => router.push('/login')}
      onBackToPublic={() => router.push('/')}
    />
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={
      // Same flat token-driven surface as Login's fallback — see that file.
      <div className={`tf-auth ${AUTH_ROOT_RESPONSIVE} ${AUTH_PAGE_PADDING_RESPONSIVE}`}>
        <style>{AUTH_THEME_CSS}</style>
        <AuthCardSkeleton label="Loading sign up" fields={3} />
      </div>
    }>
      <SignUpContent />
    </Suspense>
  );
}
