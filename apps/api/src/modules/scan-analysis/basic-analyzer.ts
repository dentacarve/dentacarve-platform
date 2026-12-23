/**
 * In-process "basic" scan pre-check for STL — the fallback when the Python worker
 * isn't configured/reachable (dev without the worker, tests). Same report shape
 * and issue codes as workers/python dd_workers/analyze.py, but only the cheap
 * topology checks: triangles, welded vertices, shells/fragments, boundary loops
 * → holes, non-manifold edges, degenerate faces, resolution, units. Jaw comes
 * from the file name only; no orientation or tooth counting (engine "in-process").
 */
import { parseStl, type Tri } from '../cases/stl';

export interface BasicIssue {
  code: string;
  severity: 'info' | 'warn' | 'error';
  message: string;
  penalty: number;
  data?: Record<string, unknown>;
}

export interface ScanReport {
  version: string;
  engine: string;
  score: number;
  worst: 'ok' | 'warn' | 'error';
  summary: string;
  issues: BasicIssue[];
  mesh: Record<string, unknown>;
  units: { guess: string; factorToMm: number; confidence: string };
  jaw: { value: 'UPPER' | 'LOWER' | 'BOTH' | 'UNKNOWN'; confidence: number; source: string };
  scanType: string;
  toothRegions: number | null;
  orientation?: unknown;
}

const UPPER = /(upper|maxill|oberkiefer|upperjaw)/i;
const LOWER = /(lower|mandib|unterkiefer|lowerjaw)/i;
const BITE = /(bite|buccal|occlusion|registration)/i;

export function jawFromName(name: string): ScanReport['jaw'] {
  const u = UPPER.test(name);
  const l = LOWER.test(name);
  if (u && !l) return { value: 'UPPER', confidence: 0.9, source: 'filename' };
  if (l && !u) return { value: 'LOWER', confidence: 0.9, source: 'filename' };
  if (BITE.test(name)) return { value: 'BOTH', confidence: 0.5, source: 'filename' };
  return { value: 'UNKNOWN', confidence: 0, source: 'none' };
}

export function guessUnits(extent: number, meanEdge: number): ScanReport['units'] {
  if (extent <= 0) return { guess: 'unknown', factorToMm: 1, confidence: 'low' };
  if (extent < 0.5) return { guess: 'm', factorToMm: 1000, confidence: 'medium' };
  if (extent > 1500) return { guess: 'um', factorToMm: 0.001, confidence: 'medium' };
  if (extent < 15 && meanEdge < 0.06) {
    if (extent >= 1.2 && extent <= 3.5)
      return { guess: 'inch', factorToMm: 25.4, confidence: 'low' };
    return { guess: 'cm', factorToMm: 10, confidence: 'medium' };
  }
  if (extent >= 3 && extent <= 160) return { guess: 'mm', factorToMm: 1, confidence: 'high' };
  return { guess: 'mm', factorToMm: 1, confidence: 'low' };
}

class DSU {
  p: Int32Array;
  constructor(n: number) {
    this.p = new Int32Array(n);
    for (let i = 0; i < n; i++) this.p[i] = i;
  }
  find(x: number): number {
    while (this.p[x] !== x) {
      this.p[x] = this.p[this.p[x]!]!;
      x = this.p[x]!;
    }
    return x;
  }
  union(a: number, b: number): void {
    const x = this.find(a);
    const y = this.find(b);
    if (x !== y) this.p[x] = y;
  }
}

