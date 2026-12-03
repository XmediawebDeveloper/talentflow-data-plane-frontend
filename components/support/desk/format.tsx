/* Support desk — the light formatting the reply toolbar
   inserts (**bold**, _italic_, [text](https://…), "- " bullets, "1. "
   numbered lines), rendered as React nodes. Same rules as the old Support
   Center: no HTML is injected; only http(s) links
   become anchors. */

import type { ReactNode } from 'react';

/* Team Chat renders with this too: its plain text goes through `renderText`
   (@mentions, search highlights). */
type RenderText = (text: string, key: string) => ReactNode;
const asIs: RenderText = text => text;

/** The text without the formatting marks — for one-line previews. */
export function plainText(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(?<![A-Za-z0-9])_([^_\s][^_]*)_(?![A-Za-z0-9])/g, '$1')
    .replace(/^\s*(-|\d+\.)\s+/gm, '');
}

/* A link whose label is itself a web address must not hide where it really
   goes ("[paypal.com](https://evil.example)"): when the hosts differ, show the
   real host next to the label. */
const hostOf = (value: string): string => {
  try { return new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return ''; }
};
const looksLikeUrl = (label: string) => /^(https?:\/\/|www\.)\S+$|^[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(label.trim());

function renderInline(text: string, keyPrefix: string, plain: RenderText = asIs): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|(?<![A-Za-z0-9])_[^_\s][^_]*_(?![A-Za-z0-9])|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(plain(text.slice(last, match.index), `${keyPrefix}-t${i}`));
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith('**')) {
      nodes.push(<strong key={key} className="font-semibold">{plain(token.slice(2, -2), `${key}-s`)}</strong>);
    } else if (token.startsWith('_')) {
      nodes.push(<em key={key}>{plain(token.slice(1, -1), `${key}-e`)}</em>);
    } else {
      const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      const realHost = link ? hostOf(link[2]) : '';
      const spoofed = !!link && looksLikeUrl(link[1]) && hostOf(link[1]) !== realHost;
      nodes.push(link
        ? <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">{link[1]}{spoofed && <span className="ml-1 text-[0.85em] font-normal no-underline opacity-80"> → {realHost}</span>}</a>
        : token);
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(plain(text.slice(last), `${keyPrefix}-end`));
  return nodes;
}

export function FormattedMessage({ text, renderText }: { text: string; renderText?: RenderText }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*-\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*-\s+/, ''));
      blocks.push(<ul dir="auto" key={`b${i}`} className="ml-5 list-disc space-y-0.5">{items.map((it, j) => <li key={j}>{renderInline(it, `u${i}-${j}`, renderText)}</li>)}</ul>);
    } else if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      blocks.push(<ol dir="auto" key={`b${i}`} className="ml-5 list-decimal space-y-0.5">{items.map((it, j) => <li key={j}>{renderInline(it, `o${i}-${j}`, renderText)}</li>)}</ol>);
    } else {
      blocks.push(line.trim() === ''
        ? <div key={`b${i}`} className="h-2" />
        : <p dir="auto" key={`b${i}`} className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{renderInline(line, `p${i}`, renderText)}</p>);
      i++;
    }
  }
  return <div className="space-y-1">{blocks}</div>;
}
