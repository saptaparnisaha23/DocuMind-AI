"""Persistent storage & optional S3-compatible object storage abstraction.

Resolves DATA_DIR (supporting Render Persistent Disks via DATA_DIR=/var/data)
and optionally mirrors/restores uploaded files to S3-compatible object storage
(Cloudflare R2, AWS S3, Supabase Storage S3) when S3_BUCKET + credentials are set.
"""
import os
import re
import shutil
import uuid
from pathlib import Path
from typing import BinaryIO

PROJECT_ROOT = Path(__file__).resolve().parent.parent
_IS_RENDER = os.getenv("RENDER", "").lower() == "true"
_EXPLICIT_DATA_DIR = os.getenv("DATA_DIR", "").strip()
if _EXPLICIT_DATA_DIR:
    DATA_DIR = Path(_EXPLICIT_DATA_DIR).resolve()
elif _IS_RENDER:
    DATA_DIR = PROJECT_ROOT.resolve()
else:
    # Isolate local development from any legacy root-level DB/uploads/chroma_db
    DATA_DIR = (PROJECT_ROOT / "local_data").resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)

UPLOADS_DIR = DATA_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

CHROMA_DIR = DATA_DIR / "chroma_db"
CHROMA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "documind.db"
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "50")) * 1024 * 1024


def s3_is_configured() -> bool:
    return bool(
        os.getenv("S3_BUCKET", "").strip()
        and os.getenv("S3_ACCESS_KEY_ID", "").strip()
        and os.getenv("S3_SECRET_ACCESS_KEY", "").strip()
    )


def _get_s3_client():
    import boto3  # optional dependency, only used when S3 env vars are configured

    endpoint = os.getenv("S3_ENDPOINT_URL", "").strip() or None
    region = os.getenv("S3_REGION", "auto").strip() or "auto"
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        region_name=region,
        aws_access_key_id=os.getenv("S3_ACCESS_KEY_ID", "").strip(),
        aws_secret_access_key=os.getenv("S3_SECRET_ACCESS_KEY", "").strip(),
    )


def generate_storage_key(filename: str) -> str:
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(filename).name)
    return f"uploads/{uuid.uuid4().hex[:12]}_{safe_name}"


def save_uploaded_file(filename: str, file_stream: BinaryIO) -> tuple[Path, str]:
    """Save uploaded file to UPLOADS_DIR (and S3-compatible bucket if configured).

    Returns (local_path, storage_key).
    """
    safe_filename = Path(filename).name
    local_path = UPLOADS_DIR / safe_filename
    storage_key = generate_storage_key(safe_filename)

    with open(local_path, "wb") as buffer:
        shutil.copyfileobj(file_stream, buffer)

    if local_path.stat().st_size > MAX_UPLOAD_BYTES:
        local_path.unlink(missing_ok=True)
        raise ValueError(f"File '{safe_filename}' exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")

    if s3_is_configured():
        try:
            client = _get_s3_client()
            client.upload_file(str(local_path), os.getenv("S3_BUCKET", "").strip(), storage_key)
        except Exception as err:
            print(f"[Storage] Warning: S3 upload failed for '{safe_filename}': {err}")

    return local_path, storage_key


def ensure_local_file(filename: str, storage_key: str | None = None) -> Path | None:
    """Return local path for a file, restoring from S3 object storage if missing locally."""
    local_path = UPLOADS_DIR / Path(filename).name
    if local_path.exists():
        return local_path

    if storage_key and s3_is_configured():
        try:
            client = _get_s3_client()
            client.download_file(os.getenv("S3_BUCKET", "").strip(), storage_key, str(local_path))
            return local_path
        except Exception as err:
            print(f"[Storage] Failed to restore '{filename}' ({storage_key}) from S3: {err}")
    return None


def delete_stored_file(filename: str, storage_key: str | None = None) -> None:
    local_path = UPLOADS_DIR / Path(filename).name
    if local_path.exists():
        local_path.unlink(missing_ok=True)

    if storage_key and s3_is_configured():
        try:
            client = _get_s3_client()
            client.delete_object(Bucket=os.getenv("S3_BUCKET", "").strip(), Key=storage_key)
        except Exception as err:
            print(f"[Storage] Warning: S3 delete failed for '{storage_key}': {err}")
