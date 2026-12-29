"""Keyword assistant used when Gemini is not available."""
from . import tools as t


def answer(question: str, d: t.Data) -> tuple[str, str | None]:
    q = question.lower()
    if "longest" in q:
        r = t.get_longest_line(d)
        if r["longest"] is None:
            return r["note"], "get_longest_line"
        return (f"The longest line is {r['longest']} {r['units'] or 'drawing units'} "
                f"on layer {r['layer']}."), "get_longest_line"
    if "layer" in q:
        r = t.get_layer_statistics(d)
        counts = r["objects_per_layer"]
        if "most" in q:
            top = max(counts.values(), default=0)
            names = ", ".join(n for n, c in counts.items() if c == top)
            return f"Most objects ({top}): {names}.", "get_layer_statistics"
        listed = ", ".join(f"{n} ({c})" for n, c in counts.items())
        return f"{r['layer_count']} layers: {listed}.", "get_layer_statistics"
    if any(w in q for w in ("room", "area", "annotation", "missing")):
        r = t.calculate_room_areas(d)
        listed = "; ".join(f"{x['name'] or 'unnamed'}: {x['area']} {r['area_unit']}" for x in r["rooms"])
        unnamed = sum(1 for x in r["rooms"] if not x["name"])
        extra = f" Rooms without a label: {unnamed}." if "missing" in q or "annotation" in q else ""
        return (f"{len(r['rooms'])} rooms detected, total {r['total_area']} {r['area_unit']}. "
                f"{listed}.{extra} These are estimates from closed outlines."), "calculate_room_areas"
    if any(w in q for w in ("entit", "object", "how many")):
        r = t.get_entity_counts(d)
        listed = ", ".join(f"{k}: {v}" for k, v in r["by_type"].items())
        return f"{r['total']} entities. {listed}.", "get_entity_counts"
    if "dimension" in q:
        r = t.get_drawing_dimensions(d)
        values = ", ".join(str(x.get("measurement")) for x in r["dimensions"]) or "none"
        return f"{r['count']} dimension entities. Measurements: {values}.", "get_drawing_dimensions"
    if any(w in q for w in ("text", "label")):
        r = t.search_drawing_text(d)
        return f"{r['count']} text items: {', '.join(r['texts'])}", "search_drawing_text"
    if any(w in q for w in ("summar", "explain", "report", "structure", "unit")):
        s = d["summary"]
        return (f"{d['name']}, version {d['version']}: {s['entity_count']} entities on "
                f"{len(s['layers'])} layers, units {s['units'] or 'not defined'}."), "get_drawing_metadata"
    return ("I can answer about entities, layers, rooms, areas, the longest line, "
            "dimensions, text and summaries."), None
