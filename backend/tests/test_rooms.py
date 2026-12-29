from app.cad.rooms import detect_rooms


def outline(x, w, closed=True):
    return {"layer": "WALLS", "data": {"points": [[x, 0], [x + w, 0], [x + w, 4000], [x, 4000]],
                                       "closed": closed}}


def label(text, x):
    return {"layer": "TEXT", "data": {"text": text, "insert": [x, 2000]}}


def test_areas_and_labels():
    result = detect_rooms([outline(0, 5000), outline(5000, 3000), label("LIVING", 600),
                           label("KITCHEN", 5600)], "mm")
    assert [(r["name"], r["area"], r["perimeter"]) for r in result["rooms"]] == [
        ("LIVING", 20, 18), ("KITCHEN", 12, 14)]
    assert result["total_area"] == 32


def test_open_duplicate_and_unitless():
    result = detect_rooms([outline(0, 10), outline(0, 10), outline(50, 10, closed=False)], None)
    assert len(result["rooms"]) == 1
    assert result["area_unit"] == "square drawing units"
    assert result["rooms"][0]["confidence"] == "low"
