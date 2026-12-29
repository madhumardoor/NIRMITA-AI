from test_phase1 import client, make, send


def test_impact_of_same_drawing_is_zero(tmp_path):
    a = send(make(tmp_path), project="I").json()["version_id"]
    body = client.get(f"/api/impact?old={a}&new={a}&floor_rate=100").json()
    assert body["total_cost"] == 0 and body["rooms"][0]["status"] == "SAME"
