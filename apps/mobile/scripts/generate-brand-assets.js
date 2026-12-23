#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Generate every app icon + splash bitmap from the master SVGs in
 * assets/brand/. Re-run whenever the brand mark changes:
 *
 *   node scripts/generate-brand-assets.js        (pnpm --filter @dd/mobile brand:assets)
 *
 * Adapted from the earlier app apps/mobile/scripts/generate-app-icons.js
 * (iOS slot table, alpha-flattening for App Store, sharp from the workspace).
 * DentaCarve additions: SVG masters instead of a PNG, Android adaptive icon
 * layers (foreground / background / monochrome) + round legacy icon, native
 * splash marks for iOS (storyboard image set) and Android (pre-12 layer-list
 * and the Android 12+ SplashScreen icon), and the store listing icons.
 *
 * Outputs
 *   ios/DentaForge/Images.xcassets/AppIcon.appiconset/*            (all iPhone sizes + 1024 marketing, no alpha)
 *   ios/DentaForge/Images.xcassets/SplashLogo.imageset/*           (@1x/@2x/@3x)
 *   android/app/src/main/res/mipmap-<dpi>/ic_launcher{,_round,_foreground,_background,_monochrome}.png
 *   android/app/src/main/res/drawable-<dpi>/splash_logo.png, splashscreen_icon.png
 *   fastlane/metadata/android/en-US/images/icon.png, featureGraphic.png
 *   fastlane/metadata/app_store_icon.png (1024, reference copy)
 */
const fs = require('fs');
const path = require('path');

function loadSharp() {
  const candidates = [
    path.resolve(__dirname, '../node_modules/sharp'),
    path.resolve(__dirname, '../../../node_modules/sharp'),
  ];
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      /* next */
    }
  }
  // pnpm keeps sharp under .pnpm when only another workspace depends on it.
  const pnpmDir = path.resolve(__dirname, '../../../node_modules/.pnpm');
  const hit = fs.existsSync(pnpmDir) && fs.readdirSync(pnpmDir).find((d) => /^sharp@/.test(d));
  if (hit) return require(path.join(pnpmDir, hit, 'node_modules/sharp'));
  throw new Error('sharp not found — run pnpm install at the repo root');
}
const sharp = loadSharp();

const ROOT = path.resolve(__dirname, '..');
const BRAND = path.join(ROOT, 'assets/brand');
const svg = (name) => fs.readFileSync(path.join(BRAND, name));
const FOREST_950 = { r: 0x04, g: 0x22, b: 0x1c, alpha: 1 };

function write(file, buf) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  console.log('  ' + path.relative(ROOT, file));
}

/** Render an SVG at size px (density scaled so the vector stays crisp). */
function render(svgBuf, size, { flatten = false } = {}) {
  let img = sharp(svgBuf, { density: Math.max(72, Math.ceil((72 * size) / 512)) }).resize(
    size,
    size,
  );
  if (flatten) img = img.flatten({ background: FOREST_950 }).removeAlpha();
  return img.png().toBuffer();
}

// ─── iOS ─────────────────────────────────────────────────────────
const IOS_ICON_DIR = path.join(ROOT, 'ios/DentaForge/Images.xcassets/AppIcon.appiconset');
const IOS_ICONS = [
  { size: 20, scale: 2, idiom: 'iphone' },
  { size: 20, scale: 3, idiom: 'iphone' },
  { size: 29, scale: 2, idiom: 'iphone' },
  { size: 29, scale: 3, idiom: 'iphone' },
  { size: 40, scale: 2, idiom: 'iphone' },
  { size: 40, scale: 3, idiom: 'iphone' },
  { size: 60, scale: 2, idiom: 'iphone' },
  { size: 60, scale: 3, idiom: 'iphone' },
  { size: 1024, scale: 1, idiom: 'ios-marketing' },
];

