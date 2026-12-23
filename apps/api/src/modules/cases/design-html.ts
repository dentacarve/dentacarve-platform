/**
 * Review loop — the "Design HTML" a doctor downloads for each draft.
 *
 * Primary path: the designer uploads exocad's "webview" export (a single
 * ~4.5 MB .html with an encrypted scene + its own viewer) as DESIGN_HTML, or
 * it is pulled out of the designer's output ZIP (`<case>/<case>.html`).
 * Fallback: a standalone HTML generated from the protected preview mesh with
 * the same three.js viewer the app uses (docs/sample-viewer.html approach).
 *
 * Everything here is pure (unit-tested in test/review-loop.test.ts).
 */
import { inflateRawSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { palette } from '@dd/design-tokens';

/** Inline-mesh cap for the generated fallback (base64 grows it by a third). */
export const MAX_GENERATED_MESH_BYTES = 40 * 1024 * 1024;
/** Largest HTML we pull out of a designer ZIP (exocad exports are ~5 MB). */
export const MAX_ZIP_HTML_BYTES = 64 * 1024 * 1024;

/** JSON string safe to embed inside a <script> (no </script>, <!--, U+2028/9). */
export function scriptString(s: string): string {
  return JSON.stringify(s)
    .replace(/<\//g, '<\\/')
    .replace(/<!--/g, '<\\!--')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

let viewerJsCache: string | null | undefined;
/** apps/api/assets/viewer/viewer.min.js (pnpm --filter @dd/api viewer:asset). */
export function loadViewerJs(): string | null {
  if (viewerJsCache !== undefined) return viewerJsCache;
  const dirs = [
    join(__dirname, '../../../assets/viewer'),
    join(__dirname, '../../assets/viewer'),
    join(process.cwd(), 'assets/viewer'),
    join(process.cwd(), 'apps/api/assets/viewer'),
  ];
  const hit = dirs.map((d) => join(d, 'viewer.min.js')).find((f) => existsSync(f));
  viewerJsCache = hit ? readFileSync(hit, 'utf8') : null;
  return viewerJsCache;
}

export interface StandaloneHtmlInput {
  productName: string;
  reference: string;
  versionNumber: number;
  format: 'stl' | 'glb';
  mesh: Buffer;
  /** The bundled viewer; null renders a page that explains the viewer is unavailable. */
  viewerJs: string | null;
  generatedAt?: Date;
}

/** Self-contained HTML (no network): header, watermark, 3D stage, view modes. */
export function renderStandaloneViewerHtml(x: StandaloneHtmlInput): string {
  const title = `${x.reference} · Draft ${x.versionNumber}`;
  const theme = {
    restoration: palette.raisedCard,
    gingiva: palette.border,
    margin: palette.warningIcon,
    lightSky: palette.textOnDark,
    lightGround: palette.teal800,
    lightKey: palette.raisedCard,
    lightRim: palette.aqua300,
  };
  const inner = x.viewerJs
    ? '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;touch-action:none}canvas{display:block}</style></head><body><script>window.__DF_THEME__=' +
      JSON.stringify(theme) +
      ';window.ReactNativeWebView={postMessage:function(m){parent.postMessage(m,"*")}};addEventListener("message",function(e){var d=e.data;if(d&&typeof d==="object"&&d.dfCmd&&window.dfViewer&&typeof window.dfViewer[d.dfCmd]==="function")window.dfViewer[d.dfCmd].apply(null,d.args||[])});</scr' +
      'ipt><script>' +
      x.viewerJs.replace(/<\/script>/gi, '<\\/script>') +
      '</scr' +
      'ipt></body></html>'
    : '';
  const mark = `${x.productName.toUpperCase()} · PREVIEW ONLY · ${x.reference}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;font-family:-apple-system,system-ui,sans-serif;background:${palette.ground};color:${palette.ink}}
header{background:${palette.mint200};color:${palette.teal800};padding:20px 24px 28px;border-radius:0 0 28px 28px}
header h1{margin:0;font-size:22px}header p{margin:4px 0 0;color:${palette.mutedOnLight};font-size:14px}
main{max-width:960px;margin:0 auto;padding:18px}
.stage{position:relative;height:min(68vh,620px);background:${palette.mint200};border-radius:24px;overflow:hidden}
.stage iframe{border:0;width:100%;height:100%;display:block}
.badge{position:absolute;top:14px;left:14px;background:${palette.warningBg};color:${palette.warningText};font-weight:600;font-size:13px;padding:6px 12px;border-radius:99px;pointer-events:none}
.mark{position:absolute;inset:0;pointer-events:none;display:flex;align-items:center;justify-content:center;transform:rotate(-20deg);color:rgba(19,71,68,.12);font-weight:800;font-size:26px;letter-spacing:4px;text-align:center;line-height:2.4}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
button{font:inherit;font-weight:600;border:1px solid ${palette.border};background:${palette.raisedCard};color:${palette.ink};padding:10px 16px;border-radius:14px;cursor:pointer}
button.on{background:${palette.teal600};color:${palette.textOnDark};border-color:transparent}
#status,.note{margin-top:12px;font-size:13px;color:${palette.mutedOnLight}}
</style></head><body>
<header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(x.productName)} design preview · drag to rotate · scroll or pinch to zoom</p></header>
<main>
<div class="stage"><iframe id="v" title="3D design preview"></iframe><div class="mark">${escapeHtml(mark)}<br>${escapeHtml(mark)}<br>${escapeHtml(mark)}</div><span class="badge">Protected preview — not for manufacture</span></div>
<div class="row" id="modes"><button data-v="solid" class="on">Solid</button><button data-v="margin">Margin</button><button data-v="wire">Mesh</button><button id="reset">Reset view</button></div>
<div id="status">${x.viewerJs ? 'Loading…' : 'The 3D viewer is not available in this copy. Open the case in the app to review it.'}</div>
<p class="note">Watermarked, simplified preview generated ${escapeHtml((x.generatedAt ?? new Date()).toISOString().slice(0, 16).replace('T', ' '))} UTC. Final printable files unlock in ${escapeHtml(x.productName)} after approval and payment.</p>
</main>
${
  x.viewerJs
    ? `<script>
const MESH=${scriptString(x.mesh.toString('base64'))},FORMAT=${scriptString(x.format)};
const INNER=${scriptString(inner)};
const frame=document.getElementById('v'),status=document.getElementById('status');
// postMessage, not frame.contentWindow.dfViewer: works when this page is itself sandboxed (opaque origins).
const call=(cmd,...args)=>frame.contentWindow.postMessage({dfCmd:cmd,args},'*');
addEventListener('message',e=>{if(e.source!==frame.contentWindow)return;let d;try{d=JSON.parse(e.data)}catch(_){return}
 if(d.type==='ready')call('loadBase64',FORMAT,MESH);
 if(d.type==='loaded')status.textContent='Loaded'+(d.triangles?' · '+Math.round(d.triangles).toLocaleString()+' triangles':'');
 if(d.type==='error')status.textContent='Error: '+d.message;});
document.getElementById('modes').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='reset'){call('reset');return}
 document.querySelectorAll('#modes button[data-v]').forEach(x=>x.classList.toggle('on',x===b));call('setMode',b.dataset.v)};
frame.srcdoc=INNER;
</script>`
    : ''
}
</body></html>`;
}

export interface ZipFileEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  encrypted: boolean;
}

