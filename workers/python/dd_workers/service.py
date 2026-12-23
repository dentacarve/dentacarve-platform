"""HTTP contract shared by the Vercel functions (api/*.py) and the local dev server.

POST /api/preview            {jobId, caseRef, versionLabel, input:{url, filename}, output:{uploadUrl, key},
                              options:{decimateTo, stripFittingSurface, watermarkText, format}}
POST /api/dicom/deidentify   {jobId, caseRef, input:{url, filename}, output:{uploadUrl, key}, options:{removeTags}}
POST /api/analyze            {jobId, caseRef?, input:{url, filename}, output?:{uploadUrl, key}} -> {ok, report, output?}
GET  /api/health

Auth: header ``x-worker-secret`` must equal env ``WORKER_SHARED_SECRET`` (constant-time compare).
Success: 200 {ok: true, output: {key, bytes, sha256, ...}, stats}
Failure: 4xx/5xx {ok: false, error: {code, message, retryable}}

The worker only ever sees short-lived presigned URLs: it GETs input.url and PUTs the result to
output.uploadUrl. It never holds storage credentials.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler
from typing import Any, Dict, Mapping, Optional, Tuple

from . import __version__, limits
from .errors import WorkerError, bad_request, too_large

JSON = Dict[str, Any]


# ---------------------------------------------------------------- auth
def check_secret(headers: Mapping[str, str]) -> None:
    secret = os.environ.get("WORKER_SHARED_SECRET", "")
    given = headers.get("x-worker-secret") or ""
    if not secret:
        raise WorkerError("WORKER_MISCONFIGURED", "WORKER_SHARED_SECRET is not set on the worker", 500)
    if not hmac.compare_digest(secret.encode(), given.encode()):
        raise WorkerError("UNAUTHENTICATED", "bad or missing x-worker-secret", 401)


# ---------------------------------------------------------------- transfer
def _check_url(url: str) -> None:
    p = urllib.parse.urlparse(url or "")
    if p.scheme not in ("http", "https") or not p.netloc:
        raise bad_request("URLs must be absolute http(s) URLs")
    allowed = [h.strip().lower() for h in os.environ.get("WORKER_ALLOWED_HOSTS", "").split(",") if h.strip()]
    host = (p.hostname or "").lower()
    if allowed and not any(host == a or host.endswith("." + a) for a in allowed):
        raise bad_request(f"host {host!r} is not in WORKER_ALLOWED_HOSTS")


def _transfer_error(kind: str, e: Exception) -> WorkerError:
    code = "INPUT_FETCH_FAILED" if kind == "fetch" else "OUTPUT_UPLOAD_FAILED"
    if isinstance(e, urllib.error.HTTPError):
        retry = e.code >= 500 or e.code in (403, 408, 429)  # 403 = presigned URL expired -> re-sign + retry
        return WorkerError(code, f"{kind} returned HTTP {e.code}", 502, retry)
    return WorkerError(code, f"{kind} failed: {type(e).__name__}", 502, True)


def fetch_bytes(url: str, max_bytes: int = 0) -> bytes:
    max_bytes = max_bytes or limits.MAX_INPUT_BYTES
    _check_url(url)
    req = urllib.request.Request(url, method="GET", headers={"user-agent": f"dd-workers/{__version__}"})
    try:
        with urllib.request.urlopen(req, timeout=limits.HTTP_CONNECT_TIMEOUT) as resp:
            declared = resp.headers.get("content-length")
            if declared and declared.isdigit() and int(declared) > max_bytes:
                raise too_large(f"input is {declared} bytes (limit {max_bytes})")
            chunks = []
            total = 0
            while True:
                chunk = resp.read(1 << 20)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise too_large(f"input exceeds {max_bytes} bytes")
                chunks.append(chunk)
            return b"".join(chunks)
    except WorkerError:
        raise
    except Exception as e:
        raise _transfer_error("fetch", e) from e


def put_bytes(url: str, data: bytes, content_type: str) -> None:
    _check_url(url)
    req = urllib.request.Request(
        url,
        data=data,
        method="PUT",
        headers={"content-type": content_type, "content-length": str(len(data))},
    )
    try:
        with urllib.request.urlopen(req, timeout=max(limits.HTTP_CONNECT_TIMEOUT, 120)) as resp:
            resp.read()
    except Exception as e:
        raise _transfer_error("upload", e) from e


# ---------------------------------------------------------------- request parsing
def _str(d: Mapping[str, Any], key: str, required: bool = True, max_len: int = 2048) -> str:
    v = d.get(key)
    if v is None or v == "":
        if required:
            raise bad_request(f"{key} is required")
        return ""
    if not isinstance(v, str) or len(v) > max_len:
        raise bad_request(f"{key} must be a string (<= {max_len} chars)")
    return v


def _io(body: JSON) -> Tuple[str, str, str, str]:
    inp = body.get("input")
    out = body.get("output")
    if not isinstance(inp, dict) or not isinstance(out, dict):
        raise bad_request("input and output objects are required")
    return (
        _str(inp, "url", max_len=8192),
        _str(inp, "filename", required=False, max_len=255),
        _str(out, "uploadUrl", max_len=8192),
        _str(out, "key", max_len=1024),
    )


# ---------------------------------------------------------------- handlers
def handle_preview(body: JSON) -> JSON:
    from .preview import PreviewOptions, make_preview

    _str(body, "jobId", max_len=128)
    case_ref = _str(body, "caseRef", max_len=64)
    version = _str(body, "versionLabel", required=False, max_len=64)
    in_url, filename, up_url, key = _io(body)
    opts = PreviewOptions.from_dict(body.get("options") or {}, case_ref=case_ref, version_label=version)
    t = time.perf_counter()
    data = fetch_bytes(in_url)
    fetch_ms = int((time.perf_counter() - t) * 1000)
    result = make_preview(data, filename, opts)
    t = time.perf_counter()
    put_bytes(up_url, result.data, result.content_type)
    result.stats.setdefault("timingsMs", {}).update({"fetch": fetch_ms, "upload": int((time.perf_counter() - t) * 1000)})
    return {
        "ok": True,
        "output": {
            "key": key,
            "bytes": len(result.data),
            "sha256": result.sha256,
            "triangles": result.triangles,
            "format": result.format,
            "contentType": result.content_type,
        },
        "stats": result.stats,
    }


def handle_deidentify(body: JSON) -> JSON:
    from .dicom import deidentify_dicom

    _str(body, "jobId", max_len=128)
    case_ref = _str(body, "caseRef", required=False, max_len=64)
    in_url, filename, up_url, key = _io(body)
    options = body.get("options") or {}
    remove = options.get("removeTags", "default") if isinstance(options, dict) else "default"
    data = fetch_bytes(in_url)
    res = deidentify_dicom(data, filename, case_ref=case_ref, remove_tags=str(remove))
    put_bytes(up_url, res.data, "application/zip")
    return {
        "ok": True,
        "output": {
            "key": key,
            "bytes": len(res.data),
            "sha256": hashlib.sha256(res.data).hexdigest(),
            "files": res.files,
            "format": "zip",
            "contentType": "application/zip",
        },
        "stats": res.report,
    }


def handle_analyze(body: JSON) -> JSON:
    """Scan pre-check. ``output`` is optional: when given, the oriented + cleaned prep copy
    (binary STL, mm) is PUT there and described in ``output``."""
    from .analyze import analyze_mesh, prepare_mesh
    from .meshio import export_stl, load_mesh

    _str(body, "jobId", max_len=128)
    case_ref = _str(body, "caseRef", required=False, max_len=64)
    inp = body.get("input")
    if not isinstance(inp, dict):
        raise bad_request("input object is required")
    in_url = _str(inp, "url", max_len=8192)
    filename = _str(inp, "filename", required=False, max_len=255)
    out = body.get("output")
    if out is not None and not isinstance(out, dict):
        raise bad_request("output must be an object")
    t = time.perf_counter()
    data = fetch_bytes(in_url)
    fetch_ms = int((time.perf_counter() - t) * 1000)
    t = time.perf_counter()
    mesh = load_mesh(data, filename)
    report = analyze_mesh(mesh, filename)
    report["timingsMs"] = {"fetch": fetch_ms, "analyze": int((time.perf_counter() - t) * 1000)}
    res: JSON = {"ok": True, "report": report}
    if out:
        up_url = _str(out, "uploadUrl", max_len=8192)
        key = _str(out, "key", max_len=1024)
        prep = prepare_mesh(mesh, report)
        stl = export_stl(prep, f"DentaCarve PREP oriented mm case={case_ref}"[:80])
        put_bytes(up_url, stl, "model/stl")
        res["output"] = {
            "key": key,
            "bytes": len(stl),
            "sha256": hashlib.sha256(stl).hexdigest(),
            "triangles": int(len(prep.faces)),
            "format": "stl",
            "contentType": "model/stl",
        }
    return res


def health() -> JSON:
    deps: Dict[str, Optional[str]] = {}
    for mod in ("numpy", "trimesh", "scipy", "pydicom", "fast_simplification"):
        try:
            deps[mod] = getattr(__import__(mod), "__version__", "installed")
        except Exception:
            deps[mod] = None
    return {
        "ok": True,
        "status": "ok",
        "service": "dd-workers",
        "version": __version__,
        "python": sys.version.split()[0],
        "deps": deps,
        "secretConfigured": bool(os.environ.get("WORKER_SHARED_SECRET")),
    }


ROUTES = {"preview": handle_preview, "dicom/deidentify": handle_deidentify, "analyze": handle_analyze}


def route_for(path: str) -> str:
    p = urllib.parse.urlparse(path).path.rstrip("/")
    if p.startswith("/api/"):
        p = p[len("/api/") :]
    return p.lstrip("/")


def dispatch(method: str, route: str, headers: Mapping[str, str], raw: bytes) -> Tuple[int, JSON]:
    """Pure request -> (status, json) function used by every transport."""
    try:
        if route == "health":
            if method != "GET":
                raise WorkerError("METHOD_NOT_ALLOWED", "use GET", 405)
            return 200, health()
        fn = ROUTES.get(route)
        if fn is None:
            raise WorkerError("NOT_FOUND", f"no route {route!r}", 404)
        if method != "POST":
            raise WorkerError("METHOD_NOT_ALLOWED", "use POST", 405)
        check_secret(headers)
        if len(raw) > limits.MAX_REQUEST_BODY:
            raise bad_request("request body too large")
        try:
            body = json.loads(raw or b"{}")
        except ValueError as e:
            raise bad_request(f"invalid JSON: {e}") from e
        if not isinstance(body, dict):
            raise bad_request("body must be a JSON object")
        t = time.perf_counter()
        res = fn(body)
        _log(route, body.get("jobId"), 200, time.perf_counter() - t)
        return 200, res
    except WorkerError as e:
        _log(route, None, e.status, 0, e.code)
        return e.status, {"ok": False, "error": e.to_dict()}
    except MemoryError:
        _log(route, None, 507, 0, "OUT_OF_MEMORY")
        return 507, {"ok": False, "error": {"code": "OUT_OF_MEMORY", "message": "file too large for this worker", "retryable": False}}
    except Exception as e:  # noqa: BLE001 - last-resort envelope
        traceback.print_exc(file=sys.stderr)
        return 500, {"ok": False, "error": {"code": "INTERNAL", "message": f"{type(e).__name__}: {e}"[:300], "retryable": True}}


def _log(route: str, job_id: Any, status: int, seconds: float, code: str = "") -> None:
    # job ids and codes only: never URLs (presigned), file names or case data
    print(json.dumps({"svc": "dd-workers", "route": route, "jobId": job_id, "status": status, "ms": int(seconds * 1000), "code": code}), file=sys.stderr)


class WorkerHandler(BaseHTTPRequestHandler):
    """BaseHTTPRequestHandler used by both Vercel (subclassed as ``handler``) and the dev server.
    Set ``ROUTE`` on a subclass to pin a route (Vercel: one file per route)."""

    ROUTE: Optional[str] = None
    server_version = f"dd-workers/{__version__}"

    def _respond(self, status: int, body: JSON) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _handle(self, method: str) -> None:
        raw = b""
        if method == "POST":
            try:
                length = int(self.headers.get("content-length") or 0)
            except ValueError:
                length = -1
            if length < 0 or length > limits.MAX_REQUEST_BODY:
                self._respond(400, {"ok": False, "error": bad_request("missing or oversized body").to_dict()})
                return
            raw = self.rfile.read(length)
        route = self.ROUTE or route_for(self.path)
        headers = {k.lower(): v for k, v in self.headers.items()}
        status, body = dispatch(method, route, headers, raw)
        self._respond(status, body)

    def do_GET(self) -> None:  # noqa: N802
        self._handle("GET")

    def do_POST(self) -> None:  # noqa: N802
        self._handle("POST")

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002 - silence default access log (has URLs)
        return
