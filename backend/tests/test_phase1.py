import os
import tempfile

os.environ["NIRMITA_DATA_DIR"] = tempfile.mkdtemp()

import ezdxf
from fastapi.testclient import TestClient

from app import config
from app.main import app

client = TestClient(app)


def make(tmp_path, unit=4, empty=False):
    doc = ezdxf.new("R2010")
    doc.header["$INSUNITS"] = unit
    if not empty:
        msp = doc.modelspace()
        doc.layers.add("WALLS")
        msp.add_line((0, 0), (3, 4), dxfattribs={"layer": "WALLS"})
        msp.add_lwpolyline([(0, 0), (10, 0), (10, 5)], close=True)
        msp.add_text("KITCHEN").set_placement((2, 2))
    path = tmp_path / "plan.dxf"
    doc.saveas(path)
    return path.read_bytes()


def send(data, name="plan.dxf", project="Demo"):
    return client.post("/api/drawings", data={"project": project}, files={"file": (name, data)})


def test_extracts_and_persists(tmp_path):
    body = send(make(tmp_path)).json()
    s = body["summary"]
    assert s["units"] == "mm" and s["entity_count"] == 3
    assert s["layers"]["WALLS"] == 1
    assert s["bounding_box"]["max"][0] >= 10
    rows = client.get(f"/api/versions/{body['version_id']}/entities").json()
    assert next(r for r in rows if r["type"] == "LINE")["data"]["length"] == 5


def test_reupload_creates_new_version(tmp_path):
    data = make(tmp_path)
    assert send(data, project="V").json()["version"] == 1
    assert send(data, project="V").json()["version"] == 2


def test_missing_units_and_empty(tmp_path):
    s = send(make(tmp_path, unit=0, empty=True), project="E").json()["summary"]
    assert s["units"] is None and s["bounding_box"] is None
    assert len(s["warnings"]) == 2


def test_rejections(tmp_path, monkeypatch):
    assert send(b"not a dxf").status_code == 422
    assert send(b"").status_code == 422
    assert send(b"x", name="a.exe").status_code == 415
    monkeypatch.setattr(config, "MAX_BYTES", 10)
    assert send(b"x" * 11).status_code == 413
