"""Generate QR codes that deep-link to the public verify page on the frontend."""

import base64
from io import BytesIO

import qrcode

from app.core.config import settings


def generate_qr_from_url(url: str) -> str:
    """
    Encode an already-constructed URL/payload directly into a PNG QR code.
    Returns raw base64 (no data: prefix); prefix with data:image/png;base64, for <img src>.
    """
    img = qrcode.make(url)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def generate_qr(certificate_id: str) -> str:
    """
    Encode FRONTEND_URL/verify/{certificate_id} into a PNG QR code.
    If a full http(s) URL is passed, encode it as-is to avoid double-prefixing.
    Returns raw base64 (no data: prefix); prefix with data:image/png;base64, for <img src>.
    """
    if certificate_id.startswith(("http://", "https://")):
        return generate_qr_from_url(certificate_id)
    url = f"{settings.FRONTEND_URL.rstrip('/')}/verify/{certificate_id}"
    return generate_qr_from_url(url)
