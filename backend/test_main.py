import pytest
from fastapi.testclient import TestClient
from main import app

USER = {"name": "Asha", "email": "asha@example.com", "password": "secret123"}

@pytest.fixture
def anon(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKFLOW_DB", str(tmp_path / "test.db"))
    return TestClient(app)

@pytest.fixture
def api(anon):
    token = anon.post("/api/auth/signup", json=USER).json()["token"]
    anon.headers["Authorization"] = f"Bearer {token}"
    return anon

def test_crud_and_stats(api):
    r = api.post("/api/tasks", json={"title": " Fix login ", "assignees": ["Asha"], "areas": ["backend"], "category": "development", "progress": 20})
    assert r.status_code == 201 and r.json()["title"] == "Fix login"
    url = f"/api/tasks/{r.json()['id']}"
    assert api.patch(url, json={"status": "done"}).json()["assignees"] == ["Asha"]
    assert api.get("/api/stats").json()["done"] == 1
    assert len(api.get("/api/tasks?search=LOGIN&status=done").json()) == 1
    assert api.delete(url).status_code == 204
    assert api.get(url).status_code == 404

@pytest.mark.parametrize("body", [{}, {"title": "  "}, {"title": "x", "status": "later"},
                                  {"title": "x", "due_date": "2000-01-01"}])
def test_invalid_create(api, body):
    assert api.post("/api/tasks", json=body).status_code == 422

def test_null_title_rejected(api):
    i = api.post("/api/tasks", json={"title": "x"}).json()["id"]
    assert api.patch(f"/api/tasks/{i}", json={"title": None}).status_code == 422

def test_tasks_require_login(anon):
    assert anon.get("/api/tasks").status_code == 401
    assert anon.get("/api/tasks", headers={"Authorization": "Bearer junk"}).status_code == 401

def test_signup_login_me(anon):
    assert anon.post("/api/auth/signup", json=USER).status_code == 201
    assert anon.post("/api/auth/signup", json=USER | {"email": "ASHA@example.com"}).status_code == 409
    r = anon.post("/api/auth/login", json={"email": "Asha@Example.com", "password": USER["password"]})
    assert r.status_code == 200 and "password" not in r.text
    me = anon.get("/api/auth/me", headers={"Authorization": f"Bearer {r.json()['token']}"})
    assert me.json()["name"] == "Asha"

@pytest.mark.parametrize("body", [USER | {"password": "short"}, USER | {"email": "nope"}, USER | {"name": " "}])
def test_invalid_signup(anon, body):
    assert anon.post("/api/auth/signup", json=body).status_code == 422

def test_wrong_password(anon):
    anon.post("/api/auth/signup", json=USER)
    assert anon.post("/api/auth/login", json={"email": USER["email"], "password": "wrongpass1"}).status_code == 401

def test_progress_rules(api):
    assert api.post("/api/tasks", json={"title": "x", "progress": 100}).json()["status"] == "done"
    assert api.post("/api/tasks", json={"title": "y", "status": "done"}).json()["progress"] == 100

@pytest.mark.parametrize("body", [{"progress": 101}, {"progress": -1}, {"areas": ["ops"]}, {"category": "bug"}, {"assignees": [""]}])
def test_invalid_new_fields(api, body):
    assert api.post("/api/tasks", json={"title": "x"} | body).status_code == 422

def test_assignee_filter_and_comments(api):
    i = api.post("/api/tasks", json={"title": "x", "assignees": ["Asha", "Ravi"]}).json()["id"]
    assert len(api.get("/api/tasks?assignee=Ravi").json()) == 1
    assert api.get("/api/tasks?assignee=Nobody").json() == []
    assert api.post(f"/api/tasks/{i}/comments", json={"text": "  "}).status_code == 422
    assert api.post(f"/api/tasks/{i}/comments", json={"text": "API done"}).json()["author"] == "Asha"
    assert api.get("/api/tasks").json()[0]["comment_count"] == 1
    assert api.get("/api/tasks/999/comments").status_code == 404
    assert api.get("/api/users").json()[0]["name"] == "Asha"

def test_tracker_values(api):
    body = {"title": "x", "status": "ready_to_deploy", "areas": ["all"], "category": "decommission"}
    t = api.post("/api/tasks", json=body).json()
    assert t["status"] == "ready_to_deploy" and t["category"] == "decommission"
    assert api.post("/api/tasks", json={"title": "y", "status": "todo"}).status_code == 422
    api.post(f"/api/tasks/{t['id']}/comments", json={"text": "first"})
    api.post(f"/api/tasks/{t['id']}/comments", json={"text": "second"})
    assert api.get("/api/tasks?status=ready_to_deploy").json()[0]["latest_update"] == "second"
    assert api.get("/api/stats").json()["ready_to_deploy"] == 1
