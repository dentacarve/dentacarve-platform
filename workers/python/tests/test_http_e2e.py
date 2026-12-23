"""End-to-end: run the dev server, serve input / accept output from a fixture HTTP server
(standing in for presigned R2 URLs), call /api/preview and /api/dicom/deidentify."""
import hashlib
import json
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from dd_workers.devserver import make_server
from dd_workers.meshio import export_stl, read_glb_metadata

from .conftest import SECRET
from .test_dicom import make_dcm


class Store:
    def __init__(self):
        self.objects = {}
        self.content_types = {}


@pytest.fixture(scope="module")
def storage():
    store = Store()

    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            data = store.objects.get(self.path)
            if data is None:
                self.send_response(404)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_PUT(self):
            n = int(self.headers["content-length"])
            store.objects[self.path] = self.rfile.read(n)
            store.content_types[self.path] = self.headers.get("content-type")
            self.send_response(200)
            self.end_headers()

        def log_message(self, *a):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    store.base = f"http://127.0.0.1:{srv.server_address[1]}"
    yield store
    srv.shutdown()


@pytest.fixture(scope="module")
def worker():
    srv = make_server("127.0.0.1", 0)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def call(base, path, body=None, secret=SECRET, method=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method or ("POST" if data else "GET"))
    req.add_header("content-type", "application/json")
    if secret:
        req.add_header("x-worker-secret", secret)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def preview_body(storage, **opts):
    return {
        "jobId": "job_1",
        "caseRef": "DF-2026-0042",
        "versionLabel": "v1",
        "input": {"url": storage.base + "/in/crown.stl", "filename": "crown.stl"},
        "output": {"uploadUrl": storage.base + "/out/preview.glb?sig=abc", "key": "cases/42/preview.glb"},
        "options": dict({"decimateTo": 150000, "stripFittingSurface": True, "watermarkText": "DentaCarve preview", "format": "glb"}, **opts),
    }


def test_health(worker):
    status, body = call(worker, "/api/health", secret=None)
    assert status == 200 and body["ok"] and body["deps"]["trimesh"]


def test_preview_e2e(worker, storage, dense_crown):
    storage.objects["/in/crown.stl"] = export_stl(dense_crown[0])
    status, body = call(worker, "/api/preview", preview_body(storage))
    assert status == 200, body
    assert body["ok"] is True
    out = body["output"]
    uploaded = storage.objects["/out/preview.glb?sig=abc"]
    assert storage.content_types["/out/preview.glb?sig=abc"] == "model/gltf-binary"
    assert out["key"] == "cases/42/preview.glb" and out["format"] == "glb"
    assert out["bytes"] == len(uploaded) and out["sha256"] == hashlib.sha256(uploaded).hexdigest()
    assert out["triangles"] <= 150000
    assert body["stats"]["removedRatio"] > 0.3
    assert read_glb_metadata(uploaded)["caseRef"] == "DF-2026-0042"


def test_preview_stl_e2e(worker, storage, crown):
    storage.objects["/in/crown.stl"] = export_stl(crown[0])
    status, body = call(worker, "/api/preview", preview_body(storage, format="stl"))
    assert status == 200 and body["output"]["format"] == "stl"
    assert storage.content_types["/out/preview.glb?sig=abc"] == "model/stl"


def test_bad_secret(worker, storage):
    status, body = call(worker, "/api/preview", preview_body(storage), secret="nope")
    assert status == 401 and body == {"ok": False, "error": {"code": "UNAUTHENTICATED", "message": body["error"]["message"], "retryable": False}}


def test_missing_input_object(worker, storage):
    b = preview_body(storage)
    b["input"]["url"] = storage.base + "/in/missing.stl"
    status, body = call(worker, "/api/preview", b)
    assert status == 502 and body["error"]["code"] == "INPUT_FETCH_FAILED" and body["error"]["retryable"] is False


