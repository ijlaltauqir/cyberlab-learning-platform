---
slug: security-engineering
title: Advanced security engineering
course: cloud-and-engineering
level: expert
minutes: 190
requires: soc-and-blue-team, cloud-and-devsecops
summary: Design systems that resist attack, show you when they fail, and get better after every incident.
objectives:
- Threat model a real design and choose controls with stated trade-offs
- Explain what Zero Trust changes in an architecture
- Engineer detections and run a hypothesis-driven hunt
- Build security into development and response, with automation that fails safely
---
At this level the question changes from "is there a vulnerability?" to "why do we keep creating this class of vulnerability, and what would make it impossible?" There is rarely one right answer, so the lessons focus on trade-offs, and the assessment asks for judgement.

=== lesson architecture-and-zero-trust | Threat modelling, architecture and Zero Trust | 20
goals: Model threats on a data flow; Apply architecture principles; Describe Zero Trust without the marketing

## A worked example

A clinic wants patients to upload documents from a mobile app.

```
[Phone] --1--> [API] --2--> [Object storage]
                 |
                 3--> [Database]
[Doctor's browser] --4--> [API]
```

Each numbered flow crosses a **trust boundary**. Walk through them:

| Flow | What can go wrong | Decision |
|---|---|---|
| 1 | Someone uploads as another patient | Take the identity from the token, never from the form |
| 1 | A huge or hostile file | Limit size, check the type, scan in an isolated worker |
| 2 | A document URL is shared | Signed URLs that expire in minutes |
| 3 | The API is compromised | Its database role cannot read other services' tables |
| 4 | A doctor opens another clinic's record | Authorise by clinic on every read, and log it |

The value is in the last column: a decision with an owner. A threat model that nobody acts on is a drawing.

## Principles that shape designs

- **Reduce attack surface.** The feature you do not ship has no vulnerabilities.
- **Make the safe way the easy way.** A shared library that always checks ownership beats a wiki page that asks people to.
- **Limit the blast radius.** Separate accounts, keys and tenants.
- **Assume breach.** What does the attacker reach from here, and would we notice?

## Zero Trust

NIST SP 800-207 describes it well. Being on the internal network earns nothing. Each request is evaluated on identity, device state and context, access is granted per resource and per session, and everything is logged.

It is an architecture, not a product. A realistic order: strong identity with phishing-resistant MFA, a device inventory, access proxies in front of the most sensitive applications, segmentation, then continuous evaluation. There are costs: the identity provider becomes critical, and you need an emergency access path that is itself monitored.

--- check
? Which control removes a whole class of flaws rather than one instance?
+ A data layer that always filters by the current tenant
- A code review comment on one endpoint
- A scanner rule for one missing check
- Yearly training that reminds developers to check access
> If the only way to reach data applies the check, forgetting it becomes impossible. That is what "make the safe way the easy way" means.

? Which statement matches Zero Trust?
+ Network location alone never grants access
- Every user is treated as an attacker and blocked
- A VPN is enough if it uses MFA
- Internal traffic does not need to be logged
> Access depends on verified identity, device and context for each resource.

=== lesson detection-and-hunting | Detection engineering, monitoring and hunting | 20
goals: Take a detection from idea to maintenance; Design a monitoring pipeline; Run a hunt from a hypothesis

## The life of a detection

1. **Choose a behaviour** from threat intelligence, incidents or gaps in ATT&CK coverage.
2. **Check the data.** Do you collect the events, from all hosts, with the fields you need?
3. **Write the logic** in version control. Sigma is a portable format.
4. **Test it** against malicious *and* normal data.
5. **Document it:** what it finds, its blind spots, and what the analyst should do next.
6. **Measure and tune.**

Two numbers matter. **Precision** is the share of alerts that are real. **Recall** is the share of real attacks that are caught.

There is a trap here. Suppose one event in 100,000 is malicious, and a detector catches 99% of those and wrongly flags 1% of normal events. In 10 million events, there are 100 malicious ones, of which it finds 99. It also raises about **100,000 false alerts**. Precision is roughly 0.1%. This is the **base rate** problem: when attacks are rare, a small false positive rate drowns you.

