import { palette as p } from '@dd/design-tokens';
import { ImageResponse } from 'next/og';

/**
 * Square raster logo (512×512) for Organization JSON-LD and the web manifest.
 * Search engines want a raster logo; the favicon stays app/icon.svg.
 */
export function GET() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: p.teal800,
      }}
    >
      <svg width="340" height="340" viewBox="0 0 24 24" fill="none">
        <path d="M9.2 10H14.8L12 15Z" fill={p.aqua400} />
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6"
            stroke={p.aqua400}
            strokeWidth={1.3}
          />
          <path
            d="M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z"
            stroke={p.textOnDark}
            strokeWidth={1.8}
          />
        </g>
      </svg>
    </div>,
    { width: 512, height: 512 },
  );
}
