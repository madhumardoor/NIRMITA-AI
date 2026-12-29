import io

from PIL import Image

from test_phase1 import client


def post(data, name):
    return client.post("/api/images", data={"project": "Img"}, files={"file": (name, data)})


def test_image_upload_and_view():
    for fmt, name in (("PNG", "a.png"), ("JPEG", "a.jpg")):
        buf = io.BytesIO()
        Image.new("RGB", (40, 30), "white").save(buf, fmt)
        body = post(buf.getvalue(), name).json()
        assert (body["width"], body["height"]) == (40, 30)
        assert client.get(body["view_url"]).content == buf.getvalue()


def test_fake_image_rejected():
    assert post(b"not an image", "a.png").status_code == 415