def test_bad_request(worker, storage):
    b = preview_body(storage)
    del b["output"]
    status, body = call(worker, "/api/preview", b)
    assert status == 400 and body["error"]["code"] == "BAD_REQUEST"


def test_invalid_mesh(worker, storage):
    storage.objects["/in/bad.stl"] = b"solid x\nnot really\n"
    b = preview_body(storage)
    b["input"] = {"url": storage.base + "/in/bad.stl", "filename": "bad.stl"}
    status, body = call(worker, "/api/preview", b)
    assert status == 422 and body["ok"] is False and body["error"]["retryable"] is False


def test_unknown_route(worker):
    status, body = call(worker, "/api/nope", {"a": 1})
    assert status == 404


def test_dicom_e2e(worker, storage):
    storage.objects["/in/scan.dcm"] = make_dcm(1)
    body = {
        "jobId": "job_2",
        "caseRef": "DF-2026-0042",
        "input": {"url": storage.base + "/in/scan.dcm", "filename": "scan.dcm"},
        "output": {"uploadUrl": storage.base + "/out/deid.zip", "key": "cases/42/deid.zip"},
        "options": {"removeTags": "default"},
    }
    status, res = call(worker, "/api/dicom/deidentify", body)
    assert status == 200, res
    assert res["output"]["files"] == 1 and res["output"]["key"] == "cases/42/deid.zip"
    assert storage.content_types["/out/deid.zip"] == "application/zip"
    assert res["stats"]["changedTags"]["PatientName"] == 1


def test_dicom_rejects_non_dicom(worker, storage):
    storage.objects["/in/x.dcm"] = b"hello world" * 50
    body = {
        "jobId": "job_3",
        "caseRef": "DF-1",
        "input": {"url": storage.base + "/in/x.dcm", "filename": "x.dcm"},
        "output": {"uploadUrl": storage.base + "/out/x.zip", "key": "k"},
    }
    status, res = call(worker, "/api/dicom/deidentify", body)
    assert status == 422 and res["error"]["code"] == "NOT_DICOM"


def test_allowed_hosts(worker, storage, monkeypatch):
    monkeypatch.setenv("WORKER_ALLOWED_HOSTS", "r2.cloudflarestorage.com")
    status, body = call(worker, "/api/preview", preview_body(storage))
    assert status == 400 and "WORKER_ALLOWED_HOSTS" in body["error"]["message"]


def test_vercel_handlers_importable():
    import importlib.util
    import pathlib

    root = pathlib.Path(__file__).resolve().parent.parent / "api"
    for rel, route in (("preview.py", "preview"), ("health.py", "health"), ("dicom/deidentify.py", "dicom/deidentify")):
        spec = importlib.util.spec_from_file_location("h_" + route.replace("/", "_"), root / rel)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        assert mod.handler.ROUTE == route


def test_analyze_e2e_with_prep_output(worker, storage):
    from dd_workers import synthetic

    storage.objects["/in/arch.stl"] = export_stl(synthetic.dental_arch("lower"))
    body = {
        "jobId": "job_a",
        "caseRef": "DF-1",
        "input": {"url": storage.base + "/in/arch.stl", "filename": "LowerJaw.stl"},
        "output": {"uploadUrl": storage.base + "/out/prep.stl?sig=1", "key": "cases/1/prep.stl"},
    }
    status, res = call(worker, "/api/analyze", body)
    assert status == 200, res
    assert res["report"]["jaw"]["value"] == "LOWER" and res["report"]["score"] >= 90
    up = storage.objects["/out/prep.stl?sig=1"]
    assert storage.content_types["/out/prep.stl?sig=1"] == "model/stl"
    assert res["output"]["bytes"] == len(up) and res["output"]["sha256"] == hashlib.sha256(up).hexdigest()
    # report-only call (no output)
    body.pop("output")
    status, res = call(worker, "/api/analyze", body)
    assert status == 200 and "output" not in res and res["report"]["toothRegions"] >= 12
