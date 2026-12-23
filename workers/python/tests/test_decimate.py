import pytest

from dd_workers.decimate import _clustering, decimate
from dd_workers.fitting import strip_fitting_surface


@pytest.mark.parametrize("target", [2000, 10000, 40000])
def test_budget_respected(dense_crown, target):
    mesh, _ = dense_crown
    out, info = decimate(mesh, target)
    assert len(out.faces) <= target
    assert len(out.faces) >= 0.8 * target
    assert info["method"].startswith("quadric")


def test_noop_under_budget(crown):
    out, info = decimate(crown[0], 10**6)
    assert out is crown[0] and info["method"] == "none"


def test_open_mesh_after_strip(dense_crown):
    shell, _ = strip_fitting_surface(dense_crown[0])
    out, _ = decimate(shell, 5000)
    assert len(out.faces) <= 5000


def test_clustering_fallback(dense_crown):
    out = _clustering(dense_crown[0], 3000)
    assert 0 < len(out.faces) <= 3000
