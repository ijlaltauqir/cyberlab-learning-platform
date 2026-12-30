# Features and limits

## Working

| Area | Included |
|---|---|
| Accounts | Registration, login, logout, password change and reset, session list, data export, account deletion |
| Learning | 4 paths, 6 courses, 12 modules, 49 lessons, filters, search, bookmarks, history |
| Assessment | Knowledge check in every lesson, final assessment in every module, explanations |
| Labs | 21 module labs and 5 challenges with hints, server-side checks and debriefs |
| Practice | Free Linux and Windows terminals with a searchable command reference |
| Progress | Prerequisites, XP, streaks, 12 achievements, statistics, roadmap, certificates |
| Administration | Courses, modules, lessons, quizzes and questions, users and roles, problem reports, activity, errors, audit log |

## Known limits

- **Labs cannot be edited in the admin panel.** Their checks are code. See [CONTENT.md](CONTENT.md).
- **Python is not executed.** Learners assemble, trace and review programs. Running untrusted code safely needs separate infrastructure.
- **The simulator is a subset.** Commands support the options that the lessons need. There are no scripts, background jobs or text editors.
- **Password reset and email confirmation need a mail provider.** Until one is configured, reset is unavailable in production, and addresses are not verified.
- **Days begin at midnight UTC** for streaks and activity, wherever the learner is.
- **Study time is an estimate** from the length of finished lessons and labs.
- **A terminal session is lost on reload.** Solved tasks are kept.
- **Uploaded images are not supported in lessons.** Text, tables and code are.
- **The interface is in English and has a dark theme only.**
- **Accessibility** was considered throughout (keyboard use, labels, contrast, reduced motion), but no test with screen reader users has taken place.

## Roadmap

1. Passkeys and two-factor login, required for administrators
2. Mail provider, verified addresses and streak reminders that learners opt in to
3. Classes: an instructor assigns modules to a group and sees its progress, with the learners' consent
4. More labs per module, starting with forensics, malware analysis and cloud
5. Python exercises that run in the learner's own browser (WebAssembly), never on the server
6. An editor for answer-based labs in the admin panel
7. A light theme and translations, Urdu first
8. An external security review
