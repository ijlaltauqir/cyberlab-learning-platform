# API

All endpoints use JSON and the session cookie. Requests that change something must come from the site's own origin, otherwise they receive `403`.

Success: `{ "data": ... }`. Failure: `{ "error": { "code": "...", "message": "..." } }`.

| Status | Meaning |
|---|---|
| 400 | Invalid input. The message names the field |
| 401 | Not signed in |
| 403 | Wrong origin, missing permission, or `module_locked` |
| 404 | Not found, or hidden from you |
| 409 | Conflict, for example `check_required`, `lessons_first`, `duplicate`, `last_admin` |
| 413, 415 | Body over 256 KB, or not JSON |
| 429 | Too many requests. See the `Retry-After` header |

The general limit is 120 requests a minute for each user.

## Learner

| Method and path | Body or query | Purpose |
|---|---|---|
| `GET /api/quizzes/:id` | | Questions without answers |
| `POST /api/quizzes/:id` | `{ answers: { "12": ["b"] } }` | Mark a quiz. 20 a minute, finals 6 an hour |
| `POST /api/lessons/:id/complete` | | Complete a lesson that has no check |
| `PUT`, `DELETE /api/lessons/:id/bookmark` | | Add or remove a bookmark |
| `GET /api/labs/:slug` | | Lab, workspaces and your state |
| `POST /api/labs/:slug` | `{ taskId, answer? , order?, transcript?, requests? }` | Check a task. 40 a minute |
| `POST /api/labs/:slug/hint` | `{ taskId }` | Reveal a hint |
| `GET /api/search` | `?q=` | Modules, lessons, labs and commands |
| `PATCH /api/profile` | `{ name?, goalMinutes?, activePathSlug? }` | Change your profile |
| `GET /api/profile/export` | | Everything stored about you |
| `POST /api/issues` | `{ location, message }` | Report a problem. 10 an hour |

## Administration

| Method and path | Role |
|---|---|
| `POST /api/admin/{courses,modules,lessons,quizzes}` | Instructor, administrator |
| `PUT /api/admin/{courses,modules,lessons,quizzes}/:id` | Instructor, administrator |
| `DELETE /api/admin/{courses,modules,lessons,quizzes}/:id` | Administrator |
| `PATCH /api/admin/issues/:id` with `{ status }` | Instructor, administrator |
| `GET /api/admin/users?q=&page=` | Administrator |
| `PUT /api/admin/users/:id/role` with `{ role }` | Administrator |

The bodies are defined in `src/lib/validation.ts`. Unknown fields are refused.

## Accounts and operations

`/api/auth/*` belongs to [Better Auth](https://www.better-auth.com/docs). The interface uses `sign-up/email`, `sign-in/email`, `sign-out`, `request-password-reset`, `reset-password`, `change-password`, `revoke-other-sessions` and `delete-user`.

`GET /api/health` answers `200 {"status":"ok"}`, or `503` if the database cannot be reached. It is public.
