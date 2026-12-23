"""Fitting-surface (intaglio) removal.

Convention: ``insertion_axis`` here is the **occlusal-up** direction — the unit vector from the
cavity opening towards the outer anatomy (i.e. opposite to the seating direction). A maxillary
crown exported occlusal-down simply gets an axis pointing down; we estimate it per mesh.

Approach (heuristic, documented accuracy in README):
1. Axis: faces that lie deep inside the convex hull are the cavity (intaglio) plus minor
   concavities (fissures, embrasures). The area x depth^2 weighted mean normal of those faces
   points *out of the opening*; the axis is its negation. After a first visibility pass the
   axis is refined to the normal of a plane fitted through the opening's rim (margin line).
   If there is no meaningful cavity we fall back to +Z (CAD convention) and say so.
2. Visibility: render the mesh from ~50 directions over the upper hemisphere around the axis
   (elevation 0..90 deg, i.e. occlusal and lateral views, never from below). Faces seen from
   at least one of those views are outer anatomy; everything else is only reachable through
   the opening (intaglio, margin underside, pontic tissue side) and is removed.
3. Clean-up: tiny kept islands inside the cavity are dropped, tiny removed holes on the outer
   surface are restored (sampling noise).
4. Guarantee: the result must not contain a closed body. Any connected component that kept
   every face (no cavity) loses its downward-facing lowest 10% band as a fallback.
"""
from __future__ import annotations

from typing import Any, Dict, Optional, Tuple

import numpy as np
import trimesh

from .raster import hemisphere_directions, sample_surface, visible_faces


def _hull_depth(
    mesh: trimesh.Trimesh, max_faces: int = 8000, max_hull_points: int = 4000, seed: int = 0
) -> Tuple[np.ndarray, np.ndarray]:
    """Distance from (a subsample of) face centroids to the convex hull boundary."""
    from scipy.spatial import ConvexHull

    rng = np.random.default_rng(seed)
    verts = mesh.vertices
    if len(verts) > max_hull_points:
        verts = verts[rng.choice(len(verts), max_hull_points, replace=False)]
    hull = ConvexHull(verts)
    eq = hull.equations  # n.x + b <= 0 inside
    fidx = np.arange(len(mesh.faces))
    if len(fidx) > max_faces:
        fidx = rng.choice(fidx, max_faces, replace=False)
    c = mesh.triangles_center[fidx]
    depth = np.full(len(c), np.inf)
    for start in range(0, len(eq), 512):
        e = eq[start : start + 512]
        dist = -(c @ e[:, :3].T + e[:, 3])  # positive inside
        depth = np.minimum(depth, dist.min(axis=1))
    return fidx, np.clip(depth, 0, None)


def estimate_insertion_axis(mesh: trimesh.Trimesh) -> Tuple[np.ndarray, str, float]:
    """Return (axis, source, confidence 0..1)."""
    fidx, depth = _hull_depth(mesh)
    extent = float(np.max(mesh.extents)) or 1.0
    dmax = float(depth.max()) if len(depth) else 0.0
    if dmax < 0.04 * extent:
        return np.array([0.0, 0.0, 1.0]), "fallback-z", 0.0
    deep = depth > 0.35 * dmax
    w = (mesh.area_faces[fidx] * depth**2)[deep]
    v = (mesh.face_normals[fidx][deep] * w[:, None]).sum(axis=0)
    norm = float(np.linalg.norm(v))
    if norm == 0:
        return np.array([0.0, 0.0, 1.0]), "fallback-z", 0.0
    confidence = norm / float(w.sum())  # 1 = all deep faces face the same way
    return -v / norm, "estimated", round(confidence, 3)


def _refine_axis_from_margin(mesh: trimesh.Trimesh, keep: np.ndarray, axis: np.ndarray) -> Optional[np.ndarray]:
    """Fit a plane to the kept/removed boundary (≈ the margin line) and return its normal,
    oriented like ``axis``. None if the boundary is too small or not plane-like."""
    adj = mesh.face_adjacency
    edges = mesh.face_adjacency_edges[keep[adj[:, 0]] != keep[adj[:, 1]]]
    if len(edges) < 12:
        return None
    pts = mesh.vertices[np.unique(edges)]
    c = pts - pts.mean(axis=0)
    evals, evecs = np.linalg.eigh(c.T @ c)
    if evals[0] > 0.05 * evals[1]:  # not flat-ish: keep the hull estimate
        return None
    n = evecs[:, 0]
    if np.dot(n, axis) < 0:
        n = -n
    if np.dot(n, axis) < np.cos(np.radians(30)):
        return None
    return n


