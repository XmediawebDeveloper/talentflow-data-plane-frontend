'use client';

import { useEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { LinkifiedText, findLinks } from '@/components/ui/linkified-text';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string };

/**
 * A textarea can only hold plain text, so while nobody is typing in this one its
 * URLs are shown as links that open in a new tab. A click on the box (not on a
 * link) swaps the textarea back in with the caret at the end. Without URLs it is
 * a plain textarea.
 */
export function LinkifiedTextarea({ value, className = '', rows = 4, disabled, readOnly, onFocus, onBlur, ...rest }: Props) {
  const [editing, setEditing] = useState(false);
  // The textarea's last height (it may have been resized), so the swap does not jump.
  const [height, setHeight] = useState<number | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    // Already focused = the user clicked straight into the textarea; keep their caret.
    if (!editing || !el || document.activeElement === el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  if (!editing && findLinks(value).length > 0) {
    const editable = !disabled && !readOnly;
    return (
      <div
        {...(editable && {
          ...clickableRowProps,
          title: 'Click to edit',
          onClick: (e: React.MouseEvent<HTMLDivElement>) => {
            if (!(e.target as HTMLElement).closest('a')) setEditing(true);
          },
        })}
        style={{ height: height ?? `calc(${rows * 1.25}rem + 1.5rem + 2px)` }}
        className={`${className} overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] ${editable ? 'cursor-text' : ''}`}
      >
        <LinkifiedText text={value} />
      </div>
    );
  }

  return (
    <textarea
      {...rest}
      ref={ref}
      value={value}
      rows={rows}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      onFocus={(e) => {
        setEditing(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setHeight(e.currentTarget.offsetHeight);
        setEditing(false);
        onBlur?.(e);
      }}
    />
  );
}
