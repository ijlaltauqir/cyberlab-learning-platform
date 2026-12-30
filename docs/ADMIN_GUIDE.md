# Administrator guide

## Roles

| | Student | Instructor | Administrator |
|---|---|---|---|
| Learn | Yes | Yes, with everything unlocked | Yes, with everything unlocked |
| Create and edit content | | Yes | Yes |
| Handle problem reports | | Yes, without names | Yes |
| See platform totals | | Yes | Yes |
| Delete content | | | Yes |
| See accounts and change roles | | | Yes |
| Read the audit log and server errors | | | Yes |

The first administrator is appointed on the command line, after registering in the app: `npm run admin:grant -- you@example.com`. After that, use *Administration, Users*. The last administrator cannot be demoted. A role change applies on the person's next request.

## Content

*Administration, Content* lists courses with their modules, lessons and quizzes.

- New items are drafts. Learners see them when **Published** is on for the item and for everything above it.
- To hide something, turn **Published** off. Deleting also deletes learners' progress in that item and cannot be undone.
- Lessons use Markdown. HTML is shown as text.
- Tick every correct option in a question. Learners are told when several answers are needed.
- Prerequisites cannot form a circle. The editor refuses it.
- A module that a learner has completed stays complete when you add lessons.
- Labs are linked to a module by its address (slug). Do not change the slug of a module that has labs.

Labs are part of the source code. See [CONTENT.md](CONTENT.md).

## Monitoring

*Activity* shows totals, progress by module and recent server errors. A low average in one final assessment often points to an unclear lesson or question. *Audit log* shows who changed what. `GET /api/health` is meant for an uptime monitor.
