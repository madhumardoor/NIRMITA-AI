import httpx

from app.ai.graph import ask

DATA = {"name": "p.dxf", "version": 1, "entities": [],
        "summary": {"units": "mm", "entity_count": 4, "entity_types": {"TEXT": 4},
                    "layers": {"A": 4, "B": 0}, "bounding_box": None, "warnings": []}}


def test_rules_without_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = ask("Which layer has the most objects?", DATA, [])
    assert result["mode"] == "rules" and "A" in result["answer"]


def test_tool_calling_and_fallback(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    replies = [{"functionCall": {"name": "get_entity_counts", "args": {}}}, {"text": "Four."}]

    def post(url, **kwargs):
        content = {"role": "model", "parts": [replies.pop(0)]}
        return httpx.Response(200, json={"candidates": [{"content": content}]},
                              request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", post)
    assert ask("count", DATA, []) == {"answer": "Four.", "mode": "gemini",
                                      "tools": ["get_entity_counts"]}

    def broken(url, **kwargs):
        raise httpx.ConnectTimeout("slow")

    monkeypatch.setattr(httpx, "post", broken)
    assert ask("how many entities", DATA, [])["mode"] == "rules"
