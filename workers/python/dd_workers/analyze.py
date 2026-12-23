"""Automatic scan analysis (pre-check) for intraoral / model scans — no trained model, geometry only.

``analyze_mesh(mesh, filename)`` returns a JSON-able report:

* **mesh quality** – triangles, vertices, shells (significant bodies vs loose fragments), boundary
  loops and *holes* (every boundary loop of a shell except its largest, which is the scan border),
  non-manifold edges, degenerate faces, mean edge length and triangle density (resolution);
* **units sanity** – guesses mm / cm / m / inch / µm from the size and edge length, with the
  factor that converts to millimetres;
* **jaw** – UPPER / LOWER / BOTH / UNKNOWN from (1) file-name hints scanners write
  (``UpperJaw``, ``mandibular``…) and (2) geometry: after orientation, a surface spanning the
  inside of the U (palate) means upper, an empty tongue space means lower; two stacked arches
  facing each other mean both;
* **orientation** – a 4×4 transform that puts the occlusal plane on XY with the teeth pointing +Z,
  anterior towards +Y and the arch centred (``orientation.matrix``, row-major);
* **tooth regions** – a rough count of crowns: peaks of the height profile along the fitted arch;
* **quality score** 0–100 with plain-English ``issues`` ({code, severity, message}).

Everything is heuristic and documented as such: the API treats it as advice to the customer and
designer, never as a gate on its own unless an admin turns blocking on.

``prepare_mesh(mesh, report)`` makes the designer's *prep* copy: scaled to mm, loose fragments and
degenerate/duplicate faces removed, oriented. Holes are deliberately NOT filled (that would invent
anatomy); they are listed in the report instead.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import trimesh

ANALYSIS_VERSION = "1.0"

#: Shells smaller than this share of faces are "loose fragments" (scan debris).
FRAGMENT_FACE_SHARE = 0.01
#: Holes whose perimeter is below this (mm) are scanner noise and not reported.
MIN_HOLE_PERIMETER_MM = 1.0

_UPPER = re.compile(r"(upper|maxill|oberkiefer|\bux\b|_ux|_u[._-]|-u[._-]|_max\b|upperjaw)", re.I)
_LOWER = re.compile(r"(lower|mandib|unterkiefer|\blx\b|_lx|_l[._-]|-l[._-]|_mand\b|lowerjaw)", re.I)
_BITE = re.compile(r"(bite|buccal|occlusion|registration)", re.I)


@dataclass
class Issue:
    code: str
    severity: str  # info | warn | error
    message: str
    penalty: int = 0
    data: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        d = {"code": self.code, "severity": self.severity, "message": self.message, "penalty": self.penalty}
        if self.data:
            d["data"] = self.data
        return d


# ---------------------------------------------------------------- helpers
def _f(x: float, nd: int = 3) -> float:
    return float(round(float(x), nd))


def _unit(v: np.ndarray) -> np.ndarray:
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-12 else v


def _face_shell_labels(mesh: trimesh.Trimesh) -> np.ndarray:
    return trimesh.graph.connected_component_labels(mesh.face_adjacency, node_count=len(mesh.faces))


def _boundary_loops(mesh: trimesh.Trimesh, shell_of_face: np.ndarray) -> List[Dict[str, Any]]:
    """Connected groups of boundary edges (edges used by exactly one face)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    es = mesh.edges_sorted
    uniq, inv, counts = np.unique(es, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    single = counts[inv] == 1
    b_edges = es[single]
    if len(b_edges) == 0:
        return []
    b_face = mesh.edges_face[single]
    verts = np.unique(b_edges)
    remap = -np.ones(len(mesh.vertices), dtype=np.int64)
    remap[verts] = np.arange(len(verts))
    e = remap[b_edges]
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(verts), len(verts)))
    n, lab = connected_components(g, directed=False)
    edge_lab = lab[e[:, 0]]
    lengths = np.linalg.norm(mesh.vertices[b_edges[:, 0]] - mesh.vertices[b_edges[:, 1]], axis=1)
    loops = []
    for i in range(n):
        sel = edge_lab == i
        if not sel.any():
            continue
        pts = mesh.vertices[np.unique(b_edges[sel])]
        loops.append(
            {
                "perimeter": float(lengths[sel].sum()),
                "edges": int(sel.sum()),
                "centroid": pts.mean(axis=0),
                "shell": int(np.bincount(shell_of_face[b_face[sel]]).argmax()),
            }
        )
    return loops


