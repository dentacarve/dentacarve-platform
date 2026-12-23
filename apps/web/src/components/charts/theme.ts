import { createElement } from 'react';
import { palette } from '@dd/design-tokens';

/** Chart colours, all from @dd/design-tokens (teal, mustard, aqua). */
export const SERIES = [
  palette.teal600,
  palette.mustard500,
  palette.teal800,
  palette.aqua400,
  palette.mutedOnLight,
  palette.warningIcon,
];
export const AXIS = { stroke: palette.border, tick: { fill: palette.mutedOnLight, fontSize: 12 } };
export const GRID = palette.border;
export const TOOLTIP = {
  contentStyle: {
    background: palette.raisedCard,
    border: `1px solid ${palette.border}`,
    borderRadius: 14,
    color: palette.ink,
    fontSize: 13,
  },
  labelStyle: { color: palette.ink, fontWeight: 600 },
  cursor: { fill: palette.mint200 },
};

/** Legend: coloured marker, readable ink label. */
export const LEGEND = {
  wrapperStyle: { fontSize: 12 },
  formatter: (value: string) => createElement('span', { style: { color: palette.ink } }, value),
};
