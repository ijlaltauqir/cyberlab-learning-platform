# Architecture

## Overview

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages]
    SIM1[Simulator<br/>terminal, filters, toy web apps]
  end
  subgraph Server[Next.js server]
    PROXY[proxy.ts<br/>CSP nonce]
    PAGES[Server components]
    API["API routes<br/>built with route()"]
    AUTH[Better Auth]
    SVC[Services<br/>curriculum, progress, quizzes, labs, admin]
    SIM2[The same simulator<br/>replays and grades]
  end
  DB[(PostgreSQL)]
  UI --> PROXY --> PAGES --> SVC
  UI -- JSON --> API --> SVC
  UI --> AUTH --> DB
  API -- session --> AUTH
  UI --- SIM1
  SVC --> SIM2
  SVC --> DB
```

The simulator is a set of pure functions used in both places. In the browser it gives instant feedback. When a learner asks for a check, the browser sends only what was typed. The server replays it from the start and inspects the result, so a changed browser cannot claim success.

## Where things live

| Path | Responsibility |
|---|---|
| `content/modules/*.md` | Lessons and questions |
| `content/labs/*.ts` | Labs with answers and checks. Server only |
| `content/commands.ts`, `content/sandbox.ts` | Command reference and practice machines |
| `src/lib/sim` | Shell, virtual filesystem, evidence filter, toy web apps, grading |
| `src/lib/services` | Business logic and access decisions |
| `src/lib/auth` | Better Auth setup, password rules, permissions |
| `src/lib/api/route.ts` | The wrapper around every endpoint |
| `src/lib/security` | Rate limiter, safe error messages |
| `src/lib/validation.ts` | Input schemas |
| `src/lib/db` | Schema and connection |
| `src/app` | Pages and API routes. Thin: they call services |
| `src/components` | Interface components |

## Data model

```mermaid
erDiagram
  user ||--o{ session : has
  user ||--o{ account : "password hash"
  course ||--o{ module : contains
  module ||--o{ lesson : contains
  module ||--o{ module_prerequisite : needs
  module ||--o{ quiz : has
  lesson ||--o| quiz : "knowledge check"
  quiz ||--o{ question : has
  learning_path ||--o{ path_module : orders
  module ||--o{ path_module : "is in"
  user ||--o{ lesson_progress : ""
  user ||--o{ quiz_attempt : ""
  user ||--o{ lab_progress : ""
  user ||--o{ module_completion : "certificate"
  user ||--o{ xp_event : ""
  user ||--o{ daily_activity : ""
  user ||--o{ user_achievement : ""
  user ||--o{ bookmark : ""
  user ||--o{ issue_report : ""
```

`audit_log`, `error_event` and `rate_limit` stand alone. All learner tables are removed with the account through foreign keys. The full definition is in `src/lib/db/schema.ts`, and the SQL is in `drizzle/`.

Two constraints carry much of the logic. `xp_event` is unique per learner and source, so no work is rewarded twice. `module_completion` is unique per learner and module, so a certificate is issued once.

## Rules of progress

1. A module opens when all its prerequisites are complete.
2. A lesson is complete when its knowledge check is passed with every answer right. Explanations are shown after each try.
3. The final assessment opens when all lessons are complete, needs 75%, and allows 6 attempts an hour. A failed attempt shows which questions were wrong, not the answers.
4. A module is complete when lessons, labs and the final are done. It stays complete if content is added later.

`getModuleStates()` in `src/lib/services/curriculum.ts` is the only place that decides what is open. Pages and endpoints both use it.

## Decisions

**Next.js for pages and API.** One language, one deployment and one session model suit a small team. Server components also keep answers and permissions on the server.

**Drizzle instead of Prisma.** Migrations are plain SQL that can be reviewed, there is no engine to download at build time, and types come from the schema.

**Better Auth instead of custom sessions.** It is maintained and tested. We add Argon2id, stricter password rules, a limit per account and a shared PostgreSQL limiter. There is no cookie cache, so a revoked session or a changed role applies on the next request.

**A simulator instead of containers.** Real shells would need isolated machines, network controls and constant attention. A closed command table has almost no attack surface, costs nothing to run and behaves the same for everyone. The price is realism. If real execution is ever added, it belongs in separate, disposable environments without network access and never in this application.

**Our own regular expression engine for `grep`.** Learner patterns are replayed on the server. JavaScript's engine can be made to hang with a pattern such as `(a+)+$`. The one in `src/lib/sim/regex.ts` runs in linear time.

**Lessons in the database, labs in the code.** Editors can change lessons at once. Lab checks are programs, so they go through review and tests. The seed adds only what is missing, so a deployment never overwrites edits.

**Every page is rendered per request.** The Content Security Policy uses a fresh nonce, which rules out cached pages. Pages render in a few milliseconds, so this is acceptable.

**No file uploads.** No feature needs them, and an upload that does not exist cannot be abused.
