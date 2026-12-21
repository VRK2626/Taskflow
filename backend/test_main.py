import pytest
from fastapi.testclient import TestClient
from main import app

@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKFLOW_DB", str(tmp_path / "test.db"))
    return TestClient(app)

def test_crud_and_stats(api):
    r = api.post("/api/tasks", json={"title": " Fix login ", "assignee": "Asha"})
    assert r.status_code == 201 and r.json()["title"] == "Fix login"
    url = f"/api/tasks/{r.json()['id']}"
    assert api.patch(url, json={"status": "done"}).json()["assignee"] == "Asha"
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
