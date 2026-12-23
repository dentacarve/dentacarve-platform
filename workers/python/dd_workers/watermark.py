"""Geometry watermark for customer previews.

Two layers, both baked into the triangles (so they survive screenshots, re-exports and
format conversion):

1. **Visible**: the watermark text and the case reference are embossed as raised 5x7 "pixel"
   blocks, projected onto the outer surface from the occlusal view and four lateral views.
   Each block's base follows the local surface (sunk slightly into it) so the letters hug the
   anatomy; steep / missing spots are skipped.
2. **Traceable + not dimensionally accurate**: every vertex is displaced along its normal by a
   smooth pseudo-random field (default up to +-0.05 mm, typically ~0.03 mm) seeded by
   ``sha256(secret | caseRef | version)``. Same case+version -> byte-identical output; a
   different case -> a different field, so a leaked file can be matched to its case with
   :func:`match_perturbation`. Set ``WATERMARK_SECRET`` so the field can't be reproduced (and
   subtracted) by someone who only knows the case ref.
"""
from __future__ import annotations

import hashlib
import os
import textwrap
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import trimesh

from .font5x7 import text_cells
from .raster import sample_surface

BASE_COLOR = np.array([236, 231, 218, 255], dtype=np.uint8)  # neutral tooth ivory
MARK_COLOR = np.array([31, 77, 58, 255], dtype=np.uint8)  # brand forest green


def watermark_seed(case_ref: str, version: str = "") -> bytes:
    secret = os.environ.get("WATERMARK_SECRET", "")
    return hashlib.sha256(f"dd-wm-v1|{secret}|{case_ref}|{version}".encode()).digest()


