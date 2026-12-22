import hashlib, hmac, json, os, secrets, sqlite3, time
from datetime import date, datetime, timezone
from typing import Annotated, Literal, Optional
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

Status = Literal["yet_to_start", "in_progress", "ready_to_deploy", "on_hold", "done"]
Priority = Literal["low", "medium", "high"]
Area = Literal["all", "frontend", "backend", "database", "management"]
Category = Literal["enhancement", "development", "documentation", "decommission"]

class TaskIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    title: str = Field(min_length=1, max_length=120)
    description: str = Field("", max_length=2000)
    assignees: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=10)
    areas: list[Area] = Field(default_factory=list, max_length=5)
    category: Optional[Category] = None
    progress: int = Field(0, ge=0, le=100)
    status: Status = "yet_to_start"
    priority: Priority = "medium"
    due_date: Optional[date] = None

class TaskPatch(TaskIn):
    title: str = Field(None, min_length=1, max_length=120)

app = FastAPI(title="TaskFlow API")

SECRET = os.getenv("TASKFLOW_SECRET", "dev-secret-change-me").encode()
EMAIL = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"

class SignUp(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=60, pattern=r"\S")
    email: str = Field(max_length=120, pattern=EMAIL)
    password: str = Field(min_length=8, max_length=128)

class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=120)
    password: str = Field(max_length=128)

def sign(msg):
    return hmac.new(SECRET, msg.encode(), "sha256").hexdigest()

