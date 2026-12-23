import io
import zipfile

import numpy as np
import pytest
import trimesh

from dd_workers import limits
from dd_workers.errors import WorkerError
from dd_workers.meshio import export_stl, load_mesh, pick_zip_meshes


def _export(mesh, fmt):
    return mesh.export(file_type=fmt)


@pytest.mark.parametrize("fmt", ["stl", "stl_ascii", "ply", "obj"])
def test_load_formats(crown, fmt):
    mesh, _ = crown
    data = _export(mesh, fmt)
    if isinstance(data, str):
        data = data.encode()
    name = "design." + ("stl" if fmt.startswith("stl") else fmt)
    m = load_mesh(data, name)
    assert len(m.faces) == len(mesh.faces)
    assert np.allclose(m.bounds, mesh.bounds, atol=1e-4)


def test_sniffs_format_without_extension(crown):
    m = load_mesh(export_stl(crown[0]), "upload.bin")
    assert len(m.faces) == len(crown[0].faces)


def _zip(entries, compress=zipfile.ZIP_DEFLATED):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=compress) as zf:
        for name, data in entries:
            zf.writestr(name, data)
    return buf.getvalue()


def test_zip_first_mesh(crown):
    data = _zip([("__MACOSX/._x.stl", b"junk"), ("readme.txt", b"hi"), ("case/crown.stl", export_stl(crown[0]))])
    assert len(load_mesh(data, "case.zip").faces) == len(crown[0].faces)


def test_pick_zip_meshes_prefers_stl_and_dedupes_by_jaw():
    entries = [
        ("19b-M/19b-M-lowerjaw.ply", b"p1"),
        ("19b-M/19b-M-lowerjaw.stl", b"s1"),
        ("19b-M/19b-M-upperjaw.ply", b"p2"),
        ("19b-M/19b-M-upperjaw.stl", b"s2"),
        ("19b-M/notes.obj", b"o"),
    ]
    picked = pick_zip_meshes(entries)
    assert [n for n, _ in picked] == [
        "19b-M/19b-M-lowerjaw.stl",
        "19b-M/19b-M-upperjaw.stl",
        "19b-M/notes.obj",
    ]


def test_zip_mixed_stl_ply_loads_the_stl(crown):
    mesh = crown[0]
    # The PLY comes first in the archive (as in real scanner exports) but is a different mesh.
    other = trimesh.creation.box()
    data = _zip([("case/jaw.ply", other.export(file_type="ply")), ("case/jaw.stl", export_stl(mesh))])
    assert len(load_mesh(data, "scan.zip").faces) == len(mesh.faces)


def test_zip_path_traversal_rejected(crown):
    data = _zip([("../../etc/evil.stl", export_stl(crown[0]))])
    with pytest.raises(WorkerError) as e:
        load_mesh(data, "x.zip")
    assert e.value.code == "ZIP_UNSAFE"


def test_zip_absolute_path_rejected(crown):
    data = _zip([("/abs/crown.stl", export_stl(crown[0]))])
    with pytest.raises(WorkerError) as e:
        load_mesh(data, "x.zip")
    assert e.value.code == "ZIP_UNSAFE"


def test_zip_bomb_rejected():
    data = _zip([("bomb.stl", b"\0" * (20 * 1024 * 1024))])  # ~1000:1
    with pytest.raises(WorkerError) as e:
        load_mesh(data, "bomb.zip")
    assert e.value.code == "ZIP_UNSAFE"


def test_zip_without_mesh():
    with pytest.raises(WorkerError) as e:
        load_mesh(_zip([("a.txt", b"hello")]), "a.zip")
    assert e.value.code == "UNSUPPORTED_FORMAT"


def test_garbage_rejected():
    with pytest.raises(WorkerError) as e:
        load_mesh(b"this is not a mesh at all", "x.docx")
    assert e.value.code == "UNSUPPORTED_FORMAT"


def test_truncated_binary_stl():
    data = export_stl(trimesh.creation.box())[:-20]
    with pytest.raises(WorkerError):
        load_mesh(data, "x.stl")


def test_triangle_limit(monkeypatch, crown):
    monkeypatch.setattr(limits, "MAX_TRIANGLES", 100)
    with pytest.raises(WorkerError) as e:
        load_mesh(export_stl(crown[0]), "x.stl")
    assert e.value.code == "INPUT_TOO_LARGE"


def test_size_limit(monkeypatch, crown):
    monkeypatch.setattr(limits, "MAX_INPUT_BYTES", 1000)
    with pytest.raises(WorkerError) as e:
        load_mesh(export_stl(crown[0]), "x.stl")
    assert e.value.status == 413
