"""Mesh loading / export with size and triangle guards."""
from __future__ import annotations

import io
import posixpath
import re
import struct
from typing import Dict, List, Optional, Tuple

import numpy as np
import trimesh

from . import limits
from .errors import invalid_mesh, too_large, unsupported
from .safezip import is_zip, iter_zip

MESH_EXTS = ("stl", "ply", "obj")


def _ext(filename: str) -> str:
    return posixpath.splitext((filename or "").lower())[1].lstrip(".")


def _sniff_ext(data: bytes) -> Optional[str]:
    head = data[:512]
    if head.startswith(b"ply"):
        return "ply"
    if is_zip(data):
        return "zip"
    if len(data) >= 84:
        (n,) = struct.unpack("<I", data[80:84])
        if 84 + 50 * n == len(data):
            return "stl"
    if head.lstrip().lower().startswith(b"solid"):
        return "stl"
    if re.search(rb"^\s*(v|vn|f|o|g|#)\s", head, re.M):
        return "obj"
    return None


def _precheck_triangles(data: bytes, ext: str) -> None:
    """Reject absurd triangle counts before trimesh allocates arrays for them."""
    est = None
    if ext == "stl" and len(data) >= 84 and not data[:512].lstrip().lower().startswith(b"solid"):
        (n,) = struct.unpack("<I", data[80:84])
        if 84 + 50 * n != len(data):
            raise invalid_mesh("binary STL is truncated or has a wrong triangle count")
        est = n
    elif ext == "stl" and len(data) >= 84:
        # 'solid' header can still be binary (some exporters do this) — fall back to size math.
        (n,) = struct.unpack("<I", data[80:84])
        if 84 + 50 * n == len(data):
            est = n
        else:
            est = data.count(b"facet")
    elif ext == "ply":
        m = re.search(rb"element\s+face\s+(\d+)", data[:4096])
        est = int(m.group(1)) if m else None
    elif ext == "obj":
        est = len(re.findall(rb"(?m)^f\s", data))
    if est is not None and est > limits.MAX_TRIANGLES:
        raise too_large(f"mesh has {est} triangles (limit {limits.MAX_TRIANGLES})")


_EXT_RANK = {"stl": 0, "ply": 1, "obj": 2}


def pick_zip_meshes(entries: List[Tuple[str, bytes]]) -> List[Tuple[str, bytes]]:
    """One mesh per scan: scanner exports often ship the same jaw as BOTH .stl and .ply
    (e.g. ``19b-M-lowerjaw.stl`` + ``19b-M-lowerjaw.ply``). Dedupe by file stem, prefer
    STL > PLY > OBJ, keep archive order of first appearance."""
    best: Dict[str, Tuple[int, int, str, bytes]] = {}
    for i, (name, buf) in enumerate(entries):
        ext = _ext(name)
        if ext not in _EXT_RANK:
            continue
        stem = posixpath.splitext(posixpath.basename(name.replace("\\", "/").lower()))[0]
        rank = _EXT_RANK[ext]
        cur = best.get(stem)
        if cur is None:
            best[stem] = (i, rank, name, buf)
        elif rank < cur[1]:
            best[stem] = (cur[0], rank, name, buf)
    return [(n, b) for _, _, n, b in sorted(best.values(), key=lambda v: v[0])]


def load_mesh(data: bytes, filename: str = "") -> trimesh.Trimesh:
    """Load STL (ascii/binary) / PLY / OBJ, or the first scan inside a ZIP (see pick_zip_meshes).

    Returns a single merged ``trimesh.Trimesh`` (multi-object files are concatenated).
    """
    if not data:
        raise invalid_mesh("empty file")
    if len(data) > limits.MAX_INPUT_BYTES:
        raise too_large(f"file is {len(data)} bytes (limit {limits.MAX_INPUT_BYTES})")
    ext = _ext(filename)
    if ext == "zip" or (ext not in MESH_EXTS and is_zip(data)):
        meshes = pick_zip_meshes([(n, b) for n, b in iter_zip(data) if _ext(n) in MESH_EXTS])
        if not meshes:
            raise unsupported("zip contains no .stl/.ply/.obj mesh")
        name, buf = meshes[0]
        return load_mesh(buf, name)
    if ext not in MESH_EXTS:
        sniffed = _sniff_ext(data)
        if sniffed not in MESH_EXTS:
            raise unsupported(f"unsupported mesh format {ext or '(none)'}; use STL, PLY, OBJ or ZIP")
        ext = sniffed
    _precheck_triangles(data, ext)
    try:
        loaded = trimesh.load(io.BytesIO(data), file_type=ext, force="mesh", process=True)
    except Exception as e:  # trimesh raises many types on garbage input
        raise invalid_mesh(f"could not parse {ext.upper()}: {e}") from e
    if isinstance(loaded, trimesh.Scene):  # pragma: no cover - force='mesh' normally prevents this
        loaded = loaded.to_geometry()
    if not isinstance(loaded, trimesh.Trimesh) or len(loaded.faces) == 0:
        raise invalid_mesh("file contains no triangles")
    if len(loaded.faces) > limits.MAX_TRIANGLES:
        raise too_large(f"mesh has {len(loaded.faces)} triangles (limit {limits.MAX_TRIANGLES})")
    if not np.isfinite(loaded.vertices).all():
        raise invalid_mesh("mesh has non-finite vertex coordinates")
    loaded.remove_unreferenced_vertices()
    return loaded


def export_stl(mesh: trimesh.Trimesh, header: str = "") -> bytes:
    """Binary STL with our own 80-byte header (metadata lives here: caseRef + version)."""
    tris = mesh.triangles.astype("<f4")
    normals = mesh.face_normals.astype("<f4")
    rec = np.zeros(len(tris), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("attr", "<u2")])
    rec["n"] = normals
    rec["v"] = tris
    hdr = header.encode("ascii", "replace")[:80].ljust(80, b" ")
    return hdr + struct.pack("<I", len(tris)) + rec.tobytes()


def export_glb(mesh: trimesh.Trimesh, metadata: dict) -> bytes:
    """GLB with metadata in ``scenes[0].extras`` and the mesh's own ``extras``."""
    mesh.metadata = dict(metadata)
    scene = trimesh.Scene()
    scene.add_geometry(mesh, geom_name="preview", node_name="preview")
    scene.metadata.update(metadata)
    return trimesh.exchange.gltf.export_glb(scene, include_normals=True)


def read_glb_metadata(data: bytes) -> dict:
    """Parse ``scenes[0].extras`` from a GLB without trimesh (used by tests and audits)."""
    import json

    if data[:4] != b"glTF":
        raise ValueError("not a GLB")
    (chunk_len,) = struct.unpack("<I", data[12:16])
    tree = json.loads(data[20 : 20 + chunk_len])
    scenes = tree.get("scenes") or [{}]
    return scenes[tree.get("scene", 0)].get("extras", {})
