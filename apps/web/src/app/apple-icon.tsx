import { palette as p } from '@dd/design-tokens';
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** iOS home-screen icon in the brand theme. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: `linear-gradient(135deg, ${p.forest950}, ${p.forest800} 60%, ${p.forest600})`,
      }}
    >
      <svg width="128" height="128" viewBox="0 0 24 24" fill="none">
        <g stroke={p.lime400} strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z"
            strokeWidth={1.8}
          />
          <path
            d="M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6"
            strokeWidth={1.3}
            opacity={0.75}
          />
        </g>
        <path d="M9.2 10H14.8L12 15Z" fill={p.lime400} opacity={0.9} />
      </svg>
    </div>,
    size,
  );
}
