"""Typed worker errors. Every failure the HTTP layer reports goes through WorkerError so the
API always gets ``{ok: false, error: {code, message, retryable}}`` with a sensible status."""
from __future__ import annotations

from typing import Any, Dict


class WorkerError(Exception):
    def __init__(self, code: str, message: str, status: int = 422, retryable: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.retryable = retryable

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "retryable": self.retryable}


# Common constructors (codes are part of the API contract — don't rename casually).
def bad_request(msg: str) -> WorkerError:
    return WorkerError("BAD_REQUEST", msg, 400)


def unsupported(msg: str) -> WorkerError:
    return WorkerError("UNSUPPORTED_FORMAT", msg, 422)


def invalid_mesh(msg: str) -> WorkerError:
    return WorkerError("INVALID_MESH", msg, 422)


def too_large(msg: str) -> WorkerError:
    return WorkerError("INPUT_TOO_LARGE", msg, 413)


def zip_unsafe(msg: str) -> WorkerError:
    return WorkerError("ZIP_UNSAFE", msg, 422)


def not_dicom(msg: str) -> WorkerError:
    return WorkerError("NOT_DICOM", msg, 422)
