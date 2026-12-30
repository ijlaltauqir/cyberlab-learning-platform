import type { Metadata } from "next";
import { Markdown } from "@/components/markdown";

export const metadata: Metadata = { title: "Privacy" };

const text = `
CyberLab stores what it needs to run your account and show your progress. There is no advertising, no analytics service and no tracking cookie.

## What is stored

| Data | Why | Kept until |
|---|---|---|
| Name and email address | To sign you in and address you | You delete your account |
| Password | Stored only as an Argon2id hash | You change it or delete your account |
| Progress, quiz answers, lab results, bookmarks | To show your progress and unlock modules | You delete your account |
| Sessions, with IP address and browser name | To keep you signed in and let you end other sessions | They expire after 7 days without use, or you sign out |
| Rate-limit counters | To slow down password guessing | They expire within an hour or so of the last request |
| Problem reports | To fix mistakes in the content | Kept without your name if you delete your account |

Commands that you type in a terminal are sent to the server only when you ask it to check a task. They are used for that check and are not stored.

## Cookies

One cookie keeps you signed in. It is essential, cannot be read by scripts, and is never shared.

## Who can see your data

Other learners cannot see your progress. Instructors see totals for the whole platform. Administrators can see names, email addresses, roles and overall progress in order to manage accounts. A certificate page shows your name and the module to anyone who has its link.

## Your choices

In **Settings** you can download everything stored about you and delete your account. Deletion removes your account and learning history from the database immediately. Backups made by the hosting provider expire on their own schedule.
`;

export default function Privacy() {
  return <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8"><h1 className="mb-6 text-4xl">Privacy</h1><Markdown>{text}</Markdown></div>;
}
