'use client';

import { createContext, useContext } from 'react';
import type { IconComponent } from '@/lib/types/icon';

/** True inside the Profile Settings shell: the shell owns the page's <h1>, so tab titles become <h2>. */
export const SettingsEmbedContext = createContext(false);

/** The one icon tile used by every settings page header and card heading. */
export function SettingsIconTile({ icon: Icon }: { icon: IconComponent }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
      <Icon aria-hidden="true" className="h-5 w-5 text-brand-blue" />
    </span>
  );
}

/** Title card at the top of My Profile, Security Settings and Legal & Compliance. */
export default function SettingsPageHeader({ icon, title, description, className = '' }: {
  icon: IconComponent;
  title: string;
  description: string;
  className?: string;
}) {
  const Heading = useContext(SettingsEmbedContext) ? 'h2' : 'h1';
  return (
    <section className={`tf-card-soft p-4 sm:p-6 ${className}`}>
      <div className="flex items-start gap-3">
        <SettingsIconTile icon={icon} />
        <div className="min-w-0">
          <Heading className="tf-page-title">{title}</Heading>
          <p className="mt-1 max-w-2xl tf-body-secondary">{description}</p>
        </div>
      </div>
    </section>
  );
}
