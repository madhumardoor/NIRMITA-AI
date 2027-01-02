import base64
import os
import secrets

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from .api.drawings import router
from .api.images import router as image_router
from .api.rooms import router as room_router
from .api.chat import router as chat_router
from .api.phase5 import router as phase5_router
from .api.reports import router as report_router
from .api.impact import router as impact_router
from .api.designs import router as design_router
from .api.quote import router as quote_router
from .db import Base, engine

Base.metadata.create_all(engine)  # migrations arrive when the schema first changes
app = FastAPI(title="NIRMITA AI", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(router)
app.include_router(report_router)
app.include_router(impact_router)
app.include_router(design_router)
app.include_router(quote_router)


@app.middleware("http")
async def require_password(request: Request, call_next):
    """Set NIRMITA_PASSWORD before putting the app online. User name: admin."""
    password = os.getenv("NIRMITA_PASSWORD")
    if password and request.url.path != "/health":
        expected = b"Basic " + base64.b64encode(f"admin:{password}".encode())
        given = request.headers.get("authorization", "").encode()
        if not secrets.compare_digest(given, expected):
            return Response(status_code=401, headers={"WWW-Authenticate": "Basic"})
    return await call_next(request)
app.include_router(phase5_router)
app.include_router(chat_router)
app.include_router(room_router)
app.include_router(image_router)


@app.get("/", include_in_schema=False)
def home() -> RedirectResponse:
    return RedirectResponse("/docs")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
