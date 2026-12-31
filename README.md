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

## Demo login

- Project Manager / RM: `pm` / `pm123`
- Employee: `santosh` / `emp123` (or another seeded employee using `emp123`)

New accounts can be created from the Sign up tab. They start as resource accounts.
Project roles are selected per project; users with a project manager role can switch profiles
from the profile avatar menu.

Project Managers can create projects, choose project employees, and open project task workflows.
Employees see only projects where they are members and select a project before entering its workflow.

Only employee accounts created through the Employee sign-up flow appear in the project employee selector.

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
No password reset or external identity provider, no pagination, and no automated frontend tests.
