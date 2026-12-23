import { Fragment, type ReactNode } from 'react';

/**
 * Renders a dictionary string whose `{name}` slots are React nodes (links,
 * bold text): `<Rich text={t.intro} slots={{ link: <Link …>…</Link> }} />`.
 * Unknown slots are left as text. No hooks, so it works on server and client.
 */
export function Rich({ text, slots }: { text: string; slots: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((part, i) => {
        const m = /^\{(\w+)\}$/.exec(part);
        return m && m[1]! in slots ? <Fragment key={i}>{slots[m[1]!]}</Fragment> : part;
      })}
    </>
  );
}
