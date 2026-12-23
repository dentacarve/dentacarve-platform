"""Defensive ZIP reading shared by the mesh and DICOM paths.

Nothing is ever extracted to disk; entries are read into memory after checking:
  * entry count, total declared uncompressed size, per-entry compression ratio (zip bombs)
  * path traversal / absolute paths / drive letters (rejected outright, even though we never
    write to disk — a ZIP that tries it is hostile)
  * encrypted entries, nested archives (skipped), macOS resource forks / dotfiles (skipped)
  * actual bytes read never exceed the declared size (lying headers)
"""
from __future__ import annotations

import io
import posixpath
import zipfile
from typing import Iterator, Tuple

from . import limits
from .errors import zip_unsafe

ZIP_MAGIC = (b"PK\x03\x04", b"PK\x05\x06")


def is_zip(data: bytes) -> bool:
    return data[:4] in ZIP_MAGIC


def _check_name(name: str) -> None:
    n = name.replace("\\", "/")
    if n.startswith("/") or (len(n) > 1 and n[1] == ":"):
        raise zip_unsafe(f"absolute path in archive: {name!r}")
    parts = [p for p in n.split("/") if p]
    if ".." in parts:
        raise zip_unsafe(f"path traversal in archive: {name!r}")


def _skippable(name: str) -> bool:
    base = posixpath.basename(name.replace("\\", "/"))
    return name.startswith("__MACOSX/") or "/__MACOSX/" in name or base.startswith(".") or not base


def iter_zip(data: bytes) -> Iterator[Tuple[str, bytes]]:
    """Yield ``(name, bytes)`` for every regular, safe entry, in archive order."""
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as e:
        raise zip_unsafe(f"not a valid zip: {e}") from e
    infos = zf.infolist()
    if len(infos) > limits.MAX_ZIP_ENTRIES:
        raise zip_unsafe(f"too many entries ({len(infos)} > {limits.MAX_ZIP_ENTRIES})")
    total = 0
    for info in infos:
        _check_name(info.filename)
        total += info.file_size
        if total > limits.MAX_ZIP_UNCOMPRESSED:
            raise zip_unsafe("archive expands beyond the uncompressed size limit")
        if info.compress_size > 0 and info.file_size / info.compress_size > limits.MAX_ZIP_RATIO:
            raise zip_unsafe(f"suspicious compression ratio for {info.filename!r} (possible zip bomb)")
        if info.compress_size == 0 and info.file_size > 0:
            raise zip_unsafe(f"invalid sizes for {info.filename!r}")
    for info in infos:
        if info.is_dir() or _skippable(info.filename):
            continue
        if info.flag_bits & 0x1:
            raise zip_unsafe(f"encrypted entry {info.filename!r} not supported")
        with zf.open(info) as fh:
            # Read at most declared size + 1 so a lying header can't stream unbounded data.
            buf = fh.read(info.file_size + 1)
        if len(buf) > info.file_size:
            raise zip_unsafe(f"entry {info.filename!r} larger than declared")
        yield info.filename, buf
