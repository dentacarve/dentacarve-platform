"""DentaCarve Python workers: protected mesh previews and DICOM de-identification.

Host-agnostic package. ``dd_workers.service`` holds the HTTP contract; ``api/*.py`` are thin
Vercel Python functions and ``python -m dd_workers.devserver`` serves the same routes locally.
A long-running worker host (full-arch / CBCT) imports the same package unchanged.

Heavy deps (numpy, trimesh, scipy, pydicom) are imported by the submodules, not here, so
``import dd_workers`` stays cheap.
"""
from typing import Any

__version__ = "0.1.0"

__all__ = [
    "load_mesh",
    "strip_fitting_surface",
    "decimate",
    "watermark_mesh",
    "make_preview",
    "deidentify_dicom",
]


def __getattr__(name: str) -> Any:  # lazy re-exports (PEP 562)
    if name == "load_mesh":
        from .meshio import load_mesh

        return load_mesh
    if name == "strip_fitting_surface":
        from .fitting import strip_fitting_surface

        return strip_fitting_surface
    if name == "decimate":
        from .decimate import decimate

        return decimate
    if name == "watermark_mesh":
        from .watermark import watermark_mesh

        return watermark_mesh
    if name == "make_preview":
        from .preview import make_preview

        return make_preview
    if name == "deidentify_dicom":
        from .dicom import deidentify_dicom

        return deidentify_dicom
    raise AttributeError(name)
