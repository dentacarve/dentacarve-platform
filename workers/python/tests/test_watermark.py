import numpy as np

from dd_workers.fitting import strip_fitting_surface
from dd_workers.watermark import match_perturbation, perturbation_field, watermark_mesh, watermark_seed


def _shell(crown):
    return strip_fitting_surface(crown[0])[0]


def test_deterministic_per_case(crown):
    shell = _shell(crown)
    a, sa = watermark_mesh(shell, "PREVIEW", case_ref="DC-1", version="v1")
    b, sb = watermark_mesh(shell, "PREVIEW", case_ref="DC-1", version="v1")
    assert np.array_equal(a.vertices, b.vertices) and np.array_equal(a.faces, b.faces)
    assert sa == sb


def test_differs_between_cases(crown):
    shell = _shell(crown)
    a, sa = watermark_mesh(shell, "PREVIEW", case_ref="DC-1", emboss=False)
    b, sb = watermark_mesh(shell, "PREVIEW", case_ref="DC-2", emboss=False)
    assert not np.allclose(a.vertices, b.vertices)
    assert sa["watermarkFingerprint"] != sb["watermarkFingerprint"]


def test_perturbation_amplitude(crown):
    shell = _shell(crown)
    out, _ = watermark_mesh(shell, "", case_ref="DC-1", amplitude_mm=0.05, emboss=False)
    d = np.linalg.norm(out.vertices - shell.vertices, axis=1)
    assert d.max() <= 0.05 + 1e-9
    assert 0.02 <= np.median(d) <= 0.05  # not dimensionally accurate anywhere in particular


def test_visible_emboss_adds_geometry(crown):
    shell = _shell(crown)
    out, stats = watermark_mesh(shell, "DENTACARVE PREVIEW", case_ref="DC-2026-0001")
    assert stats["watermarkViews"] >= 4
    assert stats["watermarkFaces"] > 500
    assert len(out.faces) == len(shell.faces) + stats["watermarkFaces"]
    # embossed cells stand proud of the surface (outside the original bounds somewhere)
    assert (out.vertices.max(axis=0) > shell.vertices.max(axis=0) + 0.05).any() or (
        out.vertices.min(axis=0) < shell.vertices.min(axis=0) - 0.05
    ).any()


def test_secret_changes_field(monkeypatch):
    pts = np.random.default_rng(0).random((100, 3)) * 10
    f1 = perturbation_field(pts, watermark_seed("DC-1"))
    monkeypatch.setenv("WATERMARK_SECRET", "s3cret")
    f2 = perturbation_field(pts, watermark_seed("DC-1"))
    assert not np.allclose(f1, f2)


def test_leak_traceable(crown):
    shell = _shell(crown)
    leaked, _ = watermark_mesh(shell, "", case_ref="DC-7", emboss=False)
    assert match_perturbation(shell, leaked, "DC-7") > 0.95
    assert abs(match_perturbation(shell, leaked, "DC-8")) < 0.3
