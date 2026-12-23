"""Procedural crown-like meshes for tests and benchmarks (no patient data anywhere).

``crown()`` is a solid of revolution with an anatomic-ish outer surface (bulge at the height
of contour + 4 cusps) and an inner cavity open at the bottom (the intaglio), joined by a flat
margin ring. Face labels: 0 = outer anatomy, 1 = intaglio, 2 = margin ring (underside).
"""
from __future__ import annotations

from typing import Tuple

import numpy as np
import trimesh

OUTER, INNER, MARGIN = 0, 1, 2

H, HI, R, RI = 7.0, 5.0, 4.0, 3.0


def _r_outer(z: np.ndarray) -> np.ndarray:
    t = np.clip(z / H, 0, 1)
    return (R + 0.6 * np.sin(np.pi * t * 0.9)) * np.sqrt(np.clip(1 - t**2.5, 0, 1))


def _r_inner(z: np.ndarray) -> np.ndarray:
    t = np.clip(z / HI, 0, 1)
    return RI * (1 - 0.15 * t) * np.sqrt(np.clip(1 - t**2, 0, 1))


def crown(profile_points: int = 60, sections: int = 64) -> Tuple[trimesh.Trimesh, np.ndarray]:
    zo = H * (1 - np.cos(np.linspace(0, np.pi / 2, profile_points))) ** 0.7  # denser near top
    zo = np.sort(zo)[::-1]  # top -> margin
    outer = np.column_stack([_r_outer(zo), zo])
    outer[0, 0] = 0.0
    zi = np.linspace(0, HI, profile_points)
    inner = np.column_stack([_r_inner(zi), zi])
    inner[-1, 0] = 0.0
    margin = np.column_stack([np.linspace(R, RI, 4)[1:-1], np.zeros(2)])
    profile = np.vstack([outer, margin, inner])  # top-outer -> margin -> inner-top (closed by axis)
    m = trimesh.creation.revolve(profile, sections=sections)
    m.merge_vertices()
    m.update_faces(m.nondegenerate_faces())
    m.remove_unreferenced_vertices()
    if m.volume < 0:
        m.invert()
    # cusps: lift the occlusal part of the outer surface with a 4-lobe pattern
    v = m.vertices.copy()
    r = np.hypot(v[:, 0], v[:, 1])
    theta = np.arctan2(v[:, 1], v[:, 0])
    is_outer = (r > _r_inner(v[:, 2]) + 0.3) | (v[:, 2] > HI + 0.2)
    lift = 0.5 * np.cos(4 * theta) * np.clip((v[:, 2] - 4.5) / (H - 4.5), 0, 1) ** 2 * (r / R)
    v[is_outer, 2] += lift[is_outer]
    m.vertices = v
    labels = label_faces(m)
    return m, labels


def label_faces(m: trimesh.Trimesh) -> np.ndarray:
    c = m.triangles_center
    r = np.hypot(c[:, 0], c[:, 1])
    z = c[:, 2]
    labels = np.full(len(c), OUTER)
    mid = 0.5 * (_r_inner(z) + _r_outer(z))
    labels[(z < HI) & (r < mid) & (z > 1e-3)] = INNER
    labels[(np.abs(z) < 1e-3) & (m.face_normals[:, 2] < -0.9)] = MARGIN
    return labels


def bridge() -> Tuple[trimesh.Trimesh, np.ndarray]:
    """Two abutment crowns + an (unconnected) ovoid pontic. Pontic faces labelled OUTER."""
    a, la = crown()
    b, lb = crown()
    a.apply_translation([-9.0, 0, 0])
    b.apply_translation([9.0, 0, 0])
    p = trimesh.creation.icosphere(subdivisions=3, radius=1.0)
    p.apply_scale([3.5, 3.5, 3.0])
    p.apply_translation([0, 0, 4.0])
    m = trimesh.util.concatenate([a, b, p])
    labels = np.concatenate([la, lb, np.full(len(p.faces), OUTER)])
    return m, labels


def solid_block() -> trimesh.Trimesh:
    """A closed solid with no cavity (tests the never-watertight fallback)."""
    return trimesh.creation.box(extents=[8, 8, 6])


