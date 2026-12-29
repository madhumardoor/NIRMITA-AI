import logging
import os

import httpx


def notify(payload: dict) -> None:
    """Optional webhook (for example n8n). A failure never affects the upload."""
    url = os.getenv("N8N_WEBHOOK_URL")
    if not url:
        return
    try:
        httpx.post(url, json=payload, timeout=10).raise_for_status()
    except Exception as exc:
        logging.getLogger("nirmita").warning("Webhook failed: %s", type(exc).__name__)
