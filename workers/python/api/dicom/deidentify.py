"""Vercel Python function for /api/dicom/deidentify — see dd_workers/service.py for the contract."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from dd_workers.service import WorkerHandler  # noqa: E402


class handler(WorkerHandler):  # noqa: N801 (Vercel requires this name)
    ROUTE = "dicom/deidentify"
