/**
 * Hidden admin entry, counting rules (pure, unit-tested): 5 quick taps on the
 * version open admin on a listed phone; on any other phone nothing happens
 * until 12 taps show the device ID to register. A pause starts the count again.
 */
export const OPEN_TAPS = 5;
export const REVEAL_TAPS = 12;
export const TAP_PAUSE_MS = 1_500;
/** Ask the server early, so the answer is there by the fifth tap. */
export const CHECK_TAPS = 3;

/** true / false = the server's answer; null = not known yet. */
export type Trust = boolean | null;

export function tapOutcome(taps: number, trusted: Trust): 'open' | 'reveal' | 'wait' {
  if (trusted && taps >= OPEN_TAPS) return 'open';
  if (!trusted && taps >= REVEAL_TAPS) return 'reveal';
  return 'wait';
}
