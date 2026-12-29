from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..cad.rooms import detect_rooms
from ..db import get_db
from ..models import DrawingEntity, DrawingVersion

router = APIRouter(prefix="/api")


@router.get("/versions/{version_id}/rooms")
def rooms(version_id: int, db: Session = Depends(get_db)) -> dict:
    version = db.get(DrawingVersion, version_id)
    if version is None:
        raise HTTPException(404, "Version not found")
    rows = db.scalars(select(DrawingEntity).where(DrawingEntity.version_id == version_id))
    return detect_rooms([{"layer": r.layer, "data": r.data} for r in rows],
                        version.summary["units"])
