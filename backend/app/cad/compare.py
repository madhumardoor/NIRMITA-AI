"""Geometry-based revision comparison. Handles are a hint, never the only evidence."""
import math


def _vec(d: dict) -> list[float]:
    out: list[float] = []
    for key in ("start", "end", "center", "insert", "points", "bulges",
                "radius", "start_angle", "end_angle", "measurement"):
        v = d.get(key)
        for item in (v if isinstance(v, list) else [v]):
            out += item if isinstance(item, list) else [] if item is None else [item]
    return out


def _anchor(d: dict) -> tuple[float, float] | None:
    pts = d.get("points") or [p for p in (d.get("start"), d.get("end"), d.get("center"), d.get("insert")) if p]
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)) if pts else None


def _changes(a: dict, b: dict, tol: float) -> list[str]:
    found = ["layer"] if a["layer"] != b["layer"] else []
    x, y = _vec(a["data"]), _vec(b["data"])
    if len(x) != len(y) or any(abs(p - q) > tol for p, q in zip(x, y)):
        found.append("geometry or value")
    found += [k for k in ("text", "block", "closed", "override_text") if a["data"].get(k) != b["data"].get(k)]
    return found


def compare(old: list[dict], new: list[dict], tol: float, radius: float) -> dict:
    cell = max(radius, tol, 1e-9)

    def key(e: dict, dx: int = 0, dy: int = 0) -> tuple:
        at = _anchor(e["data"])
        return (e["type"],) if at is None else (e["type"], math.floor(at[0] / cell) + dx, math.floor(at[1] / cell) + dy)

    buckets: dict[tuple, list[int]] = {}
    for i, e in enumerate(old):
        buckets.setdefault(key(e), []).append(i)

    def near(e: dict) -> list[int]:
        keys = {key(e, x, y) for x in (-1, 0, 1) for y in (-1, 0, 1)}
        return [i for k in keys for i in buckets.get(k, []) if i not in used]

    used: set[int] = set()
    rest, unchanged, items = [], 0, []
    for e in new:  # exact matches first, so they cannot be taken by a fuzzy one
        same = next((i for i in near(e) if not _changes(old[i], e, tol)), None)
        if same is None:
            rest.append(e)
        else:
            used.add(same)
            unchanged += 1
    for e in rest:
        at, options = _anchor(e["data"]), []
        for i in near(e):
            other = _anchor(old[i]["data"])
            gap = math.dist(at, other) if at and other else math.inf
            if gap <= radius and (old[i]["layer"] == e["layer"] or old[i]["handle"] == e["handle"]):
                options.append((old[i]["handle"] != e["handle"], gap, i))
        if not options:
            items.append({"status": "ADDED", "old": None, "new": e, "changes": []})
            continue
        different_handle, _, i = min(options)
        used.add(i)
        unsure = different_handle and len(options) > 1
        items.append({"status": "POSSIBLY MODIFIED" if unsure else "MODIFIED",
                      "old": old[i], "new": e, "changes": _changes(old[i], e, tol)})
    items += [{"status": "REMOVED", "old": e, "new": None, "changes": []}
              for i, e in enumerate(old) if i not in used]
    counts = {s: sum(x["status"] == s for x in items)
              for s in ("ADDED", "REMOVED", "MODIFIED", "POSSIBLY MODIFIED")}
    return {"counts": {**counts, "UNCHANGED": unchanged}, "items": items}
