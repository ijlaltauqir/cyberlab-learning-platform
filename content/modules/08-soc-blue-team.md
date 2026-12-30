---
slug: soc-and-blue-team
title: SOC and blue team
course: defensive-operations
level: intermediate
minutes: 190
requires: linux-for-security, security-fundamentals
summary: Triage alerts, investigate with logs, and write an incident up so that someone else can act on it.
objectives:
- Triage an alert and justify a true or false positive verdict
- Read the Windows and Linux events that matter most
- Search a SIEM and pivot from one clue to the next
- Classify and escalate an incident using the Five Ws and MITRE ATT&CK
---
A security operations centre turns millions of events into a few decisions. The work is less like films and more like careful reading. This module gives you the event IDs, the method and a set of simulated investigations.

=== lesson soc-and-triage | How a SOC works and how to triage | 17
goals: Describe SOC roles and tools; Triage an alert step by step; Define true and false positives and negatives

## People and tools

| Tier | Work |
|---|---|
| 1 | Watch the queue, triage, close or escalate |
| 2 | Investigate in depth, contain |
| 3 | Hunt for threats, build detections, handle the hardest cases |

- A **SIEM** collects logs from everywhere, normalises them, and lets you search and alert.
- **EDR** records process, file and network activity on endpoints, and can isolate a machine.
- **SOAR** automates repetitive steps such as looking up an address or opening a ticket.

## The four outcomes

| | Attack happened | No attack |
|---|---|---|
| **Alert fired** | True positive | False positive |
| **No alert** | False negative | True negative |

False positives waste attention, and wasted attention causes false negatives: an analyst who has closed 200 meaningless alerts closes the 201st too. This is **alert fatigue**, and tuning noisy rules is security work.

A **benign true positive** is worth knowing about as well. The rule worked and the activity was real, but it was authorised, such as a scheduled vulnerability scan.

## Triage method

1. **Read the alert.** What did the rule look for? What exactly matched?
2. **Who and what?** Which user, which host, how important is it?
3. **Normal or not?** Has this user or host done this before?
4. **Look around it.** What happened five minutes before and after?
5. **Decide and write down why.** Close, monitor or escalate.

Step 5 is where people cut corners. "Closed, looks fine" helps nobody. "Closed: source 10.0.4.9 is the authorised scanner, change CHG-2214, scheduled 02:00 to 04:00" can be checked.

--- check
? A rule fires on a port scan from your own vulnerability scanner at its scheduled time. How do you classify it?
+ Benign true positive: real activity, authorised
- False negative: the rule missed the scan
- True positive: isolate the scanner now
- True negative: nothing has happened
> The detection worked as designed. Record the reason, and consider tuning the rule for that source and time.

? Which closing note is best?
+ Admin confirmed the change under ticket CHG-88; hash matches the vendor's
- Looks normal, closing
- User says it is fine
- Closed as a duplicate; I remember something similar from last week
> Another analyst can verify it. The others cannot be checked later.

=== lesson windows-and-linux-events | Windows events, Linux logs and endpoint telemetry | 20
goals: Recognise the key Windows event IDs; Interpret logon types; Combine several events into one story

## Windows Security log

| Event ID | Meaning |
|---|---|
| 4624 | Successful logon |
| 4625 | Failed logon |
| 4634 / 4647 | Logoff |
| 4672 | Special privileges assigned (an administrator logon) |
| 4688 | Process created |
| 4720 | User account created |
| 4728 / 4732 | Member added to a global / local security group |
| 4740 | Account locked out |
| 1102 | Audit log cleared |
| 7045 | Service installed (System log) |

Event 4688 includes the command line only when that policy is enabled. Turn it on. **Sysmon**, a free Microsoft tool, adds much richer data: event 1 for process creation with hashes and parent, and event 3 for network connections.

## Logon types

The same event 4624 means very different things:

| Type | Meaning |
|---|---|
| 2 | Interactive, at the keyboard |
| 3 | Network, such as a file share |
| 4 | Batch, a scheduled task |
| 5 | Service |
| 7 | Unlock |
| 10 | Remote Desktop |

