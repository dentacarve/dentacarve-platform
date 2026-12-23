import type { Locale } from '../config';
import { ar } from './ar';
import { en } from './en';
import { fr } from './fr';
import { ru } from './ru';
import type { Messages } from './types';

export type { Messages, Namespace } from './types';

export const MESSAGES: Record<Locale, Messages> = { en, ar, fr, ru };
