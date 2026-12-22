# TaskFlow API
Base URL `http://127.0.0.1:8000`. Interactive docs: `/docs`.

| Method | Path | Result |
|---|---|---|
| GET | /api/tasks?search=&status=&priority=&assignee= | 200, list, newest first |
| POST | /api/tasks | 201, task |
| GET | /api/tasks/{id} | 200, task |
| PATCH | /api/tasks/{id} | 200, task (send only changed fields) |
| DELETE | /api/tasks/{id} | 204 |
| GET | /api/stats | 200, `{total,yet_to_start,in_progress,ready_to_deploy,on_hold,done,overdue}` |

## Request body
```json
{"title":"Fix login","description":"","assignees":["Asha"],"areas":["backend"],"category":"development","progress":20,"status":"yet_to_start","priority":"high","due_date":null}
```
- `title`: required on create, 1-120 characters, trimmed
- `description`: up to 2000; `assignees`: up to 10 names; `areas`: all, frontend, backend, database, management; `category`: enhancement, development, documentation, decommission or null; `progress`: 0-100 (100 sets status to done, and done sets 100)
- `status`: yet_to_start, in_progress, ready_to_deploy, on_hold, done
- `priority`: low, medium, high
- `due_date`: YYYY-MM-DD or null; a newly set date cannot be in the past

Responses add `id`, `created_at`, `updated_at`.

## Errors
404 `{"detail":"Task not found"}`. 422 for invalid input: `detail` is a string (business rule) or a list of field errors.

## People and daily updates
| Method | Path | Result |
|---|---|---|
| GET | /api/people | 200, names used so far as assignees or update authors |
| GET | /api/tasks/{id}/comments | 200, newest first; 404 if task missing |
| POST | /api/tasks/{id}/comments `{author,text}` | 201; author 1-60 chars, text 1-1000 chars |

Each task in the list also carries `comment_count` and `latest_update`. Deleting a task deletes its updates.