A type 10 logon to a payroll server at 03:00 from a country where you have no staff is a story. A type 3 from the backup server is Tuesday.

## One event is a word, a sequence is a sentence

```
02:11  4625 x 34   user: svc_backup   source: 10.0.8.77
02:13  4624        user: svc_backup   type: 3    source: 10.0.8.77
02:14  4672        user: svc_backup
02:16  4720        new account: helpdesk2
02:16  4732        helpdesk2 added to Administrators
02:19  1102        audit log cleared
```

Guessing, success, privilege, persistence, cover-up. Each line alone might have an innocent explanation. Together they do not.

On Linux, the equivalents live in `auth.log`, `auditd` and the journal: `Failed password`, `Accepted publickey`, `sudo: ... COMMAND=` and `useradd`.

--- check
? Which event ID tells you that someone cleared the Windows Security log?
+ 1102
- 4625
- 4688
- 7045
> Clearing the log writes its own event. Attackers know this, so central collection still matters.

? What is a type 10 logon?
+ Remote Desktop
- A scheduled task
- A file share connection
- A local keyboard logon
> Type 10 is RemoteInteractive. 4 is batch, 3 is network and 2 is interactive.

=== lesson siem-and-intelligence | Searching a SIEM, threat intelligence and ATT&CK | 18
goals: Write and refine a query; Pivot between fields; Use indicators and ATT&CK without over-trusting them

## Query, look, refine

Products differ in syntax but not in thinking. A query like this works in the CyberLab labs:

```
event_id=4625 AND user=svc_* NOT source=10.0.4.9
```

Start wide in a narrow time window, see what is common, exclude what you can explain, and look at what is left. Then **pivot**: take a value from a suspicious row and search for it everywhere else. An address leads to users, a user leads to hosts, a host leads to processes.

Searching for the *rare* is often more useful than searching for the bad. "Which parent processes started PowerShell on only one machine this month?" needs no knowledge of the attacker.

## Threat intelligence

**Indicators of compromise** are hashes, addresses and domains seen in attacks. They are easy to search for, and just as easy for an attacker to change. The **Pyramid of Pain** ranks them by how much it costs an attacker when you detect them:

| Hardest for the attacker to change | Tactics, techniques and procedures |
|---|---|
| | Tools |
| | Network and host artefacts |
| | Domain names |
| | IP addresses |
| Easiest | Hash values |

An address on a blocklist may be a shared server or may have changed owner. Treat a match as a lead.

## MITRE ATT&CK

ATT&CK is a public catalogue of observed attacker behaviour. **Tactics** are goals, such as Persistence. **Techniques** are ways to reach them, with IDs:

| ID | Technique | Tactic |
|---|---|---|
| T1110 | Brute Force | Credential Access |
| T1078 | Valid Accounts | Several, including Initial Access |
| T1136 | Create Account | Persistence |
| T1059 | Command and Scripting Interpreter | Execution |
| T1566 | Phishing | Initial Access |

It gives teams a shared vocabulary and shows which behaviours you cannot detect yet. Covering a technique with one rule does not mean you detect every variation of it.

--- check
? According to the Pyramid of Pain, which detection costs an attacker most to get around?
+ Their behaviour, such as how they move between hosts
- The hash of the file they used
- The IP address of their server
- The domain name they registered for the campaign
> Hashes and addresses change in seconds. Changing how you work takes skill and time.

? An alert says one address attacked user svc_backup. What is a good pivot?
+ Search that address across all hosts and users
- Reset every password in the company
- Search the same user name on a public search engine
- Close the alert, because only one user is affected
> The address may have touched other systems. Following one value across data sources shows the true extent.

=== lesson incident-response | Incident response, escalation and the Five Ws | 18
goals: Walk through the response lifecycle; Decide when to escalate; Write a Five Ws summary

## The lifecycle

The classic NIST SP 800-61 phases are still the easiest to remember:

