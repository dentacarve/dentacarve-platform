import { palette as p } from '@dd/design-tokens';
import { ImageResponse } from 'next/og';
import { SITE } from '../site';

/** Shared Open Graph image (1200×630) in the brand theme: forest band, lime accent, never pure white/black. */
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
        backgroundImage: `linear-gradient(120deg, ${p.forest950} 0%, ${p.forest800} 60%, ${p.forest700} 100%)`,
        color: p.ground,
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
          background: p.forest600,
          opacity: 0.55,
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 60,
            background: `linear-gradient(135deg, ${p.lime400}, ${p.lime500})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: p.ink,
            fontSize: 30,
            fontWeight: 700,
          }}
        >
          {SITE.name.slice(0, 1)}
        </div>
        <div style={{ fontSize: 36, fontWeight: 700 }}>{SITE.name}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1000 }}>
        <div
          style={{
            display: 'flex',
            fontSize: 26,
            fontWeight: 600,
            color: p.lime300,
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
        <div style={{ display: 'flex', fontSize: 26, color: p.lime200 }}>{SITE.tagline}</div>
        <div
          style={{
            display: 'flex',
            fontSize: 24,
            fontWeight: 700,
            color: p.ink,
            background: p.lime400,
            borderRadius: 999,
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
