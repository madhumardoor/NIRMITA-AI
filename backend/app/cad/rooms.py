"""Heuristic room detection from closed polylines."""
import os
from typing import Any

from shapely.geometry import Point, Polygon

METRES = {"mm": 0.001, "cm": 0.01, "m": 1.0, "in": 0.0254, "ft": 0.3048}


def detect_rooms(entities: list[dict[str, Any]], unit: str | None) -> dict[str, Any]:
    # Comma-separated layer names that hold room outlines. Empty means every layer.
    wanted = {x.strip().lower() for x in os.getenv("NIRMITA_ROOM_LAYERS", "").split(",") if x.strip()}
    shapes: list[tuple[Polygon, str, bool]] = []
    invalid = duplicates = 0
    for e in entities:
        points = e["data"].get("points")
        if not points or (wanted and e["layer"].lower() not in wanted):
            continue
        if not (e["data"].get("closed") or points[0] == points[-1]):
            continue
        poly = Polygon(points) if len(points) >= 3 else None
        if poly is None or not poly.is_valid or poly.area == 0:
            invalid += 1
        elif any(poly.equals(other) for other, _, _ in shapes):
            duplicates += 1
        else:
            shapes.append((poly, e["layer"], any(e["data"].get("bulges") or [])))

    labels: list[list[str]] = [[] for _ in shapes]
    for e in entities:
        text, at = e["data"].get("text"), e["data"].get("insert")
        if text and at:
            inside = [i for i, s in enumerate(shapes) if s[0].contains(Point(at))]
            if inside:  # the smallest outline around a label owns it
                labels[min(inside, key=lambda i: shapes[i][0].area)].append(text.strip())

    k = METRES.get(unit or "")
    rooms, overlaps = [], False
    for i, (poly, layer, curved) in enumerate(shapes):
        outer = any(j != i and poly.contains(s[0]) for j, s in enumerate(shapes))
        overlaps |= any(poly.overlaps(s[0]) for s in shapes[i + 1:])
        confidence = "low" if curved or outer or not labels[i] else (
            "high" if len(labels[i]) == 1 else "medium")
        rooms.append({"name": ", ".join(labels[i]) or None, "layer": layer,
                      "area": round(poly.area * (k * k if k else 1), 3),
                      "perimeter": round(poly.length * (k or 1), 3),
                      "contains_others": outer, "outline": [list(p) for p in poly.exterior.coords], "confidence": confidence})

    warnings = ["Rooms are estimated from closed outlines. Check them against the drawing."]
    if not k:
        warnings.append("Units are unknown or unsupported, so values are in drawing units.")
    if any(s[2] for s in shapes):
        warnings.append("Curved segments are measured as straight lines.")
    if invalid:
        warnings.append(f"{invalid} invalid outlines were skipped.")
    if duplicates:
        warnings.append(f"{duplicates} duplicate outlines were skipped.")
    if overlaps:
        warnings.append("Some outlines overlap, so the total may count area twice.")
    return {"area_unit": "m²" if k else "square drawing units",
            "length_unit": "m" if k else "drawing units", "rooms": rooms,
            "total_area": round(sum(r["area"] for r in rooms if not r["contains_others"]), 3),
            "warnings": warnings}
