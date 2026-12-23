"""Benchmark (not part of the default run): pnpm --filter @dd/workers-python test:perf"""
import time

import pytest

from dd_workers import synthetic as syn
from dd_workers.meshio import export_stl
from dd_workers.preview import PreviewOptions, make_preview


@pytest.mark.slow
@pytest.mark.parametrize("profile,sections", [(354, 354), (1000, 1000)])
def test_preview_large_mesh(profile, sections):
    mesh, _ = syn.crown(profile, sections)
    data = export_stl(mesh)
    t = time.perf_counter()
    r = make_preview(data, "big.stl", PreviewOptions(case_ref="DC-PERF", version_label="v1"))
    dt = time.perf_counter() - t
    print(f"\n{len(mesh.faces)} faces / {len(data) / 1e6:.1f} MB -> {r.triangles} faces, {len(r.data) / 1e6:.1f} MB GLB in {dt:.1f}s; timings {r.stats['timingsMs']}")
    assert r.triangles <= 150000
