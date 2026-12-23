import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const WORK = path.join(ROOT, 'tools/howto/.work');
/** Finished videos land in the web app's public folder: /help/videos/<lang>/<article>.mp4 */
export const PUBLISH = path.join(ROOT, 'apps/web/public/help/videos');

export const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';
export const API_LOG =
  process.env.API_LOG ?? '/private/tmp/claude-501/s/330375330428/scratchpad/api.log';

export const LOCALES: HelpLocale[] = ['en', 'ar', 'fr', 'ru'];

/**
 * macOS voices (System Settings → Accessibility → Spoken Content → Manage
 * Voices). Premium/Enhanced versions sound far better: install them and put
 * the exact name here, e.g. "Ava (Premium)".
 */
export const VOICES: Record<HelpLocale, { voice: string; rate: number }> = {
  en: { voice: process.env.VOICE_EN ?? 'Samantha', rate: 172 },
  ar: { voice: process.env.VOICE_AR ?? 'Majed', rate: 165 },
  fr: { voice: process.env.VOICE_FR ?? 'Thomas', rate: 172 },
  ru: { voice: process.env.VOICE_RU ?? 'Milena', rate: 170 },
};

/** Final video canvas (1080p). */
export const CANVAS = { w: 1920, h: 1080 };
/** Website recordings: browser viewport, placed on the canvas above the caption band. */
export const WEB_VIEW = { w: 1536, h: 864, x: 192, y: 18 };
/** Phone recordings: scaled to this height, centred on the left; captions on the right. */
export const PHONE_VIEW = { h: 1000, y: 40 };
/** Caption band under the web recording. */
export const CAPTION_BAND = { y: 900, h: 168 };

/** Silence after each narrated step, so viewers can follow. */
export const STEP_GAP_MS = 700;
export const INTRO_MS = 3200;
export const OUTRO_MS = 3000;

/** Seeded demo logins (dev database only). Never record a real person's account. */
export const ACCOUNTS = {
  dentist: 'dr.demo@dentacarve.local',
  designer: 'designer@dentacarve.local',
  qc: 'qc@dentacarve.local',
  ops: 'ops@dentacarve.local',
  finance: 'finance@dentacarve.local',
  admin: 'admin.demo@dentacarve.local',
} as const;
export type AccountKey = keyof typeof ACCOUNTS;

export const BRAND = {
  forest950: '#04221C',
  forest900: '#062E26',
  forest800: '#0A3D32',
  forest700: '#0F5240',
  emerald: '#1F8A5E',
  lime: '#B8E655',
  ink: '#0B1F1A',
};
