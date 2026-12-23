/**
 * Team manuals: turns the captured screens (capture-web / capture-app) and the
 * plain-language explanations (content/<audience>.ts) into one PDF per audience:
 * every screen in a phone or browser frame with numbered buttons, a table of
 * what each button does and where it leads, and flow maps between screens.
 *
 *   pnpm --filter @dd/howto manual:pdf [dentist|designer|admin]
 *
 * Output: docs/manuals/DentaCarve-<Audience>-Manual.pdf
 * Also writes .work/manual/<audience>/missing.json: buttons still without an explanation.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../config';
import { ensureDir } from '../media';
import { OUT } from './capture-web';
import type { Audience, CapturedScreen, Cta, CtaDoc, ManualContent, ScreenDoc } from './types';

const DOCS = path.join(ROOT, 'docs/manuals');
const FONTS = path.join(ROOT, 'apps/mobile/assets/fonts');

const NAMES: Record<Audience, { file: string; title: string; who: string }> = {
  dentist: { file: 'DentaCarve-Dentist-Manual.pdf', title: 'Dentist & clinic manual', who: 'Phone app and clinic website' },
  designer: { file: 'DentaCarve-Designer-Manual.pdf', title: 'Designer dashboard manual', who: 'Designer and quality-check workspace' },
  admin: { file: 'DentaCarve-Admin-Manual.pdf', title: 'Admin console manual', who: 'Operations, money, setup and people' },
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const baseId = (id: string) => id.replace(/--\d+$/, '');
const KIND: Record<Cta['kind'], string> = {
  button: 'Button',
  link: 'Link',
  field: 'Box to fill',
  tab: 'Tab',
  switch: 'On/off switch',
  choice: 'Choice',
  menu: 'Menu item',
};

function load(a: Audience): CapturedScreen[] {
  const files = a === 'dentist' ? ['screens-app.json', 'screens-web.json'] : ['screens-web.json'];
  return files.flatMap((f) => {
    const p = path.join(OUT, a, f);
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as CapturedScreen[]) : [];
  });
}

function lookup(map: Record<string, CtaDoc> | undefined, label: string): CtaDoc | undefined {
  if (!map) return undefined;
  if (map[label]) return map[label];
  for (const [k, v] of Object.entries(map)) if (k.endsWith('*') && label.startsWith(k.slice(0, -1))) return v;
  // A leading "*" matches a changing start, e.g. "* designs waiting for your approval".
  for (const [k, v] of Object.entries(map)) if (k.startsWith('*') && !k.endsWith('*') && label.endsWith(k.slice(1))) return v;
  return undefined;
}

/* ------------------------------------------------------------- flow maps */

interface Edge {
  from: string;
  to: string;
  n: number;
  label: string;
}

