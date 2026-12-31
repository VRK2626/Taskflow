import json, os, sqlite3
from datetime import date, datetime, timezone
from typing import Annotated, Literal, Optional
from fastapi import FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

Status = Literal["yet_to_start", "in_progress", "ready_to_deploy", "on_hold", "completed"]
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
    project_id: Optional[int] = None

class TaskPatch(TaskIn):
    title: str = Field(None, min_length=1, max_length=120)

app = FastAPI(title="TaskFlow API")

def connect():
    con = sqlite3.connect(os.getenv("TASKFLOW_DB", "taskflow.db"))
    con.row_factory = sqlite3.Row
    return con

def ensure_schema():
    con = connect()
    try:
        with con:
            con.execute("""CREATE TABLE IF NOT EXISTS users(
              id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
              password TEXT NOT NULL, name TEXT NOT NULL,
              role TEXT NOT NULL CHECK(role IN ('project_manager','employee')),
              is_signed_up INTEGER NOT NULL DEFAULT 0)""")
            try:
                con.execute("ALTER TABLE users ADD COLUMN is_signed_up INTEGER NOT NULL DEFAULT 0")
            except sqlite3.OperationalError:
                pass
            con.execute("""CREATE TABLE IF NOT EXISTS project_members(
              user_id INTEGER NOT NULL UNIQUE REFERENCES users(id))""")
            con.execute("""CREATE TABLE IF NOT EXISTS projects(
              id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
              description TEXT NOT NULL, client TEXT NOT NULL,
              start_date TEXT, due_date TEXT, manager_id INTEGER NOT NULL,
              created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""")
            con.execute("""CREATE TABLE IF NOT EXISTS project_memberships(
              project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              role TEXT NOT NULL DEFAULT 'resource'
                CHECK(role IN ('manager','resource')),
              PRIMARY KEY(project_id,user_id))""")
            for column, definition in (
                ("role", "TEXT NOT NULL DEFAULT 'resource'"),
            ):
                try:
                    con.execute(f"ALTER TABLE project_memberships ADD COLUMN {column} {definition}")
                except sqlite3.OperationalError:
                    pass
            con.execute("""UPDATE project_memberships SET role='manager'
                WHERE user_id IN (SELECT id FROM users WHERE role='project_manager')""")
            con.execute("""CREATE TABLE IF NOT EXISTS comments(
              id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL,
              author TEXT NOT NULL, author_id INTEGER, text TEXT NOT NULL,
              created_at TEXT NOT NULL, updated_at TEXT,
              deleted_at TEXT, deleted_text TEXT)""")
            for column, definition in (
                ("author_id", "INTEGER"),
                ("updated_at", "TEXT"),
                ("deleted_at", "TEXT"),
                ("deleted_text", "TEXT"),
            ):
                try:
                    con.execute(f"ALTER TABLE comments ADD COLUMN {column} {definition}")
                except sqlite3.OperationalError:
                    pass
            con.execute("""INSERT INTO users(username,password,name,role) VALUES(?,?,?,?)
                ON CONFLICT(username) DO UPDATE SET password=excluded.password,
                name=excluded.name, role=excluded.role""",
                ("pm", "pm123", "Project Manager", "project_manager"))
            con.execute("""UPDATE users SET is_signed_up=1
                WHERE role='employee'
                AND username NOT IN ('santosh','sathisha','apoorvi','vishwas','arvind','charles','asha','ravi','meera')""")
    finally:
        con.close()

ensure_schema()

def query(sql, args=()):
    con = connect()
    try:
        with con:
            con.execute("""CREATE TABLE IF NOT EXISTS tasks(
              id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
              description TEXT NOT NULL, assignees TEXT NOT NULL, areas TEXT NOT NULL,
              category TEXT, progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100),
              status TEXT NOT NULL CHECK(status IN ('yet_to_start','in_progress','ready_to_deploy','on_hold','done')),
              priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
              due_date TEXT, project_id INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""")
            try:
                con.execute("ALTER TABLE tasks ADD COLUMN project_id INTEGER")
            except sqlite3.OperationalError:
                pass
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

