import { Suspense } from 'react';
import SetPassword from '@/components/auth/SetPassword';
import AuthCardSkeleton from '@/components/auth/AuthCardSkeleton';

export default function SetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-gray-50 to-indigo-50 p-4">
          <AuthCardSkeleton label="Loading set password" />
        </div>
      }
    >
      <SetPassword />
    </Suspense>
  );
}
