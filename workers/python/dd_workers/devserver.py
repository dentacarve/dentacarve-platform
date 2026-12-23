"""Local dev server: same routes and handler as the Vercel functions.

    python -m dd_workers.devserver --port 4100        (or: pnpm dev:workers)

Loads ``workers/python/.env`` if present (KEY=VALUE lines; never overrides real env vars).
"""
from __future__ import annotations

import argparse
import os
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path

from . import __version__
from .service import WorkerHandler


def _load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def make_server(host: str = "127.0.0.1", port: int = 4100) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer((host, port), WorkerHandler)
    srv.daemon_threads = True
    return srv


def main(argv: "list[str] | None" = None) -> None:
    ap = argparse.ArgumentParser(description="dd-workers local dev server")
    ap.add_argument("--host", default=os.environ.get("WORKER_HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("WORKER_PORT", "4100")))
    args = ap.parse_args(argv)
    _load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    if not os.environ.get("WORKER_SHARED_SECRET"):
        print("warning: WORKER_SHARED_SECRET is not set; POST routes will return 500", file=sys.stderr)
    srv = make_server(args.host, args.port)
    print(f"dd-workers {__version__} listening on http://{args.host}:{args.port} (GET /api/health)", file=sys.stderr)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
