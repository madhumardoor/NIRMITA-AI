"""Idea text -> requirements -> room layouts. The geometry is always computed here."""
import json
import os
import re

import httpx
from pydantic import BaseModel, Field

from ..ai.graph import MODEL, URL

EXTRAS = {"dining": r"dining", "study": r"study|office", "pooja": r"pooja|puja|prayer",
          "balcony": r"balcony", "parking": r"parking|garage", "utility": r"utility|laundry"}
AREAS = {"living": 18, "dining": 10, "kitchen": 9, "bedroom": 12, "bath": 4.5, "study": 8,
         "pooja": 4, "balcony": 6, "parking": 15, "utility": 4}


class Brief(BaseModel):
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
    brief = Brief(bedrooms=bedrooms,
                  bathrooms=min(max(int(baths[1]), 1), 6) if baths else max(1, bedrooms - 1),
                  extras=[k for k, pattern in EXTRAS.items() if re.search(pattern, text)])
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
        ask = ("Extract house requirements as JSON with keys bedrooms, bathrooms, extras (only from "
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
    front += [item(x.upper(), x) for x in ("parking", "dining", "balcony") if x in brief.extras]
    beds = [item(f"BEDROOM {i + 1}", "bedroom") for i in range(brief.bedrooms)]
    service = [item(f"BATH {i + 1}", "bath") for i in range(brief.bathrooms)]
    service += [item(x.upper(), x) for x in ("study", "pooja", "utility") if x in brief.extras]
    total = sum(a for _, a in front + beds + service)
    width = brief.plot_width_m or max((total * 1.4) ** 0.5, len(beds) * 3.0, len(service) * 1.8 + 1.25)
    width = max(int(width * 4) / 4, 5.0)

    rooms: list[dict] = []
    y = 1.0

    def add(name: str, x: float, w: float, depth: float) -> None:
        rooms.append({"name": name, "x": 1.0 + x, "y": y, "w": w, "h": depth})

    def row(band: list[tuple[str, float]], start: float, span: float, min_depth: float) -> float:
        depth = max(round(sum(a for _, a in band) / span * 4) / 4, min_depth)
        weights = [max(a, 1.5 * depth) for _, a in band]  # keeps small rooms usable
        done = used = 0.0
        for (name, _), weight in zip(band, weights):
            done += weight
            right = round(done / sum(weights) * span * 4) / 4
            add(name, start + used, right - used, depth)
            used = right
        return depth

    y += row(front, 0, width, 3.0)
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
    options, notes = [], ["Concept layouts only: no doors, windows, structure or building rules."]
    for label, scale in (("Compact", 0.85), ("Standard", 1.0), ("Spacious", 1.2)):
        rooms = layout(brief, scale)
        width = max(r["x"] + r["w"] for r in rooms) - 1
        depth = max(r["y"] + r["h"] for r in rooms) - 1
        fits = None
        if brief.plot_width_m and brief.plot_depth_m:
            fits = width <= brief.plot_width_m + 0.01 and depth <= brief.plot_depth_m + 0.01
        options.append({"label": label, "rooms": rooms, "area": round(width * depth, 1), "fits": fits})
    understood = f"{brief.bedrooms} bedrooms, {brief.bathrooms} bathrooms"
    if brief.extras:
        understood += ", " + ", ".join(brief.extras)
    if brief.plot_width_m:
        understood += f", plot {brief.plot_width_m} × {brief.plot_depth_m} m"
    return {"options": options, "understood": understood, "source": source, "notes": notes}
