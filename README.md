# NIRMITA AI

**Turning Engineering Drawings into Intelligent Data.**

NIRMITA AI reads DXF drawings and turns them into searchable data: layers, geometry, room area estimates, revision changes and reports. It runs locally, with no AutoCAD, Docker, GPU or paid API.

## Screenshots

### Revision comparison
![Revision comparison](docs/compare.png)

### Room analytics and reports
![Room analytics](docs/analytics.png)

### 3D floor plan designer
![3D office plan](docs/designer-3d.png)

## Features

- **DXF processing:** validation, versioned uploads and entity extraction into SQLite
- **Drawing viewer:** zoom, pan, selection and layer controls
- **Room estimates:** area, perimeter and label matching with a confidence level
- **Revision comparison:** added, removed, modified and unchanged entities
- **Assistant:** LangGraph tool calling with Gemini, plus a rule-based fallback
- **Document search:** keyword retrieval from PDFs with file and page references
- **Reports:** PDF, CSV and JSON

## Architecture

```mermaid
flowchart LR
  UI[React + TypeScript] --> API[FastAPI]
  API --> CAD[CAD parsing and geometry]
  API --> CMP[Revision comparison]
  API --> AI[LangGraph assistant]
  API --> DOC[PDF search]
  CAD --> DB[(SQLite)]
  CMP --> DB
  AI --> DB
  DOC --> DB
```

## Tech stack

Python, FastAPI, SQLAlchemy, ezdxf, Shapely, LangGraph, pypdf, ReportLab, pytest, React, TypeScript, Vite, Tailwind CSS

## Quick start (Windows CMD)

Backend:

```bat
cd backend
py -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Frontend, in a second window:

```bat
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API documentation is at http://127.0.0.1:8000/docs.

## Configuration

All settings are optional environment variables. See `backend/.env.example`. The app does not load a `.env` file by itself.

With `GEMINI_API_KEY` set, questions, drawing details and matching document passages are sent to Google.

## How it works

**Rooms:** closed polylines become polygons. Each text label is assigned to the smallest polygon containing it. Duplicate and invalid outlines are skipped.

**Comparison:** exact geometry matches are removed first. Remaining entities are paired by type, position, and layer or handle. Ambiguous pairs are marked "possibly modified".

## Tests

```bat
cd backend
python -m pytest -q
```

## Limitations

- Room detection needs closed polylines, and curved segments are measured as straight.
- Block contents are not expanded.
- Document search is keyword based, with no OCR.
- No DWG support or user accounts.

## Roadmap

Wall, door and window detection, semantic search, database migrations, PostgreSQL, and comparison inside the assistant.
