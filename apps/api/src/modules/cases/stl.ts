/**
 * Minimal STL helpers (no deps):
 *  - parse binary/ASCII STL triangles;
 *  - write binary STL;
 *  - make a PROTECTED preview copy: watermark header + small deterministic
 *    vertex perturbation so the preview is not the manufacturable file (BR-01);
 *  - procedurally generate a small molar-crown-like mesh for fixtures/demo.
 */
export type Vec3 = [number, number, number];
export type Tri = [Vec3, Vec3, Vec3];

export function parseStl(buf: Buffer): Tri[] {
  if (buf.length >= 84) {
    const n = buf.readUInt32LE(80);
    if (84 + n * 50 === buf.length) {
      const tris: Tri[] = [];
      for (let i = 0; i < n; i++) {
        const o = 84 + i * 50 + 12;
        const v = (k: number): Vec3 => [
          buf.readFloatLE(o + k * 12),
          buf.readFloatLE(o + k * 12 + 4),
          buf.readFloatLE(o + k * 12 + 8),
        ];
        tris.push([v(0), v(1), v(2)]);
      }
      return tris;
    }
  }
  const text = buf.toString('utf8');
  if (!/^\s*solid/i.test(text)) throw new Error('Not an STL file');
  const verts = [...text.matchAll(/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g)].map(
    (m) => [Number(m[1]), Number(m[2]), Number(m[3])] as Vec3,
  );
  const tris: Tri[] = [];
  for (let i = 0; i + 2 < verts.length; i += 3)
    tris.push([verts[i]!, verts[i + 1]!, verts[i + 2]!]);
  if (tris.length === 0) throw new Error('STL has no triangles');
  return tris;
}

function normal([a, b, c]: Tri): Vec3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: Vec3 = [
    u[1]! * v[2]! - u[2]! * v[1]!,
    u[2]! * v[0]! - u[0]! * v[2]!,
    u[0]! * v[1]! - u[1]! * v[0]!,
  ];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

export function writeStl(tris: Tri[], header: string): Buffer {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write(header.slice(0, 80).padEnd(80, ' '), 0, 'ascii');
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + i * 50;
    const n = normal(t);
    [n, ...t].forEach((v, k) => {
      buf.writeFloatLE(v[0], o + k * 12);
      buf.writeFloatLE(v[1], o + k * 12 + 4);
      buf.writeFloatLE(v[2], o + k * 12 + 8);
    });
  });
  return buf;
}

/** Deterministic hash noise in [-1, 1] per vertex position (shared vertices move together). */
function noise(v: Vec3, seed: number): number {
  const s = Math.sin(v[0] * 12.9898 + v[1] * 78.233 + v[2] * 37.719 + seed) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Protected preview: watermark header + ~amplitude mm perturbation (not manufacturable). */
export function makePreviewStl(
  source: Buffer,
  watermark: string,
  amplitudeMm = 0.05,
  seed = 7,
): Buffer {
  const tris = parseStl(source).map(
    (t) =>
      t.map((v) => {
        const d = noise(v, seed) * amplitudeMm;
        return [v[0] + d, v[1] + d * 0.5, v[2] - d] as Vec3;
      }) as Tri,
  );
  return writeStl(tris, `PREVIEW - not for manufacture | ${watermark}`);
}

/** Small molar-crown-like mesh (~10 mm), closed, ~1.1k triangles. */
export function generateToothStl(opts: { seed?: number; header?: string } = {}): Buffer {
  const seed = opts.seed ?? 1;
  const rings = 24;
  const segs = 24;
  const pt = (i: number, j: number): Vec3 => {
    const v = i / rings; // 0 bottom .. 1 top
    const a = (j / segs) * Math.PI * 2;
    const theta = v * Math.PI;
    let r = Math.sin(theta) * 5;
    let z = -Math.cos(theta) * 4 + 4;
    // flatten occlusal table and add 4 cusps
    if (v > 0.55) {
      const cusp = 0.9 * Math.pow(Math.max(0, Math.cos(2 * a + seed * 0.3)), 3) * (v - 0.55) * 2.2;
      z = Math.min(z, 7) + cusp;
      r *= 1.05;
    }
    // slight oval (mesio-distal wider) and waist at cervical line
    const rx = r * 1.1 * (v < 0.2 ? 0.85 + v * 0.75 : 1);
    const ry = r * 0.95;
    return [Math.cos(a) * rx, Math.sin(a) * ry, z];
  };
  const tris: Tri[] = [];
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < segs; j++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const c = pt(i + 1, j + 1);
      const d = pt(i, j + 1);
      if (i > 0) tris.push([a, c, b]);
      if (i < rings - 1) tris.push([a, d, c]);
    }
  return writeStl(tris, opts.header ?? 'DentaCarve procedural sample tooth (demo fixture)');
}