def perturbation_field(points: np.ndarray, seed: bytes, amplitude: float = 0.05) -> np.ndarray:
    """Smooth scalar field, |f| <= amplitude, wavelengths ~1-3 mm (assumes mm units)."""
    rng = np.random.default_rng(int.from_bytes(seed[:8], "little"))
    k = 8
    dirs = rng.normal(size=(k, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    freq = rng.uniform(0.35, 1.0, k) * 2 * np.pi  # wavelengths ~1-3 mm
    phase = rng.uniform(0, 2 * np.pi, k)
    weight = rng.uniform(0.5, 1.0, k)
    weight /= weight.sum()
    s = (weight * np.sin(points @ (dirs * freq[:, None]).T + phase)).sum(axis=1)
    return amplitude * np.tanh(2.5 * s) / np.tanh(2.5)


def match_perturbation(reference: trimesh.Trimesh, leaked: trimesh.Trimesh, case_ref: str, version: str = "") -> float:
    """Correlation between the displacement found in ``leaked`` (same vertex order as the
    un-watermarked ``reference``) and the field for ``case_ref``. ~1 = match, ~0 = not."""
    n = min(len(reference.vertices), len(leaked.vertices))
    disp = ((leaked.vertices[:n] - reference.vertices[:n]) * reference.vertex_normals[:n]).sum(axis=1)
    field = perturbation_field(reference.vertices[:n], watermark_seed(case_ref, version))
    if np.std(disp) == 0 or np.std(field) == 0:
        return 0.0
    return float(np.corrcoef(disp, field)[0, 1])


def _lines_for(text: str, case_ref: str) -> List[str]:
    out: List[str] = []
    for chunk in (text or "", case_ref or ""):
        chunk = " ".join(chunk.upper().split())
        if chunk:
            out.extend(textwrap.wrap(chunk, 12, break_long_words=True)[:3])
    return out or ["PREVIEW"]


def _view_frames(axis: np.ndarray) -> List[Tuple[np.ndarray, np.ndarray, np.ndarray]]:
    """(view_dir, right, up) for the occlusal view and four lateral views; text reads upright."""
    from .raster import orthonormal_basis

    a = axis / np.linalg.norm(axis)
    b1, b2 = orthonormal_basis(a)
    frames = [(a, np.cross(b1, a), b1)]
    for ang in (0.0, 0.5 * np.pi, np.pi, 1.5 * np.pi):
        d = np.cos(ang) * b1 + np.sin(ang) * b2
        frames.append((d, np.cross(a, d), a))
    return frames


_BOX_FACES = np.array(
    [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
)


def _emboss_view(
    points: np.ndarray, pixel: float, d: np.ndarray, right: np.ndarray, up: np.ndarray, lines: List[str]
) -> Optional[trimesh.Trimesh]:
    pu, pw, ph = points @ right, points @ up, points @ d
    u0, w0 = pu.min(), pw.min()
    nu, nw = int((pu.max() - u0) / pixel) + 1, int((pw.max() - w0) / pixel) + 1
    buf = np.full(nu * nw, -np.inf)
    iu = np.floor((pu - u0) / pixel).astype(np.int64)
    iw = np.floor((pw - w0) / pixel).astype(np.int64)
    np.maximum.at(buf, iu * nw + iw, ph)
    height = buf.reshape(nu, nw)
    filled = np.isfinite(height)
    if filled.sum() < 16:
        return None
    # hole fill (3x3 max) so sparse sampling doesn't drop letter cells
    pad = np.pad(height, 1, constant_values=-np.inf)
    nb = np.max(np.stack([pad[1 + a : 1 + a + nu, 1 + b : 1 + b + nw] for a in (-1, 0, 1) for b in (-1, 0, 1)]), axis=0)
    height = np.where(filled, height, nb)

    cells, ncols, nrows = text_cells(lines)
    ui, wi = np.nonzero(filled)
    span_u = (ui.max() - ui.min() + 1) * pixel
    span_w = (wi.max() - wi.min() + 1) * pixel
    cell = min(0.6 * span_u / max(ncols, 1), 0.45 * span_w / max(nrows, 1))
    if cell < pixel:
        return None
    cu = u0 + (ui.min() + ui.max() + 1) * pixel / 2
    cw = w0 + (wi.min() + wi.max() + 1) * pixel / 2
    c = np.asarray(cells, dtype=float)
    ul = cu + (c[:, 0] - ncols / 2.0) * cell
    wt = cw + (nrows / 2.0 - c[:, 1]) * cell
    inset = 0.06 * cell
    cu4 = np.stack([ul + inset, ul + cell - inset, ul + cell - inset, ul + inset], axis=1)
    cw4 = np.stack([wt - cell + inset, wt - cell + inset, wt - inset, wt - inset], axis=1)

    def lookup(uu: np.ndarray, ww: np.ndarray) -> np.ndarray:
        a = np.floor((uu - u0) / pixel).astype(np.int64)
        b = np.floor((ww - w0) / pixel).astype(np.int64)
        ok = (a >= 0) & (a < nu) & (b >= 0) & (b < nw)
        out = np.full(uu.shape, -np.inf)
        out[ok] = height[a[ok], b[ok]]
        return out

    h4 = lookup(cu4, cw4)
    good = np.isfinite(h4).all(axis=1) & ((h4.max(axis=1) - h4.min(axis=1)) < 1.0 * cell)
    if not good.any():
        return None
    cu4, cw4, h4 = cu4[good], cw4[good], h4[good]
    emboss = float(np.clip(1.2 * cell, 0.08, 0.3))
    sink = 0.5 * emboss
    base = cu4[..., None] * right + cw4[..., None] * up  # (n,4,3)
    bottom = base + (h4 - sink)[..., None] * d
    top = base + (h4 + emboss)[..., None] * d
    verts = np.concatenate([bottom, top], axis=1).reshape(-1, 3)
    n = len(cu4)
    faces = (_BOX_FACES[None, :, :] + (np.arange(n) * 8)[:, None, None]).reshape(-1, 3)
    box = trimesh.Trimesh(verts, faces, process=False)
    # orientation: make each box outward-facing (winding depends on the frame handedness)
    if box.volume < 0:
        box.invert()
    return box


def watermark_mesh(
    mesh: trimesh.Trimesh,
    text: str,
    case_ref: str = "",
    version: str = "",
    axis: Optional[Any] = None,
    amplitude_mm: float = 0.05,
    emboss: bool = True,
) -> Tuple[trimesh.Trimesh, Dict[str, Any]]:
    """Return (watermarked mesh with face colours, stats)."""
    seed = watermark_seed(case_ref, version)
    out = mesh.copy()
    if amplitude_mm > 0:
        out.vertices = out.vertices + out.vertex_normals * perturbation_field(out.vertices, seed, amplitude_mm)[:, None]
    up = np.array([0.0, 0.0, 1.0]) if axis is None else np.asarray(axis, dtype=float)
    boxes: List[trimesh.Trimesh] = []
    if emboss:
        samples = sample_surface(out, max_samples=800_000, max_pixels=256, min_pixel_from_edges=False)
        lines = _lines_for(text, case_ref)
        for i, (d, right, upv) in enumerate(_view_frames(up)):
            # occlusal view carries the case ref; lateral views alternate the lines
            view_lines = [lines[-1]] if i == 0 else [lines[(i - 1) % len(lines)]]
            box = _emboss_view(samples.points, samples.pixel, d, right, upv, view_lines)
            if box is not None:
                boxes.append(box)
    out.visual.face_colors = np.tile(BASE_COLOR, (len(out.faces), 1))
    mark_faces = 0
    if boxes:
        marks = trimesh.util.concatenate(boxes)
        marks.visual.face_colors = np.tile(MARK_COLOR, (len(marks.faces), 1))
        mark_faces = len(marks.faces)
        out = trimesh.util.concatenate([out, marks])
    stats = {
        "watermarkFaces": int(mark_faces),
        "watermarkViews": len(boxes),
        "perturbationMm": float(amplitude_mm),
        "watermarkFingerprint": seed.hex()[:12],
    }
    return out, stats


def watermark_face_budget(text: str, case_ref: str) -> int:
    """Upper bound of faces the visible watermark can add (used to reserve triangle budget)."""
    lines = _lines_for(text, case_ref)
    per_view = max(len(text_cells([ln])[0]) for ln in lines) * 12
    return 5 * per_view
