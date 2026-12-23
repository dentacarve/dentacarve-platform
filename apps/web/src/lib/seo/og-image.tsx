import { palette as p } from '@dd/design-tokens';
import { ImageResponse } from 'next/og';
import { SITE } from '../site';

/** Shared Open Graph image (1200×630) in the brand theme: mint band, deep teal text. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = 'image/png';

export function renderOgImage({ eyebrow, title }: { eyebrow: string; title: string }) {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: p.mint200,
        color: p.teal800,
        fontFamily: 'sans-serif',
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'absolute',
          right: -120,
          top: -140,
          width: 460,
          height: 460,
          borderRadius: 460,
          background: p.aqua300,
          opacity: 0.6,
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none">
          <path d="M9.2 10H14.8L12 15Z" fill={p.aqua400} />
          <g strokeLinejoin="round" strokeLinecap="round">
            <path
              d="M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6"
              stroke={p.aqua400}
              strokeWidth={1.3}
            />
            <path
              d="M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z"
              stroke={p.teal600}
              strokeWidth={1.8}
            />
          </g>
        </svg>
        <div style={{ fontSize: 36, fontWeight: 700 }}>{SITE.name}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1000 }}>
        <div
          style={{
            display: 'flex',
            fontSize: 26,
            fontWeight: 600,
            color: p.teal700,
            textTransform: 'uppercase',
            letterSpacing: 2,
          }}
        >
          {eyebrow}
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: title.length > 60 ? 56 : 66,
            fontWeight: 700,
            lineHeight: 1.08,
          }}
        >
          {title}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', fontSize: 26, color: p.mutedOnLight }}>{SITE.tagline}</div>
        <div
          style={{
            display: 'flex',
            fontSize: 24,
            fontWeight: 700,
            color: p.textOnDark,
            background: p.teal600,
            borderRadius: 16,
            padding: '10px 24px',
          }}
        >
          {SITE.host}
        </div>
      </div>
    </div>,
    OG_SIZE,
  );
}
