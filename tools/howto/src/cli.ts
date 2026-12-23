/**
 * Record how-to videos.
 *
 *   pnpm --filter @dd/howto record <article-id|all|audience> [--lang en,ar,fr,ru] [--keep]
 *
 * Needs the API (localhost:4000) and web app (localhost:3000) running with the
 * dev database; phone videos also need Metro and the simulator. Finished files
 * go to apps/web/public/help/videos/<lang>/<article-id>.mp4.
 */
import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type {
  Audience,
  HelpArticle,
  HelpLocale,
  HelpUi,
} from '../../../apps/web/src/content/help/types';
import { assemble } from './assemble';
import { closeCards } from './cards';
import { LOCALES, PUBLISH, ROOT, WORK } from './config';
import { ffmpeg, speak } from './media';
import { type AppFlow, recordApp } from './app/driver';
import type { WebFlow } from './web/driver';
import { recordWeb } from './web/driver';

const HELP = path.join(ROOT, 'apps/web/src/content/help');
const FLOWS = path.join(ROOT, 'tools/howto/src/flows');

async function load(locale: HelpLocale): Promise<{ articles: HelpArticle[]; ui: HelpUi }> {
  const articles: HelpArticle[] = [];
  for (const a of ['dentist', 'designer', 'admin'] as Audience[]) {
    const f = path.join(HELP, locale, `${a}.ts`);
    if (existsSync(f)) articles.push(...((await import(pathToFileURL(f).href)) as { articles: HelpArticle[] }).articles);
  }
  if (!articles.some((x) => x.id === 'dentist-sign-in-web') && locale === 'en') {
    articles.push(((await import(pathToFileURL(path.join(HELP, 'en/_example.ts')).href)) as { example: HelpArticle }).example);
  }
  const ui = ((await import(pathToFileURL(path.join(HELP, locale, 'ui.ts')).href)) as { ui: HelpUi }).ui;
  return { articles, ui };
}

function flowIds(): string[] {
  return readdirSync(FLOWS)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => f.replace(/\.ts$/, ''));
}

async function one(id: string, locale: HelpLocale, keep: boolean): Promise<string> {
  const { articles, ui } = await load(locale);
  const article = articles.find((a) => a.id === id);
  if (!article) throw new Error(`No article "${id}" in ${locale}`);
  const flow = ((await import(pathToFileURL(path.join(FLOWS, `${id}.ts`)).href)) as {
    default: WebFlow | AppFlow;
  }).default;
  const work = path.join(WORK, 'runs', locale, id);
  rmSync(work, { recursive: true, force: true });

  const intro = await speak(locale, `${article.title}. ${article.summary}`);
  const steps = [];
  for (const s of article.steps) steps.push({ say: s.say, speech: await speak(locale, s.say) });
  const outroSpeech = await speak(locale, ui.videoOutro);

  const kind = article.platform;
  const ids = article.steps.map((s) => s.id);
  const speech = steps.map((s) => s.speech);
  const rec =
    kind === 'web'
      ? { ...(await recordWeb(flow as WebFlow, locale, ids, speech, work)), taps: undefined }
      : await recordApp(flow as AppFlow, locale, ids, speech, work);

  const out = path.join(PUBLISH, locale, `${id}.mp4`);
  await assemble({
    locale,
    kind,
    title: article.title,
    kicker: ui.videoKicker,
    summary: article.summary,
    badges: [ui.audience[article.audience].title, ui.platform[kind]],
    outro: ui.videoOutro,
    steps,
    intro,
    outroSpeech,
    recording: rec.file,
    markers: rec.markers,
    trimStart: rec.trimStart,
    trimEnd: rec.trimEnd,
    taps: rec.taps,
    out,
    workDir: work,
  });
  // Poster for the web player: the title card.
  await ffmpeg(['-ss', '1.5', '-i', out, '-frames:v', '1', '-q:v', '3', out.replace(/\.mp4$/, '.jpg')]);
  if (!keep) rmSync(work, { recursive: true, force: true });
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith('--')) ?? '';
  const langArg = args.find((a) => a.startsWith('--lang='))?.slice(7);
  const locales = (langArg ? langArg.split(',') : LOCALES) as HelpLocale[];
  const keep = args.includes('--keep');
  const all = flowIds();
  const ids =
    target === 'all'
      ? all
      : ['dentist', 'designer', 'admin'].includes(target)
        ? all.filter((f) => f.startsWith(`${target}-`))
        : [target];
  // Articles marked video: false (e.g. screens with private data) are never recorded.
  const noVideo = new Set((await load('en')).articles.filter((a) => a.video === false).map((a) => a.id));
  const skipped = ids.filter((id) => noVideo.has(id));
  if (skipped.length) console.log(`Skipping (video: false): ${skipped.join(', ')}`);
  const failed: string[] = [];
  for (const id of ids.filter((x) => !noVideo.has(x)))
    for (const l of locales) {
      const t = Date.now();
      try {
        const out = await one(id, l, keep);
        console.log(`✓ ${l} ${id} → ${path.relative(ROOT, out)} (${Math.round((Date.now() - t) / 1000)}s)`);
      } catch (e) {
        failed.push(`${l} ${id}`);
        console.error(`✗ ${l} ${id}: ${(e as Error).message}`);
      }
    }
  await closeCards();
  if (failed.length) {
    console.error(`\n${failed.length} failed:\n  ${failed.join('\n  ')}`);
    process.exitCode = 1;
  }
}

void main();