def random_rotation(seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    q = rng.normal(size=4)
    q /= np.linalg.norm(q)
    return trimesh.transformations.quaternion_matrix(q)


# ---------------------------------------------------------------- intraoral-scan-like arches
ARCH_K = 35.0 / 625.0  # y = 40 - k x^2 passes (±25, 5)


def _arch_curve(n: int = 1500) -> np.ndarray:
    x = np.linspace(-26.0, 26.0, n)
    return np.column_stack([x, 40.0 - ARCH_K * x**2])


def dental_arch(jaw: str = "lower", teeth: int = 14, res: float = 0.3, band: float = 6.0) -> trimesh.Trimesh:
    """Open heightfield surface shaped like an intraoral arch scan, occlusal side = +Z, anterior = +Y.

    ``jaw='lower'`` keeps a U-shaped band (tongue space empty); ``'upper'`` also keeps the palate
    (a vault receding away from the occlusal plane) inside the U. Each tooth is a smooth bump
    along the arch, so the profile has ``teeth`` clear peaks. Units: millimetres.
    """
    from scipy.spatial import cKDTree

    xs = np.arange(-32.0, 32.0 + 1e-9, res)
    ys = np.arange(-2.0, 48.0 + 1e-9, res)
    gx, gy = np.meshgrid(xs, ys)
    pts = np.column_stack([gx.ravel(), gy.ravel()])
    curve = _arch_curve()
    seg = np.linalg.norm(np.diff(curve, axis=0), axis=1)
    s_curve = np.concatenate([[0.0], np.cumsum(seg)])
    d, idx = cKDTree(curve).query(pts)
    s = s_curve[idx]
    length = s_curve[-1]
    # Teeth centred along the usable arch length, molars to molars.
    margin = 4.0
    centers = np.linspace(margin, length - margin, teeth)
    z = 2.0 * np.clip(1 - (d / band) ** 2, 0, 1)  # gum ridge
    for c in centers:
        z = z + 6.0 * np.exp(-(((s - c) / 2.0) ** 2) - (d / 3.2) ** 2)
    inside = (pts[:, 1] < 40.0 - ARCH_K * pts[:, 0] ** 2) & (pts[:, 1] > 6.0)
    keep = d < band
    if jaw == "upper":
        palate = inside & ~keep
        z = np.where(palate, -8.0 * (1 - np.exp(-(((d - band) / 6.0) ** 2))), z)
        keep = keep | palate
    keep &= (s > 0.5) & (s < length - 0.5)
    ny, nx = gx.shape
    vid = np.arange(ny * nx).reshape(ny, nx)
    a, b, c_, d_ = vid[:-1, :-1].ravel(), vid[:-1, 1:].ravel(), vid[1:, :-1].ravel(), vid[1:, 1:].ravel()
    faces = np.vstack([np.column_stack([a, b, d_]), np.column_stack([a, d_, c_])])
    faces = faces[keep[faces].all(axis=1)]
    verts = np.column_stack([pts, z])
    m = trimesh.Trimesh(verts, faces, process=False)
    m.remove_unreferenced_vertices()
    return m


def punch_holes(m: trimesh.Trimesh, centers_xy, radius: float = 1.2) -> trimesh.Trimesh:
    """Delete faces within ``radius`` of each (x, y) centre: interior holes like missing scan data."""
    tc = m.triangles_center[:, :2]
    drop = np.zeros(len(m.faces), dtype=bool)
    for cx, cy in centers_xy:
        drop |= np.hypot(tc[:, 0] - cx, tc[:, 1] - cy) < radius
    out = trimesh.Trimesh(m.vertices.copy(), m.faces[~drop], process=False)
    out.remove_unreferenced_vertices()
    return out


def with_defects(m: trimesh.Trimesh, fragments: int = 0, degenerate: int = 0, non_manifold: int = 0) -> trimesh.Trimesh:
    """Append loose fragments, zero-area faces and fins sharing an existing edge (non-manifold)."""
    v = [m.vertices.copy()]
    f = [m.faces.copy()]
    n = len(m.vertices)
    lo = m.bounds[0]
    for i in range(fragments):
        t = trimesh.creation.icosphere(subdivisions=1, radius=0.4)
        t.apply_translation(lo + np.array([-5.0 - 2 * i, -5.0, 0.0]))
        v.append(t.vertices)
        f.append(t.faces + n)
        n += len(t.vertices)
    for i in range(degenerate):
        p = m.vertices[i * 7 % len(m.vertices)]
        v.append(np.array([p, p + [1e-9, 0, 0], p + [2e-9, 0, 0]]))
        f.append(np.array([[n, n + 1, n + 2]]))
        n += 3
    edges = m.edges_unique
    for i in range(non_manifold):
        e = edges[(i * 97) % len(edges)]
        apex = m.vertices[e].mean(axis=0) + [0, 0, 3.0]
        v.append(apex[None, :])
        f.append(np.array([[e[0], e[1], n]]))
        n += 1
    return trimesh.Trimesh(np.vstack(v), np.vstack(f), process=False)
