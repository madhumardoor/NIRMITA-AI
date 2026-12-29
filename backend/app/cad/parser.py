"""Read a DXF file into plain dictionaries. Missing values stay None."""
from collections import Counter
from pathlib import Path
from typing import Any

import ezdxf
from ezdxf import bbox, units

from ..config import MAX_ENTITIES


class DXFParseError(ValueError):
    pass


def _xy(point: Any) -> list[float]:
    return [round(float(point[0]), 6), round(float(point[1]), 6)]


def _geometry(e: Any) -> dict[str, Any]:
    kind, d = e.dxftype(), e.dxf
    if kind == "LINE":
        return {"start": _xy(d.start), "end": _xy(d.end),
                "length": d.start.distance(d.end)}
    if kind == "CIRCLE":
        return {"center": _xy(d.center), "radius": d.radius}
    if kind == "ARC":
        return {"center": _xy(d.center), "radius": d.radius,
                "start_angle": d.start_angle, "end_angle": d.end_angle}
    if kind == "LWPOLYLINE":
        return {"points": [_xy(p) for p in e.get_points("xy")], "closed": bool(e.closed),
                "bulges": [p[0] for p in e.get_points("b")]}
    if kind == "POLYLINE":
        return {"points": [_xy(v.dxf.location) for v in e.vertices], "closed": bool(e.is_closed)}
    if kind == "TEXT":
        return {"text": d.text, "insert": _xy(d.insert)}
    if kind == "MTEXT":
        return {"text": e.plain_text(), "insert": _xy(d.insert)}
    if kind == "INSERT":
        return {"block": d.name, "insert": _xy(d.insert)}
    if kind == "DIMENSION":
        value = e.get_measurement()
        return {"measurement": float(value) if isinstance(value, (int, float)) else None,
                "override_text": d.get("text") or None}
    return {"unsupported": True}


def parse_dxf(path: Path) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    try:
        doc = ezdxf.readfile(path)
        msp = doc.modelspace()
        if len(msp) > MAX_ENTITIES:
            raise DXFParseError(f"Drawing exceeds {MAX_ENTITIES} entities")
        entities, warnings = [], []
        for e in msp:
            try:
                data = _geometry(e)
            except Exception:  # one bad entity must not reject the whole file
                data = {"error": "geometry could not be read"}
            entities.append({"handle": e.dxf.handle, "type": e.dxftype(),
                             "layer": e.dxf.get("layer", "0"), "data": data})
        box = bbox.extents(msp, fast=True)
        code = doc.header.get("$INSUNITS", 0)
    except DXFParseError:
        raise
    except Exception as exc:
        raise DXFParseError("File is not a readable DXF") from exc

    unit = units.decode(code) if code else None
    if unit is None:
        warnings.append("Drawing units are not defined; values are in unknown drawing units.")
    if not entities:
        warnings.append("Model space is empty.")
    skipped = sum(1 for x in entities if {"unsupported", "error"} & x["data"].keys())
    if skipped:
        warnings.append(f"{skipped} entities have no extracted geometry.")

    used = Counter(x["layer"] for x in entities)
    names = {layer.dxf.name for layer in doc.layers} | set(used)
    summary = {
        "dxf_version": doc.dxfversion,
        "units": unit,
        "entity_count": len(entities),
        "entity_types": dict(Counter(x["type"] for x in entities)),
        "layers": {name: used.get(name, 0) for name in sorted(names)},
        "blocks": sorted(b.name for b in doc.blocks if not b.name.startswith("*")),
        "bounding_box": {"min": _xy(box.extmin), "max": _xy(box.extmax)} if box.has_data else None,
        "warnings": warnings,
    }
    return summary, entities
