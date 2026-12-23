import Link from 'next/link';
import type { ReactNode } from 'react';
import { track } from './track';

/**
 * Tiny inline formatter for typed content: [label](href) and **bold** only.
 * Internal links use next/link; external ones open safely and carry the
 * outbound_click hook.
 */
export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] && m[2]) {
      const href = m[2];
      out.push(
        href.startsWith('/') ? (
          <Link key={k++} href={href}>
            {m[1]}
          </Link>
        ) : (
          <a
            key={k++}
            href={href}
            rel="noopener noreferrer"
            target="_blank"
            {...track('outbound_click', { host: safeHost(href) })}
          >
            {m[1]}
          </a>
        ),
      );
    } else if (m[3]) {
      out.push(<strong key={k++}>{m[3]}</strong>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

function safeHost(href: string): string {
  try {
    return new URL(href).host;
  } catch {
    return 'unknown';
  }
}
