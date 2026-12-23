import { ReactNode } from 'react';
import OfflineBanner from '@/components/OfflineBanner';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-[var(--background)]">
      <OfflineBanner />
      {children}
    </div>
  );
}
