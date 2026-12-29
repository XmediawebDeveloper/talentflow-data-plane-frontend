'use client';

import { useState } from 'react';
import { Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import AppModal from '@/components/ui/app-modal';
import scoringService from '@/lib/services/scoringService';
import { showErrorToast } from '@/lib/utils/errorToast';

export interface MessageCandidateTarget {
  /** The score row's id — the message is sent for this scored candidate. */
  scoreId: string;
  candidateName: string;
  email: string;
  jobTitle?: string;
}

const SUBJECT_MAX = 200;
const MESSAGE_MAX = 5000;

/** Why Message is greyed for a row (null = allowed). Never hidden. */
export function messageCandidateBlockedReason(canMessage: boolean, email?: string | null): string | null {
  if (!canMessage) return 'You do not have permission to message candidates';
  if (!email || !email.includes('@')) return 'This candidate has no email address';
  return null;
}

/** Email a scored candidate: recipient shown read-only, Subject + Message, Send. */
export default function MessageCandidateModal({ target, onClose }: { target: MessageCandidateTarget | null; onClose: () => void }) {
  if (!target) return null;
  // Keyed per candidate so the form starts fresh each time it opens.
  return <MessageCandidateBody key={target.scoreId} target={target} onClose={onClose} />;
}

function MessageCandidateBody({ target, onClose }: { target: MessageCandidateTarget; onClose: () => void }) {
  const [subject, setSubject] = useState(target.jobTitle ? `Regarding ${target.jobTitle}` : 'Regarding your application');
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!message.trim()) {
      setMessageError('Please enter a message');
      return;
    }
    setSending(true);
    try {
      await scoringService.messageCandidate(target.scoreId, subject.trim(), message.trim());
      toast.success(`Message sent to ${target.candidateName || target.email}`);
      onClose();
    } catch (error) {
      showErrorToast(error, "Couldn't send the message");
    } finally {
      setSending(false);
    }
  };

  return (
    <AppModal
      open
      size="md"
      mobileSheet
      icon={<Mail className="h-5 w-5" />}
      title="Message candidate"
      subtitle={target.jobTitle || undefined}
      onCancel={() => { if (!sending) onClose(); }}
      cancelDisabled={sending}
      actions={[{
        label: 'Send',
        icon: <Send className="h-4 w-4" />,
        onClick: () => { void send(); },
        loading: sending,
        disabled: sending,
      }]}
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 block text-sm font-medium text-gray-900">To</p>
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
            <span className="block truncate font-medium text-gray-900" title={target.candidateName}>{target.candidateName}</span>
            <span className="block truncate text-gray-500" title={target.email}>{target.email}</span>
          </div>
        </div>
        <div>
          <label htmlFor="message-candidate-subject" className="mb-1.5 block text-sm font-medium text-gray-900">Subject</label>
          <input
            id="message-candidate-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={SUBJECT_MAX}
            className="tf-input"
          />
        </div>
        <div>
          <label htmlFor="message-candidate-body" className="mb-1.5 block text-sm font-medium text-gray-900">
            Message <span className="text-destructive" aria-hidden>*</span>
          </label>
          <textarea
            id="message-candidate-body"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (messageError && e.target.value.trim()) setMessageError(null);
            }}
            maxLength={MESSAGE_MAX}
            rows={8}
            required
            aria-invalid={!!messageError}
            aria-describedby={messageError ? 'message-candidate-body-error' : undefined}
            placeholder="Write your message to the candidate"
            className={`tf-textarea resize-y ${messageError ? '!border-destructive' : ''}`}
          />
          {messageError && (
            <p id="message-candidate-body-error" role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {messageError}
            </p>
          )}
        </div>
      </div>
    </AppModal>
  );
}
