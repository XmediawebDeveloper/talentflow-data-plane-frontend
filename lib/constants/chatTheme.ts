import type { CSSProperties } from 'react';

/** Chat theme: the global Info blue (globals.css --info). Every brand-blue
 *  utility inside the element that carries this style reads var(--brand-blue),
 *  so re-pointing it here colours buttons, own messages, badges and active
 *  rows — only inside that element. Used by Chat and Support Tickets. */
export const CHAT_THEME = { '--brand-blue': 'var(--info)', '--brand-blue-2': 'var(--info)' } as CSSProperties;
