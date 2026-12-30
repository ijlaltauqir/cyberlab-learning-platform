# Contributing

Corrections to lessons are as welcome as code.

1. Open an issue first for anything larger than a small fix.
2. Create a branch and keep each pull request to one topic.
3. Run `npm run lint`, `npm run typecheck`, `npm run content:check`, `npm test` and `npm run test:integration`.
4. Explain *why* in the commit message.

## Rules that keep the project safe

- Every application endpoint is built with `route()` from `src/lib/api/route.ts`. It handles sessions, permissions, origin checks, limits and validation. A test fails if an endpoint answers without a session.
- Decide access in `src/lib/services`, never only in a page or a button.
- The simulator must stay a set of pure functions. No process, file, network or clock access, and no JavaScript `RegExp` built from learner input.
- Lab answers, checks, hints and explanations must not reach the browser before they are earned. The tests check this for each lab.
- Never commit `.env` files, credentials or personal data.

## Content

Write original explanations and link to primary sources. Use reserved names and addresses: `*.example`, `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` and private ranges. Never point an exercise at a real system. The format is described in [docs/CONTENT.md](docs/CONTENT.md).
