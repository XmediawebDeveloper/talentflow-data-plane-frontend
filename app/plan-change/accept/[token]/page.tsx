'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle, XCircle, LogIn } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

export default function PlanChangeAcceptPage() {
  const params = useParams();
  const token = params.token as string;

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invalid acceptance link.');
      return;
    }

    const acceptViaToken = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/plan-changes/accept/${token}`, { method: 'POST' });
        const data = await response.json();

        if (response.ok) {
          setStatus('success');
          setMessage('Plan changes have been accepted successfully. Your subscription will continue with the updated terms.');
        } else {
          setStatus('error');
          setMessage(data.detail || 'Failed to accept plan changes. The link may have expired.');
        }
      } catch {
        setStatus('error');
        setMessage('Unable to process your request. Please try again later.');
      }
    };

    acceptViaToken();
  }, [token]);

  if (status === 'loading') {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full">
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden" aria-busy="true" aria-label="Processing plan change acceptance">
            <div className="px-5 sm:px-7 py-5 sm:py-6 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <Skeleton className="w-11 h-11 sm:w-12 sm:h-12 rounded-full shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-6 w-44 max-w-full" />
                  <Skeleton className="h-3.5 w-36 max-w-full" />
                </div>
              </div>
            </div>
            <div className="px-5 sm:px-7 py-6 sm:py-8">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4 mt-2.5" />
              <Skeleton className="h-10 w-full sm:w-36 rounded-lg mt-5 sm:mt-6" />
            </div>
          </div>

          <div className="mt-4 text-center">
            <p className="tf-meta">TalentFlow &mdash; Plan Change Acceptance</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden">
          <div className={`px-5 sm:px-7 py-5 sm:py-6 ${
            status === 'success' ? 'bg-gradient-to-r from-green-600 to-emerald-600'
            : 'bg-gradient-to-r from-red-600 to-orange-600'
          }`}>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                {status === 'success' && <CheckCircle className="w-5 h-5 sm:w-6 sm:h-6 text-white" />}
                {status === 'error' && <XCircle className="w-5 h-5 sm:w-6 sm:h-6 text-white" />}
              </div>
              <div className="min-w-0">
                <h1 className="tf-page-title text-white truncate">
                  {status === 'success' && 'Changes Accepted'}
                  {status === 'error' && 'Acceptance Failed'}
                </h1>
                <p className="text-white/80 text-sm mt-0.5">Plan Change Acceptance</p>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-7 py-6 sm:py-8">
            <p className="tf-body leading-relaxed">{message}</p>

            <div className="mt-5 sm:mt-6">
              <a
                href="/login"
                className="inline-flex items-center justify-center gap-2 h-10 px-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg font-medium text-sm hover:from-blue-700 hover:to-indigo-700 shadow-sm hover:shadow-md transition-all w-full sm:w-auto"
              >
                <LogIn className="w-4 h-4" />
                Go to Login
              </a>
            </div>
          </div>
        </div>

        <div className="mt-4 text-center">
          <p className="tf-meta">TalentFlow &mdash; Plan Change Acceptance</p>
        </div>
      </div>
    </div>
  );
}