def _component_cleanup(mesh: trimesh.Trimesh, keep: np.ndarray, frac: float = 0.01) -> np.ndarray:
    """Drop kept islands / fill removed holes whose area is < frac of the total area."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    adj = mesh.face_adjacency
    areas = mesh.area_faces
    total = areas.sum()
    keep = keep.copy()
    for label in (True, False):
        sel = (keep[adj[:, 0]] == label) & (keep[adj[:, 1]] == label)
        pairs = adj[sel]
        n = len(mesh.faces)
        g = coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(n, n))
        _, comp = connected_components(g, directed=False)
        comp_area = np.bincount(comp, weights=areas * (keep == label), minlength=comp.max() + 1)
        small = (comp_area < frac * total)[comp] & (keep == label)
        keep[small] = not label
    return keep


def classify_fitting_surface(
    mesh: trimesh.Trimesh,
    insertion_axis: Optional[Any] = None,
    n_directions: int = 48,
    min_elevation_deg: float = 0.0,
) -> Tuple[np.ndarray, Dict[str, Any]]:
    """Per-face boolean ``keep`` (True = outer anatomy) + axis info."""
    if insertion_axis is not None:
        axis = np.asarray(insertion_axis, dtype=float)
        if axis.shape != (3,) or not np.isfinite(axis).all() or np.linalg.norm(axis) == 0:
            raise ValueError("insertion_axis must be a non-zero 3-vector")
        axis = axis / np.linalg.norm(axis)
        source, confidence = "provided", 1.0
    else:
        axis, source, confidence = estimate_insertion_axis(mesh)

    samples = sample_surface(mesh)
    keep = visible_faces(mesh, samples, hemisphere_directions(axis, n_directions, min_elevation_deg))
    keep = _component_cleanup(mesh, keep)
    if source == "estimated":
        # second pass: the opening's rim (margin line) gives a sharper axis than the hull
        refined = _refine_axis_from_margin(mesh, keep, axis)
        if refined is not None and np.dot(refined, axis) < np.cos(np.radians(0.5)):
            axis, source = refined, "estimated+margin"
            keep = visible_faces(mesh, samples, hemisphere_directions(axis, n_directions, min_elevation_deg))
            keep = _component_cleanup(mesh, keep)

    # Never hand out a closed body: any connected component that kept every face (no cavity
    # found, or the clean-up refilled it) loses its downward-facing lowest band.
    labels = trimesh.graph.connected_component_labels(mesh.face_adjacency, node_count=len(mesh.faces))
    h = mesh.triangles_center @ axis
    down = mesh.face_normals @ axis < -0.3
    fallback = False
    for comp in np.unique(labels):
        sel = labels == comp
        if not keep[sel].all():
            continue
        hc = h[sel]
        low = sel & (h <= hc.min() + 0.1 * (hc.max() - hc.min())) & down
        if not low.any():
            low = sel & (h == hc.min())
        keep[low] = False
        fallback = True
    info = {
        "insertionAxis": [round(float(x), 4) for x in axis],
        "axisSource": source,
        "axisConfidence": confidence,
        "fallbackUsed": fallback,
    }
    return keep, info


def strip_fitting_surface(
    mesh: trimesh.Trimesh,
    insertion_axis: Optional[Any] = None,
    n_directions: int = 48,
    min_elevation_deg: float = 0.0,
) -> Tuple[trimesh.Trimesh, Dict[str, Any]]:
    """Remove the intaglio / fitting surface. Returns (open outer shell, stats)."""
    keep, info = classify_fitting_surface(mesh, insertion_axis, n_directions, min_elevation_deg)
    areas = mesh.area_faces
    out = mesh.submesh([np.nonzero(keep)[0]], append=True, repair=False)
    out.remove_unreferenced_vertices()
    stats = dict(info)
    stats.update(
        {
            "removedFaces": int((~keep).sum()),
            "removedRatio": round(float((~keep).sum()) / len(keep), 4),
            "removedAreaRatio": round(float(areas[~keep].sum() / areas.sum()), 4),
            "watertight": bool(out.is_watertight),
        }
    )
    return out, stats
