from test_phase1 import client

BODY = {"rooms": [{"name": "LIVING", "x": 0, "y": 0, "w": 5, "h": 4},
                  {"name": "GARDEN", "x": 5, "y": 0, "w": 3, "h": 4}], "floor_rate": 100}


def test_quantities_and_pdf():
    result = client.post("/api/quote", json=BODY).json()
    assert result["total"] == 2000  # the garden is not floored
    assert result["lines"][1]["quantity"] == 54
    assert client.post("/api/quote/pdf", json=BODY).content.startswith(b"%PDF")
