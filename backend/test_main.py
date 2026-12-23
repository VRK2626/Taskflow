import pytest
from fastapi.testclient import TestClient
from main import app

@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKFLOW_DB", str(tmp_path / "test.db"))
    return TestClient(app)

def test_crud_and_stats(api):
    r = api.post("/api/tasks", json={"title": " Fix login ", "assignees": ["Asha"], "areas": ["backend"],
                                     "category": "development", "progress": 20})
    assert r.status_code == 201 and r.json()["title"] == "Fix login"
    url = f"/api/tasks/{r.json()['id']}"
    assert api.patch(url, json={"status": "done"}).json()["assignees"] == ["Asha"]
    assert api.get("/api/stats").json()["done"] == 1
    assert len(api.get("/api/tasks?search=LOGIN&status=done").json()) == 1
    assert api.delete(url).status_code == 204
    assert api.get(url).status_code == 404

@pytest.mark.parametrize("body", [{}, {"title": "  "}, {"title": "x", "status": "todo"},
                                  {"title": "x", "due_date": "2000-01-01"}, {"title": "x", "progress": 101},
                                  {"title": "x", "progress": -1}, {"title": "x", "areas": ["ops"]},
                                  {"title": "x", "category": "bug"}, {"title": "x", "assignees": [""]}])
def test_invalid_create(api, body):
    assert api.post("/api/tasks", json=body).status_code == 422

def test_null_title_rejected(api):
    i = api.post("/api/tasks", json={"title": "x"}).json()["id"]
    assert api.patch(f"/api/tasks/{i}", json={"title": None}).status_code == 422

def test_progress_and_status_are_independent(api):
    progress_100 = api.post("/api/tasks", json={"title": "x", "progress": 100}).json()
    done_status = api.post("/api/tasks", json={"title": "y", "status": "done"}).json()

    assert progress_100["progress"] == 100
    assert progress_100["status"] == "yet_to_start"
    assert done_status["status"] == "done"
    assert done_status["progress"] == 0

@pytest.mark.parametrize("status", ["yet_to_start", "in_progress", "ready_to_deploy", "on_hold", "done"])
def test_supported_statuses(api, status):
    response = api.post("/api/tasks", json={"title": "status test", "status": status})
    assert response.status_code == 201
    assert response.json()["status"] == status

def test_assignee_filter_people_and_updates(api):
    t = api.post("/api/tasks", json={"title": "x", "status": "ready_to_deploy", "areas": ["all"],
                                     "category": "decommission", "assignees": ["Asha", "Ravi"]}).json()
    assert len(api.get("/api/tasks?assignee=Ravi").json()) == 1
    assert api.get("/api/tasks?assignee=Nobody").json() == []
    url = f"/api/tasks/{t['id']}/comments"
    assert api.post(url, json={"author": "Asha", "text": "  "}).status_code == 422
    assert api.post(url, json={"text": "no author"}).status_code == 422
    api.post(url, json={"author": "Meera", "text": "first"})
    assert api.post(url, json={"author": "Asha", "text": "second"}).json()["author"] == "Asha"
    row = api.get("/api/tasks").json()[0]
    assert row["comment_count"] == 2 and row["latest_update"] == "second"
    assert api.get("/api/tasks/999/comments").status_code == 404
    assert api.get("/api/people").json() == ["Asha", "Meera", "Ravi"]
    assert api.get("/api/stats").json()["ready_to_deploy"] == 1
