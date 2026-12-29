from app.cad.compare import compare


def line(handle, x, y=0, layer="W"):
    return {"handle": handle, "type": "LINE", "layer": layer,
            "data": {"start": [x, y], "end": [x + 10, y]}}


def test_compare():
    old = [line("1", 0), line("2", 0, 100), line("3", 0, 500)]
    new = [line("9", 0), line("2", 0, 105), line("4", 900, 900)]
    result = compare(old, new, 0.01, 50)
    assert result["counts"] == {"ADDED": 1, "REMOVED": 1, "MODIFIED": 1,
                                "POSSIBLY MODIFIED": 0, "UNCHANGED": 1}


def test_bad_pdf_rejected():
    from test_phase1 import client, make  # noqa: F401
    from app.db import SessionLocal
    from app.models import Project
    with SessionLocal() as db:
        p = Project(name="Docs")
        db.add(p)
        db.commit()
        pid = p.id
    res = client.post(f"/api/projects/{pid}/documents", files={"file": ("a.pdf", b"nope")})
    assert res.status_code == 422
