import numpy as np
import pytest
import trimesh

from dd_workers import synthetic as syn
from dd_workers.fitting import classify_fitting_surface, estimate_insertion_axis, strip_fitting_surface


def _accuracy(keep, labels):
    inner_removed = (~keep[labels == syn.INNER]).mean()
    outer_kept = keep[labels == syn.OUTER].mean()
    return inner_removed, outer_kept


def test_crown_upright(crown):
    mesh, labels = crown
    assert mesh.is_watertight  # input is a closed solid
    keep, info = classify_fitting_surface(mesh)
    inner_removed, outer_kept = _accuracy(keep, labels)
    assert inner_removed >= 0.99
    assert outer_kept >= 0.98
    assert np.dot(info["insertionAxis"], [0, 0, 1]) > 0.98
    out, stats = strip_fitting_surface(mesh)
    assert not out.is_watertight
    assert stats["watertight"] is False
    assert 0.3 < stats["removedRatio"] < 0.7
    assert not stats["fallbackUsed"]


@pytest.mark.parametrize("seed", [1, 2, 3, 4])
def test_crown_any_orientation(crown, seed):
    """Axis is estimated (incl. occlusal-down exports) — no reliance on +Z."""
    mesh, labels = crown
    m = mesh.copy()
    T = syn.random_rotation(seed)
    m.apply_transform(T)
    axis, source, conf = estimate_insertion_axis(m)
    assert source == "estimated"
    assert np.dot(axis, T[:3, :3] @ [0, 0, 1]) > 0.97
    keep, _ = classify_fitting_surface(m)
    inner_removed, outer_kept = _accuracy(keep, labels)
    assert inner_removed >= 0.98 and outer_kept >= 0.97


def test_occlusal_down(crown):
    mesh, labels = crown
    m = mesh.copy()
    m.apply_transform(np.diag([1, -1, -1, 1.0]))  # flipped upside down
    keep, info = classify_fitting_surface(m)
    assert info["insertionAxis"][2] < -0.97
    assert _accuracy(keep, labels)[0] >= 0.98


def test_provided_axis(crown):
    mesh, labels = crown
    keep, info = classify_fitting_surface(mesh, insertion_axis=[0, 0, 2])
    assert info["axisSource"] == "provided"
    assert _accuracy(keep, labels) >= (0.99, 0.98)


def test_bridge_removes_both_intaglios():
    mesh, labels = syn.bridge()
    keep, info = classify_fitting_surface(mesh)
    inner_removed, outer_kept = _accuracy(keep, labels)
    assert inner_removed >= 0.98
    # pontic tissue side (downward) is removed too; abutment outer anatomy is kept
    assert outer_kept >= 0.85
    out, _ = strip_fitting_surface(mesh)
    labels = trimesh.graph.connected_component_labels(out.face_adjacency, node_count=len(out.faces))
    for comp in np.unique(labels):
        part = out.submesh([np.nonzero(labels == comp)[0]], append=True)
        assert not part.is_watertight  # no closed body survives, incl. the pontic


def test_solid_without_cavity_is_still_opened():
    mesh = syn.solid_block()
    out, stats = strip_fitting_surface(mesh, insertion_axis=[0, 0, 1])
    assert not out.is_watertight
    assert stats["removedFaces"] > 0


def test_bad_axis(crown):
    with pytest.raises(ValueError):
        strip_fitting_surface(crown[0], insertion_axis=[0, 0, 0])