/** Full central directory with local-header offsets (whole archive in memory). */
export function listZip(buf: Buffer): ZipFileEntry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out: ZipFileEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    out.push({
      name: buf.subarray(p + 46, p + 46 + nameLen).toString('utf8'),
      method: buf.readUInt16LE(p + 10),
      compressedSize: buf.readUInt32LE(p + 20),
      uncompressedSize: buf.readUInt32LE(p + 24),
      localHeaderOffset: buf.readUInt32LE(p + 42),
      encrypted: (buf.readUInt16LE(p + 8) & 1) === 1,
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** The exocad .html inside a designer output ZIP (first *.html / *.htm entry), or null. */
export function extractHtmlFromZip(buf: Buffer): { name: string; body: Buffer } | null {
  const e = listZip(buf).find(
    (x) =>
      /\.html?$/i.test(x.name) &&
      !x.name.split('/').some((s) => s.startsWith('__MACOSX') || s.startsWith('.')) &&
      !x.encrypted &&
      x.uncompressedSize <= MAX_ZIP_HTML_BYTES,
  );
  if (!e) return null;
  const h = e.localHeaderOffset;
  if (h + 30 > buf.length || buf.readUInt32LE(h) !== 0x04034b50) return null;
  const start = h + 30 + buf.readUInt16LE(h + 26) + buf.readUInt16LE(h + 28);
  const packed = buf.subarray(start, start + e.compressedSize);
  let body: Buffer;
  if (e.method === 0) body = Buffer.from(packed);
  else if (e.method === 8) body = inflateRawSync(packed, { maxOutputLength: MAX_ZIP_HTML_BYTES });
  else return null;
  return { name: e.name.split('/').pop()!, body };
}
