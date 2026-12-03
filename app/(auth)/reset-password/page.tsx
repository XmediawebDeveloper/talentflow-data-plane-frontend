import { Suspense } from 'react';
import ResetPassword from '@/components/auth/ResetPassword';
import AuthCardSkeleton from '@/components/auth/AuthCardSkeleton';

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-gray-50 to-indigo-50 p-4">
          <AuthCardSkeleton label="Loading reset password" />
        </div>
      }
    >
      <ResetPassword />
    </Suspense>
  );
}
