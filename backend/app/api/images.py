"""PNG/JPG drawing images: stored and viewable, with no CAD data extracted."""
import io
import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import ImageFile, Project

router = APIRouter(prefix="/api/images")
TYPES = {"PNG": ".png", "JPEG": ".jpg"}


@router.post("", status_code=201)
def upload_image(file: UploadFile, project: str = Form(..., min_length=1, max_length=100),
                 db: Session = Depends(get_db)) -> dict:
    content = file.file.read(config.MAX_BYTES + 1)
    if len(content) > config.MAX_BYTES:
        raise HTTPException(413, "File is too large")
    try:
        with Image.open(io.BytesIO(content), formats=list(TYPES)) as img:
            kind, (width, height) = img.format, img.size
            if width * height > 50_000_000:
                raise HTTPException(413, "Image has too many pixels")
            img.load()  # fails on truncated or damaged files
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(415, "File is not a readable PNG or JPG") from exc

    name = re.sub(r"[^\w.\- ]", "_", Path((file.filename or "image").replace("\\", "/")).name)[:150]
    proj = db.scalar(select(Project).where(Project.name == project))
    if proj is None:
        proj = Project(name=project)
        db.add(proj)
        db.flush()
    stored = f"{uuid.uuid4().hex}{TYPES[kind]}"
    (config.UPLOAD_DIR / stored).write_bytes(content)
    row = ImageFile(project_id=proj.id, file_name=name, stored_file=stored,
                    width=width, height=height)
    db.add(row)
    db.commit()
    return {"image_id": row.id, "file_name": name, "width": width, "height": height,
            "view_url": f"/api/images/{row.id}/file"}


@router.get("/{image_id}/file")
def view_image(image_id: int, db: Session = Depends(get_db)) -> FileResponse:
    row = db.get(ImageFile, image_id)
    if row is None:
        raise HTTPException(404, "Image not found")
    return FileResponse(config.UPLOAD_DIR / row.stored_file)
