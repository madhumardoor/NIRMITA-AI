import base64

from test_phase1 import client, make, send


def test_reports(tmp_path):
    vid = send(make(tmp_path), project="R").json()["version_id"]
    assert client.get(f"/api/versions/{vid}/report.pdf").content.startswith(b"%PDF")
    assert "KITCHEN" in client.get(f"/api/versions/{vid}/report.csv").text
    assert client.get(f"/api/versions/{vid}/report.json").json()["rooms"]["rooms"]
    assert client.get(f"/api/versions/{vid}/report.exe").status_code == 404


def test_password(monkeypatch):
    monkeypatch.setenv("NIRMITA_PASSWORD", "s3cret")
    assert client.get("/api/drawings").status_code == 401
    assert client.get("/health").status_code == 200
    token = base64.b64encode(b"admin:s3cret").decode()
    assert client.get("/api/drawings", headers={"Authorization": f"Basic {token}"}).status_code == 200
