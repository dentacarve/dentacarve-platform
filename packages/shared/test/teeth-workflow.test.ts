import { describe, expect, it } from 'vitest';
import {
  areConsecutive,
  availableTransitions,
  canTransition,
  DEFAULT_WORKFLOW,
  fdiToPalmer,
  fdiToUniversal,
  isValidFdi,
  universalToFdi,
  WorkflowDefinitionSchema,
  coverFromBalance,
  creditsRequiredCenti,
  resolveSetting,
  SETTING_SEEDS,
} from '../src';

describe('tooth numbering (FR-055)', () => {
  it('converts FDI <-> Universal', () => {
    expect(fdiToUniversal(36)).toBe('19');
    expect(fdiToUniversal(18)).toBe('1');
    expect(fdiToUniversal(48)).toBe('32');
    expect(fdiToUniversal(55)).toBe('A');
    expect(fdiToUniversal(85)).toBe('T');
    for (const q of [1, 2, 3, 4])
      for (let t = 1; t <= 8; t++)
        expect(universalToFdi(fdiToUniversal(q * 10 + t))).toBe(q * 10 + t);
    for (const q of [5, 6, 7, 8])
      for (let t = 1; t <= 5; t++)
        expect(universalToFdi(fdiToUniversal(q * 10 + t))).toBe(q * 10 + t);
  });
  it('validates and formats Palmer', () => {
    expect(isValidFdi(19)).toBe(false);
    expect(isValidFdi(56)).toBe(false);
    expect(fdiToPalmer(36)).toBe('LL6');
  });
  it('checks bridge continuity across the midline', () => {
    expect(areConsecutive([34, 35, 36])).toBe(true);
    expect(areConsecutive([12, 11, 21])).toBe(true);
    expect(areConsecutive([34, 36])).toBe(false);
    expect(areConsecutive([16, 46])).toBe(false);
  });
});

describe('default workflow', () => {
  it('is a valid definition', () => {
    expect(WorkflowDefinitionSchema.safeParse(DEFAULT_WORKFLOW).success).toBe(true);
  });
  it('skips intake review by default; admins can switch it on (FR-164)', () => {
    // Founder decision 22 Dec 2026: cases go straight to designers.
    const byDefault = availableTransitions(DEFAULT_WORKFLOW, 'VALIDATING').map((t) => t.to);
    expect(byDefault).toContain('READY_FOR_ASSIGNMENT');
    expect(byDefault).not.toContain('INTAKE_REVIEW');
    const on = availableTransitions(DEFAULT_WORKFLOW, 'VALIDATING', { INTAKE_REVIEW: true }).map(
      (t) => t.to,
    );
    expect(on).toContain('INTAKE_REVIEW');
    expect(on).not.toContain('READY_FOR_ASSIGNMENT');
  });
  it('only approvers can approve', () => {
    expect(
      canTransition(DEFAULT_WORKFLOW, 'PREVIEW_READY', 'APPROVED', {
        permissions: ['case.approve'],
      }),
    ).toBe(true);
    expect(
      canTransition(DEFAULT_WORKFLOW, 'PREVIEW_READY', 'APPROVED', { permissions: ['case.view'] }),
    ).toBe(false);
  });
});

describe('credits', () => {
  it('uses centi-credits for fractional weights', () => {
    expect(creditsRequiredCenti(250, 2)).toBe(500);
    expect(coverFromBalance(300, 500)).toEqual({ debitCenti: 300, shortfallCenti: 200 });
  });
});

describe('settings resolution', () => {
  it('India gets SMS + email, others email only', () => {
    expect(resolveSetting('otp.channels', SETTING_SEEDS, { COUNTRY: 'IN' }).channels).toEqual([
      'SMS',
      'EMAIL',
    ]);
    expect(resolveSetting('otp.channels', SETTING_SEEDS, { COUNTRY: 'US' }).channels).toEqual([
      'EMAIL',
    ]);
    expect(resolveSetting('otp.limits', [], {}).sendsPerWindow).toBe(5);
  });
});