def guess_units(extent: float, mean_edge: float) -> Tuple[str, float, str]:
    """(unit, factor to mm, confidence). Dental scans are 5–120 mm with 0.03–0.6 mm edges."""
    if extent <= 0:
        return "unknown", 1.0, "low"
    if extent < 0.5:
        return "m", 1000.0, "high" if mean_edge < 0.002 else "medium"
    if extent > 1500:
        return "um", 0.001, "medium"
    if extent < 15 and mean_edge < 0.06:
        # cm and inch both fit; inch arches are ~2.4 wide, cm arches ~6.
        if 1.2 <= extent <= 3.5:
            return "inch", 25.4, "low"
        return "cm", 10.0, "medium"
    if 3 <= extent <= 160:
        return "mm", 1.0, "high"
    return "mm", 1.0, "low"


def _occlusal_axis(mesh: trimesh.Trimesh) -> Tuple[np.ndarray, float, str]:
    """Unit vector towards the occlusal side, confidence 0..1, method."""
    area = mesh.area_faces
    total = float(area.sum()) or 1.0
    s = (mesh.face_normals * area[:, None]).sum(axis=0)
    ratio = float(np.linalg.norm(s)) / total
    c = mesh.vertices - mesh.vertices.mean(axis=0)
    _, _, vt = np.linalg.svd(c[:: max(1, len(c) // 20000)], full_matrices=False)
    minor = vt[2]
    if ratio > 0.15:
        # Open scan: outward normals of buccal/lingual walls cancel, occlusal ones add up.
        n = _unit(s)
        # Snap to the thinnest PCA axis when they agree (arches are flat-ish).
        if abs(float(n @ minor)) > 0.8:
            n = minor if float(n @ minor) > 0 else -minor
        return n, min(1.0, ratio * 1.6), "normals"
    # Closed body (stone model with a base): the flat base faces away from the teeth.
    dots = mesh.face_normals @ minor
    up = float(area[dots > 0.95].sum())
    down = float(area[dots < -0.95].sum())
    if max(up, down) < 0.05 * total:
        return minor, 0.2, "pca"
    n = -minor if up > down else minor
    return n, 0.5, "base"


def _frame(z: np.ndarray) -> np.ndarray:
    """3x3 rows x, y, z with z given."""
    ref = np.array([1.0, 0, 0]) if abs(z[0]) < 0.9 else np.array([0, 1.0, 0])
    x = _unit(np.cross(ref, z))
    y = np.cross(z, x)
    return np.vstack([x, y, z])


def _fit_arch(p2: np.ndarray, h: np.ndarray) -> Optional[Dict[str, Any]]:
    """PCA in the occlusal plane + parabola v = a u^2 + b u + c through the high (tooth) points."""
    if len(p2) < 50:
        return None
    mu = p2.mean(axis=0)
    _, _, vt = np.linalg.svd(p2 - mu, full_matrices=False)
    u_ax, v_ax = vt[0], vt[1]
    hi = h >= np.percentile(h, 60)
    q = p2[hi] - mu
    u, v = q @ u_ax, q @ v_ax
    if len(u) < 20 or np.ptp(u) < 1e-6:
        return None
    A = np.column_stack([u**2, u, np.ones_like(u)])
    coef, *_ = np.linalg.lstsq(A, v, rcond=None)
    pred = A @ coef
    ss_res = float(((v - pred) ** 2).sum())
    ss_tot = float(((v - v.mean()) ** 2).sum()) or 1.0
    return {"mu": mu, "u": u_ax, "v": v_ax, "coef": coef, "r2": 1 - ss_res / ss_tot, "span": float(np.ptp(u)), "urange": (float(u.min()), float(u.max()))}


def _tooth_regions(p2: np.ndarray, h: np.ndarray, fit: Dict[str, Any], mm: float) -> int:
    """Peaks of the max-height profile along the arch curve (rough crown count)."""
    from scipy.signal import find_peaks
    from scipy.spatial import cKDTree

    a, b, c = fit["coef"]
    lo, hi = fit["urange"]
    uu = np.linspace(lo, hi, 1500)
    curve = np.column_stack([uu, a * uu**2 + b * uu + c])
    q = p2 - fit["mu"]
    loc = np.column_stack([q @ fit["u"], q @ fit["v"]])
    d, idx = cKDTree(curve).query(loc)
    seg = np.linalg.norm(np.diff(curve, axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])[idx]
    near = d < 5.0 / mm
    if near.sum() < 50:
        return 0
    bin_w = 0.5 / mm
    bins = (s[near] / bin_w).astype(int)
    prof = np.full(bins.max() + 1, np.nan)
    np.fmax.at(prof, bins, h[near])
    ok = ~np.isnan(prof)
    if ok.sum() < 5:
        return 0
    prof = np.interp(np.arange(len(prof)), np.flatnonzero(ok), prof[ok])
    prof = np.convolve(prof, np.ones(3) / 3, mode="same")
    peaks, _ = find_peaks(prof, prominence=1.0 / mm, distance=max(1, int(4.0 / 0.5)))
    return int(len(peaks))


def _palate_covered(p2: np.ndarray, fit: Dict[str, Any], mm: float) -> Optional[float]:
    """Share of probe cells inside the U that hold surface (palate). None when not a U."""
    a, b, c = fit["coef"]
    lo, hi = fit["urange"]
    if abs(a) * (hi - lo) ** 2 < 8.0 / mm:  # too flat for a full arch
        return None
    u0 = -b / (2 * a) if abs(a) > 1e-9 else 0.0
    if not (lo < u0 < hi):
        return None
    v0 = a * u0**2 + b * u0 + c
    v_end = 0.5 * ((a * hi**2 + b * hi + c) + (a * lo**2 + b * lo + c))
    q = p2 - fit["mu"]
    loc = np.column_stack([q @ fit["u"], q @ fit["v"]])
    cell = 1.0 / mm
    occ = set(map(tuple, np.floor(loc / cell).astype(int)))
    probes = []
    for t in np.linspace(0.35, 0.75, 5):
        vv = v0 + (v_end - v0) * t
        # half-width of the U at this depth, keep 9 mm clear of the teeth
        disc = b * b - 4 * a * (c - vv)
        if disc <= 0:
            continue
        r = math.sqrt(disc) / (2 * abs(a))
        for w in np.linspace(-1, 1, 5):
            uu = u0 + w * max(0.0, r - 9.0 / mm)
            if abs(uu - u0) <= r - 9.0 / mm + 1e-9:
                probes.append((uu, vv))
    if len(probes) < 5:
        return None
    hit = sum((int(math.floor(pu / cell)), int(math.floor(pv / cell))) in occ for pu, pv in probes)
    return hit / len(probes)


# ---------------------------------------------------------------- main entry
def analyze_mesh(mesh: trimesh.Trimesh, filename: str = "") -> Dict[str, Any]:
    m = mesh.copy()
    m.merge_vertices()
    tri = int(len(m.faces))
    area_f = m.area_faces
    mean_area = float(area_f.mean()) if tri else 0.0
    degenerate = int((area_f <= max(1e-14, mean_area * 1e-6)).sum())
    es = m.edges_sorted
    es = es[es[:, 0] != es[:, 1]]  # collapsed edges of zero-area faces
    _, counts = np.unique(es, axis=0, return_counts=True)
    non_manifold = int((counts > 2).sum())
    edge_len = float(np.linalg.norm(m.vertices[es[:, 0]] - m.vertices[es[:, 1]], axis=1).mean()) if tri else 0.0
    extent_v = m.extents if tri else np.zeros(3)
    extent = float(np.max(extent_v))
    unit, to_mm, unit_conf = guess_units(extent, edge_len)

    shell_of_face = _face_shell_labels(m)
    shell_sizes = np.bincount(shell_of_face)
    significant = [i for i, n in enumerate(shell_sizes) if n >= FRAGMENT_FACE_SHARE * tri]
    shell_area = np.bincount(shell_of_face, weights=area_f)
    fragments = int(sum(1 for i in range(len(shell_sizes)) if i not in significant and shell_area[i] > 1e-12))
    loops = _boundary_loops(m, shell_of_face)

    # Orientation from the largest shell.
    main = int(shell_sizes.argmax())
    body = m.submesh([np.flatnonzero(shell_of_face == main)], append=True)
    z_ax, z_conf, z_method = _occlusal_axis(body)
    R = _frame(z_ax)
    local = (m.vertices - body.vertices.mean(axis=0)) @ R.T
    body_local = (body.vertices - body.vertices.mean(axis=0)) @ R.T
    p2, h = body_local[:, :2], body_local[:, 2]
    fit = _fit_arch(p2, h)
    anterior_sign = 0
    tooth_regions = 0
    palate = None
    if fit is not None:
        a = fit["coef"][0]
        anterior_sign = 1 if a < 0 else -1  # vertex of the U = anterior
        tooth_regions = _tooth_regions(p2, h, fit, to_mm)
        palate = _palate_covered(p2, fit, to_mm)
        # Rotate in-plane: u -> X, anterior v -> +Y.
        ux = np.array([fit["u"][0], fit["u"][1], 0.0])
        vy = np.array([fit["v"][0], fit["v"][1], 0.0]) * anterior_sign
        if np.cross(ux, vy)[2] < 0:
            ux = -ux
        R = np.vstack([ux, vy, [0, 0, 1.0]]) @ R

    # Final transform: rotate, centre in XY, occlusal (cusp) level at z = 0, scale to mm.
    rot = (m.vertices - body.vertices.mean(axis=0)) @ R.T
    body_rot = (body.vertices - body.vertices.mean(axis=0)) @ R.T
    shift = np.array([-body_rot[:, 0].mean(), -body_rot[:, 1].mean(), -np.percentile(body_rot[:, 2], 98)])
    T = np.eye(4)
    T[:3, :3] = R * to_mm
    T[:3, 3] = (shift - body.vertices.mean(axis=0) @ R.T) * to_mm
    del local, rot

    # Jaw
    jaw, jaw_conf, jaw_source = "UNKNOWN", 0.0, "none"
    base = filename.rsplit("/", 1)[-1]
    if _UPPER.search(base) and not _LOWER.search(base):
        jaw, jaw_conf, jaw_source = "UPPER", 0.9, "filename"
    elif _LOWER.search(base) and not _UPPER.search(base):
        jaw, jaw_conf, jaw_source = "LOWER", 0.9, "filename"
    if len(significant) >= 2:
        cents = []
        for sidx in significant[:2]:
            sub = m.submesh([np.flatnonzero(shell_of_face == sidx)], append=True)
            n_i, _, _ = _occlusal_axis(sub)
            cents.append((sub.vertices.mean(axis=0), n_i, len(sub.faces)))
        (c1, n1, f1), (c2, n2, f2) = cents
        sep = float(abs((c2 - c1) @ z_ax)) * to_mm
        facing = float(n1 @ n2) < -0.5
        if sep > 4.0 and facing and min(f1, f2) > 0.25 * max(f1, f2):
            jaw, jaw_conf, jaw_source = "BOTH", 0.8, "geometry"
    if jaw_source == "none" and palate is not None:
        if palate >= 0.6:
            jaw, jaw_conf, jaw_source = "UPPER", 0.6, "geometry"
        elif palate <= 0.2:
            jaw, jaw_conf, jaw_source = "LOWER", 0.55, "geometry"
    if jaw_source == "none" and _BITE.search(base):
        jaw, jaw_conf, jaw_source = "BOTH", 0.5, "filename"

    span_mm = (fit["span"] if fit else extent) * to_mm
    scan_type = "UNKNOWN"
    if extent * to_mm < 20:
        scan_type = "SINGLE_TOOTH"
    elif fit is not None and span_mm >= 38 and palate is not None:
        scan_type = "FULL_ARCH"
    elif extent * to_mm >= 20:
        scan_type = "QUADRANT"

    surface_mm2 = float(area_f.sum()) * to_mm**2
    density = tri / surface_mm2 if surface_mm2 > 0 else 0.0
    edge_mm = edge_len * to_mm

    # Holes: all loops of a shell except its longest (the scan border); closed shells have none.
    holes = []
    by_shell: Dict[int, List[Dict[str, Any]]] = {}
    for lp in loops:
        if lp["shell"] in significant:
            by_shell.setdefault(lp["shell"], []).append(lp)
    zmin, zmax = float(np.percentile(h, 2)), float(np.percentile(h, 98))
    for sh, lps in by_shell.items():
        lps.sort(key=lambda x: -x["perimeter"])
        for lp in lps[1:]:
            per = lp["perimeter"] * to_mm
            if per < MIN_HOLE_PERIMETER_MM:
                continue
            hz = float((lp["centroid"] - body.vertices.mean(axis=0)) @ z_ax)
            rel = (hz - zmin) / (zmax - zmin) if zmax > zmin else 0.5
            region = "occlusal" if rel > 0.7 else ("gingival / scan edge" if rel < 0.3 else "axial wall / margin area")
            holes.append({"diameterMm": _f(per / math.pi, 2), "perimeterMm": _f(per, 2), "region": region})
    holes.sort(key=lambda x: -x["diameterMm"])

    issues: List[Issue] = []
    if tri < 5000:
        issues.append(Issue("LOW_TRIANGLE_COUNT", "warn", f"Only {tri:,} triangles — this looks like a decimated or low-resolution export. Send the full-resolution scan.", 20))
    if edge_mm > 1.0:
        issues.append(Issue("LOW_RESOLUTION", "error", f"Scan resolution is coarse (average edge {edge_mm:.2f} mm). Margins can't be traced reliably; export at full resolution.", 30))
    elif edge_mm > 0.6:
        issues.append(Issue("LOW_RESOLUTION", "warn", f"Scan resolution is on the low side (average edge {edge_mm:.2f} mm).", 15))
    if holes:
        big = [x for x in holes if x["diameterMm"] >= 3.0]
        margin = [x for x in holes if x["region"] == "axial wall / margin area"]
        where = f", {len(margin)} on the axial wall / margin area" if margin else ""
        msg = (
            f"Scan has {len(holes)} hole{'s' if len(holes) != 1 else ''} (largest ≈{holes[0]['diameterMm']:.1f} mm across){where}. "
            + ("Ask for a rescan if any is on the margin." if margin or big else "Check they are away from the preparation.")
        )
        pen = min(40, 8 * len(holes) + 7 * len(big))
        issues.append(Issue("HOLES", "error" if (big or len(holes) >= 5) else "warn", msg, pen, {"holes": holes[:20]}))
    if non_manifold:
        issues.append(Issue("NON_MANIFOLD_EDGES", "warn", f"{non_manifold} non-manifold edge{'s' if non_manifold != 1 else ''} (overlapping or folded surface). Usually a scanner stitching artefact.", min(15, 3 + non_manifold // 10)))
    if degenerate:
        share = degenerate / max(1, tri)
        issues.append(Issue("DEGENERATE_FACES", "warn" if share > 0.001 else "info", f"{degenerate} zero-area triangle{'s' if degenerate != 1 else ''} (removed in the prep copy).", 10 if share > 0.01 else (5 if share > 0.001 else 1)))
    if fragments:
        issues.append(Issue("LOOSE_FRAGMENTS", "info" if fragments < 5 else "warn", f"{fragments} loose fragment{'s' if fragments != 1 else ''} of scan debris (removed in the prep copy).", min(10, 2 * fragments)))
    if len(significant) > 1 and jaw != "BOTH":
        issues.append(Issue("MULTIPLE_BODIES", "info", f"File contains {len(significant)} separate bodies; check it isn't several scans merged by mistake.", 3))
    if unit != "mm":
        issues.append(Issue("UNITS", "warn", f"File seems to be in {unit}, not millimetres (size {extent:g}). The prep copy is scaled ×{to_mm:g}; confirm with the clinic.", 10, {"unit": unit, "factorToMm": to_mm}))
    elif unit_conf == "low":
        issues.append(Issue("UNITS", "warn", f"Unusual size for a dental scan ({extent:.0f} mm across). Check the units and that this is the right file.", 10))
    if jaw == "UNKNOWN":
        issues.append(Issue("JAW_UNKNOWN", "info", "Couldn't tell upper from lower; make sure the file is in the right slot.", 0))
    if z_conf < 0.35:
        issues.append(Issue("ORIENTATION_UNCERTAIN", "info", "Occlusal direction is uncertain; the designer should check the orientation.", 2))

    score = max(0, min(100, 100 - sum(i.penalty for i in issues)))
    worst = "error" if any(i.severity == "error" for i in issues) else ("warn" if any(i.severity == "warn" for i in issues) else "ok")
    summary = (
        "Scan looks good." if worst == "ok" else
        ("Scan has problems that may need a rescan: " if worst == "error" else "Scan is usable with minor issues: ")
        + "; ".join(re.split(r"\.(?=\s|$)", i.message)[0] for i in issues if i.severity in ("error", "warn"))[:400]
    )
    return {
        "version": ANALYSIS_VERSION,
        "engine": "dd-workers",
        "score": int(score),
        "worst": worst,
        "summary": summary,
        "issues": [i.to_dict() for i in issues],
        "mesh": {
            "triangles": tri,
            "vertices": int(len(m.vertices)),
            "shells": int(len(significant)),
            "fragments": fragments,
            "boundaryLoops": len(loops),
            "holes": len(holes),
            "nonManifoldEdges": non_manifold,
            "degenerateFaces": degenerate,
            "watertight": bool(m.is_watertight),
            "meanEdgeMm": _f(edge_mm, 4),
            "trianglesPerMm2": _f(density, 2),
            "surfaceAreaMm2": _f(surface_mm2, 1),
            "extentsMm": [_f(x * to_mm, 2) for x in extent_v],
        },
        "units": {"guess": unit, "factorToMm": to_mm, "confidence": unit_conf},
        "jaw": {"value": jaw, "confidence": _f(jaw_conf, 2), "source": jaw_source, "palateCoverage": None if palate is None else _f(palate, 2)},
        "scanType": scan_type,
        "toothRegions": tooth_regions,
        "orientation": {
            "matrix": [[_f(x, 6) for x in row] for row in T.tolist()],
            "occlusalAxis": [_f(x, 4) for x in z_ax],
            "confidence": _f(z_conf, 2),
            "method": z_method,
            "archFitR2": None if fit is None else _f(fit["r2"], 3),
        },
    }


def prepare_mesh(mesh: trimesh.Trimesh, report: Dict[str, Any]) -> trimesh.Trimesh:
    """Designer prep copy: no fragments, no degenerate/duplicate faces, in mm, oriented."""
    m = mesh.copy()
    m.merge_vertices()
    labels = _face_shell_labels(m)
    sizes = np.bincount(labels)
    keep = sizes[labels] >= FRAGMENT_FACE_SHARE * len(m.faces)
    m.update_faces(keep)
    m.update_faces(m.nondegenerate_faces(height=1e-9))
    m.update_faces(m.unique_faces())
    m.remove_unreferenced_vertices()
    T = np.array(report["orientation"]["matrix"], dtype=float)
    m.apply_transform(T)
    return m
