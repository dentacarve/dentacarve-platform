"""Resource limits. Defaults suit a 2-3 GB serverless function; every value can be raised
with an env var on a bigger host (e.g. the paid worker server for full-arch / CBCT)."""
from __future__ import annotations

import os


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


MB = 1024 * 1024

#: Max bytes downloaded from input.url (mesh or DICOM upload).
MAX_INPUT_BYTES = _int_env("WORKER_MAX_INPUT_BYTES", 250 * MB)
#: Max triangles accepted from a mesh file (a 200 MB binary STL is ~4.2M triangles).
MAX_TRIANGLES = _int_env("WORKER_MAX_TRIANGLES", 6_000_000)
#: ZIP guards.
MAX_ZIP_ENTRIES = _int_env("WORKER_MAX_ZIP_ENTRIES", 5000)
MAX_ZIP_UNCOMPRESSED = _int_env("WORKER_MAX_ZIP_UNCOMPRESSED", 1024 * MB)
MAX_ZIP_RATIO = _int_env("WORKER_MAX_ZIP_RATIO", 200)
#: Max preview output faces regardless of what the caller asks for.
MAX_PREVIEW_FACES = _int_env("WORKER_MAX_PREVIEW_FACES", 1_000_000)
#: Network timeouts (seconds) for fetching input / uploading output.
HTTP_CONNECT_TIMEOUT = _int_env("WORKER_HTTP_TIMEOUT", 30)
#: Max JSON request body for the HTTP entrypoints.
MAX_REQUEST_BODY = 256 * 1024