def task_out(r):
    r = unpack(r)
    r["status"] = "completed" if r["status"] == "done" else r["status"]
    return r

def db_status(status):
    return "done" if status == "completed" else status

def validate_task(data, old=None):
    status = data.get("status", old and old["status"])
    progress = data.get("progress", old and old["progress"])
    due = data.get("due_date", old and old["due_date"])
    status = "completed" if status == "done" else status
    today = date.today()
    if status == "yet_to_start":
        if progress not in (None, 0):
            raise HTTPException(422, "Yet to Start tasks must remain at 0% progress.")
        if due:
            parsed = date.fromisoformat(due)
            if parsed < today:
                raise HTTPException(422, "Yet to Start tasks cannot have a past due date.")
    if status == "in_progress" and (progress is None or progress <= 0):
        raise HTTPException(422, "In Progress tasks must have progress greater than 0%.")
    if status == "completed" and due:
        parsed = date.fromisoformat(due)
        if parsed > today:
            raise HTTPException(422, "Completed tasks cannot have a future due date.")

def current_user(x_user_id: Optional[str] = Header(None), x_profile_role: Optional[str] = Header(None)):
    if not x_user_id:
        return {"id": 1, "name": "Project Manager", "role": "project_manager"}
    try:
        user_id = int(x_user_id)
    except (TypeError, ValueError):
        raise HTTPException(401, "Invalid user")
    rows = query("SELECT id,name,role FROM users WHERE id=?", (user_id,))[0]
    if not rows:
        raise HTTPException(401, "Invalid user")
    user = rows[0]
    user["profile_role"] = x_profile_role if x_profile_role in ("manager", "resource") else "resource"
    return user

def require_project_manager(project_id: int, user):
    if not project_id:
        raise HTTPException(403, "A project is required")
    rows = query("""SELECT role FROM project_memberships
        WHERE project_id=? AND user_id=?""", (project_id, user["id"]))[0]
    if not rows or rows[0]["role"] != "manager":
        raise HTTPException(403, "Manager access is required for this project")

def validate_assignees(names):
    if not names:
        return
    rows = query("SELECT name FROM users JOIN project_members ON users.id=project_members.user_id")[0]
    available = {r["name"].casefold() for r in rows}
    invalid = [name for name in names if name.casefold() not in available]
    if invalid:
        raise HTTPException(422, f"Assignee is not a project member: {invalid[0]}")

def validate_project_members(project_id, names):
    if not project_id:
        return
    rows = query("""SELECT users.name FROM users
        JOIN project_memberships ON project_memberships.user_id=users.id
        WHERE project_memberships.project_id=?""", (project_id,))[0]
    available = {r["name"].casefold() for r in rows}
    invalid = [name for name in names if name.casefold() not in available]
    if invalid:
        raise HTTPException(422, f"Assignee is not a member of this project: {invalid[0]}")

def link(d):
    return d

class CommentIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=1000)
    author: Optional[str] = Field(None, min_length=1, max_length=60)

class CommentEditIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=1000)

class SignupIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    username: str = Field(min_length=3, max_length=60)
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=60)
    role: Literal["project_manager", "employee"] = "employee"

class LoginIn(BaseModel):
    username: str
    password: str

class ProjectIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    description: str = Field("", max_length=2000)
    client: str = Field("", max_length=120)
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    member_ids: list[int] = Field(default_factory=list)

class MembershipRoleIn(BaseModel):
    role: Literal["manager", "resource"]

def find(task_id: int):
    rows, _ = query("SELECT * FROM tasks WHERE id=?", (task_id,))
    if not rows:
        raise HTTPException(404, "Task not found")
    return task_out(rows[0])

@app.post("/api/signup", status_code=201)
def signup(body: SignupIn):
    try:
        _, user_id = query("INSERT INTO users(username,password,name,role,is_signed_up) VALUES(?,?,?,?,?)",
                           (body.username, body.password, body.name, "employee", 1))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Username already exists")
    query("INSERT OR IGNORE INTO project_members(user_id) VALUES(?)", (user_id,))
    return {"id": user_id, "name": body.name, "role": "employee"}

