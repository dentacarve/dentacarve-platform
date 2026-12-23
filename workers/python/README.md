# workers/python — `dd_workers`

Python workers for 3D / DICOM jobs (BRD §7.4, §7.9):

- **Protected customer preview** of a design mesh (crown, bridge, guide, denture, aligner):
  fitting surface removed, decimated to a triangle budget, visibly embossed watermark, per-case
  traceable micro-perturbation, metadata stamped, exported as GLB (default) or STL.
- **DICOM de-identification** (PS3.15 Annex E basic profile) of a single file or a ZIP series.

Layout:

| Path                                                                           | What                                                                                                                                         |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `dd_workers/meshio.py`                                                         | `load_mesh(bytes, filename)` — STL (ascii/binary) / PLY / OBJ / ZIP (first mesh), size + triangle guards; `export_glb`, `export_stl`         |
| `dd_workers/safezip.py`                                                        | in-memory ZIP reading: zip-bomb ratio, entry count, total size, path traversal, encrypted entries                                            |
| `dd_workers/fitting.py`                                                        | `estimate_insertion_axis`, `classify_fitting_surface`, `strip_fitting_surface`                                                               |
| `dd_workers/raster.py`                                                         | numpy orthographic depth buffer used for visibility + watermark projection                                                                   |
| `dd_workers/decimate.py`                                                       | `decimate(mesh, target_faces)` — quadric (fast-simplification) with clustering fallback                                                      |
| `dd_workers/watermark.py`                                                      | `watermark_mesh`, `perturbation_field`, `match_perturbation`                                                                                 |
| `dd_workers/preview.py`                                                        | `make_preview(bytes, filename, PreviewOptions)` — the whole pipeline                                                                         |
| `dd_workers/dicom.py`                                                          | `deidentify_dicom(bytes, filename, case_ref, remove_tags)`                                                                                   |
| `dd_workers/service.py`                                                        | HTTP contract (auth, fetch/PUT presigned URLs, error envelope) shared by every transport                                                     |
| `dd_workers/devserver.py`                                                      | local server (stdlib `http.server`)                                                                                                          |
| `dd_workers/analyze.py`                                                        | `analyze_mesh` (scan pre-check report) + `prepare_mesh` (AI prep package: cleaned, oriented scan) — Phase 4                                  |
| `dd_workers/synthetic.py`                                                      | procedural crown / bridge meshes and dental arches (`dental_arch`, `punch_holes`, `with_defects`) for tests and benchmarks (no patient data) |
| `api/preview.py`, `api/health.py`, `api/dicom/deidentify.py`, `api/analyze.py` | Vercel Python functions (`handler` classes)                                                                                                  |

## Run it

```bash
pnpm dev:workers                     # from the repo root -> http://localhost:4100
# or
cd workers/python && sh scripts/py.sh -m dd_workers.devserver --port 4100
curl localhost:4100/api/health
```

`scripts/py.sh` creates `workers/python/.venv` (Python 3.9+, pinned `requirements-dev.txt`) on
first use, so `pnpm test` works on a fresh clone. The dev server reads `workers/python/.env`
(copy `.env.example`) without overriding real env vars.

### Configure the API (`apps/api/.env`)

```bash
WORKER_URL=http://localhost:4100
WORKER_SHARED_SECRET=<same value as the worker's WORKER_SHARED_SECRET>
```

Worker env (`workers/python/.env` locally, project env on Vercel):

| Var                                                                                                                     | Required            | Meaning                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------- |
| `WORKER_SHARED_SECRET`                                                                                                  | yes                 | compared (constant time) with the `x-worker-secret` header                                           |
| `WATERMARK_SECRET`                                                                                                      | recommended in prod | mixed into the per-case perturbation seed so nobody can regenerate (and subtract) it from a case ref |
| `WORKER_ALLOWED_HOSTS`                                                                                                  | recommended in prod | comma list of hosts input/output URLs may use (e.g. `<account>.r2.cloudflarestorage.com`)            |
| `WORKER_MAX_INPUT_BYTES`, `WORKER_MAX_TRIANGLES`, `WORKER_MAX_ZIP_*`, `WORKER_MAX_PREVIEW_FACES`, `WORKER_HTTP_TIMEOUT` | no                  | limits, see `dd_workers/limits.py`                                                                   |

## HTTP contract

All POSTs need `x-worker-secret`. The worker GETs `input.url`, processes, PUTs the result to
`output.uploadUrl` and never holds storage credentials. Errors are always
`{ok:false, error:{code, message, retryable}}`.

`POST /api/preview`

