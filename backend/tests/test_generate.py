from shapely.geometry import box

from app.cad.generate import generate


def test_idea_to_plans(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = generate("3BHK with study and parking on a 30x40 ft plot")
    assert result["understood"].startswith("3 bedrooms, 2 bathrooms, study, parking, plot 9.14")
    assert len(result["options"]) == 3
    for option in result["options"]:
        shapes = [box(r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]) for r in option["rooms"]]
        assert all(s.area > 0 for s in shapes)
        assert all(a.intersection(b).area < 1e-6 for i, a in enumerate(shapes) for b in shapes[i + 1:])

        named = {r["name"]: s for r, s in zip(option["rooms"], shapes)}
        for name, shape in named.items():
            if name.startswith(("BEDROOM", "BATH")):
                x0, y0, x1, y1 = shape.bounds
                assert max(x1 - x0, y1 - y0) / min(x1 - x0, y1 - y0) < 2
                assert shape.intersection(named["PASSAGE"]).length > 0.7  # reachable


def test_commercial_and_garden(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    for idea, room in (("office for 20 employees", "OPEN OFFICE"), ("restaurant with 40 seats", "DINING"),
                       ("retail shop", "SALES FLOOR"), ("dental clinic", "WAITING"),
                       ("2bhk with garden", "GARDEN")):
        names = [r["name"] for r in generate(idea)["options"][1]["rooms"]]
        assert any(n.startswith(room) for n in names), idea


def test_commercial_rooms_are_not_thin_strips(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    for idea in ("office for 20 employees", "restaurant with 40 seats", "dental clinic"):
        for r in generate(idea)["options"][1]["rooms"]:
            if r["name"] != "PASSAGE":
                assert max(r["w"], r["h"]) / min(r["w"], r["h"]) < 3.6, (idea, r)


def test_large_office_brief(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = generate("100 employes , pantry, 5 cabins, one meeting room of 10 employees")
    assert result["understood"] == "office for 100, 5 cabins, meeting room for 10"
    names = [r["name"] for r in result["options"][1]["rooms"]]
    assert "OPEN OFFICE (95)" in names and "CABIN 5" in names
