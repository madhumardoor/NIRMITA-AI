from test_phase1 import client, send


def test_design_round_trip():
    room = {"name": "STUDY", "x": 1, "y": 1, "w": 4, "h": 3}
    res = client.post("/api/designs/dxf", json={"rooms": [room]})
    vid = send(res.content, project="Design").json()["version_id"]
    found = client.get(f"/api/versions/{vid}/rooms").json()["rooms"]
    assert [(r["name"], r["area"]) for r in found] == [("STUDY", 12)]
    assert client.post("/api/designs/dxf", json={"rooms": []}).status_code == 422
