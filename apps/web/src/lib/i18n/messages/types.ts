import type { en } from './en';

/**
 * The dictionary shape. English is the source of truth; every other locale is
 * typed against it, so a missing or extra key is a type error (and the
 * dictionary tests also check empty values and placeholders).
 */
export type Messages = typeof en;
export type Namespace = keyof Messages;
