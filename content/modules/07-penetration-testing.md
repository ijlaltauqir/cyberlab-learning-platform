---
slug: penetration-testing
title: Penetration testing
course: offensive-security
level: advanced
minutes: 170
requires: linux-for-security, web-application-security
summary: A tester's method from signed scope to verified fix, with tools used only against simulated targets.
objectives:
- Define a scope and rules of engagement that protect everyone involved
- Move from reconnaissance to enumeration without skipping steps
- Turn raw findings into prioritised, evidenced risks
- Write a report that leads to a fix, and verify it
---
A penetration test answers a specific question: *what could a determined person do to this system, and how do we stop them?* The difference between a tester and an attacker is written permission.

> The network in these labs, `10.20.30.0/24`, exists only in the simulator. Its tools cannot reach a real host. That makes them good for learning method and useless as evidence of real-world experience: a simulation is cleaner, smaller and more forgiving than a live engagement.

=== lesson scope-and-method | Methodology, scoping and authorisation | 16
goals: List the phases of a test; Say what a scope document must contain; Handle an unexpected discovery correctly

## Phases

1. **Scoping and authorisation**
2. **Reconnaissance**
3. **Scanning and enumeration**
4. **Vulnerability assessment and validation**
5. **Exploitation and post-exploitation**, if the scope allows it
6. **Reporting**
7. **Remediation verification**

PTES, NIST SP 800-115 and the OWASP Testing Guide describe the same flow with different names. Using one makes your work repeatable, and it lets you say honestly what you did *not* test.

## Before the first packet

A signed agreement should answer:

- **What** is in scope: exact addresses, domains and applications. What is explicitly out?
- **When** may you test? In which time zone?
- **How far** may you go? Is social engineering allowed? Denial of service? Reading real customer data?
- **Who** do you call at 3 a.m. if something breaks, and who else knows the test is happening?
- **Who owns it?** A cloud provider or hosting company may have its own rules.
- **What happens to the data** you collect, and when is it destroyed?

The person signing must have the authority to do so. A verbal "sure, go ahead" from a developer protects nobody. In most countries, unauthorised access is a crime regardless of intent.

## Types of test

| Type | Tester starts with |
|---|---|
| Black box | Nothing but a name |
| Grey box | A normal user account and some documentation |
| White box | Source code and architecture |

Grey and white box tests usually find more per day, because time is not spent rediscovering what the client could simply tell you.

## When you find something unexpected

If you find evidence of a real, ongoing intrusion, or a system that is about to harm someone, **stop and call the contact**. Do not clean it up. You may destroy evidence.

--- check
? You are testing app.example and notice a serious flaw on billing.example, which is not in the scope. What do you do?
+ Leave it alone and tell the client contact
- Confirm it quickly, because the client will be grateful
- Test it, because both belong to the same company
- Leave it out of all communication
> Authorisation covers what is written. Reporting what you observed is helpful, but testing it is unauthorised.

? Midway through a test you find an unknown web shell with recent activity. What is the first step?
+ Stop and call the emergency contact
- Delete it so that nobody else can use it
- Use it to continue your own test
- Mention it in the final report
> This may be a live incident. The client must decide how to respond, and evidence must be preserved.

=== lesson recon-and-discovery | Reconnaissance and asset discovery | 16
goals: Separate passive from active reconnaissance; Find forgotten assets; Record sources as you go

You cannot test what you do not know exists, and neither can the owner protect it. Reconnaissance often produces the most valuable finding of the whole test: a forgotten server.

## Passive

You use public sources and send nothing to the target.

- **DNS records.** MX and TXT records reveal mail providers and SaaS tools.
- **Certificate transparency logs.** Every public TLS certificate is logged, including the one for `staging-old.example`.
- **Public code repositories.** Internal host names, and sometimes keys.
- **Job adverts.** "Experience with Jenkins 2.3 and Oracle 12c" is an inventory.
- **Search engines and web archives.**

## Active

You send traffic to the target, so it can be logged and it needs authorisation.

- Resolve and probe the names you found.
- **Host discovery:** which addresses answer?
- **Virtual hosts:** one address may serve many sites.

```bash
nmap -sn 10.20.30.0/24        # which hosts are up, without a port scan
```

A host that ignores ping is not necessarily absent, since many networks drop ICMP. On a local network, ARP is more reliable, and Nmap uses it automatically.

## Keep notes that survive scrutiny

Record the time, source address, command and result. When the client asks "was that you, at 14:32?", you need an answer. Compare your asset list with the client's inventory: the difference between the two is a finding.

--- check
? Which of these is passive reconnaissance?
+ Reading certificate transparency logs
- Running nmap -sn against the network
- Requesting robots.txt from the target
- Trying common subdomains with DNS queries to its server
> CT logs are held by third parties. The others send traffic to the target's own infrastructure.

? A host does not answer ping. What can you conclude?
+ Nothing certain, because ICMP may be filtered
- The host is switched off
- The address has not been assigned to any host
- The host is running Windows
> Many firewalls drop ICMP. Confirm with another method, such as a TCP probe to common ports.

=== lesson enumeration-and-assessment | Enumeration and vulnerability assessment | 20
goals: Read Nmap output critically; Enumerate a service before judging it; Tell a scanner result from a validated finding

## Ports and services

```bash
nmap -sV -p- 10.20.30.15
```

```
PORT      STATE SERVICE      VERSION
22/tcp    open  ssh          OpenSSH 9.6
80/tcp    open  http         nginx 1.18.0
8080/tcp  open  http         Apache Tomcat 9.0.30
```

