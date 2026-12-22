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

## Authentication
Send `Authorization: Bearer <token>` on every `/api/tasks` and `/api/stats` call; without a valid token they return 401 `{"detail":"Please sign in"}`.

| Method | Path | Body | Result |
|---|---|---|---|
| POST | /api/auth/signup | `{name,email,password}` (password 8+ chars) | 201 `{token,user}`; 409 if email exists |
| POST | /api/auth/login | `{email,password}` | 200 `{token,user}`; 401 if wrong |
| GET | /api/auth/me | | 200 current user |

Passwords are hashed with PBKDF2-SHA256 and a per-user salt. Tokens are HMAC-signed and expire after 24 hours. Set `TASKFLOW_SECRET` to your own value outside local use.

## Users and daily updates
| Method | Path | Result |
|---|---|---|
| GET | /api/users | 200, `[{id,name}]` for assignee choices |
| GET | /api/tasks/{id}/comments | 200, newest first; 404 if task missing |
| POST | /api/tasks/{id}/comments `{text}` | 201; text 1-1000 chars; author is the signed-in user |

Each task in the list also carries `comment_count` and `latest_update`. Deleting a task deletes its updates.
