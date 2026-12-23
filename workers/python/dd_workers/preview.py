"""Protected customer preview: load -> (pre-decimate) -> strip fitting surface -> decimate to
budget -> watermark -> GLB/STL. Pure function of (bytes, options); the HTTP layer only moves
bytes in and out."""
from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from . import __version__, limits
from .decimate import decimate
from .errors import bad_request
from .fitting import strip_fitting_surface
from .meshio import export_glb, export_stl, load_mesh
from .watermark import watermark_face_budget, watermark_mesh

CONTENT_TYPES = {"glb": "model/gltf-binary", "stl": "model/stl"}

#: Fitting-surface detection runs on at most this many faces (accuracy is unaffected well
#: above the preview budget; it keeps a 4M-triangle upload inside a serverless time limit).
STRIP_WORKING_FACES = 300_000


@dataclass
class PreviewOptions:
    decimate_to: int = 150_000
    strip_fitting_surface: bool = True
    watermark_text: str = "DENTAFORGE PREVIEW"
    format: str = "glb"
    case_ref: str = ""
    version_label: str = ""
    insertion_axis: Optional[List[float]] = None
    perturbation_mm: float = 0.05

    @classmethod
    def from_dict(cls, d: Dict[str, Any], case_ref: str = "", version_label: str = "") -> "PreviewOptions":
        d = d or {}
        try:
            o = cls(
                decimate_to=int(d.get("decimateTo", 150_000)),
                strip_fitting_surface=bool(d.get("stripFittingSurface", True)),
                watermark_text=str(d.get("watermarkText") or "DENTAFORGE PREVIEW"),
                format=str(d.get("format", "glb")).lower(),
                case_ref=case_ref,
                version_label=version_label,
                insertion_axis=d.get("insertionAxis"),
                perturbation_mm=float(d.get("perturbationMm", 0.05)),
            )
        except (TypeError, ValueError) as e:
            raise bad_request(f"invalid options: {e}") from e
        o.validate()
        return o

    def validate(self) -> None:
        if self.format not in CONTENT_TYPES:
            raise bad_request("options.format must be 'glb' or 'stl'")
        if not 1000 <= self.decimate_to <= limits.MAX_PREVIEW_FACES:
            raise bad_request(f"options.decimateTo must be 1000..{limits.MAX_PREVIEW_FACES}")
        if not 0 <= self.perturbation_mm <= 0.2:
            raise bad_request("options.perturbationMm must be 0..0.2")
        if len(self.watermark_text) > 80:
            raise bad_request("options.watermarkText must be <= 80 characters")


@dataclass
class PreviewResult:
    data: bytes
    format: str
    content_type: str
    triangles: int
    sha256: str
    stats: Dict[str, Any] = field(default_factory=dict)


def make_preview(data: bytes, filename: str, options: Optional[PreviewOptions] = None) -> PreviewResult:
    opts = options or PreviewOptions()
    opts.validate()
    timings: Dict[str, int] = {}
    t0 = time.perf_counter()

    def lap(name: str) -> None:
        nonlocal t0
        now = time.perf_counter()
        timings[name] = int((now - t0) * 1000)
        t0 = now

    mesh = load_mesh(data, filename)
    input_faces = len(mesh.faces)
    lap("load")

    stats: Dict[str, Any] = {"inputTriangles": input_faces, "inputBytes": len(data)}
    if opts.strip_fitting_surface and input_faces > STRIP_WORKING_FACES:
        mesh, _ = decimate(mesh, STRIP_WORKING_FACES)
        lap("preDecimate")

    axis = opts.insertion_axis
    if opts.strip_fitting_surface:
        mesh, strip_stats = strip_fitting_surface(mesh, insertion_axis=axis)
        axis = strip_stats["insertionAxis"]
        stats.update(strip_stats)
        lap("strip")
    else:
        stats.update({"removedRatio": 0.0, "removedFaces": 0, "watertight": bool(mesh.is_watertight)})

    budget = watermark_face_budget(opts.watermark_text, opts.case_ref)
    target = max(opts.decimate_to - budget, opts.decimate_to // 2)
    mesh, dec = decimate(mesh, target)
    stats["decimation"] = dec
    lap("decimate")

    mesh, wm = watermark_mesh(
        mesh,
        opts.watermark_text,
        case_ref=opts.case_ref,
        version=opts.version_label,
        axis=axis,
        amplitude_mm=opts.perturbation_mm,
    )
    stats.update(wm)
    lap("watermark")

    meta = {
        "generator": f"dd-workers {__version__}",
        "caseRef": opts.case_ref,
        "version": opts.version_label,
        "protected": True,
        "fittingSurfaceRemoved": bool(opts.strip_fitting_surface),
        "watermarkFingerprint": wm["watermarkFingerprint"],
        "notForManufacture": True,
    }
    if opts.format == "glb":
        out = export_glb(mesh, meta)
    else:
        header = f"DentaCarve PREVIEW NOT FOR MANUFACTURE case={opts.case_ref} v={opts.version_label}"
        out = export_stl(mesh, header)
    lap("export")

    stats["triangles"] = int(len(mesh.faces))
    stats["timingsMs"] = timings
    return PreviewResult(
        data=out,
        format=opts.format,
        content_type=CONTENT_TYPES[opts.format],
        triangles=int(len(mesh.faces)),
        sha256=hashlib.sha256(out).hexdigest(),
        stats=stats,
    )