async function ios() {
  console.log('[ios] app icon');
  const master = svg('app-icon.svg');
  for (const f of fs.readdirSync(IOS_ICON_DIR))
    if (f.endsWith('.png')) fs.unlinkSync(path.join(IOS_ICON_DIR, f));
  const images = [];
  for (const icon of IOS_ICONS) {
    const px = icon.size * icon.scale;
    const filename = `Icon-${icon.size}x${icon.size}@${icon.scale}x.png`;
    write(path.join(IOS_ICON_DIR, filename), await render(master, px, { flatten: true }));
    images.push({
      filename,
      idiom: icon.idiom,
      scale: `${icon.scale}x`,
      size: `${icon.size}x${icon.size}`,
    });
  }
  fs.writeFileSync(
    path.join(IOS_ICON_DIR, 'Contents.json'),
    JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n',
  );

  console.log('[ios] splash logo');
  const dir = path.join(ROOT, 'ios/DentaForge/Images.xcassets/SplashLogo.imageset');
  const mark = svg('splash-mark.svg');
  const pt = 112;
  const imgs = [];
  for (const scale of [1, 2, 3]) {
    const filename = `splash-logo@${scale}x.png`;
    write(path.join(dir, filename), await render(mark, pt * scale));
    imgs.push({ filename, idiom: 'universal', scale: `${scale}x` });
  }
  fs.writeFileSync(
    path.join(dir, 'Contents.json'),
    JSON.stringify({ images: imgs, info: { author: 'xcode', version: 1 } }, null, 2) + '\n',
  );
}

// ─── Android ─────────────────────────────────────────────────────
const RES = path.join(ROOT, 'android/app/src/main/res');
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

async function circleMask(buf, px) {
  const mask = Buffer.from(
    `<svg width="${px}" height="${px}"><circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}" fill="#fff"/></svg>`,
  );
  return sharp(buf)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function android() {
  console.log('[android] launcher icons');
  const master = svg('app-icon.svg');
  const fg = svg('icon-foreground.svg');
  const bg = svg('icon-background.svg');
  const mono = svg('icon-monochrome.svg');
  const splash = svg('splash-mark.svg');
  for (const [dpi, k] of Object.entries(DPI)) {
    const dir = path.join(RES, `mipmap-${dpi}`);
    fs.mkdirSync(dir, { recursive: true });
    // Old template shipped .webp launcher files with the same resource names — remove them (duplicate resources fail the build).
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) fs.unlinkSync(path.join(dir, f));
    const legacy = Math.round(48 * k);
    const layer = Math.round(108 * k);
    const legacyBuf = await render(master, legacy, { flatten: true });
    write(path.join(dir, 'ic_launcher.png'), legacyBuf);
    write(
      path.join(dir, 'ic_launcher_round.png'),
      await circleMask(await render(master, legacy), legacy),
    );
    write(path.join(dir, 'ic_launcher_foreground.png'), await render(fg, layer));
    write(path.join(dir, 'ic_launcher_background.png'), await render(bg, layer, { flatten: true }));
    write(path.join(dir, 'ic_launcher_monochrome.png'), await render(mono, layer));

    const ddir = path.join(RES, `drawable-${dpi}`);
    // Pre-Android-12 launch window: 112dp mark centred on forest 950 (drawable/splash_background.xml).
    write(path.join(ddir, 'splash_logo.png'), await render(splash, Math.round(112 * k)));
    // Android 12+ SplashScreen icon: 288dp canvas, content must fit the 192dp circle → 150dp mark.
    const canvas = Math.round(288 * k);
    const inner = await render(splash, Math.round(150 * k));
    const pad = Math.round((canvas - Math.round(150 * k)) / 2);
    const icon = await sharp({
      create: {
        width: canvas,
        height: canvas,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: inner, left: pad, top: pad }])
      .png()
      .toBuffer();
    write(path.join(ddir, 'splashscreen_icon.png'), icon);
  }
}

// ─── Store listing art ──────────────────────────────────────────
async function store() {
  console.log('[store] listing icons');
  const master = svg('app-icon.svg');
  write(
    path.join(ROOT, 'fastlane/metadata/android/en-US/images/icon.png'),
    await render(master, 512, { flatten: true }),
  );
  write(
    path.join(ROOT, 'fastlane/metadata/app_store_icon.png'),
    await render(master, 1024, { flatten: true }),
  );
  // Play feature graphic 1024x500: background layer + centred mark, no text.
  const bgBuf = await sharp(svg('icon-background.svg'), { density: 144 })
    .resize(1024, 500, { fit: 'cover' })
    .png()
    .toBuffer();
  const markBuf = await render(svg('splash-mark.svg'), 300);
  const feature = await sharp(bgBuf)
    .composite([{ input: markBuf, left: 362, top: 100 }])
    .flatten({ background: FOREST_950 })
    .removeAlpha()
    .png()
    .toBuffer();
  write(path.join(ROOT, 'fastlane/metadata/android/en-US/images/featureGraphic.png'), feature);
}

(async () => {
  await ios();
  await android();
  await store();
  console.log('done');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
