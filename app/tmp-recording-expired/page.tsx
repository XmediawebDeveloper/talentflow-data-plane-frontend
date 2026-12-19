'use client';
import { RecordingExpiredEmptyState } from '@/components/ai-interview/IllustratedEmptyState';
export default function Page() {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <RecordingExpiredEmptyState message="Recording expired on 02 Dec 2026, 10:30 AM IST" requestKey="tmp-preview" />
    </div>
  );
}
