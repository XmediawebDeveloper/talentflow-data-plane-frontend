import { Fragment } from 'react';

/* http(s)://… or www.… up to the next space; trailing punctuation that ends a
   sentence (".", ",", ")" …) is left out of the link. */
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<]+/gi;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}'"]+$/;

export const LINK_CLASS =
  'text-brand-blue underline underline-offset-2 hover:text-brand-blue-2 [overflow-wrap:anywhere]';

/** The URLs in `text`, each with the href it opens (www. gets https://). */
export function findLinks(text: string): { start: number; url: string; href: string }[] {
  const links: { start: number; url: string; href: string }[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(TRAILING_PUNCT_RE, '');
    if (!url) continue;
    links.push({ start: m.index ?? 0, url, href: /^www\./i.test(url) ? `https://${url}` : url });
  }
  return links;
}

/** `a` renderer for ReactMarkdown: links in a JD always open in a new tab. */
export function NewTabLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {children}
    </a>
  );
}

/** Pass as ReactMarkdown's `components` so the links in a rendered JD open in a new tab. */
export const NEW_TAB_LINK_COMPONENTS = { a: NewTabLink };

/** Plain text with every URL in it rendered as a link that opens in a new tab. */
export function LinkifiedText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const { start, url, href } of findLinks(text)) {
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <a key={start} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {url}
      </a>
    );
    last = start + url.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <Fragment>{parts}</Fragment>;
}
