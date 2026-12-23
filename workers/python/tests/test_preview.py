import hashlib
import io
import struct

import pytest
import trimesh

from dd_workers.errors import WorkerError
from dd_workers.meshio import export_stl, read_glb_metadata
from dd_workers.preview import PreviewOptions, make_preview


@pytest.fixture(scope="module")
def stl_bytes(dense_crown):
    return export_stl(dense_crown[0])


def _opts(**kw):
    base = dict(case_ref="DC-2026-0001", version_label="v2", decimate_to=20000)
    base.update(kw)
    return PreviewOptions(**base)


def test_glb_roundtrip(stl_bytes):
    r = make_preview(stl_bytes, "crown.stl", _opts())
    assert r.content_type == "model/gltf-binary" and r.data[:4] == b"glTF"
    assert r.sha256 == hashlib.sha256(r.data).hexdigest()
    assert r.triangles <= 20000
    meta = read_glb_metadata(r.data)
    assert meta["caseRef"] == "DC-2026-0001" and meta["version"] == "v2" and meta["notForManufacture"] is True
    scene = trimesh.load(io.BytesIO(r.data), file_type="glb")
    m = scene.to_geometry() if isinstance(scene, trimesh.Scene) else scene
    assert len(m.faces) == r.triangles
    assert not m.is_watertight
    assert r.stats["removedRatio"] > 0.3
    assert r.stats["watermarkFaces"] > 0


def test_stl_output_header(stl_bytes):
    r = make_preview(stl_bytes, "crown.stl", _opts(format="stl"))
    assert r.content_type == "model/stl"
    assert b"case=DC-2026-0001" in r.data[:80] and b"v=v2" in r.data[:80]
    (n,) = struct.unpack("<I", r.data[80:84])
    assert n == r.triangles and len(r.data) == 84 + 50 * n


def test_deterministic_and_case_specific(stl_bytes):
    a = make_preview(stl_bytes, "crown.stl", _opts(format="stl"))
    b = make_preview(stl_bytes, "crown.stl", _opts(format="stl"))
    c = make_preview(stl_bytes, "crown.stl", _opts(format="stl", case_ref="DC-2026-0002"))
    assert a.sha256 == b.sha256
    assert a.sha256 != c.sha256


def test_no_strip_option(stl_bytes):
    r = make_preview(stl_bytes, "crown.stl", _opts(strip_fitting_surface=False))
    assert r.stats["removedRatio"] == 0.0


def test_options_validation():
    with pytest.raises(WorkerError):
        PreviewOptions.from_dict({"format": "obj"})
    with pytest.raises(WorkerError):
        PreviewOptions.from_dict({"decimateTo": 10})
    o = PreviewOptions.from_dict({"decimateTo": 150000, "stripFittingSurface": True, "watermarkText": "X", "format": "STL"})
    assert o.format == "stl"
