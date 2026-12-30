# CyberLab

A cybersecurity learning platform with lessons, simulated labs and graded investigations, from the first shell command to security engineering.

**Live site: [cyberlab-learning-platform.vercel.app](https://cyberlab-learning-platform.vercel.app)**

![Landing page with the working terminal simulator](docs/screenshots/landing.png)

CyberLab teaches by checking what you do. You read a short lesson, pass a knowledge check, then repair a server, trace an intruder through logs, or break and fix a toy web application. The next modules open when the ones before them are complete.

## What is inside

- **12 modules, 49 lessons, 194 questions.** Computers, networking, Linux, Python, security principles, web security, penetration testing, SOC work, forensics, malware analysis, cloud and security engineering.
- **26 labs, 5 of them optional challenges.** Linux and Windows terminals, packet captures, Windows events, cloud logs, small vulnerable web applications and code reviews.
- **A terminal simulator** with about 45 Linux and 20 Windows commands, pipes, redirects, permissions and tab completion. It has no connection to a real shell.
- **Progress that means something.** Prerequisites, XP, streaks, achievements, certificates and a personal roadmap, all based on finished work.
- **An admin panel** for courses, modules, lessons, quizzes, roles and problem reports, with an audit log.

| | |
|---|---|
| ![Dashboard with the curriculum map](docs/screenshots/dashboard.png) | ![A lab with a terminal](docs/screenshots/terminal-lab.png) |
| ![An SQL injection lab](docs/screenshots/web-lab.png) | ![Filtering a packet capture](docs/screenshots/investigation.png) |

Labs are simulations. They teach method and vocabulary, and they are not equal to work on real systems. Certificates record completion here and are not an accredited qualification.

## Run it locally

You need Node.js 22 or newer and PostgreSQL 14 or newer.

```bash
git clone https://github.com/ijlaltauqir/cyberlab-learning-platform.git
cd cyberlab-learning-platform
npm install
cp .env.example .env.local        # Windows: copy .env.example .env.local
```

Create an empty database, then edit `.env.local`:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Your PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | At least 32 random characters, for example from `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `http://localhost:3000` |

```bash
npm run db:migrate     # create the tables
npm run db:seed        # load the curriculum
npm run dev            # http://localhost:3000
```

Register an account in the browser. To make it an administrator:

```bash
npm run admin:grant -- you@example.com
```

There is no default administrator and no default password.

## Tests

| Command | Checks |
|---|---|
| `npm test` | Simulator, content, and that every lab can be solved and does not leak its answers |
| `npm run test:integration` | Accounts, permissions, grading and hostile input against a real database |
| `npm run build && npm run test:e2e` | Whole journeys in a browser, on desktop, tablet and phone sizes |
| `npm run lint`, `npm run typecheck`, `npm run content:check` | Code and content quality |

Integration and browser tests erase and rebuild the database in `TEST_DATABASE_URL`. They refuse to run unless its name ends in `_test`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): structure, data model, decisions and their reasons
- [Features and limits](docs/FEATURES.md): what works, what does not, and the roadmap
- [API](docs/API.md)
- [User guide](docs/USER_GUIDE.md) and [administrator guide](docs/ADMIN_GUIDE.md)
- [Writing content](docs/CONTENT.md)
- [Deployment, backups and operations](docs/DEPLOYMENT.md)
- [Security test report](docs/SECURITY_REPORT.md) and [security policy](SECURITY.md)

## Technology

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL, Drizzle ORM, Better Auth, Argon2id, Zod, Vitest and Playwright.

## Author and attribution

CyberLab was created by **Muhammad Ijlal Tauqir** ([@ijlaltauqir](https://github.com/ijlaltauqir)), who defined the project and its requirements and owns this repository. The code, lessons and tests were written with Claude, an AI model by Anthropic, working to those requirements. Commits carry a `Co-Authored-By` line to show this.

TryHackMe, Hack The Box Academy, PortSwigger Web Security Academy, Cisco Networking Academy, LetsDefend and OverTheWire inspired the kind of learning offered here. No content, design or code was taken from them, and CyberLab is not connected with them.

## License

No license has been chosen yet, so all rights are reserved for now.
