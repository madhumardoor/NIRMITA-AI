import re
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import config
from ..cad.parser import DXFParseError, parse_dxf
from ..db import get_db
from ..notify import notify
from ..models import Drawing, DrawingEntity, DrawingVersion, Project

router = APIRouter(prefix="/api")


def _view(drawing: Drawing, v: DrawingVersion) -> dict:
    return {"version_id": v.id, "drawing_id": drawing.id, "project_id": drawing.project_id,
            "file_name": drawing.name, "version": v.version,
            "uploaded_at": v.created_at.isoformat(), "summary": v.summary}


@router.post("/drawings", status_code=201)
def upload(tasks: BackgroundTasks, file: UploadFile, project: str = Form(..., min_length=1, max_length=100),
           db: Session = Depends(get_db)) -> dict:
    name = re.sub(r"[^\w.\- ]", "_", Path((file.filename or "").replace("\\", "/")).name)[:150]
    if not name.lower().endswith(".dxf"):
        raise HTTPException(415, "Only .dxf files are supported in Phase 1")
    content = file.file.read(config.MAX_BYTES + 1)
    if len(content) > config.MAX_BYTES:
        raise HTTPException(413, "File is too large")
    stored = config.UPLOAD_DIR / f"{uuid.uuid4().hex}.dxf"
    stored.write_bytes(content)
    try:
        summary, entities = parse_dxf(stored)
        proj = db.scalar(select(Project).where(Project.name == project))
        if proj is None:
            proj = Project(name=project)
            db.add(proj)
            db.flush()
        drawing = db.scalar(select(Drawing).where(Drawing.project_id == proj.id, Drawing.name == name))
        if drawing is None:
            drawing = Drawing(project_id=proj.id, name=name)
            db.add(drawing)
            db.flush()
        last = db.scalar(select(func.max(DrawingVersion.version))
                         .where(DrawingVersion.drawing_id == drawing.id)) or 0
        version = DrawingVersion(drawing_id=drawing.id, version=last + 1,
                                 stored_file=stored.name, summary=summary)
        db.add(version)
        db.flush()
        db.add_all(DrawingEntity(version_id=version.id, **e) for e in entities)
        db.commit()
    except DXFParseError as exc:
        stored.unlink(missing_ok=True)
        raise HTTPException(422, str(exc)) from exc
    except Exception:
        db.rollback()
        stored.unlink(missing_ok=True)
        raise
    result = _view(drawing, version)
    tasks.add_task(notify, {"event": "drawing.processed", **result})
    return result


@router.get("/drawings")
def list_drawings(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(select(Drawing, DrawingVersion)
                      .join(DrawingVersion, DrawingVersion.drawing_id == Drawing.id)
                      .order_by(DrawingVersion.id.desc()))
    return [_view(d, v) for d, v in rows]


@router.get("/versions/{version_id}/entities")
def entities(version_id: int, offset: int = Query(0, ge=0),
             limit: int = Query(500, ge=1, le=2000), db: Session = Depends(get_db)) -> list[dict]:
    if db.get(DrawingVersion, version_id) is None:
        raise HTTPException(404, "Version not found")
    rows = db.scalars(select(DrawingEntity).where(DrawingEntity.version_id == version_id)
                      .order_by(DrawingEntity.id).offset(offset).limit(limit))
    return [{"handle": e.handle, "type": e.type, "layer": e.layer, "data": e.data} for e in rows]
