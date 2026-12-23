#!/bin/sh
# Run Python from workers/python/.venv, creating it (pinned deps) on first use.
# Usage: sh scripts/py.sh -m pytest   |   sh scripts/py.sh -m dd_workers.devserver --port 4100
set -e
cd "$(dirname "$0")/.."
PY="${PYTHON:-python3}"
if [ ! -x .venv/bin/python ] || [ requirements-dev.txt -nt .venv/.installed ]; then
  echo "[dd-workers] setting up .venv (one-time) ..." >&2
  [ -x .venv/bin/python ] || "$PY" -m venv .venv
  .venv/bin/python -m pip install -q --upgrade pip >&2
  .venv/bin/python -m pip install -q -r requirements-dev.txt >&2
  touch .venv/.installed
fi
exec .venv/bin/python "$@"
