"""Tiny orthographic depth-buffer "renderer" in numpy.

Used for exterior visibility (fitting-surface removal) and for projecting the watermark onto
the surface. No GPU, no embree/rtree: the surface is sampled into points (area-uniform, with
every face contributing at least its centroid), the points are splatted into a max-height
buffer per view direction, and a face counts as visible from that direction if it faces the
viewer and one of its samples is (within a slope-aware tolerance) the front-most surface.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Tuple

import numpy as np
import trimesh


def orthonormal_basis(d: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    d = d / np.linalg.norm(d)
    helper = np.array([1.0, 0.0, 0.0]) if abs(d[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
    u = np.cross(d, helper)
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    return u, w


@dataclass
class SurfaceSamples:
    points: np.ndarray  # (P, 3)
    face_index: np.ndarray  # (P,)
    pixel: float  # buffer pixel size in mesh units


def sample_surface(
    mesh: trimesh.Trimesh, max_samples: int = 1_500_000, max_pixels: int = 1024, min_pixel_from_edges: bool = True
) -> SurfaceSamples:
    """Centroid of every face + extra deterministic samples on faces larger than ~(pixel/2)^2.

    ``min_pixel_from_edges`` keeps the pixel >= 1.5x the median edge (cheap for visibility);
    the watermark turns it off to get a finer height map on coarse meshes."""
    extent = float(np.max(mesh.extents)) or 1.0
    edges = mesh.edges_unique_length
    median_edge = float(np.median(edges)) if len(edges) else extent / 100
    total_area = float(mesh.area) or 1.0
    pixel = max(1.5 * median_edge if min_pixel_from_edges else 0.0, extent / max_pixels)
    # keep the extra samples under budget: total_area / (pixel/2)^2 <= max_samples - F
    budget = max(max_samples - len(mesh.faces), max_samples // 4)
    pixel = max(pixel, 2.0 * np.sqrt(total_area / budget))
    spacing2 = (pixel / 2.0) ** 2

    tris = mesh.triangles
    centroids = tris.mean(axis=1)
    k = np.ceil(mesh.area_faces / spacing2).astype(np.int64) - 1
    k = np.clip(k, 0, 4096)
    extra = int(k.sum())
    if extra:
        rng = np.random.default_rng(0)
        fidx = np.repeat(np.arange(len(tris)), k)
        r1 = np.sqrt(rng.random(extra))
        r2 = rng.random(extra)
        a = tris[fidx, 0]
        b = tris[fidx, 1]
        c = tris[fidx, 2]
        pts = (1 - r1)[:, None] * a + (r1 * (1 - r2))[:, None] * b + (r1 * r2)[:, None] * c
        points = np.vstack([centroids, pts])
        face_index = np.concatenate([np.arange(len(tris)), fidx])
    else:
        points = centroids
        face_index = np.arange(len(tris))
    return SurfaceSamples(points=points, face_index=face_index, pixel=pixel)


@dataclass
class DepthMap:
    direction: np.ndarray
    u: np.ndarray
    w: np.ndarray
    origin: Tuple[float, float]
    pixel: float
    shape: Tuple[int, int]
    height: np.ndarray  # (nu, nw) max height along direction; -inf where empty

    def lookup(self, uu: np.ndarray, ww: np.ndarray) -> np.ndarray:
        iu = np.floor((uu - self.origin[0]) / self.pixel).astype(np.int64)
        iw = np.floor((ww - self.origin[1]) / self.pixel).astype(np.int64)
        ok = (iu >= 0) & (iu < self.shape[0]) & (iw >= 0) & (iw < self.shape[1])
        out = np.full(uu.shape, -np.inf)
        out[ok] = self.height[iu[ok], iw[ok]]
        return out


def depth_map(points: np.ndarray, direction: np.ndarray, pixel: float, fill_holes: bool = False) -> DepthMap:
    d = direction / np.linalg.norm(direction)
    u, w = orthonormal_basis(d)
    pu = points @ u
    pw = points @ w
    ph = points @ d
    u0, w0 = pu.min(), pw.min()
    nu = int((pu.max() - u0) / pixel) + 1
    nw = int((pw.max() - w0) / pixel) + 1
    idx = np.floor((pu - u0) / pixel).astype(np.int64) * nw + np.floor((pw - w0) / pixel).astype(np.int64)
    buf = np.full(nu * nw, -np.inf)
    np.maximum.at(buf, idx, ph)
    height = buf.reshape(nu, nw)
    if fill_holes:
        height = _fill_holes(height)
    return DepthMap(d, u, w, (u0, w0), pixel, (nu, nw), height)


def _fill_holes(h: np.ndarray) -> np.ndarray:
    """Fill single empty pixels with the max of their 3x3 neighbourhood."""
    pad = np.pad(h, 1, constant_values=-np.inf)
    stack = [pad[1 + du : 1 + du + h.shape[0], 1 + dw : 1 + dw + h.shape[1]] for du in (-1, 0, 1) for dw in (-1, 0, 1)]
    nb = np.max(np.stack(stack), axis=0)
    out = h.copy()
    empty = ~np.isfinite(h)
    out[empty] = nb[empty]
    return out


def visible_faces(
    mesh: trimesh.Trimesh,
    samples: SurfaceSamples,
    directions: np.ndarray,
    min_facing: float = 0.02,
    out: Optional[np.ndarray] = None,
) -> np.ndarray:
    """Boolean per face: visible (front-most and facing) from at least one of ``directions``
    (unit vectors pointing from the object towards the viewer)."""
    visible = np.zeros(len(mesh.faces), dtype=bool) if out is None else out
    normals = mesh.face_normals
    pts = samples.points
    fidx = samples.face_index
    s = samples.pixel
    for d in directions:
        d = d / np.linalg.norm(d)
        cos = normals @ d
        facing = cos > min_facing
        if not facing.any():
            continue
        dm = depth_map(pts, d, s)
        front = dm.lookup(pts @ dm.u, pts @ dm.w)
        c = np.clip(cos[fidx], 0.05, 1.0)
        tan = np.sqrt(1.0 - c * c) / c
        tol = s * np.minimum(0.75 + 1.5 * tan, 6.0)
        hit = facing[fidx] & (pts @ d >= front - tol)
        visible[fidx[hit]] = True
    return visible


def hemisphere_directions(up: np.ndarray, n: int = 40, min_elevation_deg: float = 0.0) -> np.ndarray:
    """~n Fibonacci-distributed directions with elevation >= min_elevation above the plane
    orthogonal to ``up`` (always includes ``up`` itself)."""
    up = up / np.linalg.norm(up)
    u, w = orthonormal_basis(up)
    zmin = np.sin(np.radians(min_elevation_deg))
    i = np.arange(n) + 0.5
    z = zmin + (1 - zmin) * i / n  # uniform in z => uniform on the spherical cap
    phi = i * np.pi * (3 - np.sqrt(5))
    r = np.sqrt(np.clip(1 - z * z, 0, 1))
    dirs = (r * np.cos(phi))[:, None] * u + (r * np.sin(phi))[:, None] * w + z[:, None] * up
    # make sure exact horizontal ring is represented (catches outer walls below the height of contour)
    ring = np.array([np.cos(a) * u + np.sin(a) * w for a in np.linspace(0, 2 * np.pi, 12, endpoint=False)])
    if min_elevation_deg <= 0:
        ring = ring + up * 0.0
    else:
        e = np.radians(min_elevation_deg)
        ring = ring * np.cos(e) + up * np.sin(e)
    return np.vstack([up[None, :], dirs, ring])