export function analyzeTriangles(tris: Tri[], fileName = ''): ScanReport {
  const n = tris.length;
  // Weld vertices on a 1e-5 grid.
  const ids = new Map<string, number>();
  const pos: number[] = [];
  const faces = new Int32Array(n * 3);
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const v = tris[i]![k]!;
      const key = `${Math.round(v[0] * 1e5)},${Math.round(v[1] * 1e5)},${Math.round(v[2] * 1e5)}`;
      let id = ids.get(key);
      if (id === undefined) {
        id = pos.length / 3;
        ids.set(key, id);
        pos.push(v[0], v[1], v[2]);
        min = min.map((m, j) => Math.min(m, v[j]!));
        max = max.map((m, j) => Math.max(m, v[j]!));
      }
      faces[i * 3 + k] = id;
    }
  const nv = pos.length / 3;
  const extents = max.map((m, j) => (n ? m - min[j]! : 0));
  const extent = Math.max(0, ...extents);
  const edgeCount = new Map<string, { c: number; f: number; a: number; b: number }>();
  let degenerate = 0;
  let edgeSum = 0;
  let edgeN = 0;
  let area = 0;
  const dsu = new DSU(n || 1);
  for (let i = 0; i < n; i++) {
    const a = faces[i * 3]!;
    const b = faces[i * 3 + 1]!;
    const c = faces[i * 3 + 2]!;
    const P = (x: number) => [pos[x * 3]!, pos[x * 3 + 1]!, pos[x * 3 + 2]!];
    const [pa, pb, pc] = [P(a), P(b), P(c)];
    const u = pb.map((x, j) => x - pa[j]!);
    const w = pc.map((x, j) => x - pa[j]!);
    const cr = [
      u[1]! * w[2]! - u[2]! * w[1]!,
      u[2]! * w[0]! - u[0]! * w[2]!,
      u[0]! * w[1]! - u[1]! * w[0]!,
    ];
    const ar = 0.5 * Math.hypot(cr[0]!, cr[1]!, cr[2]!);
    area += ar;
    if (ar <= 1e-12 || a === b || b === c || a === c) degenerate++;
    for (const [x, y] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      if (x === y) continue;
      const lo = Math.min(x, y);
      const hi = Math.max(x, y);
      const k = `${lo}:${hi}`;
      const e = edgeCount.get(k);
      if (e) {
        e.c++;
        dsu.union(i, e.f);
      } else {
        edgeCount.set(k, { c: 1, f: i, a: lo, b: hi });
        const pl = P(lo);
        const ph = P(hi);
        edgeSum += Math.hypot(pl[0]! - ph[0]!, pl[1]! - ph[1]!, pl[2]! - ph[2]!);
        edgeN++;
      }
    }
  }
  const meanEdge = edgeN ? edgeSum / edgeN : 0;
  const units = guessUnits(extent, meanEdge);
  const mm = units.factorToMm;
  let nonManifold = 0;
  // Boundary loops: union boundary edges by vertex.
  const bdsu = new DSU(nv || 1);
  const bVerts = new Set<number>();
  const bEdges: { a: number; b: number; f: number }[] = [];
  for (const e of edgeCount.values()) {
    if (e.c > 2) nonManifold++;
    if (e.c === 1) {
      bdsu.union(e.a, e.b);
      bVerts.add(e.a);
      bEdges.push(e);
    }
  }
  const shellSize = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = dsu.find(i);
    shellSize.set(r, (shellSize.get(r) ?? 0) + 1);
  }
  const significant = new Set([...shellSize].filter(([, s]) => s >= 0.01 * n).map(([r]) => r));
  const fragments = shellSize.size - significant.size;
  const loops = new Map<number, { per: number; shell: number }>();
  for (const e of bEdges) {
    const r = bdsu.find(e.a);
    const L = loops.get(r) ?? { per: 0, shell: dsu.find(e.f) };
    const pa = [pos[e.a * 3]!, pos[e.a * 3 + 1]!, pos[e.a * 3 + 2]!];
    const pb = [pos[e.b * 3]!, pos[e.b * 3 + 1]!, pos[e.b * 3 + 2]!];
    L.per += Math.hypot(pa[0]! - pb[0]!, pa[1]! - pb[1]!, pa[2]! - pb[2]!);
    loops.set(r, L);
  }
  const byShell = new Map<number, number[]>();
  for (const L of loops.values())
    if (significant.has(L.shell))
      byShell.set(L.shell, [...(byShell.get(L.shell) ?? []), L.per * mm]);
  const holes: { diameterMm: number; perimeterMm: number }[] = [];
  for (const pers of byShell.values()) {
    pers.sort((x, y) => y - x);
    for (const p of pers.slice(1))
      if (p >= 1) holes.push({ diameterMm: +(p / Math.PI).toFixed(2), perimeterMm: +p.toFixed(2) });
  }
  holes.sort((x, y) => y.diameterMm - x.diameterMm);

  const issues: BasicIssue[] = [];
  const edgeMm = meanEdge * mm;
  if (n < 5000)
    issues.push({
      code: 'LOW_TRIANGLE_COUNT',
      severity: 'warn',
      penalty: 20,
      message: `Only ${n.toLocaleString('en')} triangles — this looks like a decimated or low-resolution export. Send the full-resolution scan.`,
    });
  if (edgeMm > 1.0)
    issues.push({
      code: 'LOW_RESOLUTION',
      severity: 'error',
      penalty: 30,
      message: `Scan resolution is coarse (average edge ${edgeMm.toFixed(2)} mm). Margins can't be traced reliably; export at full resolution.`,
    });
  else if (edgeMm > 0.6)
    issues.push({
      code: 'LOW_RESOLUTION',
      severity: 'warn',
      penalty: 15,
      message: `Scan resolution is on the low side (average edge ${edgeMm.toFixed(2)} mm).`,
    });
  if (holes.length) {
    const big = holes.filter((h) => h.diameterMm >= 3).length;
    issues.push({
      code: 'HOLES',
      severity: big || holes.length >= 5 ? 'error' : 'warn',
      penalty: Math.min(40, 8 * holes.length + 7 * big),
      message: `Scan has ${holes.length} hole${holes.length === 1 ? '' : 's'} (largest ≈${holes[0]!.diameterMm.toFixed(1)} mm across). Ask for a rescan if any is on the margin.`,
      data: { holes: holes.slice(0, 20) },
    });
  }
  if (nonManifold)
    issues.push({
      code: 'NON_MANIFOLD_EDGES',
      severity: 'warn',
      penalty: Math.min(15, 3 + Math.floor(nonManifold / 10)),
      message: `${nonManifold} non-manifold edge${nonManifold === 1 ? '' : 's'} (overlapping or folded surface). Usually a scanner stitching artefact.`,
    });
  if (degenerate) {
    const share = degenerate / Math.max(1, n);
    issues.push({
      code: 'DEGENERATE_FACES',
      severity: share > 0.001 ? 'warn' : 'info',
      penalty: share > 0.01 ? 10 : share > 0.001 ? 5 : 1,
      message: `${degenerate} zero-area triangle${degenerate === 1 ? '' : 's'} (removed in the prep copy).`,
    });
  }
  if (fragments)
    issues.push({
      code: 'LOOSE_FRAGMENTS',
      severity: fragments < 5 ? 'info' : 'warn',
      penalty: Math.min(10, 2 * fragments),
      message: `${fragments} loose fragment${fragments === 1 ? '' : 's'} of scan debris (removed in the prep copy).`,
    });
  if (units.guess !== 'mm')
    issues.push({
      code: 'UNITS',
      severity: 'warn',
      penalty: 10,
      message: `File seems to be in ${units.guess}, not millimetres (size ${+extent.toPrecision(3)}). Confirm with the clinic.`,
      data: { unit: units.guess, factorToMm: units.factorToMm },
    });
  else if (units.confidence === 'low')
    issues.push({
      code: 'UNITS',
      severity: 'warn',
      penalty: 10,
      message: `Unusual size for a dental scan (${extent.toFixed(0)} mm across). Check the units and that this is the right file.`,
    });
  const jaw = jawFromName(fileName);
  if (jaw.value === 'UNKNOWN')
    issues.push({
      code: 'JAW_UNKNOWN',
      severity: 'info',
      penalty: 0,
      message: "Couldn't tell upper from lower; make sure the file is in the right slot.",
    });

  const score = Math.max(0, Math.min(100, 100 - issues.reduce((s, i) => s + i.penalty, 0)));
  const worst = issues.some((i) => i.severity === 'error')
    ? 'error'
    : issues.some((i) => i.severity === 'warn')
      ? 'warn'
      : 'ok';
  const summary =
    worst === 'ok'
      ? 'Scan looks good.'
      : (worst === 'error'
          ? 'Scan has problems that may need a rescan: '
          : 'Scan is usable with minor issues: ') +
        issues
          .filter((i) => i.severity !== 'info')
          .map((i) => i.message.split(/\.(?=\s|$)/)[0])
          .join('; ')
          .slice(0, 400);
  const extentMm = extent * mm;
  return {
    version: '1.0',
    engine: 'in-process',
    score,
    worst,
    summary,
    issues,
    mesh: {
      triangles: n,
      vertices: nv,
      shells: significant.size,
      fragments,
      boundaryLoops: loops.size,
      holes: holes.length,
      nonManifoldEdges: nonManifold,
      degenerateFaces: degenerate,
      watertight: bEdges.length === 0 && nonManifold === 0,
      meanEdgeMm: +edgeMm.toFixed(4),
      trianglesPerMm2: area > 0 ? +(n / (area * mm * mm)).toFixed(2) : 0,
      surfaceAreaMm2: +(area * mm * mm).toFixed(1),
      extentsMm: extents.map((e) => +(e * mm).toFixed(2)),
    },
    units,
    jaw,
    scanType: extentMm < 20 ? 'SINGLE_TOOTH' : extentMm >= 45 ? 'FULL_ARCH' : 'QUADRANT',
    toothRegions: null,
  };
}

export function analyzeStl(buf: Buffer, fileName: string): ScanReport {
  return analyzeTriangles(parseStl(buf), fileName);
}
