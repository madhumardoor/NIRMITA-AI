"""Every number the assistant reports comes from these functions."""
from typing import Any

from ..cad.rooms import detect_rooms

Data = dict[str, Any]  # {"name", "version", "summary", "entities"}


def get_drawing_metadata(d: Data) -> dict:
    s = d["summary"]
    return {"file": d["name"], "version": d["version"], "units": s["units"],
            "bounding_box": s["bounding_box"], "warnings": s["warnings"]}


def get_layer_statistics(d: Data) -> dict:
    return {"layer_count": len(d["summary"]["layers"]), "objects_per_layer": d["summary"]["layers"]}


def get_entity_counts(d: Data) -> dict:
    return {"total": d["summary"]["entity_count"], "by_type": d["summary"]["entity_types"]}


def calculate_room_areas(d: Data) -> dict:
    return detect_rooms(d["entities"], d["summary"]["units"])


def get_drawing_dimensions(d: Data) -> dict:
    found = [e["data"] for e in d["entities"] if e["type"] == "DIMENSION"]
    return {"count": len(found), "units": d["summary"]["units"], "dimensions": found[:100]}


def search_drawing_text(d: Data, query: str = "") -> dict:
    texts = [e["data"]["text"] for e in d["entities"] if e["data"].get("text")]
    hits = [t for t in texts if query.lower() in t.lower()]
    return {"count": len(hits), "texts": hits[:100]}


def get_longest_line(d: Data) -> dict:
    lines = [e for e in d["entities"] if e["type"] == "LINE"]
    if not lines:
        return {"longest": None, "note": "No LINE entities. Polyline segments are not included."}
    top = max(lines, key=lambda e: e["data"]["length"])
    return {"longest": round(top["data"]["length"], 3), "units": d["summary"]["units"],
            "layer": top["layer"], "handle": top["handle"]}


def generate_drawing_report(d: Data) -> dict:
    return {**get_drawing_metadata(d), **get_layer_statistics(d), **get_entity_counts(d),
            "rooms": calculate_room_areas(d)}


TOOLS = {f.__name__: f for f in (
    get_drawing_metadata, get_layer_statistics, get_entity_counts, calculate_room_areas,
    get_drawing_dimensions, search_drawing_text, get_longest_line, generate_drawing_report)}
