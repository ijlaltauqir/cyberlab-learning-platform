# Security test report

Date: 30 December 2026. Tested: this repository, on a local production build with PostgreSQL 16.

This was a review by the same AI-assisted process that wrote the code. It is not an independent penetration test, and it does not show that the application is free of vulnerabilities.

## Method

- Integration tests that call every endpoint without a session, from other origins and with the wrong role
- Browser tests that treat any script error or policy violation as a failure
- Manual requests against the running server: headers, CORS, CSRF, path traversal, reflected input, host header, timing
- Dependency audit, a search of the Git history for secrets, and a search of the code for dangerous functions

## Results by area

| Area | Tested | Result |
|---|---|---|
| Authentication | Password rules, Argon2id parameters, equal answers for known and unknown accounts, timing | Pass. Median login time 17.0 ms for known and 15.8 ms for unknown accounts, 30 samples each |
| Sessions | Expiry, tampering, logout on the server, new session at each login, cookie attributes | Pass. `HttpOnly`, `SameSite=Lax`, and with HTTPS `Secure` and the `__Secure-` prefix |
| Password reset | Single use, old sessions ended, no foreign redirects. The 30-minute lifetime is set but was not timed | Pass. Needs a mail provider in production |
| Authorisation | Every admin endpoint as a student, instructor limits, last administrator, mass assignment of `role` | Pass |
| Access to objects | Other learners' progress and export, locked modules through every endpoint, drafts | Pass |
| SQL injection | Hostile ids, slugs, search terms and text. Only parameterised queries in the code | Pass |
| Cross-site scripting | Markup in lessons, reports, names, labs and URLs. No raw HTML in the code | Pass |
| CSRF | Foreign, `null`, missing and look-alike origins on every changing endpoint. Cross-site login | Pass |
| Rate limits | Parallel requests, per account, per address, finals, reports | Pass |
| File upload | No feature accepts files. Multipart requests receive 415 | Not applicable |
| API input | Unknown fields, wrong types, broken JSON, bodies over 256 KB, NUL bytes | Pass |
| Headers | Nonce-based CSP without `unsafe-inline` for scripts, HSTS, frame, type and referrer protection, no CORS | Pass |
| Simulator | Shells, interpreters, environment, host files, prototype names, network, size limits, slow patterns | Pass |
| Secrets | Git history and tracked files | None found |
| Dependencies | `npm audit` | 0 known vulnerabilities |

## Found and fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Medium | Better Auth turns off its CSRF and redirect checks by itself when it detects a test environment. A stray `TEST` variable in production would have removed them without a warning | Both checks are now set explicitly, with tests |
| 2 | Medium | Better Auth deletes an account without a password if the session is fresh, so a short moment at an unlocked computer was enough | The password is always required |
| 3 | Low | Database errors were logged with their parameters, which can include email addresses | Only the error code and a cleaned reason are kept |
| 4 | Low | Requests refused for a missing permission did not count towards the rate limit | The limit is checked first |
| 5 | Low | The location of a problem report accepted `//host`, which would have become an external link in the admin panel | Refused by validation |
| 6 | Low | A build tool of the ORM pulled in an esbuild version with a known advisory | Pinned to a fixed version |

One correctness bug also came up: an ambiguous query broke the user list and gave wrong module figures to administrators. It is fixed and covered by a test.

Prevented in the design: patterns that make a regular expression engine hang (the simulator has its own linear-time engine), and answers in the browser (graded on the server only).

## Remaining risks

| Risk | Why it remains | What to do |
|---|---|---|
| Administrators have only a password | Not built yet | Add passkeys or two-factor login. First on the roadmap |
| Someone can find out whether an address is registered: register it, then try to sign in with the chosen password | Unavoidable without email confirmation | Configure a mail provider. Confirmation then becomes mandatory |
| An attacker can block an account for up to 15 minutes with failed logins | The price of a limit per account | Accepted. Existing sessions are not affected |
| Session tokens are stored unhashed | Standard behaviour of the library | Restrict database access. A leak requires signing everyone out |
| Lab evidence is readable in the browser | The simulation runs there, and a determined learner can read the files | Accepted. Answers and checks are not included |
| `style-src-attr 'unsafe-inline'` | Progress bars set their width with inline styles | Low impact. Scripts are not affected |
| Next.js prints full details of unhandled page errors to the server log | Framework behaviour | Restrict access to logs |
| Volume attacks | Belongs in front of the application | Use the hosting platform's protection |
| The audit log can be changed by someone with database access | The app has no function for it, but the database role does | Use the restricted role in [DEPLOYMENT.md](DEPLOYMENT.md) |

## Checked on the live site

On 30 December 2026, at <https://cyberlab-learning-platform.vercel.app>:

| Check | Result |
|---|---|
| Security headers | CSP with a nonce, HSTS for two years, `nosniff`, `DENY` for framing, referrer, permissions and cross-origin policies |
| Dashboard, admin and lab pages without a session | Sent to the login page |
| User list, data export and search API without a session | Refused, `unauthenticated` |
| `/.env` and `/.git/config` | Not found |
| Simulator | `curl` and command substitution do nothing real |
| Database connection | TLS with a verified certificate |
| Registration and login | Work. The password is stored as an Argon2id hash |
| Admin pages as a student | "This page does not exist", and the user list API answers `forbidden` |
| Admin panel as an administrator | Opens after the role change, without a new login. The change is in the audit log |
| Locked module as a student | Refused, with the missing prerequisites |
| Knowledge check and lab task | Graded on the server, and the result is saved |
| Client address | The visitor's own address reaches the app, which the rate limits need |

## Not tested

On the live site: editing content in the admin panel, the attributes of the session cookie, the rate limits under real use, and console errors while signed in. These passed locally against a production build. Mail delivery, load, and use of the site by independent testers have not been tested anywhere.

## Repeat it

```bash
npm audit
npm test && npm run test:integration
npm run build && npm run test:e2e
```
