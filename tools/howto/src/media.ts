import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { VOICES, WORK } from './config';

const pexec = promisify(execFile);

export async function run(cmd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await pexec(cmd, args, { maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  } catch (e) {
    const err = e as { stderr?: string; message: string };
    throw new Error(`${cmd} failed: ${(err.stderr ?? err.message).slice(-2000)}`);
  }
}

/** Long-running ffmpeg with stderr tail on failure. */
export function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
    let err = '';
    p.stderr.on('data', (d) => (err += d.toString()));
    p.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${err.slice(-3000)}`)),
    );
  });
}

export async function durationMs(file: string): Promise<number> {
  const out = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=nw=1:nk=1',
    file,
  ]);
  return Math.round(parseFloat(out.trim()) * 1000);
}

export function ensureDir(dir: string): string {
  mkdirSync(dir, { recursive: true });
  return dir;
}

export interface Speech {
  file: string;
  ms: number;
}

/**
 * Text → speech (macOS `say`), cached by voice + text, as 48 kHz mono WAV.
 * The cache means re-recording a video does not regenerate unchanged lines.
 */
export async function speak(locale: HelpLocale, text: string): Promise<Speech> {
  const { voice, rate } = VOICES[locale];
  const key = createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex').slice(0, 16);
  const dir = ensureDir(path.join(WORK, 'tts', locale));
  const wav = path.join(dir, `${key}.wav`);
  if (!existsSync(wav)) {
    const aiff = path.join(dir, `${key}.aiff`);
    await run('say', ['-v', voice, '-r', String(rate), '-o', aiff, text]);
    await ffmpeg(['-i', aiff, '-ar', '48000', '-ac', '1', wav]);
  }
  return { file: wav, ms: await durationMs(wav) };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
