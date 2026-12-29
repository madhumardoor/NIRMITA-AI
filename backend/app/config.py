import os
from pathlib import Path

DATA_DIR = Path(os.getenv("NIRMITA_DATA_DIR", "data"))
UPLOAD_DIR = DATA_DIR / "uploads"
MAX_BYTES = int(os.getenv("NIRMITA_MAX_MB", "20")) * 1024 * 1024
MAX_ENTITIES = 100_000
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