def hash_pw(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()

def require_user(authorization: str = Header("")):
    try:
        uid, exp, sig = authorization.removeprefix("Bearer ").split(".")
        assert hmac.compare_digest(sig, sign(f"{uid}.{exp}")) and int(exp) > time.time()
        return query("SELECT id,name,email FROM users WHERE id=?", (int(uid),))[0][0]
    except Exception:
        raise HTTPException(401, "Please sign in")

tasks = APIRouter(dependencies=[Depends(require_user)])

def session(uid):
    user = query("SELECT id,name,email FROM users WHERE id=?", (uid,))[0][0]
    body = f"{uid}.{int(time.time()) + 86400}"
    return {"token": f"{body}.{sign(body)}", "user": user}

@app.post("/api/auth/signup", status_code=201)
def signup(body: SignUp):
    salt = secrets.token_hex(16)
    try:
        _, uid = query("INSERT INTO users(name,email,salt,password_hash,created_at) VALUES(?,?,?,?,?)",
                       (body.name.strip(), body.email.strip().lower(), salt, hash_pw(body.password, salt), now()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "An account with this email already exists")
    return session(uid)

@app.post("/api/auth/login")
def login(body: Login):
    rows, _ = query("SELECT * FROM users WHERE email=?", (body.email.strip().lower(),))
    u = rows[0] if rows else None
    if not u or not hmac.compare_digest(u["password_hash"], hash_pw(body.password, u["salt"])):
        raise HTTPException(401, "Incorrect email or password")
    return session(u["id"])

@app.get("/api/auth/me")
def me(user=Depends(require_user)):
    return user

def query(sql, args=()):
    con = sqlite3.connect(os.getenv("TASKFLOW_DB", "taskflow.db"))
    con.row_factory = sqlite3.Row
    try:
        with con:
            con.execute("""CREATE TABLE IF NOT EXISTS tasks(
              id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
              description TEXT NOT NULL, assignees TEXT NOT NULL, areas TEXT NOT NULL,
              category TEXT, progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100),
              status TEXT NOT NULL CHECK(status IN ('yet_to_start','in_progress','ready_to_deploy','on_hold','done')),
              priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
              due_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""")
            con.execute("""CREATE TABLE IF NOT EXISTS users(
              id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
              email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL,
              password_hash TEXT NOT NULL, created_at TEXT NOT NULL)""")
            con.execute("""CREATE TABLE IF NOT EXISTS comments(
              id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL,
              author TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL)""")
            cur = con.execute(sql, args)
            return [dict(r) for r in cur.fetchall()], cur.lastrowid
    finally:
        con.close()

def now():
    return datetime.now(timezone.utc).isoformat()

def pack(d):
    for k in ("assignees", "areas"):
        if k in d:
            d[k] = json.dumps(d[k])
    return d

def unpack(r):
    for k in ("assignees", "areas"):
        r[k] = json.loads(r[k])
    return r

def link(d):
    if d.get("status") == "done":
        d["progress"] = 100
    elif d.get("progress") == 100:
        d["status"] = "done"
    return d

class CommentIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=1000)

def find(task_id: int):
    rows, _ = query("SELECT * FROM tasks WHERE id=?", (task_id,))
    if not rows:
        raise HTTPException(404, "Task not found")
    return unpack(rows[0])

@tasks.get("/api/tasks")
def list_tasks(search: str = "", status: Optional[Status] = None,
               priority: Optional[Priority] = None, assignee: str = ""):
    where, args = ["1=1"], []
    if search.strip():
        where.append("(instr(lower(title),lower(?)) OR instr(lower(description),lower(?)))")
        args += [search.strip()] * 2
    for col, val in (("status", status), ("priority", priority)):
        if val:
            where.append(f"{col}=?")
            args.append(val)
    if assignee:
        where.append("EXISTS(SELECT 1 FROM json_each(assignees) WHERE value=?)")
        args.append(assignee)
    rows = query(f"SELECT tasks.*, (SELECT COUNT(*) FROM comments WHERE task_id=tasks.id) AS comment_count, (SELECT text FROM comments WHERE task_id=tasks.id ORDER BY id DESC LIMIT 1) AS latest_update "
                 f"FROM tasks WHERE {' AND '.join(where)} ORDER BY id DESC", args)[0]
    return [unpack(r) for r in rows]

@tasks.get("/api/stats")
def stats():
    tasks = query("SELECT * FROM tasks")[0]
    today = date.today().isoformat()
    out = {s: sum(t["status"] == s for t in tasks) for s in ("yet_to_start", "in_progress", "ready_to_deploy", "on_hold", "done")}
    out["total"] = len(tasks)
    out["overdue"] = sum(bool(t["due_date"]) and t["due_date"] < today and t["status"] != "done" for t in tasks)
    return out

@tasks.get("/api/tasks/{task_id}")
def get_task(task_id: int):
    return find(task_id)

@tasks.post("/api/tasks", status_code=201)
def create_task(task: TaskIn):
    if task.due_date and task.due_date < date.today():
        raise HTTPException(422, "Due date cannot be in the past")
    data = pack(link(task.model_dump(mode="json"))) | {"created_at": now(), "updated_at": now()}
    _, new_id = query(f"INSERT INTO tasks({','.join(data)}) VALUES({','.join('?' * len(data))})", list(data.values()))
    return find(new_id)

@tasks.patch("/api/tasks/{task_id}")
def update_task(task_id: int, patch: TaskPatch):
    old = find(task_id)
    data = link(patch.model_dump(mode="json", exclude_unset=True))
    if not data:
        raise HTTPException(422, "No fields to update")
    new_due = data.get("due_date")
    if new_due and new_due != old["due_date"] and new_due < date.today().isoformat():
        raise HTTPException(422, "Due date cannot be in the past")
    data = pack(data) | {"updated_at": now()}
    query(f"UPDATE tasks SET {','.join(k + '=?' for k in data)} WHERE id=?", [*data.values(), task_id])
    return find(task_id)

@tasks.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: int):
    find(task_id)
    query("DELETE FROM comments WHERE task_id=?", (task_id,))
    query("DELETE FROM tasks WHERE id=?", (task_id,))
    return Response(status_code=204)

@tasks.get("/api/users")
def users():
    return query("SELECT id,name FROM users ORDER BY name")[0]

@tasks.get("/api/tasks/{task_id}/comments")
def list_comments(task_id: int):
    find(task_id)
    return query("SELECT id,author,text,created_at FROM comments WHERE task_id=? ORDER BY id DESC", (task_id,))[0]

@tasks.post("/api/tasks/{task_id}/comments", status_code=201)
def add_comment(task_id: int, body: CommentIn, user=Depends(require_user)):
    find(task_id)
    _, cid = query("INSERT INTO comments(task_id,author,text,created_at) VALUES(?,?,?,?)", (task_id, user["name"], body.text, now()))
    return query("SELECT id,author,text,created_at FROM comments WHERE id=?", (cid,))[0][0]

app.include_router(tasks)
