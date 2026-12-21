# TaskFlow API
Base URL `http://127.0.0.1:8000`. Interactive docs: `/docs`.

| Method | Path | Result |
|---|---|---|
| GET | /api/tasks?search=&status=&priority=&assignee= | 200, list, newest first |
| POST | /api/tasks | 201, task |
| GET | /api/tasks/{id} | 200, task |
| PATCH | /api/tasks/{id} | 200, task (send only changed fields) |
| DELETE | /api/tasks/{id} | 204 |
| GET | /api/stats | 200, `{total,todo,in_progress,done,overdue,assignees[]}` |

## Request body
```json
{"title":"Fix login","description":"","assignee":"Asha","status":"todo","priority":"high","due_date":null}
```
- `title`: required on create, 1-120 characters, trimmed
- `description`: up to 2000; `assignee`: up to 60
- `status`: todo, in_progress, done
- `priority`: low, medium, high
- `due_date`: YYYY-MM-DD or null; a newly set date cannot be in the past

Responses add `id`, `created_at`, `updated_at`.

## Errors
404 `{"detail":"Task not found"}`. 422 for invalid input: `detail` is a string (business rule) or a list of field errors.
