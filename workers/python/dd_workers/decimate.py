"""Triangle-budget decimation: quadric edge collapse (fast-simplification) with a pure-numpy
vertex-clustering fallback if the native wheel is unavailable on a host."""
from __future__ import annotations

from typing import Any, Dict, Tuple

import numpy as np
import trimesh


def _clustering(mesh: trimesh.Trimesh, target: int) -> trimesh.Trimesh:
    extent = float(np.max(mesh.extents)) or 1.0
    cell = extent / 50.0
    best = mesh
    for _ in range(40):
        q = np.floor(mesh.vertices / cell).astype(np.int64)
        _, inv = np.unique(q, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        fr = inv[mesh.faces]
        ok = (fr[:, 0] != fr[:, 1]) & (fr[:, 1] != fr[:, 2]) & (fr[:, 0] != fr[:, 2])
        fr = fr[ok]
        _, first = np.unique(np.sort(fr, axis=1), axis=0, return_index=True)
        fr = fr[np.sort(first)]
        if len(fr) <= target:
            counts = np.bincount(inv)
            verts = np.zeros((inv.max() + 1, 3))
            np.add.at(verts, inv, mesh.vertices)
            verts /= counts[:, None]
            best = trimesh.Trimesh(verts, fr, process=True)
            break
        cell *= 1.15
    return best


def decimate(mesh: trimesh.Trimesh, target_faces: int = 150_000) -> Tuple[trimesh.Trimesh, Dict[str, Any]]:
    n = len(mesh.faces)
    info: Dict[str, Any] = {"inputFaces": n, "targetFaces": int(target_faces), "method": "none"}
    if target_faces <= 0:
        raise ValueError("target_faces must be positive")
    if n <= target_faces:
        info["outputFaces"] = n
        return mesh, info
    try:
        import fast_simplification

        verts = mesh.vertices.astype(np.float32)
        faces = mesh.faces.astype(np.int64)
        reduction = 1.0 - target_faces / n
        out = None
        for _ in range(4):
            v, f = fast_simplification.simplify(verts, faces, target_reduction=min(reduction, 0.9999))
            out = trimesh.Trimesh(v.astype(np.float64), f, process=True)
            if len(out.faces) <= target_faces:
                break
            reduction = 1.0 - (1.0 - reduction) * target_faces / len(out.faces) * 0.98
        assert out is not None
        if len(out.faces) > target_faces:  # extremely unlikely; guarantee the budget anyway
            out = _clustering(out, target_faces)
            info["method"] = "quadric+clustering"
        else:
            info["method"] = "quadric"
    except ImportError:  # pragma: no cover - exercised only when the wheel is missing
        out = _clustering(mesh, target_faces)
        info["method"] = "clustering"
    info["outputFaces"] = int(len(out.faces))
    return out, info
