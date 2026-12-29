# NIRMITA AI
Turning Engineering Drawings into Intelligent Data.

DXF parsing, drawing viewer, room area estimates, assistant (LangGraph, optional Gemini),
version comparison, PDF search and PDF/CSV/JSON reports. FastAPI, SQLite, React.

## Screenshots

### Revision comparison
![Revision comparison](docs/compare.png)

### Room analytics and reports
![Room analytics](docs/analytics.png)

## Run on Windows (CMD)
Backend:

    cd backend
    py -m venv .venv
    .venv\Scripts\activate.bat
    python -m pip install -r requirements.txt
    python -m pytest -q
    python -m uvicorn app.main:app --reload

Frontend (second window):

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173. API documentation: http://127.0.0.1:8000/docs

## Deploy (demo data only)
- Render web service: root `backend`, build `pip install -r requirements.txt`,
  start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, set `NIRMITA_PASSWORD`.
- Put the Render address in `frontend/vercel.json`, then import the repo in Vercel with root `frontend`.

## Limitations
Room detection needs closed polylines. Blocks are not expanded. Search is keyword based.
No OCR, DWG support or user accounts.