@app.post("/api/projects", status_code=201)
def create_project(body: ProjectIn, x_user_id: Optional[str] = Header(None),
                   x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    if x_profile_role != "manager":
        raise HTTPException(403, "Switch to Manager profile to create a project")
    if body.start_date and body.due_date and body.due_date < body.start_date:
        raise HTTPException(422, "Project due date cannot be before start date")
    for member_id in body.member_ids:
        rows = query("SELECT role FROM users WHERE id=?", (member_id,))[0]
        if not rows or rows[0]["role"] != "employee":
            raise HTTPException(422, "Only employee accounts can be project members")
    timestamp = now()
    data = body.model_dump(mode="json", exclude={"member_ids"})
    data.update(manager_id=user["id"], created_at=timestamp, updated_at=timestamp)
    _, project_id = query(f"INSERT INTO projects({','.join(data)}) VALUES({','.join('?' * len(data))})",
                          list(data.values()))
    query("INSERT OR IGNORE INTO project_memberships(project_id,user_id,role) VALUES(?,?,?)",
          (project_id, user["id"], "manager"))
    for member_id in body.member_ids:
        query("INSERT OR IGNORE INTO project_memberships(project_id,user_id,role) VALUES(?,?,?)",
              (project_id, member_id, "resource"))
    return project_detail(project_id)

@app.get("/api/projects")
def list_projects(x_user_id: Optional[str] = Header(None), role: Optional[Literal["manager", "resource"]] = None):
    user = current_user(x_user_id)
    where_role = " AND project_memberships.role=?" if role else ""
    args = [user["id"]]
    if role:
        args.append(role)
    rows = query("""SELECT projects.*, project_memberships.role AS project_role FROM projects
        JOIN project_memberships ON project_memberships.project_id=projects.id
        WHERE project_memberships.user_id=?""" + where_role + " ORDER BY projects.id DESC", args)[0]
    return rows

@app.get("/api/profile/projects")
def profile_projects(x_user_id: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    rows = query("""SELECT projects.id,projects.name,projects.client,
        project_memberships.role AS project_role
        FROM projects JOIN project_memberships
        ON project_memberships.project_id=projects.id
        WHERE project_memberships.user_id=? ORDER BY projects.name""", (user["id"],))[0]
    return rows

@app.patch("/api/projects/{project_id}/members/{member_id}")
def set_project_member_role(project_id: int, member_id: int, body: MembershipRoleIn,
                            x_user_id: Optional[str] = Header(None),
                            x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    manager = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=? AND role='manager'""", (project_id, user["id"]))[0]
    if not manager or x_profile_role != "manager":
        raise HTTPException(403, "Only Project Managers for this project can change member roles")
    query("UPDATE project_memberships SET role=? WHERE project_id=? AND user_id=?",
          (body.role, project_id, member_id))
    return project_detail(project_id)

def project_detail(project_id):
    rows = query("SELECT * FROM projects WHERE id=?", (project_id,))[0]
    if not rows:
        raise HTTPException(404, "Project not found")
    project = rows[0]
    members = query("""SELECT users.id,users.name,users.username FROM users
        JOIN project_memberships ON project_memberships.user_id=users.id
        WHERE project_memberships.project_id=? ORDER BY users.name""", (project_id,))[0]
    roles = query("""SELECT user_id,role FROM project_memberships
        WHERE project_id=?""", (project_id,))[0]
    role_by_user = {r["user_id"]: r["role"] for r in roles}
    for member in members:
        member["project_role"] = role_by_user.get(member["id"], "resource")
    project["members"] = members
    project["task_count"] = query("SELECT COUNT(*) AS count FROM tasks WHERE project_id=?", (project_id,))[0][0]["count"]
    return project

@app.get("/api/projects/{project_id}")
def get_project(project_id: int, x_user_id: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    rows = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=?""", (project_id, user["id"]))[0]
    if not rows:
        raise HTTPException(403, "You are not a member of this project")
    return project_detail(project_id)

@app.patch("/api/projects/{project_id}")
def update_project(project_id: int, body: ProjectIn, x_user_id: Optional[str] = Header(None),
                   x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    rows = query("SELECT manager_id FROM projects WHERE id=?", (project_id,))[0]
    if not rows:
        raise HTTPException(404, "Project not found")
    manager = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=? AND role='manager'""", (project_id, user["id"]))[0]
    if not manager or x_profile_role != "manager":
        raise HTTPException(403, "Only the owning Project Manager can edit this project")
    if body.start_date and body.due_date and body.due_date < body.start_date:
        raise HTTPException(422, "Project due date cannot be before start date")
    for member_id in body.member_ids:
        rows = query("SELECT role FROM users WHERE id=?", (member_id,))[0]
        if not rows or rows[0]["role"] != "employee":
            raise HTTPException(422, "Only employee accounts can be project members")
    data = body.model_dump(mode="json", exclude={"member_ids"})
    data["updated_at"] = now()
    query(f"UPDATE projects SET {','.join(k + '=?' for k in data)} WHERE id=?",
          [*data.values(), project_id])
    query("DELETE FROM project_memberships WHERE project_id=? AND role='resource'", (project_id,))
    query("INSERT OR IGNORE INTO project_memberships(project_id,user_id,role) VALUES(?,?,?)",
          (project_id, user["id"], "manager"))
    for member_id in body.member_ids:
        query("INSERT OR IGNORE INTO project_memberships(project_id,user_id,role) VALUES(?,?,?)",
              (project_id, member_id, "resource"))
    return project_detail(project_id)

@app.delete("/api/projects/{project_id}", status_code=204)
def delete_project(project_id: int, x_user_id: Optional[str] = Header(None),
                   x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    rows = query("SELECT manager_id FROM projects WHERE id=?", (project_id,))[0]
    if not rows:
        raise HTTPException(404, "Project not found")
    manager = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=? AND role='manager'""", (project_id, user["id"]))[0]
    if not manager or x_profile_role != "manager":
        raise HTTPException(403, "Only the owning Project Manager can delete this project")
    query("DELETE FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE project_id=?)",
          (project_id,))
    query("DELETE FROM tasks WHERE project_id=?", (project_id,))
    query("DELETE FROM project_memberships WHERE project_id=?", (project_id,))
    query("DELETE FROM projects WHERE id=?", (project_id,))
    return Response(status_code=204)

@app.get("/api/employees")
def employees(x_user_id: Optional[str] = Header(None)):
    current_user(x_user_id)
    return query("""SELECT id,name,username FROM users
        WHERE role='employee' AND is_signed_up=1
        ORDER BY name""")[0]

@app.get("/api/tasks")
def list_tasks(search: str = "", status: Optional[Status] = None,
               priority: Optional[Priority] = None, assignee: str = "", project_id: Optional[int] = None,
               x_user_id: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    allowed = query("""SELECT project_id FROM project_memberships WHERE user_id=?""",
                    (user["id"],))[0]
    allowed_ids = [row["project_id"] for row in allowed]
    if project_id:
        membership = query("SELECT 1 FROM project_memberships WHERE project_id=? AND user_id=?",
                           (project_id, user["id"]))[0]
        if user["role"] != "project_manager" and not membership:
            raise HTTPException(403, "You are not a member of this project")
    where, args = ["1=1"], []
    if search.strip():
        where.append("(instr(lower(title),lower(?)) OR instr(lower(description),lower(?)))")
        args += [search.strip()] * 2
    if status:
        where.append("status=?")
        args.append(db_status(status))
    if priority:
        where.append("priority=?")
        args.append(priority)
    if assignee:
        where.append("EXISTS(SELECT 1 FROM json_each(assignees) WHERE value=?)")
        args.append(assignee)
    if project_id:
        where.append("project_id=?")
        args.append(project_id)
    elif allowed_ids:
        placeholders = ",".join("?" for _ in allowed_ids)
        where.append(f"project_id IN ({placeholders})")
        args.extend(allowed_ids)
    else:
        where.append("0")
    rows = query(f"SELECT tasks.*, (SELECT COUNT(*) FROM comments WHERE task_id=tasks.id) AS comment_count, (SELECT text FROM comments WHERE task_id=tasks.id ORDER BY id DESC LIMIT 1) AS latest_update "
                 f"FROM tasks WHERE {' AND '.join(where)} ORDER BY id DESC", args)[0]
    return [task_out(r) for r in rows]

@app.get("/api/stats")
def stats(project_id: Optional[int] = None, x_user_id: Optional[str] = Header(None)):
    user = current_user(x_user_id)
    allowed = query("SELECT project_id FROM project_memberships WHERE user_id=?", (user["id"],))[0]
    allowed_ids = [row["project_id"] for row in allowed]
    if project_id:
        if project_id not in allowed_ids:
            raise HTTPException(403, "You are not a member of this project")
        tasks = query("SELECT * FROM tasks WHERE project_id=?", (project_id,))[0]
    elif allowed_ids:
        placeholders = ",".join("?" for _ in allowed_ids)
        tasks = query(f"SELECT * FROM tasks WHERE project_id IN ({placeholders})", allowed_ids)[0]
    else:
        tasks = []
    today = date.today().isoformat()
    out = {
        s: sum(t["status"] == db_status(s) for t in tasks)
        for s in ("yet_to_start", "in_progress", "ready_to_deploy", "on_hold", "completed")
    }
    out["total"] = len(tasks)
    out["overdue"] = sum(
        bool(t["due_date"]) and t["due_date"] < today and t["status"] != "done"
        for t in tasks
    )
    out["overdue_by_status"] = {
        s: sum(bool(t["due_date"]) and t["due_date"] < today
               and t["status"] == db_status(s) and t["status"] != "done"
               for t in tasks)
        for s in ("yet_to_start", "in_progress", "ready_to_deploy", "on_hold")
    }
    return out

@app.get("/api/tasks/{task_id}")
def get_task(task_id: int):
    return find(task_id)

@app.post("/api/tasks", status_code=201)
def create_task(task: TaskIn, x_user_id: Optional[str] = Header(None), x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id, x_profile_role)
    require_project_manager(task.project_id, user)
    data = link(task.model_dump(mode="json"))
    validate_assignees(data.get("assignees", []))
    validate_project_members(data.get("project_id"), data.get("assignees", []))
    validate_task(data)
    data["status"] = db_status(data["status"])
    data = pack(data) | {"created_at": now(), "updated_at": now()}
    _, new_id = query(f"INSERT INTO tasks({','.join(data)}) VALUES({','.join('?' * len(data))})", list(data.values()))
    return find(new_id)

@app.patch("/api/tasks/{task_id}")
def update_task(task_id: int, patch: TaskPatch, x_user_id: Optional[str] = Header(None),
                x_profile_role: Optional[str] = Header(None)):
    old = find(task_id)
    user = current_user(x_user_id, x_profile_role)
    require_project_manager(old.get("project_id"), user)
    data = link(patch.model_dump(mode="json", exclude_unset=True))
    if not data:
        raise HTTPException(422, "No fields to update")
    if "assignees" in data:
        validate_assignees(data["assignees"])
    project_id = data.get("project_id", old.get("project_id"))
    validate_project_members(project_id, data.get("assignees", old.get("assignees", [])))
    validate_task(data, old)
    if "status" in data:
        data["status"] = db_status(data["status"])
    data = pack(data) | {"updated_at": now()}
    query(f"UPDATE tasks SET {','.join(k + '=?' for k in data)} WHERE id=?", [*data.values(), task_id])
    return find(task_id)

@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, x_user_id: Optional[str] = Header(None),
                x_profile_role: Optional[str] = Header(None)):
    user = current_user(x_user_id, x_profile_role)
    task = find(task_id)
    require_project_manager(task.get("project_id"), user)
    query("DELETE FROM comments WHERE task_id=?", (task_id,))
    query("DELETE FROM tasks WHERE id=?", (task_id,))
    return Response(status_code=204)

@app.get("/api/people")
def people():
    rows = query("SELECT name FROM users WHERE role='employee' ORDER BY name")[0]
    return [r["name"] for r in rows]

@app.post("/api/login")
def login(body: LoginIn):
    username = body.username.strip()
    rows = query("SELECT id,name,role FROM users WHERE username=? AND password=?", (username, body.password))[0]
    if not rows:
        raise HTTPException(401, "Invalid username or password")
    return rows[0]

@app.get("/api/tasks/{task_id}/comments")
def list_comments(task_id: int):
    find(task_id)
    return query("""SELECT id,author,author_id,text,created_at,updated_at,deleted_at,deleted_text
                    FROM comments WHERE task_id=? ORDER BY id DESC""", (task_id,))[0]

@app.post("/api/tasks/{task_id}/comments", status_code=201)
def add_comment(task_id: int, body: CommentIn, x_user_id: Optional[str] = Header(None),
                x_profile_role: Optional[str] = Header(None)):
    find(task_id)
    user = current_user(x_user_id, x_profile_role)
    author = user["name"]
    author_id = user["id"]
    if not x_user_id and body.author:
        author = body.author
        author_row = query("SELECT id FROM users WHERE name=?", (author,))[0]
        author_id = author_row[0]["id"] if author_row else None
    _, cid = query("INSERT INTO comments(task_id,author,author_id,text,created_at) VALUES(?,?,?,?,?)",
                   (task_id, author, author_id, body.text, now()))
    return query("""SELECT id,author,author_id,text,created_at,updated_at,deleted_at,deleted_text
                    FROM comments WHERE id=?""", (cid,))[0][0]

@app.patch("/api/tasks/{task_id}/comments/{comment_id}")
def edit_comment(task_id: int, comment_id: int, body: CommentEditIn, x_user_id: Optional[str] = Header(None),
                 x_profile_role: Optional[str] = Header(None)):
    task = find(task_id)
    user = current_user(x_user_id, x_profile_role)
    rows = query("SELECT * FROM comments WHERE id=? AND task_id=?", (comment_id, task_id))[0]
    if not rows:
        raise HTTPException(404, "Comment not found")
    if rows[0]["deleted_at"]:
        raise HTTPException(409, "Deleted comments cannot be edited")
    project_manager = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=? AND role='manager'""",
        (task.get("project_id"), user["id"]))[0]
    if not project_manager and rows[0]["author_id"] != user["id"]:
        raise HTTPException(403, "You can edit only your own comments")
    timestamp = now()
    query("UPDATE comments SET text=?,updated_at=? WHERE id=?", (body.text, timestamp, comment_id))
    return query("""SELECT id,author,author_id,text,created_at,updated_at,deleted_at,deleted_text
                    FROM comments WHERE id=?""", (comment_id,))[0][0]

@app.delete("/api/tasks/{task_id}/comments/{comment_id}")
def delete_comment(task_id: int, comment_id: int, x_user_id: Optional[str] = Header(None),
                   x_profile_role: Optional[str] = Header(None)):
    task = find(task_id)
    user = current_user(x_user_id, x_profile_role)
    rows = query("SELECT * FROM comments WHERE id=? AND task_id=?", (comment_id, task_id))[0]
    if not rows:
        raise HTTPException(404, "Comment not found")
    project_manager = query("""SELECT 1 FROM project_memberships
        WHERE project_id=? AND user_id=? AND role='manager'""",
        (task.get("project_id"), user["id"]))[0]
    if not project_manager and rows[0]["author_id"] != user["id"]:
        raise HTTPException(403, "You can delete only your own comments")
    timestamp = now()
    query("UPDATE comments SET deleted_at=?,deleted_text=text WHERE id=?", (timestamp, comment_id))
    return query("""SELECT id,author,author_id,text,created_at,updated_at,deleted_at,deleted_text
                    FROM comments WHERE id=?""", (comment_id,))[0][0]

