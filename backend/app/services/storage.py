import base64
import logging
import re
import uuid
from pathlib import Path
from typing import Any

from app.core.config import settings

logger = logging.getLogger("mach.storage")

_SAFE_FILENAME_RE = re.compile(r"^[a-zA-Z0-9_-]+\.jpg$")
_r2_client: Any = None


def is_r2_configured() -> bool:
    return bool(
        settings.cloudflare_account_id
        and settings.cloudflare_r2_bucket
        and settings.cloudflare_r2_access_key_id
        and settings.cloudflare_r2_secret_access_key
    )


def _get_r2_client():
    global _r2_client
    if _r2_client is None:
        import boto3
        from botocore.config import Config

        endpoint_url = f"https://{settings.cloudflare_account_id}.r2.cloudflarestorage.com"
        _r2_client = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=settings.cloudflare_r2_access_key_id,
            aws_secret_access_key=settings.cloudflare_r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )
    return _r2_client


def _object_key(interview_id: str, filename: str) -> str:
    return f"proctor/{interview_id}/{filename}"


def _local_path(interview_id: str, filename: str) -> Path:
    return settings.storage_dir / "proctor" / interview_id / filename


def decode_jpeg_data_url(image_data_url: str) -> bytes | None:
    prefix = "data:image/jpeg;base64,"
    if not image_data_url.startswith(prefix):
        return None
    if len(image_data_url) > 140_000:
        return None
    try:
        raw = base64.b64decode(image_data_url[len(prefix) :], validate=True)
    except Exception:
        return None
    # Verify JPEG magic bytes (FF D8)
    if len(raw) < 4 or raw[0] != 0xFF or raw[1] != 0xD8:
        return None
    return raw


def save_proctor_snapshot_image(interview_id: str, image_data_url: str) -> str | None:
    """
    Decode a base64 JPEG data URL and persist it to Cloudflare R2 (when configured)
    or local disk (`storage/proctor/<interview_id>/<filename>`).
    Returns the generated filename (e.g. 'a1b2c3d4.jpg') on success, or None if invalid.
    """
    raw = decode_jpeg_data_url(image_data_url)
    if raw is None:
        return None

    filename = f"{uuid.uuid4().hex[:16]}.jpg"

    if is_r2_configured():
        try:
            client = _get_r2_client()
            client.put_object(
                Bucket=settings.cloudflare_r2_bucket,
                Key=_object_key(interview_id, filename),
                Body=raw,
                ContentType="image/jpeg",
                CacheControl="private, max-age=86400",
            )
            return filename
        except Exception as exc:
            logger.warning("R2 upload failed for %s/%s (falling back to local disk): %s", interview_id, filename, exc)

    dest = _local_path(interview_id, filename)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(raw)
    return filename


def load_proctor_snapshot_image(interview_id: str, filename: str) -> bytes | None:
    """Load JPEG bytes from Cloudflare R2 (if configured) or local storage."""
    if not _SAFE_FILENAME_RE.match(filename):
        return None

    if is_r2_configured():
        try:
            client = _get_r2_client()
            resp = client.get_object(
                Bucket=settings.cloudflare_r2_bucket,
                Key=_object_key(interview_id, filename),
            )
            return resp["Body"].read()
        except Exception as exc:
            logger.debug("R2 read missed for %s/%s: %s", interview_id, filename, exc)

    path = _local_path(interview_id, filename)
    if path.is_file():
        return path.read_bytes()
    return None


def delete_proctor_snapshot_image(interview_id: str, filename: str) -> None:
    """Best-effort delete when evicting an older periodic snapshot."""
    if not _SAFE_FILENAME_RE.match(filename):
        return

    if is_r2_configured():
        try:
            _get_r2_client().delete_object(
                Bucket=settings.cloudflare_r2_bucket,
                Key=_object_key(interview_id, filename),
            )
        except Exception:
            pass

    path = _local_path(interview_id, filename)
    if path.is_file():
        try:
            path.unlink()
        except OSError:
            pass
