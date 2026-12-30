# Writing content

## Modules

One Markdown file for each module in `content/modules`:

```
---
slug: example-module
title: Example module
course: foundations
level: beginner
minutes: 60
requires: other-module, another-module
summary: One sentence.
objectives:
- First objective
---
Overview text.

=== lesson lesson-slug | Lesson title | 12
goals: First goal; Second goal

Lesson text in Markdown.

--- check
? Question?
+ Right answer
- Wrong answer
- Wrong answer
> Explanation of why.

=== final
? Question?
+ Right answer
- Wrong answer
> Explanation.
```

Several lines may start with `+`. Options are shuffled automatically. Keep wrong answers plausible and about as long as the right one.

`npm run content:check` validates everything. `npm run db:seed` adds new modules and keeps content that was edited in the admin panel. `npm run db:seed -- --overwrite` replaces edited content with the files. Progress is kept in both cases, but questions are replaced.

## Labs

Labs are TypeScript objects in `content/labs`. A lab has a brief, one or more workspaces and tasks:

| Task kind | Learner does | Server checks |
|---|---|---|
| `answer` | Types text | Against `accept`, ignoring case, quotes and spaces |
| `choice` | Picks an option | The first option in the source is right |
| `order` | Arranges lines | Against the order in the source |
| `goal` | Changes a simulated system | `check(shell)` after replaying the commands, or a `flag` from a toy web app |

For each new lab, add a reference solution or evidence check to `tests/unit/labs.test.ts`. The tests fail for a `goal` without one. Use invented companies and reserved addresses only, and mark mock malware as inert text.