```json
{
  "jobId": "job_1",
  "caseRef": "DC-2026-0042",
  "versionLabel": "v1",
  "input": { "url": "<presigned GET>", "filename": "crown.stl" },
  "output": { "uploadUrl": "<presigned PUT>", "key": "cases/42/preview.glb" },
  "options": {
    "decimateTo": 150000,
    "stripFittingSurface": true,
    "watermarkText": "DentaCarve preview",
    "format": "glb"
  }
}
```

→ `200 {"ok":true,"output":{"key","bytes","sha256","triangles","format","contentType"},"stats":{...}}`.
The PUT uses `content-type: model/gltf-binary` (GLB) or `model/stl` — sign the PUT URL with that
content type. Optional extra options: `insertionAxis: [x,y,z]` (occlusal-up direction, skips
estimation), `perturbationMm` (0–0.2, default 0.05).

`stats` includes `inputTriangles, triangles, removedRatio, removedAreaRatio, removedFaces,
insertionAxis, axisSource (estimated | estimated+margin | provided | fallback-z), axisConfidence,
fallbackUsed, watermarkFaces, watermarkViews, watermarkFingerprint, perturbationMm, decimation, timingsMs`.

`POST /api/dicom/deidentify` — same envelope, `options: {"removeTags":"default"}`; output is a
ZIP (`application/zip`) and `stats` is the de-identification report
(`files, skippedNonDicom, changedTags, uidsRemapped, burnedInAnnotationReview, warnings`).

`POST /api/analyze` (Phase 4: integrations-ai) — scan pre-check, same auth and error envelope:

```json
{
  "jobId": "…",
  "caseRef": "DC-…",
  "input": { "url": "<presigned GET>", "filename": "LowerJaw.stl" },
  "output": { "uploadUrl": "<presigned PUT>", "key": "…" }
}
```

`output` is optional: when present the cleaned, occlusal-oriented scan (fragments, degenerate and
duplicate faces removed; holes are NOT filled) is PUT as binary STL (`model/stl`) — the AI prep
package. Response: `{"ok":true,"report":{…},"output":{"key":…,"sizeBytes":…,"sha256":…}}`.
The report has `score` (0–100), `worst`, `summary`, `issues[]` (`code`, `severity`, plain-English
`message`, `penalty`, `data`) with codes `LOW_TRIANGLE_COUNT, LOW_RESOLUTION, HOLES,
NON_MANIFOLD_EDGES, DEGENERATE_FACES, LOOSE_FRAGMENTS, MULTIPLE_BODIES, UNITS, JAW_UNKNOWN,
ORIENTATION_UNCERTAIN`, plus `mesh` metrics, `units {guess, factorToMm, confidence}`,
`jaw {value UPPER|LOWER|BOTH|UNKNOWN, confidence, source}`, `scanType`, `toothRegions` and
`orientation {matrix (4×4), occlusalAxis, confidence, method, archFitR2}`. The API keeps an
in-process STL-only fallback with the same report shape for when this route is missing.

`GET /api/health` — no auth; versions of the native deps.

| code                                                            | status | retryable                       | when                                                               |
| --------------------------------------------------------------- | ------ | ------------------------------- | ------------------------------------------------------------------ |
| `UNAUTHENTICATED`                                               | 401    | no                              | bad/missing secret                                                 |
| `WORKER_MISCONFIGURED`                                          | 500    | no                              | worker has no secret set                                           |
| `BAD_REQUEST`                                                   | 400    | no                              | missing fields, bad options, host not allowed                      |
| `INPUT_FETCH_FAILED` / `OUTPUT_UPLOAD_FAILED`                   | 502    | yes for network/5xx/403/408/429 | storage problems (403 = expired presigned URL → re-sign and retry) |
| `INPUT_TOO_LARGE`                                               | 413    | no                              | size / triangle limits                                             |
| `UNSUPPORTED_FORMAT`, `INVALID_MESH`, `ZIP_UNSAFE`, `NOT_DICOM` | 422    | no                              | bad input                                                          |
| `OUT_OF_MEMORY`                                                 | 507    | no                              | needs the bigger worker host                                       |
| `INTERNAL`                                                      | 500    | yes                             | bug                                                                |

## How the protection works (and what is approximate)

**Fitting surface.** The axis is estimated from faces deep inside the convex hull (the cavity):
their area × depth² weighted mean normal points out of the opening. A first visibility pass is
then refined by fitting a plane through the opening's rim (the margin line). Visibility = the mesh
is rendered (numpy depth buffer) from ~60 directions over the upper hemisphere (occlusal + lateral,
never from below); faces seen from at least one view are outer anatomy, the rest (intaglio, margin
underside) is removed. Tiny islands/holes (< 1 % area) are cleaned up. Any connected body that
would still be closed loses its lowest downward-facing band, so the output never contains a closed
solid.

