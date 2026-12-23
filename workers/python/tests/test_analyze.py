"""Scan pre-check (dd_workers.analyze) on generated arch meshes: quality metrics, units, jaw,
orientation, tooth regions, prep copy, and the /api/analyze HTTP route."""
import numpy as np
import pytest
import trimesh

from dd_workers import synthetic as S
from dd_workers.analyze import analyze_mesh, guess_units, prepare_mesh
from dd_workers.meshio import export_stl, load_mesh
from dd_workers.service import dispatch

from .conftest import SECRET


@pytest.fixture(scope="module")
def lower():
    return S.dental_arch("lower")


@pytest.fixture(scope="module")
def upper():
    return S.dental_arch("upper")


def codes(r):
    return {i["code"] for i in r["issues"]}


def test_clean_lower_arch(lower):
    r = analyze_mesh(lower, "scan.stl")
    assert r["score"] >= 90 and r["worst"] == "ok"
    assert r["mesh"]["holes"] == 0 and r["mesh"]["nonManifoldEdges"] == 0 and r["mesh"]["shells"] == 1
    assert r["units"]["guess"] == "mm" and r["units"]["confidence"] == "high"
    assert r["jaw"]["value"] == "LOWER" and r["jaw"]["source"] == "geometry"
    assert r["scanType"] == "FULL_ARCH"
    assert 12 <= r["toothRegions"] <= 16
    assert r["summary"] == "Scan looks good."


def test_upper_has_palate(upper):
    r = analyze_mesh(upper, "scan.stl")
    assert r["jaw"]["value"] == "UPPER" and r["jaw"]["palateCoverage"] >= 0.6
    assert 12 <= r["toothRegions"] <= 16


@pytest.mark.parametrize("name,jaw", [("Patient-UpperJaw.stl", "UPPER"), ("x_mandibular_scan.ply", "LOWER"), ("lowerjaw.stl", "LOWER")])
def test_filename_hint_wins(lower, name, jaw):
    assert analyze_mesh(lower, name)["jaw"] == {**analyze_mesh(lower, name)["jaw"], "value": jaw, "source": "filename"}


def test_both_arches_detected(lower, upper):
    up = upper.copy()
    up.apply_transform(np.diag([1.0, -1.0, -1.0, 1.0]))  # flip: teeth face down
    up.apply_translation([0, 40, 12])
    r = analyze_mesh(trimesh.util.concatenate([lower, up]), "scan.stl")
    assert r["jaw"]["value"] == "BOTH"


@pytest.mark.parametrize("seed", [1, 2, 3, 4])
def test_orientation_recovers_occlusal_up(lower, seed):
    m = lower.copy()
    m.apply_transform(S.random_rotation(seed))
    r = analyze_mesh(m, "scan.stl")
    assert r["jaw"]["value"] == "LOWER"
    p = prepare_mesh(m, r)
    up = (p.face_normals * p.area_faces[:, None]).sum(axis=0)
    up /= np.linalg.norm(up)
    assert up[2] > 0.95, up  # occlusal side faces +Z
    # anterior (incisors, the vertex of the U) towards +Y, arch centred
    assert p.vertices[:, 1].max() > abs(p.vertices[:, 1].min()) * 0.5
    assert abs(p.vertices[:, 0].mean()) < 3.0
    assert p.vertices[:, 2].max() < 1.5  # cusp level at z ~ 0


def test_holes_reported_with_message(lower):
    m = S.punch_holes(lower, [(0, 38.0), (-12, 40 - S.ARCH_K * 144), (14, 40 - S.ARCH_K * 196)], 1.2)
    r = analyze_mesh(m, "scan.stl")
    assert r["mesh"]["holes"] == 3
    holes = next(i for i in r["issues"] if i["code"] == "HOLES")
    assert holes["message"].startswith("Scan has 3 holes")
    assert r["score"] < analyze_mesh(lower, "scan.stl")["score"]
    assert len(holes["data"]["holes"]) == 3


def test_defects_counted_and_cleaned(lower):
    m = S.with_defects(lower, fragments=3, degenerate=4, non_manifold=3)
    r = analyze_mesh(m, "scan.stl")
    assert r["mesh"]["fragments"] >= 3
    assert r["mesh"]["degenerateFaces"] >= 4
    assert r["mesh"]["nonManifoldEdges"] >= 1
    assert {"LOOSE_FRAGMENTS", "DEGENERATE_FACES", "NON_MANIFOLD_EDGES"} <= codes(r)
    p = prepare_mesh(m, r)
    from dd_workers.analyze import _face_shell_labels

    assert len(np.unique(_face_shell_labels(p))) == 1
    assert (p.area_faces > 1e-12).all()


@pytest.mark.parametrize("scale,unit,factor", [(0.1, "cm", 10.0), (0.001, "m", 1000.0)])
def test_units_guessed_and_prep_scaled(lower, scale, unit, factor):
    m = lower.copy()
    m.apply_scale(scale)
    r = analyze_mesh(m, "scan.stl")
    assert r["units"]["guess"] == unit and r["units"]["factorToMm"] == factor
    assert "UNITS" in codes(r)
    p = prepare_mesh(m, r)
    assert 60 < p.extents.max() < 80  # back in millimetres


def test_guess_units_table():
    assert guess_units(65, 0.2)[0] == "mm"
    assert guess_units(9, 0.15)[0] == "mm"  # single die stays mm
    assert guess_units(0.065, 0.0002)[0] == "m"
    assert guess_units(65000, 200)[0] == "um"


def test_low_resolution_and_low_triangles():
    m = S.dental_arch("lower", res=1.6)
    r = analyze_mesh(m, "scan.stl")
    assert {"LOW_RESOLUTION", "LOW_TRIANGLE_COUNT"} <= codes(r)
    assert r["worst"] == "error" and r["score"] < 60


def test_single_tooth_scan(crown):
    r = analyze_mesh(crown[0], "die.stl")
    assert r["scanType"] == "SINGLE_TOOTH"
    assert r["units"]["guess"] == "mm"


def test_roundtrip_via_stl_loader(lower):
    m = load_mesh(export_stl(lower), "scan.stl")
    r = analyze_mesh(m, "scan.stl")
    assert r["mesh"]["holes"] == 0 and r["jaw"]["value"] == "LOWER"


def test_http_route_validates_and_authenticates():
    s, body = dispatch("POST", "analyze", {"x-worker-secret": "wrong"}, b"{}")
    assert s == 401
    s, body = dispatch("POST", "analyze", {"x-worker-secret": SECRET}, b'{"jobId":"j"}')
    assert s == 400 and body["error"]["code"] == "BAD_REQUEST"