## Monitoring architecture

```
sources -> collection -> normalise and enrich -> storage -> detection -> response
```

Watch the pipeline itself. A log source that goes silent is one of the most important alerts you can have, and one of the least often built. Decide retention from your needs: intrusions are often discovered weeks later. Keep a cheap long-term archive next to fast recent storage.

## Threat hunting

Hunting looks for what the detections missed. It starts with a testable **hypothesis**:

> "If someone uses stolen VPN credentials, we should see an account sign in from two places too far apart to travel between."

Define the data, search, investigate the outliers, and record the outcome. A hunt that finds nothing still pays if it exposes a missing data source, or if its query becomes an automated detection.

--- check
? A detector has a 1% false positive rate and attacks are 1 in 100,000 events. What will analysts see?
+ Mostly false alerts
- About one false alert for each real one
- Almost only real attacks
- No alerts at all
> For each real event there are roughly 1,000 false ones. Rare attacks demand extremely low false positive rates or a second signal.

? Which is a testable hunting hypothesis?
+ If persistence was added, a rare scheduled task exists on few hosts
- There might be hackers in the network
- We should buy a better hunting tool
- Our antivirus is probably good enough to catch most intruders
> It names what would be true, which data shows it, and what result would be unusual.

=== lesson secure-development | Secure development and application security testing | 18
goals: Place security activities in the development lifecycle; Compare SAST, DAST, SCA and manual testing; Set gates that people keep

## Security in every phase

| Phase | Activity |
|---|---|
| Requirements | Security requirements, abuse cases |
| Design | Threat model |
| Code | Safe frameworks, peer review, secret scanning |
| Build | SAST, dependency checks |
| Test | DAST, authorisation tests |
| Release | Signed artefacts, approval |
| Operate | Monitoring, patching, disclosure policy |

A flaw found in design costs a conversation. The same flaw found in production costs an incident.

## What each test sees

| Method | Finds well | Misses |
|---|---|---|
| **SAST** (source code) | Injection patterns, hard-coded secrets | Configuration, business logic; many false positives |
| **SCA** (dependencies) | Known vulnerable libraries | Unknown flaws, your own code |
| **DAST** (running app) | Misconfiguration, reflected XSS | Code it never reaches |
| **Manual testing** | Logic flaws, access control, chains | Scale and repetition |

No tool knows that a nurse should not approve her own overtime. **Authorisation rules belong in automated tests** that you write: "a student requesting another student's record receives 404".

## Gates people do not bypass

If a pipeline fails on 600 old findings, someone will switch it off by Thursday. Block only **new**, **high-confidence**, **serious** issues. Track the backlog separately with dates. Measure how long fixes take, not how many findings a tool produces.

When a flaw gets through, fix three things: the instance, the other places with the same pattern, and the reason it was possible. Publish a `SECURITY.md` or `security.txt`, so that a researcher who finds something knows how to tell you.

--- check
? Which flaw is a SAST tool least likely to find?
+ A manager can approve their own expenses
- An SQL query built from user input
- A password written in the source code
- Use of an outdated hash function
> That is a business rule. The code is perfectly valid, so only a person or a purpose-written test can tell it is wrong.

? You add a scanner to an old codebase and it reports 600 issues. What is the best gate?
+ Block new serious findings, plan the old ones
- Block every release until all 600 are fixed
- Report all findings, never block anything
- Turn off rules until the count is zero
> It stops the situation from getting worse without stopping delivery, and the backlog stays visible.

=== lesson automation-and-response | Security automation and incident response engineering | 18
goals: Decide what to automate; Build safe response playbooks; Learn from incidents and measure progress

## What to automate

Good candidates are frequent, well understood and reversible: looking up an address, collecting process data, opening a ticket, resetting a session. Poor candidates are rare, ambiguous or destructive.

| Action | Undo | Automate? |
|---|---|---|
| Enrich an alert | Not needed | Yes |
| Revoke a user's sessions | User signs in again | Usually |
| Isolate a laptop | One click | Yes, at high confidence |
| Isolate a domain controller | Outage for everyone | Ask a person |
| Delete mail from all mailboxes | Hard | Ask a person |

