"""Read request uploads with a hard memory limit."""

from __future__ import annotations

from fastapi import HTTPException, UploadFile

CHUNK = 1024 * 1024


async def read_upload(file: UploadFile, limit: int, label: str) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(CHUNK)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(
                status_code=413,
                detail=f"{label} is too large. The limit is {round(limit / (1024 * 1024), 1)} MB.",
            )
        chunks.append(chunk)
    if not chunks:
        raise HTTPException(status_code=400, detail=f"{label} is empty.")
    return b"".join(chunks)
