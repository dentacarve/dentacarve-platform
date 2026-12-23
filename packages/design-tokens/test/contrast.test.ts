import { describe, expect, it } from 'vitest';
import { contrastRatio, textPairs, tokensCss, nativeTheme, palette } from '../src';

describe('contrast', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it.each(textPairs.map((p) => [p.name, p.fg, p.bg] as const))(
    '%s meets WCAG AA 4.5:1',
    (_name, fg, bg) => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('brand rules', () => {
  it('uses dark text, never white, on mustard', () => {
    expect(contrastRatio('#FFFFFF', palette.mustard500)).toBeLessThan(4.5);
    expect(contrastRatio(palette.creamInk, palette.mustard500)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('generated outputs', () => {
  it('emits CSS variables', () => {
    const css = tokensCss();
    expect(css).toContain('--df-color-primary: #134744;');
    expect(css).toContain('--df-gradient-hero: linear-gradient(135deg');
  });
  it('emits a native theme with unitless numbers', () => {
    expect(nativeTheme.radius.pill).toBe(999);
    expect(nativeTheme.text.label.textTransform).toBe('uppercase');
    expect(nativeTheme.gradient.button.colors).toEqual(['#157F7B', '#157F7B']);
    expect(nativeTheme.shadow.card.shadowColor).toBe('#134744');
  });
});
