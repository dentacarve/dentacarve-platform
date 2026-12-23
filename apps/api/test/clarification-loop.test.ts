import { canTransition, DEFAULT_WORKFLOW, withCoreTransitions } from '@dd/shared';
import { describe, expect, it } from 'vitest';

describe('designer clarification loop', () => {
  // A version published before the loop existed.
  const old = {
    ...DEFAULT_WORKFLOW,
    transitions: DEFAULT_WORKFLOW.transitions.filter(
      (t) =>
        !(t.from === 'IN_DESIGN' && t.to === 'ON_HOLD') &&
        !(t.from === 'ON_HOLD' && t.to === 'IN_DESIGN'),
    ),
  };
  const designer = { permissions: ['case.design'] };
  const dentist = { permissions: ['case.update'] };

  it('older versions get it when loaded', () => {
    expect(canTransition(old, 'IN_DESIGN', 'ON_HOLD', designer)).toBe(false);
    const wf = withCoreTransitions(old);
    expect(canTransition(wf, 'IN_DESIGN', 'ON_HOLD', designer)).toBe(true);
    expect(canTransition(wf, 'ON_HOLD', 'IN_DESIGN', dentist)).toBe(true);
    expect(canTransition(wf, 'ON_HOLD', 'IN_DESIGN', designer)).toBe(true);
  });

  it('is not added twice, and the dentist cannot put a case on hold', () => {
    const wf = withCoreTransitions(DEFAULT_WORKFLOW);
    expect(wf.transitions.filter((t) => t.from === 'IN_DESIGN' && t.to === 'ON_HOLD')).toHaveLength(
      1,
    );
    expect(canTransition(wf, 'IN_DESIGN', 'ON_HOLD', dentist)).toBe(false);
  });
});
