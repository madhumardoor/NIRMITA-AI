"""Material quantities and a PDF quotation from designer rooms (metres)."""
import io
import re
from xml.sax.saxutils import escape

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle

from .designs import Room

router = APIRouter(prefix="/api/quote")


class Quote(BaseModel):
    rooms: list[Room] = Field(min_length=1, max_length=200)
    floor_rate: float = Field(0, ge=0)
    paint_rate: float = Field(0, ge=0)
    wall_tile_rate: float = Field(0, ge=0)
    skirting_rate: float = Field(0, ge=0)
    wall_height: float = Field(3, gt=0, le=10)


def estimate(q: Quote) -> dict:
    indoor = [r for r in q.rooms if not re.search("GARDEN|PARKING", r.name.upper())]
    wet = [r for r in indoor if re.search("BATH|TOILET", r.name.upper())]
    dry = [r for r in indoor if r not in wet]
    walls = lambda rooms: sum(2 * (r.w + r.h) for r in rooms) * q.wall_height
    items = [("Flooring", sum(r.w * r.h for r in indoor), "m²", q.floor_rate),
             ("Wall paint", walls(dry), "m²", q.paint_rate),
             ("Bathroom wall tiles", walls(wet), "m²", q.wall_tile_rate),
             ("Skirting", sum(2 * (r.w + r.h) for r in dry), "m", q.skirting_rate)]
    lines = [{"item": n, "quantity": round(v, 2), "unit": u, "rate": rate, "cost": round(v * rate, 2)}
             for n, v, u, rate in items]
    return {"lines": lines, "total": round(sum(x["cost"] for x in lines), 2),
            "note": "Gross quantities. Doors, windows, wastage, labour and taxes are not included."}


@router.post("")
def quantities(q: Quote) -> dict:
    return estimate(q)


def _picture(rooms: list[Room]) -> Drawing:
    x0, y0 = min(r.x for r in rooms), min(r.y for r in rooms)
    width, height = max(r.x + r.w for r in rooms) - x0, max(r.y + r.h for r in rooms) - y0
    k = min(450 / width, 300 / height)
    drawing = Drawing(width * k, height * k)
    for r in rooms:
        x, y = (r.x - x0) * k, (height - (r.y - y0) - r.h) * k
        drawing.add(Rect(x, y, r.w * k, r.h * k, fillColor=colors.HexColor("#f3dfc4"), strokeWidth=1.5))
        drawing.add(String(x + r.w * k / 2, y + r.h * k / 2, r.name, fontSize=7, textAnchor="middle"))
    return drawing


@router.post("/pdf")
def quotation(q: Quote) -> Response:
    result, styles = estimate(q), getSampleStyleSheet()
    rows = [["Item", "Quantity", "Rate", "Cost"]] + [
        [x["item"], f"{x['quantity']} {x['unit']}", f"{x['rate']:,.2f}", f"{x['cost']:,.2f}"]
        for x in result["lines"]] + [["Total", "", "", f"{result['total']:,.2f}"]]
    table = Table(rows, colWidths=[170, 100, 80, 100])
    table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                               ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                               ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold")]))
    rooms = ", ".join(f"{r.name} {r.w} × {r.h} m" for r in q.rooms)
    out = io.BytesIO()
    SimpleDocTemplate(out).build([
        Paragraph("NIRMITA AI estimate", styles["Title"]), _picture(q.rooms),
        Paragraph(escape(rooms), styles["BodyText"]), table,
        Paragraph(escape(result["note"]), styles["BodyText"])])
    return Response(out.getvalue(), media_type="application/pdf")
