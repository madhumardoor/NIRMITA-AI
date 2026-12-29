"""Turns a plan drawn in the editor into a DXF (millimetres)."""
import io

import ezdxf
from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from ..cad.generate import generate

router = APIRouter(prefix="/api/designs")


class Room(BaseModel):
    name: str = Field(max_length=60)
    x: float = Field(ge=-1000, le=1000)
    y: float = Field(ge=-1000, le=1000)
    w: float = Field(gt=0, le=100)
    h: float = Field(gt=0, le=100)


class Design(BaseModel):
    rooms: list[Room] = Field(min_length=1, max_length=200)


@router.post("/dxf")
def to_dxf(design: Design) -> Response:
    doc = ezdxf.new("R2010")
    doc.header["$INSUNITS"] = 4
    msp = doc.modelspace()
    for layer in ("WALLS", "TEXT"):
        doc.layers.add(layer)
    for r in design.rooms:
        x, y, w, h = (v * 1000 for v in (r.x, r.y, r.w, r.h))
        top = -y  # the screen's y axis points down, CAD's points up
        msp.add_lwpolyline([(x, top - h), (x + w, top - h), (x + w, top), (x, top)],
                           close=True, dxfattribs={"layer": "WALLS"})
        name = " ".join(r.name.split())
        if name:
            msp.add_text(name, height=250, dxfattribs={"layer": "TEXT"}).set_placement(
                (x + w * 0.1, top - h / 2))
    out = io.StringIO()
    doc.write(out)
    return Response(out.getvalue().encode("utf-8"), media_type="application/dxf")


class Idea(BaseModel):
    idea: str = Field(min_length=3, max_length=500)


@router.post("/generate")
def from_idea(body: Idea) -> dict:
    return generate(body.idea)
