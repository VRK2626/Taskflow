import os, sqlite3
from datetime import date, datetime, timezone
from typing import Literal, Optional
from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

Status = Literal["todo", "in_progress", "done"]
Priority = Literal["low", "medium", "high"]

class TaskIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    title: str = Field(min_length=1, max_length=120)
    description: str = Field("", max_length=2000)
    assignee: str = Field("", max_length=60)
    status: Status = "todo"
    priority: Priority = "medium"
    due_date: Optional[date] = None

class TaskPatch(TaskIn):
    title: str = Field(None, min_length=1, max_length=120)

app = FastAPI(title="TaskFlow API")

def query(sql, args=()):
    con = sqlite3.connect(os.getenv("TASKFLOW_DB", "taskflow.db"))
    con.row_factory = sqlite3.Row
    try:
        with con:
            con.execute("""CREATE TABLE IF NOT EXISTS tasks(
              id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
              description TEXT NOT NULL, assignee TEXT NOT NULL,
              status TEXT NOT NULL CHECK(status IN ('todo','in_progress','done')),
              priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
              due_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""")
            cur = con.execute(sql, args)
            return [dict(r) for r in cur.fetchall()], cur.lastrowid
    finally:
        con.close()

def now():
    return datetime.now(timezone.utc).isoformat()

def find(task_id: int):
    rows, _ = query("SELECT * FROM tasks WHERE id=?", (task_id,))
    if not rows:
        raise HTTPException(404, "Task not found")
    return rows[0]

@app.get("/api/tasks")
def list_tasks(search: str = "", status: Optional[Status] = None,
               priority: Optional[Priority] = None, assignee: str = ""):
    where, args = ["1=1"], []
    if search.strip():
        where.append("(instr(lower(title),lower(?)) OR instr(lower(description),lower(?)))")
        args += [search.strip()] * 2
    for col, val in (("status", status), ("priority", priority), ("assignee", assignee)):
        if val:
            where.append(f"{col}=?")
            args.append(val)
    return query(f"SELECT * FROM tasks WHERE {' AND '.join(where)} ORDER BY id DESC", args)[0]

@app.get("/api/stats")
def stats():
    tasks = query("SELECT * FROM tasks")[0]
    today = date.today().isoformat()
    out = {s: sum(t["status"] == s for t in tasks) for s in ("todo", "in_progress", "done")}
    out["total"] = len(tasks)
    out["overdue"] = sum(bool(t["due_date"]) and t["due_date"] < today and t["status"] != "done" for t in tasks)
    out["assignees"] = sorted({t["assignee"] for t in tasks if t["assignee"]})
    return out

@app.get("/api/tasks/{task_id}")
def get_task(task_id: int):
    return find(task_id)

@app.post("/api/tasks", status_code=201)
def create_task(task: TaskIn):
    if task.due_date and task.due_date < date.today():
        raise HTTPException(422, "Due date cannot be in the past")
    data = task.model_dump(mode="json") | {"created_at": now(), "updated_at": now()}
    _, new_id = query(f"INSERT INTO tasks({','.join(data)}) VALUES({','.join('?' * len(data))})", list(data.values()))
    return find(new_id)

@app.patch("/api/tasks/{task_id}")
def update_task(task_id: int, patch: TaskPatch):
    old = find(task_id)
    data = patch.model_dump(mode="json", exclude_unset=True)
    if not data:
        raise HTTPException(422, "No fields to update")
    new_due = data.get("due_date")
    if new_due and new_due != old["due_date"] and new_due < date.today().isoformat():
        raise HTTPException(422, "Due date cannot be in the past")
    data["updated_at"] = now()
    query(f"UPDATE tasks SET {','.join(k + '=?' for k in data)} WHERE id=?", [*data.values(), task_id])
    return find(task_id)

@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: int):
    find(task_id)
    query("DELETE FROM tasks WHERE id=?", (task_id,))
    return Response(status_code=204)
