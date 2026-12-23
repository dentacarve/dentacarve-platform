'use client';
import { useState } from 'react';
import { Input, Textarea } from './field';

/**
 * A text box for a list of values (comma separated, or one per line). It keeps
 * the raw text while you type, so a trailing comma or a new line isn't eaten by
 * the round trip through the parsed list.
 */
export function ListInput({
  id,
  value,
  onChange,
  lines,
  transform = (x) => x,
  ...rest
}: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  /** One item per line (textarea) instead of comma separated. */
  lines?: boolean;
  /** Tidies one item. Must return '' for '' and give the same result when applied twice. */
  transform?: (item: string) => string;
  className?: string;
  placeholder?: string;
  'aria-label'?: string;
}) {
  const sep = lines ? '\n' : ',';
  const parse = (text: string) =>
    text
      .split(sep)
      .map((x) => transform(x.trim()))
      .filter(Boolean);
  const join = (v: string[]) => v.join(lines ? '\n' : ', ');
  const key = value.join('\u0000');
  const [text, setText] = useState(() => join(value));
  const [seen, setSeen] = useState(key);
  // Follow outside changes (another record opened, a reset) but not our own edits.
  if (key !== seen) {
    setSeen(key);
    if (parse(text).join('\u0000') !== key) setText(join(value));
  }
  const change = (t: string) => {
    setText(t);
    onChange(parse(t));
  };
  return lines ? (
    <Textarea {...rest} id={id} value={text} onChange={(e) => change(e.target.value)} />
  ) : (
    <Input {...rest} id={id} value={text} onChange={(e) => change(e.target.value)} />
  );
}
