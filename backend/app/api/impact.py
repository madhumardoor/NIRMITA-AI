"""Turns a drawing revision into quantity and cost changes, with a quality check."""
from fastapi import APIRouter, Depends, HTTPException, Query
from shapely.geometry import Polygon
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..cad.rooms import METRES, detect_rooms
from ..db import get_db
from ..models import DrawingEntity, DrawingVersion

router = APIRouter(prefix="/api")


def _load(db: Session, version_id: int) -> tuple[DrawingVersion, dict]:
    version = db.get(DrawingVersion, version_id)
    if version is None:
        raise HTTPException(404, "Version not found")
    if version.summary["units"] not in METRES:
        raise HTTPException(409, "Both drawings need defined units to calculate cost.")
    rows = db.scalars(select(DrawingEntity).where(DrawingEntity.version_id == version_id))
    entities = [{"layer": r.layer, "data": r.data} for r in rows]
    return version, detect_rooms(entities, version.summary["units"])


def _overlap(a: dict, b: dict) -> float:
    x, y = Polygon(a["outline"]), Polygon(b["outline"])
    return x.intersection(y).area / x.union(y).area


@router.get("/impact")
def impact(old: int, new: int, floor_rate: float = Query(0, ge=0),
           skirting_rate: float = Query(0, ge=0), db: Session = Depends(get_db)) -> dict:
    a, before = _load(db, old)
    b, after = _load(db, new)
    if a.summary["units"] != b.summary["units"]:
        raise HTTPException(409, "The versions use different units.")
    left = [r for r in before["rooms"] if not r["contains_others"]]
    rows = []
    for room in (r for r in after["rooms"] if not r["contains_others"]):
        best = max(left, key=lambda r: _overlap(r, room), default=None)
        if best is not None and _overlap(best, room) > 0.3:  # matched by shape, not by name
            left.remove(best)
        else:
            best = None
        rows.append((best, room))
    rows += [(r, None) for r in left]

    result = []
    for o, n in rows:
        area = (n["area"] if n else 0) - (o["area"] if o else 0)
        edge = (n["perimeter"] if n else 0) - (o["perimeter"] if o else 0)
        status = "NEW" if o is None else "REMOVED" if n is None else (
            "CHANGED" if abs(area) > 0.001 or abs(edge) > 0.001 else "SAME")
        result.append({"name": (n or o)["name"] or "Unnamed", "status": status,
                       "outline": (n or o)["outline"], "area_change": round(area, 3),
                       "perimeter_change": round(edge, 3),
                       "cost": round(area * floor_rate + edge * skirting_rate, 2)})

    checks = [f"{r['name']}: one outline has several labels. A wall may be missing."
              for r in after["rooms"] if r["name"] and ", " in r["name"]]
    unnamed = sum(not r["name"] for r in after["rooms"])
    if unnamed:
        checks.append(f"{unnamed} room outlines have no label.")
    return {"rooms": result, "total_cost": round(sum(r["cost"] for r in result), 2),
            "total_area_change": round(sum(r["area_change"] for r in result), 3), "checks": checks}
