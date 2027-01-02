"""Idea text -> requirements -> room layouts. The geometry is always computed here."""
import json
import os
import re

import httpx
from pydantic import BaseModel, Field

from ..ai.graph import MODEL, URL

EXTRAS = {"dining": r"dining", "study": r"study|office", "pooja": r"pooja|puja|prayer",
          "balcony": r"balcony", "garden": r"garden|lawn", "parking": r"parking|garage", "utility": r"utility|laundry"}
AREAS = {"living": 18, "dining": 10, "kitchen": 9, "bedroom": 12, "bath": 4.5, "study": 8,
         "pooja": 4, "balcony": 6, "parking": 15, "utility": 4, "garden": 16}


KINDS = {"office": r"office space|office for|coworking|\d+\s*(?:desk|employe|staff)|cabins?|workstation|^\s*(?:an? )?office",
         "restaurant": r"restaurant|cafe|café|hotel", "shop": r"shop|store front|retail|showroom",
         "clinic": r"clinic|hospital|dental"}


def commercial(kind: str, n: int, cabins: int = 0, meeting: int = 0, extras: tuple = ()) -> tuple[list, list]:
    """Public rooms and service rooms as (name, area)."""
    toilets = [("TOILET 1", 3.5), ("TOILET 2", 3.5)]
    if kind == "office":
        people, cabins = n or 12, cabins or 2
        desks = max(people - cabins, 1)
        front = [("RECEPTION", 10 + people * 0.1), ("MEETING", max((meeting or 8) * 1.8, 12)),
                 (f"OPEN OFFICE ({desks})", desks * 4.5)]
        back = [(f"CABIN {i + 1}", 9) for i in range(cabins)] + [("PANTRY", max(7, people * 0.25))]
        back += [("SERVER", 7)] if "server" in extras else []
        back += [(f"TOILET {i + 1}", 3.5) for i in range(max(2, -(-people // 25)))]
        return front, back
    if kind == "restaurant":
        dining = (n or 30) * 1.4
        return ([("RECEPTION", 7), ("DINING", dining)],
                [("KITCHEN", max(dining * 0.35, 12)), ("STORE", 7)] + toilets)
    if kind == "shop":
        return [("SALES FLOOR", 42), ("BILLING", 7)], [("STORE", 14), ("TOILET", 3.5)]
    consults = [(f"CONSULT {i + 1}", 11) for i in range(min(n or 2, 6))]
    return [("RECEPTION", 10), ("WAITING", 16)], consults + [("PHARMACY", 8)] + toilets


class Brief(BaseModel):
    kind: str = "home"
    count: int = Field(0, ge=0, le=300)
    cabins: int = Field(0, ge=0, le=20)
    meeting: int = Field(0, ge=0, le=60)
    bedrooms: int = Field(2, ge=0, le=6)
    bathrooms: int = Field(1, ge=1, le=6)
    extras: list[str] = []
    plot_width_m: float | None = Field(None, ge=3, le=60)
    plot_depth_m: float | None = Field(None, ge=3, le=60)


def from_rules(idea: str) -> Brief:
    text = idea.lower()
    for n, word in enumerate(("one", "two", "three", "four", "five", "six"), 1):
        text = re.sub(rf"\b{word}\b", str(n), text)
    beds = re.search(r"(\d+)\s*-?\s*(?:bhk|bed)", text)
    bedrooms = min(int(beds[1]), 6) if beds else 0 if re.search(r"studio|1\s*rk", text) else 2
    baths = re.search(r"(\d+)\s*(?:bath|toilet|washroom)", text)
    kind = next((k for k, pattern in KINDS.items() if re.search(pattern, text)), "home")
    # The meeting room's capacity is taken out first, so it is not read as the head count
    people = r"(?:employe+s?|desks?|staff|people|persons?|seats?|seaters?|covers?|workstations?|doctors?|consult\w*)"
    meeting = re.search(rf"(?:meeting|conference)(?:\s*room)?\s*(?:of|for)\s*(\d+)(?:\s*{people})?"
                        rf"|(\d+)\s*-?\s*{people}\s*(?:meeting|conference)", text)
    rest = text.replace(meeting[0], " ") if meeting else text
    counts = [int(x) for x in re.findall(rf"(\d+)\s*{people}", rest)]
    cabins = re.search(r"(\d+)\s*cabins?", rest)
    if "server" in text:
        extra_server = ["server"]
    else:
        extra_server = []
    brief = Brief(kind=kind, count=min(max(counts), 300) if counts else 0,
                  cabins=min(int(cabins[1]), 20) if cabins else 0,
                  meeting=min(int(meeting[1] or meeting[2]), 60) if meeting else 0, bedrooms=bedrooms,
                  bathrooms=min(max(int(baths[1]), 1), 6) if baths else max(1, bedrooms - 1),
                  extras=[k for k, pattern in EXTRAS.items() if re.search(pattern, text)] + extra_server)
    plot = re.search(r"(\d+(?:\.\d+)?)\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)\s*(ft|feet|m\b)?", text)
    if plot:
        a, b = float(plot[1]), float(plot[2])
        feet = plot[3] in ("ft", "feet") or (not plot[3] and min(a, b) >= 20)
        k = 0.3048 if feet else 1
        if 3 <= a * k <= 60 and 3 <= b * k <= 60:
            brief.plot_width_m, brief.plot_depth_m = round(a * k, 2), round(b * k, 2)
    return brief


def read_idea(idea: str) -> tuple[Brief, str]:
    key = os.getenv("GEMINI_API_KEY")
    if key:
        ask = ("Extract house requirements as JSON with keys kind (home, office, restaurant, shop or "
               f"clinic), count (total employees, seats or consulting rooms), cabins, meeting (meeting room capacity), bedrooms, bathrooms, extras (only from "
               f"{list(EXTRAS)}), plot_width_m, plot_depth_m (metres or null). Request: {idea}")
        try:
            res = httpx.post(URL.format(MODEL), timeout=30, headers={"x-goog-api-key": key},
                             json={"contents": [{"parts": [{"text": ask}]}],
                                   "generationConfig": {"responseMimeType": "application/json"}})
            res.raise_for_status()
            parts = res.json()["candidates"][0]["content"]["parts"]
            text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
            return Brief(**json.loads(text)), "gemini"
        except Exception:
            pass  # fall back to the local reader
    return from_rules(idea), "rules"


def layout(brief: Brief, scale: float) -> list[dict]:
    def item(name: str, kind: str) -> tuple[str, float]:
        return name, AREAS[kind] * scale

    front = [item("LIVING", "living"), item("KITCHEN", "kitchen")]
    front += [item(x.upper(), x) for x in ("parking", "dining", "balcony", "garden") if x in brief.extras]
    beds = [item(f"BEDROOM {i + 1}", "bedroom") for i in range(brief.bedrooms)]
    service = [item(f"BATH {i + 1}", "bath") for i in range(brief.bathrooms)]
    service += [item(x.upper(), x) for x in ("study", "pooja", "utility") if x in brief.extras]
    if brief.kind != "home":
        front, service = commercial(brief.kind, brief.count, brief.cabins, brief.meeting, tuple(brief.extras))
        front = [(name, a * scale) for name, a in front]
        service = [(name, a * scale) for name, a in service]
        beds = []
    total = sum(a for _, a in front + beds + service)
    width = brief.plot_width_m or max((total * 1.4) ** 0.5, len(beds) * 3.0, len(service) * 2.2 + 1.25)
    width = max(int(width * 4) / 4, 5.0)

    rooms: list[dict] = []
    y = 1.0

    def add(name: str, x: float, w: float, depth: float) -> None:
        rooms.append({"name": name, "x": 1.0 + x, "y": y, "w": w, "h": depth})

    def row(band: list[tuple[str, float]], start: float, span: float, min_depth: float) -> float:
        depth = max(round(sum(a for _, a in band) / span * 4) / 4, min_depth)
        floor = 1.5 if brief.kind == "home" else 2.5
        weights = [max(a, floor * depth) for _, a in band]  # keeps small rooms usable
        done = used = 0.0
        for (name, _), weight in zip(band, weights):
            done += weight
            right = round(done / sum(weights) * span * 4) / 4
            add(name, start + used, right - used, depth)
            used = right
        return depth

    main = max(front, key=lambda r: r[1])
    small = [r for r in front if r != main]
    if brief.kind != "home" and len(small) >= 2 and main[1] > 1.8 * sum(a for _, a in small):
        y += row(small, 0, width, 3.0)  # small rooms get their own row, not thin side strips
        front = [main]
    y += row(front, 0, width, 3.0)
    if brief.kind != "home":
        add("PASSAGE", 0, width, 1.5)
        y += 1.5
        row(service, 0, width, 3.0)
        return rooms
    # Bathrooms and small rooms sit beside a lobby that links the living area to the passage
    depth = row(service, 1.25, width - 1.25, 2.0)
    add("LOBBY", 0, 1.25, depth)
    y += depth
    add("PASSAGE", 0, width, 1.0)
    y += 1.0
    if beds:
        row(beds, 0, width, 3.0)
    return rooms


def generate(idea: str) -> dict:
    brief, source = read_idea(idea)
    options, notes = [], ["Concept layouts. Doors, windows and furniture are illustrative and not saved in the DXF. Structure and building rules are not checked."]
    for label, scale in (("Compact", 0.85), ("Standard", 1.0), ("Spacious", 1.2)):
        rooms = layout(brief, scale)
        width = max(r["x"] + r["w"] for r in rooms) - 1
        depth = max(r["y"] + r["h"] for r in rooms) - 1
        fits = None
        if brief.plot_width_m and brief.plot_depth_m:
            fits = width <= brief.plot_width_m + 0.01 and depth <= brief.plot_depth_m + 0.01
        options.append({"label": label, "rooms": rooms, "area": round(width * depth, 1), "fits": fits})
    understood = f"{brief.bedrooms} bedrooms, {brief.bathrooms} bathrooms"
    if brief.kind != "home":
        understood = f"{brief.kind}" + (f" for {brief.count}" if brief.count else "")
        understood += f", {brief.cabins} cabins" if brief.cabins else ""
        understood += f", meeting room for {brief.meeting}" if brief.meeting else ""
    elif brief.extras:
        understood += ", " + ", ".join(brief.extras)
    if brief.plot_width_m:
        understood += f", plot {brief.plot_width_m} × {brief.plot_depth_m} m"
    return {"options": options, "understood": understood, "source": source, "notes": notes}
