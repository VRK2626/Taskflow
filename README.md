# TaskFlow
Team task management: FastAPI, SQLite, React (Vite). Needs Python 3.10+ and Node 18+.

## Run
Backend (terminal 1):

    cd backend
    python -m venv .venv
    source .venv/bin/activate      # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    uvicorn main:app --reload

Frontend (terminal 2):

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173.

## Test
    cd backend && pytest

## Design
- One `tasks` table, created automatically (`backend/taskflow.db`).
- Validation in Pydantic, with CHECK constraints in the database as a backstop.
- The Vite dev server proxies `/api`, so no CORS setup is needed.

## Demo script
1. Create a task, then try an empty title and a past due date.
2. Change status and watch the dashboard update.
3. Search, filter, edit, delete.
4. Stop the backend to show error handling and Retry.
5. Show `/docs` and run `pytest`.

## Limitations
No login or user accounts (assignee is free text), no pagination, no automated frontend tests.

## Login
Open the app and use **Sign Up** to create an account, then **Sign In**. All task routes need a token. Optional: set the `TASKFLOW_SECRET` environment variable before starting the backend.