Give each automation **limits**: a maximum number of actions per hour, a list of assets it must not touch, a log of everything it did, and an off switch. An attacker who learns that ten failed logins disable an account can use your automation as a denial-of-service tool.

The automation account can isolate machines and disable users. Protect it as you would a domain administrator.

## Engineering for response

Decide before the incident:

- Can we isolate any host within minutes, including at 3 a.m.?
- Can we rotate **every** credential of one service without an outage?
- When did we last restore a backup and time it? An untested backup is a hope.
- How do we communicate if mail and chat are compromised?

**Tabletop exercises** answer these cheaply. Read a scenario aloud, inject complications, and write down each "I assume that someone would...". Those assumptions are the findings.

## Afterwards

A **blameless review** asks how the system made the error likely. "An engineer clicked a link" is not a root cause. "One click gave access to production, because..." begins to be one. Every action needs an owner and a date.

Useful measures: time to detect, time to contain, percentage of assets that send logs, and age of the oldest critical finding. Beware of numbers that improve when people do less, such as "number of incidents".

> **Further reading:** [NIST SP 800-207, Zero Trust Architecture](https://csrc.nist.gov/pubs/sp/800/207/final), [Sigma rules](https://sigmahq.io/), [NIST SSDF](https://csrc.nist.gov/projects/ssdf)

--- check
? Which response is the safest to automate fully?
+ Adding reputation data to an alert
- Shutting down a hospital's database server
- Deleting accounts after one failed login
- Blocking all traffic from one country
> It changes nothing in production and saves time on every alert.

? A playbook locks any account after five failed logins. How could an attacker use it?
+ Lock out every user by failing logins on purpose
- Learn the passwords of locked accounts
- Gain access at the moment an account is unlocked
- Turn off logging for the playbook
> Automated reactions to attacker-controlled input can be turned against you. Use limits, delays or step-up verification.

=== final
? What is the most valuable output of a threat model?
+ Decisions about threats, each with an owner
- A detailed diagram in the right notation
- The longest possible list of threats
- A score that can be shown to auditors
> The model exists to change what gets built.

? What does "limit the blast radius" lead you to do?
+ Give each service its own credentials and account
- Buy a larger firewall for the perimeter
- Store all logs on the server that creates them
- Let one admin role manage every system
> When one part is compromised, separation decides how much goes with it.

? A log source stops sending data at 01:00. What should happen?
+ An alert fires, because silence is suspicious
- Nothing, because there are no events to check
- The source is removed from the inventory
- Detections assume the last known state
> It could be a failure or an attacker disabling logging. Either way you are blind.

? In 1 million events, 10 are malicious. A detector raises 200 alerts and 8 are real. What are precision and recall?
+ 4% and 80%
- 80% and 4%
- 8% and 10%
- 96% and 20%
> Precision is 8 of 200 alerts, or 4%. Recall is 8 of 10 attacks, or 80%.

? A hunt finds no attacker, but shows that 30% of servers send no process logs. How do you rate it?
+ Valuable, because it exposed a blind spot
- Failed, because nothing was found
- Inconclusive, so it should be deleted
- Proof that the network is clean
> The missing data limits every detection you have. Fixing it helps more than most single findings.

? Which test best prevents an IDOR from coming back?
+ An automated test that requests another user's record
- A yearly penetration test
- A dependency and licence scan that runs on each build
- A stricter password policy
> It checks the exact rule on every change, for as long as the test exists.

? A review concludes "human error". What is missing?
+ Why the system allowed the error to cause harm
- The name of the person responsible
- A stricter disciplinary policy
- A longer and more detailed account of the error
> People will always make mistakes. Useful reviews change the conditions around them.

? Which first step gives most organisations the greatest progress towards Zero Trust?
+ Strong identity with phishing-resistant MFA
- Replacing every switch in the network
- Buying a product with "Zero Trust" in its name
- Blocking all remote work
> Every later decision depends on knowing reliably who is asking.