| Option | Meaning |
|---|---|
| `-sn` | Host discovery only |
| `-sV` | Ask services to identify themselves |
| `-p-` | All 65,535 TCP ports, not just the common 1,000 |
| `-sU` | UDP, slow and often forgotten |
| `-sC` | Run the default safe scripts |

Without `-p-`, an admin panel on port 49152 stays invisible. Scan settings are limits on what you can claim.

**Enumeration** is what comes next: for each service, what does it reveal? Which pages, shares, users, versions and default accounts? Most successful tests are won by thorough enumeration, not by clever exploits.

## Tools and what they are for

- **Nmap:** hosts, ports, services.
- **Burp Suite:** an intercepting proxy. It sits between your browser and the application so you can read, change and replay each request.
- **Wireshark:** shows what is really on the wire.
- **Vulnerability scanners:** compare versions and responses with a database of known issues.

## A scanner result is a lead

Scanners report **false positives**. A version banner may say `nginx 1.18.0` while the distribution has already back-ported the fix. They also have **false negatives**: they cannot see logic flaws. Validate each important result by the least harmful method that proves the point. Reading one of your *own* test records proves an IDOR. Downloading the customer table proves the same thing and creates a breach.

--- check
? A scan with default options shows three open ports. What can you say honestly?
+ Three of the commonly used ports are open
- The host has exactly three services
- All other ports are blocked by a firewall
- The host has no UDP services
> By default Nmap checks the 1,000 most common TCP ports. Everything else is untested.

? What is the most responsible way to prove that you can read other users' orders?
+ Read one order that belongs to your second test account
- Export the whole order table as evidence
- Read an executive's orders, to show the impact
- Change an order and wait for a complaint
> It proves the same flaw without exposing anybody's real data.

=== lesson risk-reporting-retest | Prioritising, reporting and verifying fixes | 18
goals: Rate a finding in context; Write a finding someone can act on; Verify remediation properly

## Prioritise by what it means here

CVSS gives a base severity. Add exposure, ease of exploitation and business impact. Look for **chains** too: a low-severity information leak that reveals a user name, plus missing rate limits, plus a weak password, is an administrator account.

## Anatomy of a finding

| Section | Example |
|---|---|
| Title | Any signed-in customer can read other customers' invoices |
| Severity | High, with the reasoning |
| Affected | `GET /api/invoices/{id}` on app.example |
| Evidence | The request and response, with personal data masked |
| Steps to reproduce | Numbered, so a developer can follow them without you |
| Impact | 8,200 customers' names, addresses and totals |
| Recommendation | Add an ownership check to the query, plus a regression test |
| Reference | CWE-639, OWASP A01:2025 |

Note that the title states the consequence. "IDOR in invoice endpoint" is accurate, but only another tester will feel anything when they read it.

## Two audiences

The **executive summary** is one page without jargon: what was tested, how bad it is, what to do first. The **technical section** is for the people doing the work. Include what went well, and state the limits: dates, scope, anything you could not test.

A test is a snapshot. "No critical findings" means none were found, in this scope, in this time. It never means "secure".

## Verification

When the client says it is fixed:

1. Repeat the original steps.
2. Try variations. Did they block one payload, or remove the cause?
3. Look for the same flaw in sibling endpoints.
4. Check that the fix did not break something else.

> **Further reading:** [NIST SP 800-115](https://csrc.nist.gov/pubs/sp/800/115/final), [OWASP WSTG](https://owasp.org/www-project-web-security-testing-guide/)

--- check
? Which finding title is the most useful?
+ Any visitor can reset any user's password
- Weak token generation in /reset
- Vulnerability number 7 (High)
- Password reset does not follow best practice
> It tells the reader what an attacker gains, which is what drives a decision.

? A developer blocks the exact string you used in an XSS finding. How do you verify the fix?
+ Test other payloads and other fields
- Resend the same string once
- Read the change log and close it
- Rescan the network with Nmap
> Blocking one string leaves the cause in place. Verification must test the flaw, not the example.

=== final
? What turns a security test into a crime?
+ Acting without authorisation
- Using open-source tools
- Finding a critical vulnerability
- Testing outside office hours
> Intent rarely matters in law. Permission does.

? Which belongs in the rules of engagement?
+ Testing hours, limits and an emergency contact
- The exploits that will certainly be used
- The passwords of all administrators
- A promise that nothing will be found
> The document sets boundaries and tells everyone what to do when something goes wrong.

? Which source might reveal a forgotten staging server without contacting the target?
+ Certificate transparency logs
- An nmap -sV scan
- A login attempt
- A traceroute to the main site
> Certificates issued for forgotten names stay in public logs.

? What does nmap -p- do?
+ Scans all TCP ports
- Skips the port scan
- Scans only privileged ports
- Prints the output as plain text
> It covers ports 1 to 65535, which finds services on unusual ports.

? A scanner flags an old OpenSSH version, but the vendor back-ported the patch. What is this result?
+ A false positive
- A false negative
- A zero-day
- An accepted risk
> The version string suggests a flaw that is not there. Validation prevents embarrassing reports.

? Which tool would you use to change a parameter in a web request before it reaches the server?
+ Burp Suite
- Nmap
- Wireshark
- A hash calculator
> An intercepting proxy can modify traffic. Wireshark only observes it.

? Why report a chain of three low-severity issues together?
+ Together they can lead to a serious compromise
- Clients prefer shorter reports
- CVSS requires related issues to be merged
- Low findings may not be reported separately
> Attackers combine weaknesses, so the realistic impact is that of the chain.

? The report has no critical findings. What may the client claim?
+ None were found within the tested scope and time
- The application is secure
- No attacker can break in until the next yearly test
- The remaining findings can be ignored
> A test samples a moment. Absence of evidence within limits is not proof of security.
