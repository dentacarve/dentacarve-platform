import { palette } from '@dd/design-tokens';

/** Chart colours, all from @dd/design-tokens (forest → emerald → lime ramp). */
export const SERIES = [
  palette.forest700,
  palette.lime500,
  palette.emerald500,
  palette.forest950,
  palette.mutedOnLight,
  palette.lime300,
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
  cursor: { fill: palette.ground },
};