function edgesOf(screens: CapturedScreen[], content: ManualContent): Edge[] {
  const out: Edge[] = [];
  const seen = new Set<string>();
  for (const s of screens) {
    const doc = content.screens[baseId(s.id)];
    for (const c of s.ctas) {
      const d = lookup(doc?.ctas, c.label) ?? lookup(content.common, c.label);
      if (!d?.to || d.to === baseId(s.id)) continue;
      const key = `${baseId(s.id)}>${d.to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ from: baseId(s.id), to: d.to, n: c.n, label: c.label });
    }
  }
  return out;
}

/**
 * Top-down map: rows by distance from the first screen (four boxes per row,
 * wrapping), lines from each screen to the screens its buttons open. Each box
 * says which button (number and label) leads to it.
 */
function flowMap(nodes: string[], edges: Edge[], titles: Map<string, string>, thumbs: Map<string, string>): string {
  const inSet = new Set(nodes);
  const local = edges.filter((e) => inSet.has(e.from));
  const outside = [...new Set(local.map((e) => e.to).filter((t) => !inSet.has(t)))];
  const all = [...nodes, ...outside];
  const depth = new Map<string, number>([[nodes[0]!, 0]]);
  const queue = [nodes[0]!];
  while (queue.length) {
    const n = queue.shift()!;
    for (const e of local.filter((x) => x.from === n)) {
      if (!depth.has(e.to)) {
        depth.set(e.to, depth.get(n)! + 1);
        if (inSet.has(e.to)) queue.push(e.to);
      }
    }
  }
  let maxD = Math.max(0, ...depth.values());
  // Screens no button here leads to: their own row(s) at the end.
  for (const n of all) if (!depth.has(n)) depth.set(n, maxD + 1);
  maxD = Math.max(...depth.values());
  const PER = 4;
  const W = 168;
  const H = 150;
  const GX = 22;
  const GY = 46;
  const pos = new Map<string, { x: number; y: number }>();
  let y = 8;
  for (let d = 0; d <= maxD; d++) {
    const row = all.filter((n) => depth.get(n) === d);
    for (let i = 0; i < row.length; i += PER) {
      const chunk = row.slice(i, i + PER);
      const total = chunk.length * W + (chunk.length - 1) * GX;
      const x0 = (PER * W + (PER - 1) * GX - total) / 2 + 8;
      chunk.forEach((n, j) => pos.set(n, { x: x0 + j * (W + GX), y }));
      y += H + GY;
    }
  }
  const width = PER * W + (PER - 1) * GX + 16;
  const height = y - GY + 16;
  const into = new Map<string, Edge[]>();
  for (const e of local) into.set(e.to, [...(into.get(e.to) ?? []), e]);
  const parts: string[] = [
    `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#157F7B"/></marker></defs>`,
  ];
  for (const e of local) {
    const a = pos.get(e.from)!;
    const b = pos.get(e.to)!;
    const x1 = a.x + W / 2;
    const y1 = a.y + H;
    const x2 = b.x + W / 2;
    const y2 = b.y;
    let d: string;
    if (y2 > y1) {
      const mid = y2 - GY / 2;
      d = `M${x1} ${y1} V${mid} H${x2} V${y2 - 2}`;
    } else {
      // Back up the map (e.g. "back to the list"): round the side.
      const side = b.x + W + 6;
      d = `M${a.x + W} ${a.y + H / 2} H${Math.max(side, a.x + W + 6)} V${b.y + H / 2} H${b.x + W + 2}`;
    }
    parts.push(`<path d="${d}" fill="none" stroke="#157F7B" stroke-width="1.3" opacity=".7" marker-end="url(#ah)"/>`);
  }
  for (const n of all) {
    const p = pos.get(n)!;
    const mine = inSet.has(n);
    const thumb = thumbs.get(n);
    const via = (into.get(n) ?? [])
      .slice(0, 2)
      .map((e) => `<span class="via"><b>${e.n}</b> ${esc(e.label.length > 24 ? `${e.label.slice(0, 23)}…` : e.label)}</span>`)
      .join('');
    parts.push(
      `<g><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="10" fill="${mine ? '#FFFFFF' : '#F4F6F5'}" stroke="${mine ? '#157F7B' : '#B9C6C1'}" stroke-width="${mine ? 1.4 : 1}" ${mine ? '' : 'stroke-dasharray="4 3"'}/>` +
        (thumb ? `<image href="${thumb}" x="${p.x + 7}" y="${p.y + 7}" width="${W - 14}" height="78" preserveAspectRatio="xMidYMin slice"/>` : '') +
        `<foreignObject x="${p.x + 5}" y="${p.y + 88}" width="${W - 10}" height="${H - 90}"><div xmlns="http://www.w3.org/1999/xhtml" class="node-t${mine ? '' : ' ext'}">${esc(titles.get(n) ?? n)}${via ? `<div class="vias">${via}</div>` : ''}</div></foreignObject></g>`,
    );
  }
  return `<svg class="flow" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>`;
}

/* ----------------------------------------------------------------- pages */

function markers(ctas: Cta[], scale: number, offsetY = 0, sliceH = Infinity): string {
  return ctas
    .filter((c) => c.y >= offsetY - 4 && c.y < offsetY + sliceH)
    .map((c) => {
      const x = c.x * scale;
      const y = (c.y - offsetY) * scale;
      const w = Math.max(10, c.w * scale);
      const h = Math.max(8, c.h * scale);
      return `<div class="box" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div><div class="dot" style="left:${Math.max(0, x - 9)}px;top:${Math.max(0, y - 9)}px">${c.n}</div>`;
    })
    .join('');
}

function webFrame(s: CapturedScreen, img: string): string {
  const width = 700;
  const scale = width / s.width;
  const slice = 1050;
  const parts: string[] = [];
  for (let top = 0, i = 0; top < s.height; top += slice, i++) {
    const h = Math.min(slice, s.height - top);
    if (h < 120 && i > 0) break;
    // Further down a long list with nothing new to tap: leave it out.
    if (i > 0 && !s.ctas.some((c) => c.y >= top - 4 && c.y < top + h)) continue;
    parts.push(
      `<div class="browser">${i === 0 ? `<div class="chrome"><span></span><span></span><span></span><div class="url">dentacarve.com${esc(s.at.replace(/\/c[a-z0-9]{20,}/g, '/…'))}</div></div>` : `<div class="chrome cont">…further down the same page</div>`}` +
        `<div class="shot" style="width:${width}px;height:${h * scale}px"><img src="${img}" style="width:${width}px;top:${-top * scale}px">${markers(s.ctas, scale, top, h)}</div></div>`,
    );
  }
  return parts.join('');
}

function phoneFrame(s: CapturedScreen, img: string): string {
  const width = 270;
  const scale = width / s.width;
  return `<div class="phone"><div class="shot" style="width:${width}px;height:${s.height * scale}px"><img src="${img}" style="width:${width}px;top:0">${markers(s.ctas, scale)}</div></div>`;
}

function ctaTable(s: CapturedScreen, doc: ScreenDoc | undefined, content: ManualContent, titles: Map<string, string>, missing: string[]): string {
  if (!s.ctas.length) return '<p class="muted">Nothing to tap on this part of the screen: it only shows information.</p>';
  const rows = s.ctas.map((c) => {
    const d = lookup(doc?.ctas, c.label) ?? lookup(content.common, c.label);
    if (!d) missing.push(c.label);
    const to = d?.to ? `<a href="#${d.to}">${esc(titles.get(d.to) ?? d.to)}</a>` : '';
    const rep = c.repeats ? ` <span class="rep">on every row (${c.repeats})</span>` : '';
    return `<tr><td class="n"><span class="dot inline">${c.n}</span></td><td class="lbl"><b>${esc(c.label)}</b><br><span class="kind">${KIND[c.kind]}</span>${rep}</td><td>${esc(d?.does ?? '')}${to ? `<div class="to">→ ${to}</div>` : ''}</td></tr>`;
  });
  return `<table class="ctas"><thead><tr><th>#</th><th>What you see</th><th>What it does</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function screenPage(s: CapturedScreen, content: ManualContent, titles: Map<string, string>, missing: Record<string, string[]>): string {
  const doc = content.screens[baseId(s.id)];
  const img = pathToFileURL(path.join(OUT, s.image)).href;
  const miss: string[] = [];
  const cont = s.id !== baseId(s.id);
  const head = `<div class="crumb">${esc(s.section)} · <span class="chip ${s.platform}">${s.platform === 'phone' ? 'Phone app' : 'Website'}</span></div><h2 id="${s.id}">${esc(s.title)}</h2>`;
  const about = cont
    ? '<p class="muted">The same screen, scrolled further down.</p>'
    : `<p class="purpose">${esc(doc?.purpose ?? '')}</p>${doc?.reach ? `<p class="reach"><b>How to get here:</b> ${esc(doc.reach)}</p>` : ''}`;
  const tips = !cont && doc?.tips?.length ? `<div class="tips"><b>Good to know</b><ul>${doc.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '';
  const table = ctaTable(s, doc, content, titles, miss);
  if (miss.length) missing[s.id] = miss;
  if (!doc && !cont) (missing[s.id] ??= []).unshift('(no screen entry)');
  if (s.platform === 'phone')
    return `<section class="screen">${head}${about}<div class="split">${phoneFrame(s, img)}<div class="side">${table}${tips}</div></div></section>`;
  return `<section class="screen">${head}${about}${webFrame(s, img)}${table}${tips}</section>`;
}

function css(): string {
  const f = (name: string, file: string, weight: number) =>
    `@font-face{font-family:'${name}';src:url('${pathToFileURL(path.join(FONTS, file)).href}');font-weight:${weight}}`;
  return `
${f('Hind', 'Hind-Regular.ttf', 400)}${f('Hind', 'Hind-Medium.ttf', 500)}${f('Hind', 'Hind-Bold.ttf', 700)}${f('Hind', 'Hind-SemiBold.ttf', 600)}
${f('Inter', 'Inter-Regular.ttf', 400)}${f('Inter', 'Inter-Medium.ttf', 500)}${f('Inter', 'Inter-SemiBold.ttf', 600)}${f('Inter', 'Inter-Bold.ttf', 700)}
@page{size:A4;margin:14mm 13mm 16mm}
*{box-sizing:border-box}
body{font-family:Hind,Inter,sans-serif;color:#1E2A2C;font-size:10.5pt;line-height:1.45;margin:0}
h1,h2,h3{font-family:Hind,sans-serif;color:#134744;margin:0 0 6px}
h2{font-size:17pt;margin-top:4px}
h3{font-size:13pt}
a{color:#157F7B}
.muted{color:#4E6866}
.cover{height:265mm;background:#134744;color:#fff;border-radius:14px;padding:28mm 18mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;position:relative;overflow:hidden}
.cover h1{color:#fff;font-size:30pt;line-height:1.15}
.cover .brand{font-family:Hind;font-size:20pt;font-weight:700}
.cover .brand span{color:#E8B04B}
.cover .who{font-size:14pt;color:#DDF0EE}
.cover .ring{position:absolute;right:-60mm;top:-40mm;width:150mm;height:150mm;border-radius:50%;border:24mm solid rgba(140,199,194,.18)}
.cover .meta{font-size:10pt;color:#DDF0EE}
.page{page-break-before:always}
.intro p{max-width:165mm}
.legend{display:flex;gap:14px;align-items:center;margin:10px 0;padding:10px 12px;background:#DDF0EE;border-radius:10px}
.toc ol{padding-left:0;list-style:none;columns:2;column-gap:24px}.toc li{margin:2px 0}.toc .sec{font-family:Hind;font-weight:600;margin-top:8px;break-after:avoid}
.part{height:250mm;display:flex;flex-direction:column;justify-content:center;page-break-before:always}
.part h1{font-size:28pt}
.part .bar{width:60px;height:6px;border-radius:3px;background:#E8B04B;margin-bottom:14px}
.section-intro{page-break-before:always}
.flow{width:100%;max-height:205mm;display:block;margin:10px auto 4px}
.node-t{font:600 9.5px/1.2 Inter,sans-serif;color:#134744;text-align:center;overflow:hidden;max-height:60px}
.vias{margin-top:3px;display:flex;flex-direction:column;gap:2px;align-items:center}
.via{font:500 8px/1.2 Inter,sans-serif;background:#DDF0EE;border:1px solid #E8B04B;border-radius:7px;padding:0 5px;color:#1E2A2C;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.via b{font-weight:700}
.node-t.ext{color:#4E6866;font-weight:500}
.screen{page-break-before:always}
.crumb{font-size:9pt;color:#4E6866;margin-bottom:2px}
.chip{display:inline-block;padding:1px 8px;border-radius:99px;font-size:8.5pt;font-weight:600}
.chip.phone{background:#DDF0EE;color:#157F7B}.chip.web{background:#E6EEF9;color:#1E3A6E}
.purpose{font-size:11pt;margin:4px 0}
.reach{margin:2px 0 8px;color:#157F7B}
.browser{border:1px solid #CBD5D1;border-radius:10px;overflow:hidden;margin:8px 0;break-inside:avoid;width:702px}
.chrome{height:24px;background:#EEF2F0;display:flex;align-items:center;gap:5px;padding:0 9px;border-bottom:1px solid #CBD5D1;font-size:8.5pt;color:#4E6866}
.chrome span{width:8px;height:8px;border-radius:50%;background:#C9D2CE}
.chrome .url{margin-left:10px;background:#fff;border-radius:6px;padding:1px 10px;flex:1;max-width:420px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chrome.cont{font-style:italic}
.shot{position:relative;overflow:hidden}
.shot img{position:absolute;left:0}
.box{position:absolute;border:2px solid #E8B04B;border-radius:5px;box-shadow:0 0 0 1px rgba(19,71,68,.55)}
.dot{position:absolute;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#E8B04B;color:#0F3D3A;border:1.5px solid #0F3D3A;font:700 9.5px/15px Inter,sans-serif;text-align:center}
.dot.inline{position:static;display:inline-block}
.phone{padding:10px;border-radius:34px;background:#1E2A2C;width:fit-content;flex:none;align-self:flex-start}
.phone .shot{border-radius:24px}
.split{display:flex;gap:14px;align-items:flex-start}
.side{flex:1;min-width:0}
table.ctas{width:100%;border-collapse:collapse;margin-top:8px;font-size:9.5pt}
table.ctas th{text-align:left;background:#134744;color:#fff;padding:5px 7px;font-weight:600}
table.ctas td{padding:5px 7px;border-bottom:1px solid #E1E8E5;vertical-align:top}
table.ctas tr{break-inside:avoid}
table.ctas td.n{width:30px}
table.ctas td.lbl{width:34%;word-break:break-word}
.kind{font-size:8pt;color:#4E6866}
.rep{display:inline-block;margin-top:2px;font-size:8pt;background:#DDF0EE;border-radius:6px;padding:0 5px;color:#157F7B}
.to{margin-top:2px;font-size:9pt;color:#157F7B}
.tips{margin-top:10px;padding:9px 12px;border-left:4px solid #E8B04B;background:#EDF4F3;border-radius:6px;break-inside:avoid}
.tips ul{margin:4px 0 0;padding-left:18px}
.glance{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.glance.phones{grid-template-columns:repeat(6,1fr)}
.glance a{text-decoration:none;color:#134744;font-size:8pt;font-weight:600;break-inside:avoid}
.glance img{width:100%;border:1px solid #CBD5D1;border-radius:6px;display:block;margin-bottom:3px;aspect-ratio:16/11;object-fit:cover;object-position:top}
.glance.phones img{aspect-ratio:9/19.5;border-radius:10px}
`;
}

async function build(a: Audience) {
  const content = (await import(pathToFileURL(path.join(path.dirname(new URL(import.meta.url).pathname), 'content', `${a}.ts`)).href)) as {
    content: ManualContent;
  };
  const c = content.content;
  const screens = load(a);
  const titles = new Map(screens.filter((s) => s.id === baseId(s.id)).map((s) => [s.id, s.title]));
  const thumbs = new Map(screens.filter((s) => s.id === baseId(s.id)).map((s) => [s.id, pathToFileURL(path.join(OUT, s.image)).href]));
  const edges = edgesOf(screens, c);
  const missing: Record<string, string[]> = {};
  const parts: { name: string; platform: string; screens: CapturedScreen[] }[] =
    a === 'dentist'
      ? [
          { name: 'Part 1: the phone app', platform: 'phone', screens: screens.filter((s) => s.platform === 'phone') },
          { name: 'Part 2: the clinic website', platform: 'web', screens: screens.filter((s) => s.platform === 'web') },
        ]
      : [{ name: NAMES[a].who, platform: 'web', screens }];

  const html: string[] = [];
  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  html.push(
    `<div class="cover"><div class="ring"></div><div class="brand">Denta<span>Carve</span></div><div><h1>${NAMES[a].title}</h1><div class="who">${NAMES[a].who}: every screen, every button, in plain words</div></div><div class="meta">Internal guide for the DentaCarve team · ${date} · Screens taken from the demo accounts (no real patients)</div></div>`,
  );
  html.push(
    `<div class="intro"><h2>How to read this manual</h2><p>${esc(c.intro)}</p><div class="legend"><span class="dot inline">3</span><span>Each button, link, box to fill and switch on a screen has a number. Find the number in the table under the picture to see what it does and which screen it opens.</span></div><p>When a list has many rows (cases, payments, users), only the first row is numbered: the same button works the same way on every row. Arrows on the <b>flow maps</b> show which button takes you from one screen to the next; grey dashed boxes are screens in another chapter.</p></div>`,
  );
  // Contents
  const toc: string[] = [];
  for (const p of parts) {
    toc.push(`<li class="sec">${esc(p.name)}</li>`);
    const sections = [...new Set(p.screens.map((s) => s.section))];
    for (const sec of sections) {
      toc.push(`<li class="sec" style="font-weight:500;font-size:10pt">${esc(sec)}</li>`);
      for (const s of p.screens.filter((x) => x.section === sec && x.id === baseId(x.id))) toc.push(`<li><a href="#${s.id}">${esc(s.title)}</a></li>`);
    }
  }
  html.push(`<div class="page toc"><h2>Contents</h2><ol>${toc.join('')}</ol></div>`);

  for (const p of parts) {
    const bases = p.screens.filter((s) => s.id === baseId(s.id));
    html.push(`<div class="part"><div class="bar"></div><h1>${esc(p.name)}</h1><p class="muted">${bases.length} screens</p></div>`);
    html.push(
      `<div class="page"><h2>All screens at a glance</h2><p class="muted">Every screen in this part. Click a picture to jump to its page.</p><div class="glance${p.platform === 'phone' ? ' phones' : ''}">${bases
        .map((s) => `<a href="#${s.id}"><img src="${thumbs.get(s.id)}">${esc(s.title)}</a>`)
        .join('')}</div></div>`,
    );
    const sections = [...new Set(p.screens.map((s) => s.section))];
    for (const sec of sections) {
      const secScreens = p.screens.filter((s) => s.section === sec);
      const nodes = secScreens.filter((s) => s.id === baseId(s.id)).map((s) => s.id);
      html.push(
        `<div class="section-intro"><div class="crumb">${esc(p.name)}</div><h2>${esc(sec)}</h2><p>${esc(c.sections[sec] ?? '')}</p><h3 style="margin-top:12px">Flow map</h3><p class="muted" style="font-size:9pt">Lines go from a screen down to the screens it opens. The green tag in a box is the button (number and label) that opens it.</p>${flowMap(nodes, edges, titles, thumbs)}</div>`,
      );
      for (const s of secScreens) html.push(screenPage(s, c, titles, missing));
    }
  }

  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${css()}</style></head><body>${html.join('\n')}</body></html>`;
  const file = path.join(OUT, a, 'manual.html');
  writeFileSync(file, page);
  writeFileSync(path.join(OUT, a, 'missing.json'), JSON.stringify(missing, null, 1));
  const browser = await chromium.launch({ channel: 'chrome' });
  const tab = await browser.newPage();
  await tab.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await tab.evaluate(() => document.fonts.ready);
  ensureDir(DOCS);
  const pdf = path.join(DOCS, NAMES[a].file);
  await tab.pdf({
    path: pdf,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;font-size:8px;color:#4E6866;text-align:center;font-family:sans-serif">DentaCarve · ${NAMES[a].title} · <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
  });
  await browser.close();
  const nMissing = Object.values(missing).reduce((n, l) => n + l.length, 0);
  console.log(`✓ ${path.relative(ROOT, pdf)} (${screens.length} screens, ${nMissing} buttons without an explanation)`);
}

const list = (process.argv[2] ? [process.argv[2]] : ['dentist', 'designer', 'admin']) as Audience[];
for (const a of list) await build(a);
