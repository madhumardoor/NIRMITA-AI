import csv
import io
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, HTTPException, Response
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..cad.rooms import detect_rooms
from ..db import get_db
from ..models import Drawing, DrawingEntity, DrawingVersion

router = APIRouter(prefix="/api/versions/{version_id}")


def _safe(value: str | None) -> str:
    """Stop spreadsheet programs running drawing text as a formula."""
    value = value or ""
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/report.{kind}")
def report(version_id: int, kind: str, db: Session = Depends(get_db)) -> Response:
    version = db.get(DrawingVersion, version_id)
    if version is None or kind not in ("json", "csv", "pdf"):
        raise HTTPException(404, "Report not found")
    name = db.get(Drawing, version.drawing_id).name
    rows = db.scalars(select(DrawingEntity).where(DrawingEntity.version_id == version_id)).all()
    entities = [{"handle": r.handle, "type": r.type, "layer": r.layer, "data": r.data} for r in rows]
    summary = version.summary
    rooms = detect_rooms(entities, summary["units"])
    headers = {"Content-Disposition": f'attachment; filename="report-{version_id}.{kind}"'}

    if kind == "json":
        import json
        body = {"file": name, "version": version.version, "summary": summary,
                "rooms": rooms, "entities": entities}
        return Response(json.dumps(body, indent=2), media_type="application/json", headers=headers)
    if kind == "csv":
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(["handle", "type", "layer", "text", "length"])
        for e in entities:
            writer.writerow([_safe(e["handle"]), e["type"], _safe(e["layer"]),
                             _safe(e["data"].get("text")), e["data"].get("length", "")])
        return Response(out.getvalue().encode("utf-8-sig"), media_type="text/csv", headers=headers)

    styles = getSampleStyleSheet()

    def p(text: str, style: str = "BodyText") -> Paragraph:
        return Paragraph(escape(text), styles[style])

    story = [p("NIRMITA AI drawing report", "Title"), p(f"{name}, version {version.version}"),
             p(f"Units: {summary['units'] or 'not defined'}. Entities: {summary['entity_count']}."),
             p("Layers", "Heading2")]
    story += [p(f"{layer}: {count}") for layer, count in summary["layers"].items()]
    story.append(p("Rooms (estimated)", "Heading2"))
    story += [p(f"{r['name'] or 'Unnamed'}: {r['area']} {rooms['area_unit']}, "
                f"confidence {r['confidence']}") for r in rooms["rooms"]]
    story.append(p(f"Total: {rooms['total_area']} {rooms['area_unit']}"))
    story += [p(w) for w in summary["warnings"] + rooms["warnings"]]
    out = io.BytesIO()
    SimpleDocTemplate(out).build(story)
    return Response(out.getvalue(), media_type="application/pdf", headers=headers)