1. **Preparation:** contacts, tools, backups, practice.
2. **Detection and analysis:** is it real, and how far does it reach?
3. **Containment, eradication and recovery:** stop the spread, remove the cause, restore.
4. **Post-incident activity:** what do we change?

Revision 3 of the guide, from 2025, maps the same work onto the NIST Cybersecurity Framework 2.0 functions.

**Containment before eradication.** Delete the malware on one machine while the attacker still has four others, and you have only told them that you noticed. Understand the extent first, then act on all of it together. The exception is active destruction, such as spreading ransomware: isolate immediately.

Isolate through EDR or the network rather than switching off, so that memory survives.

## Escalate when

- a privileged account is involved,
- more than one system is affected,
- sensitive data may have left,
- safety or a critical service is at risk, or
- you are not sure and the clock is running.

Escalating early with a clear note is rarely a mistake. Waiting often is.

## The Five Ws

> **Who:** account `svc_backup`, used from 10.0.8.77 (a contractor's laptop).
> **What:** 34 failed logons, then a success; administrator account `helpdesk2` created; log cleared.
> **When:** 3 March 2026, 02:11 to 02:19 UTC.
> **Where:** FILE-02, the finance file server.
> **Why it matters:** the attacker has administrator access to finance data. Cause: weak service account password and no lockout.
> **Next:** isolate FILE-02 and 10.0.8.77, disable both accounts, preserve logs and memory.

Always give the time zone. Separate what you *know* from what you *think*: "the log shows" is not "I believe". Avoid blame. The review should ask why the system allowed the mistake.

> **Further reading:** [MITRE ATT&CK](https://attack.mitre.org/), [NIST SP 800-61](https://csrc.nist.gov/pubs/sp/800/61/r3/final)

--- check
? Ransomware is encrypting files on one laptop right now. What comes first?
+ Isolate the laptop from the network
- Collect a full disk image over the network
- Write the Five Ws report
- Restore the files from backup
> Active destruction is the case where speed beats completeness. Isolation keeps the evidence and stops the spread.

? Which sentence belongs in an incident report as a fact?
+ The log shows a successful logon at 02:13 UTC
- The attacker was probably an ex-employee
- The user was careless with the password
- It looks like a state-sponsored group
> It can be checked against evidence. The others are opinions or guesses and must be labelled as such, or left out.

=== final
? An attack succeeded and no alert was raised. What is that called?
+ False negative
- False positive
- True negative
- Benign true positive
> The detection should have fired and did not. These are the most dangerous of the four.

? Which sequence suggests that a password was guessed?
+ Many 4625 events, then a 4624, from one source
- One 4624 event followed by a 4634
- A 4688 event with a known parent
- Several 4624 type 5 events at start-up
> Failures followed by a success from the same source is the pattern of a successful brute-force attack.

? Which event shows a new service being installed on Windows?
+ 7045
- 4720
- 4740
- 1102
> 7045 in the System log. Services are a common persistence method, so new ones deserve a look.

? Which tool can isolate an endpoint and show its process tree?
+ EDR
- SIEM
- A firewall
- A ticketing system
> EDR has an agent on the machine. A SIEM collects and correlates data but does not act on endpoints itself.

? What does T1136 describe in ATT&CK?
+ Creating an account
- Sending a phishing message
- Guessing passwords
- Clearing event logs
> Create Account belongs to the Persistence tactic.

? Why avoid cleaning one infected host as soon as you find it?
+ The attacker may hold others and will be warned
- Cleaning is only allowed after a month
- Malware usually removes itself after the next reboot
- The host must be scanned by Nmap first
> Find the extent first, then remove access everywhere at once. The exception is damage in progress.

? A threat feed lists an address seen in your logs. What is the right conclusion?
+ It is a lead to investigate with other evidence
- The host is certainly compromised
- The feed is wrong, because the host is patched
- The address must be blocked for ever
> Addresses are shared and reused. Look at what the traffic actually did.

? What should "When" in a Five Ws summary always include?
+ The time zone
- The analyst's shift
- The length of the report
- The date the rule was written
> Logs from different systems use different zones. Without it, a timeline cannot be trusted.
