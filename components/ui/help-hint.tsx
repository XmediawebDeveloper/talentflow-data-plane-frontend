'use client';

import Link from 'next/link';
import { CircleHelp } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';

/**
 * Small "?" next to a page title or description: hover / keyboard focus shows
 * a one-line explanation, click opens the matching Help article
 * (`/help?article=<id>`). On touch screens the tap goes straight to the article.
 */
export function HelpHint({ text, article, topic }: { text: string; article: string; topic: string }) {
  return (
    <Tooltip
      position="bottom"
      content={
        <span className="block max-w-64">
          {text} <span className="font-medium">Click for the full guide.</span>
        </span>
      }
    >
      <Link
        href={`/help?article=${article}`}
        aria-label={`Help: ${topic}`}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full align-middle text-gray-500 transition-colors motion-reduce:transition-none hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-400"
      >
        <CircleHelp className="h-4 w-4" aria-hidden />
      </Link>
    </Tooltip>
  );
}
