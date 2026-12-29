from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..ai.graph import ask
from ..db import get_db
from ..models import ChatMessage, Drawing, DrawingEntity, DrawingVersion

router = APIRouter(prefix="/api/versions/{version_id}/chat")


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=500)


def _history(db: Session, version_id: int) -> list[ChatMessage]:
    rows = db.scalars(select(ChatMessage).where(ChatMessage.version_id == version_id)
                      .order_by(ChatMessage.id.desc()).limit(20))
    return list(rows)[::-1]


@router.get("")
def history(version_id: int, db: Session = Depends(get_db)) -> list[dict]:
    return [{"role": m.role, "text": m.text} for m in _history(db, version_id)]


@router.post("")
def chat(version_id: int, body: Question, db: Session = Depends(get_db)) -> dict:
    version = db.get(DrawingVersion, version_id)
    if version is None:
        raise HTTPException(404, "Version not found")
    rows = db.scalars(select(DrawingEntity).where(DrawingEntity.version_id == version_id))
    data = {"name": db.get(Drawing, version.drawing_id).name, "version": version.version,
            "summary": version.summary,
            "entities": [{"handle": r.handle, "type": r.type, "layer": r.layer, "data": r.data}
                         for r in rows]}
    past = [(m.role, m.text) for m in _history(db, version_id)][-10:]
    result = ask(body.question, data, past)
    db.add_all([ChatMessage(version_id=version_id, role="user", text=body.question),
                ChatMessage(version_id=version_id, role="assistant", text=result["answer"])])
    db.commit()
    return result