Accuracy on the synthetic crowns (tests): ≥ 99 % of intaglio faces removed, ≥ 98 % of outer faces
kept, axis within ~1° in any orientation (incl. occlusal-down). Known approximations on real cases:

- A thin band (~1 pixel, ~0.05–0.4 mm) at the margin can go either way.
- Pontic tissue surfaces and connector undersides that face straight down are removed with the
  intaglio (acceptable for a preview; lateral-facing pontic surfaces are kept).
- Very shallow restorations (veneers, thin onlays) or meshes with no clear opening give a low
  `axisConfidence`; the API can pass `insertionAxis` explicitly (e.g. from the design software).
- Full dentures / guides / aligners follow the same principle but have only been checked on
  synthetic shapes; review the first real previews of each type.
- Everything assumes millimetre units (perturbation and emboss sizes).

**Watermark.** The text (`watermarkText`, wrapped at 12 chars) and the case ref are embossed as
raised 5×7 pixel blocks projected onto the surface from the occlusal and four lateral views
(forest-green face colour in GLB). Then every vertex is displaced along its normal by a smooth
pseudo-random field (wavelength ~1–3 mm, |d| ≤ 0.05 mm, median ~0.03 mm) seeded by
`sha256(WATERMARK_SECRET | caseRef | versionLabel)`: identical input + case → byte-identical
output; another case → different geometry. `match_perturbation()` correlates a leaked file with a
case. Metadata: GLB `scenes[0].extras` (`caseRef`, `version`, `notForManufacture`, fingerprint);
STL 80-byte header `DentaCarve PREVIEW NOT FOR MANUFACTURE case=… v=…`.

**DICOM.** PS3.15 E.1-1 basic profile subset (~110 attributes, incl. inside sequences): names, IDs,
birth date, addresses, institution, physicians/operators, dates, descriptions removed or emptied;
PatientName/ID set to the case ref; all UIDs remapped to `2.25.<hash>` with a per-job random salt
(consistent within the job, unlinkable across jobs; file-meta SOP UID kept in sync); private tags,
overlays and curves removed; `PatientIdentityRemoved=YES` + method code 113100. Files are renamed
`DICOM/IM00001.dcm`; non-DICOM files in a ZIP are dropped and listed by hash. Pixel data is not
OCR'd: US/SC/OT/secondary-capture or `BurnedInAnnotation=YES` sets `burnedInAnnotationReview`.

## Performance (MacBook, Apple silicon, Python 3.9, single thread)

| Input                                                         | Time                                  | Peak RSS |
| ------------------------------------------------------------- | ------------------------------------- | -------- |
| 501k triangles, 25 MB binary STL → 147k-triangle GLB (3.9 MB) | 3.0 s (load 0.6, strip 1.9, rest 0.5) | ~1.0 GB  |
| 1M triangles, 50 MB                                           | 3.8 s                                 | —        |
| 4M triangles, 200 MB                                          | 11.3 s (load 7.8)                     | ~2.7 GB  |

Inputs above 300k triangles are pre-decimated before fitting-surface detection.
`pnpm --filter @dd/workers-python test:perf` reruns the benchmark.

## Tests

```bash
pnpm --filter @dd/workers-python test        # 79 tests, ~15 s (also run by `pnpm test` at the root)
pnpm --filter @dd/workers-python test:perf   # 500k / 4M-triangle benchmarks
```

Covers: every loader format + ZIP safety, fitting-surface removal (upright, random rotations,
occlusal-down, provided axis, bridge, closed solid fallback), triangle budgets, watermark
determinism / per-case difference / amplitude / leak matching, GLB round-trip + metadata, STL
header, DICOM de-id on pydicom-generated files, scan analysis on generated arches (holes,
non-manifold edges, degenerate faces, fragments, units, jaw, orientation, tooth regions, prep output), and an end-to-end run of the dev server against a
local HTTP server standing in for presigned R2 URLs.

## Deploying

Vercel: set the project root to `workers/python`; `requirements.txt` is pinned; `vercel.json`
gives `api/preview.py` 3 GB / 300 s (needs a Pro plan; Hobby caps at 2 GB / 60 s, which handles
roughly ≤ 1M-triangle uploads). Dependencies are ~125 MB unzipped (scipy is most of it), under
the 250 MB function limit. Full-arch / CBCT-sized jobs belong on a small always-on worker that
runs `python -m dd_workers.devserver --host 0.0.0.0` (or imports `dd_workers.service.dispatch`)
behind the same contract.
