'use client';

import { AlertCircle, RefreshCw, CheckCircle, Clock, Ban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CandidateHeader from './CandidateHeader';

interface ErrorScreenProps {
  message: string;
  onRetry?: () => void;
  variant?: 'error' | 'expired' | 'completed' | 'revoked' | 'cancelled';
}

export function ErrorScreen({ message, onRetry, variant = 'error' }: ErrorScreenProps) {
  const config = {
    error: {
      iconBg: 'bg-destructive-subtle',
      icon: <AlertCircle className="w-8 h-8 text-destructive" />,
      title: "We couldn't open this page",
    },
    expired: {
      iconBg: 'bg-warning-subtle',
      icon: <Clock className="w-8 h-8 text-warning" />,
      title: 'Link Expired',
    },
    completed: {
      iconBg: 'bg-success-subtle',
      icon: <CheckCircle className="w-8 h-8 text-success" />,
      title: 'Already Completed',
    },
    revoked: {
      iconBg: 'bg-destructive-subtle',
      icon: <Ban className="w-8 h-8 text-destructive" />,
      title: 'Invitation Revoked',
    },
    cancelled: {
      iconBg: 'bg-warning-subtle',
      icon: <Ban className="w-8 h-8 text-warning" />,
      title: 'Link Cancelled',
    },
  }[variant];

  return (
    // The candidate header ("Need help?" included) as on every other step.
    <div className="min-h-[100dvh] flex flex-col bg-gray-50">
      <CandidateHeader />
      <main className="flex-1 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 sm:p-8 text-center">
        <div className={`w-16 h-16 ${config.iconBg} rounded-full flex items-center justify-center mx-auto mb-6`}>
          {config.icon}
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">
          {config.title}
        </h1>
        <p className="text-gray-600 mb-6">
          {message}
        </p>
        {onRetry && (
          <Button onClick={onRetry} variant="primary">
            <RefreshCw className="w-4 h-4 mr-2" />
            Try Again
          </Button>
        )}
        {variant === 'error' && (
          <p className="tf-body-muted mt-6">
            If the problem persists, please contact support.
          </p>
        )}
      </div>
      </main>
    </div>
  );
}
