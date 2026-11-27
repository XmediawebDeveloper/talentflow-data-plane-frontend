/**
 * Speech-to-Text (STT) model options for the AI interview.
 *
 * The recruiter picks one per interview on the Configure page; the chosen
 * `value` is persisted into special_instructions.stt_model and the backend
 * (asr_factory.py) resolves it to a concrete ASR provider for the live
 * interview. Keep the `value` tokens in sync with the backend factory.
 */
export interface SttModelOption {
  value: string;
  label: string;
  /** Short hint shown beneath the label in the dropdown. */
  note?: string;
  /** Renders a "Recommended" badge. */
  recommended?: boolean;
  /** True when the model can stream interim transcript text during the answer. */
  liveTranscript?: boolean;
}

export const STT_MODELS: SttModelOption[] = [
  { value: 'gpt-4o-transcribe', label: 'GPT-4o Transcribe', note: 'OpenAI · final transcript after answer', recommended: true },
  { value: 'gemini-3.5-transcribe', label: 'Gemini 3.5 Transcribe', note: 'Google · final transcript after answer' },
  { value: 'grok-voice-transcribe-2.0', label: 'Grok Voice Transcribe 2.0', note: 'xAI · final transcript after answer' },
  { value: 'elevenlabs-scribe-v2', label: 'ElevenLabs Scribe v2', note: 'ElevenLabs · final transcript after answer' },
  { value: 'elevenlabs-scribe-v3', label: 'ElevenLabs Scribe v3', note: 'ElevenLabs · final transcript after answer' },
  { value: 'gemini-3.5-transcribe-live', label: 'Gemini 3.5 Transcribe Live', note: 'Google · live transcript', liveTranscript: true },
  { value: 'grok-voice-transcribe-2.0-live', label: 'Grok Voice Transcribe 2.0 Live', note: 'xAI · live transcript', liveTranscript: true },
  { value: 'elevenlabs-scribe-v2-realtime', label: 'ElevenLabs Scribe v2 Realtime', note: 'ElevenLabs · live transcript', liveTranscript: true },
  { value: 'elevenlabs-scribe-v3-live', label: 'ElevenLabs Scribe v3 Live', note: 'ElevenLabs · live transcript', liveTranscript: true },
];

export const DEFAULT_STT_MODEL = 'gpt-4o-transcribe';

/** Resolve a stored token to its option (falls back to the default). */
export function getSttModelOption(value: string | undefined | null): SttModelOption {
  return (
    STT_MODELS.find(m => m.value === value) ??
    STT_MODELS.find(m => m.value === DEFAULT_STT_MODEL)!
  );
}
