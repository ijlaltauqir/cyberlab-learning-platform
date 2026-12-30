---
slug: digital-forensics
title: Digital forensics
course: defensive-operations
level: advanced
minutes: 160
requires: soc-and-blue-team
summary: Collect evidence without changing it, reconstruct what happened, and report only what you can support.
objectives:
- Preserve evidence and keep a chain of custody that holds up
- Choose what to collect first using the order of volatility
- Build a timeline from file, browser and system artefacts
- Report findings with stated confidence and limits
---
Forensics answers *what happened here, and how do we know?* The second half of that question is what separates it from guessing. Case files in the labs are invented, and every person and company in them is fictional.

=== lesson evidence-and-custody | Digital evidence and chain of custody | 15
goals: Apply the order of volatility; Explain hashing and write blockers; Complete a custody record

## Do not change the evidence

Opening a file can update its timestamps. Booting a computer changes thousands of files. So examiners work on **copies**:

1. Connect the original through a **write blocker**, which lets data out and nothing in.
2. Make a bit-for-bit **image**, including deleted and unallocated space.
3. Hash the original and the image. Matching SHA-256 values show that they are identical.
4. Store the original. Analyse the copy.

```bash
sha256sum evidence.img
```

If the hash still matches a year later, nobody has altered the image.

## Order of volatility

Collect what disappears fastest first (RFC 3227):

1. CPU registers and cache
2. Memory, network connections, running processes
3. Temporary files
4. Disk
5. Remote logs
6. Backups and archives

Collecting memory runs a tool on a live system, which changes it slightly. That is acceptable if you record what you ran, when and why. Losing memory entirely is worse.

## Chain of custody

A record of everyone who held the evidence, from collection to court:

| Date and time (UTC) | From | To | Purpose | Seal |
|---|---|---|---|---|
| 2026-03-04 09:10 | Desk 14, R. Okafor | L. Marin | Collection | A-1187 |
| 2026-03-04 11:35 | L. Marin | Evidence locker 3 | Storage | A-1187 |

A gap does not prove tampering, but it gives someone a reason to doubt everything after it.

Before you start, confirm that you have the authority. Company policy, employment law and privacy law all limit what you may examine, and personal data in the image does not become fair game because you can read it.

--- check
? A running server may be compromised. What do you collect first?
+ Memory and network connections
- A full image of the disk
- Last month's backup tapes
- The installed software list
> Memory and connections vanish at shutdown. The disk will still be there.

? What does a matching SHA-256 hash of an original and its image show?
+ The two are bit-for-bit identical
- The original has never been modified
- The image contains no malware
- The evidence was legally collected
> It proves equality at that moment. What happened before the first hash is a matter for the custody record.

=== lesson disk-and-filesystems | Disks, file systems and metadata | 17
goals: Explain why deleted files can be recovered; Read MAC times with care; Spot a disguised file

## What deleting does

Deleting a file normally removes the *reference* and marks the space as free. The contents stay until something overwrites them, so recovery is often possible on a hard disk.

SSDs are different. The **TRIM** command tells the drive which blocks are free, and the drive may erase them within minutes. Encryption without the key makes recovery useless on any disk.

**Slack space**, the unused end of a file's last block, can hold fragments of whatever was there before. **File carving** searches raw data for known headers, without help from the file system.

## Signatures beat extensions

| Type | First bytes |
|---|---|
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47` |
| PDF | `25 50 44 46` (`%PDF`) |
| ZIP, DOCX, XLSX | `50 4B` (`PK`) |
| Windows program | `4D 5A` (`MZ`) |

`holiday.jpg` that begins with `MZ` is a program, not a photo. On Linux, `file holiday.jpg` checks this for you.

## Timestamps

| Letter | Meaning |
|---|---|
| M | Content modified |
| A | Accessed (often disabled or delayed) |
| C | Metadata changed. On NTFS, C often means created |
| B | Created (birth) |

NTFS keeps two sets for each file: `$STANDARD_INFORMATION`, which programs can change easily, and `$FILE_NAME`, which is harder to alter. A creation time in the first that is *earlier* than in the second suggests **timestomping**.

Files also carry their own metadata: camera model and GPS position in photos, author and edit history in documents. It is useful, and also easy to fake or strip, so corroborate it.

--- check
? A file was deleted from an SSD yesterday. Why might recovery fail?
+ TRIM may already have cleared its blocks
- SSDs do not use a file system
- Deleting always overwrites the content
- The file's name can only be read once
> Hard disks tend to keep old content until it is reused. SSDs clean freed blocks in the background.

? invoice.pdf starts with the bytes 4D 5A. What is it?
+ A Windows executable with a misleading name
- A damaged PDF that needs repair
- A PDF that has been encrypted
- A compressed archive that holds several PDFs
> MZ is the signature of Windows programs. A PDF starts with %PDF.

=== lesson memory-and-artifacts | Memory, Windows, Linux and browser artefacts | 18
goals: Say what memory reveals that disk does not; Match a question to an artefact; Interpret browser history cautiously

## Memory

A memory image can contain running and hidden processes, network connections, command lines, decrypted data and code that was **never written to disk**. Tools such as Volatility compare several views of the same information. A process that appears in a raw memory scan but not in the operating system's own list is hiding.

## Windows artefacts

| Question | Artefact |
|---|---|
| Was this program run? | Prefetch, Amcache, UserAssist |
| Was it on the disk at some point? | ShimCache, Amcache |
| What starts automatically? | Run keys, services, scheduled tasks |
| Which files did the user open? | LNK files, Jump Lists, RecentDocs |
| Which USB drives were connected? | USBSTOR registry key, `setupapi.dev.log` |
| Who logged on? | Security event log |

Be precise about what each one proves. ShimCache shows that Windows *saw* a file, which is not proof that it *ran*. Prefetch is much stronger evidence of execution.

## Linux artefacts

- `~/.bash_history`: commands, usually without times, and easily edited
- `/var/log/auth.log`, `wtmp`, `btmp`: logins and failures
- `/etc/cron*`, `/etc/systemd/system`: persistence
- `~/.ssh/authorized_keys`: planted keys

## Browsers

History, downloads, cookies and cache are mostly SQLite databases. They show that *the browser profile* visited a page, not that a particular person did, and not that they meant to. Pages load other pages, and synchronisation copies history between devices. Private browsing leaves less on disk, but DNS caches, proxy logs and memory may still hold traces.

--- check
? You must show that a program really ran. Which artefact is strongest?
+ A Prefetch entry with a run count and time
- A ShimCache entry with its path
- A copy of the file in Downloads
- A bookmark to the program's website
> Prefetch is written when a program executes. ShimCache may only show that the file was present.

? History shows a visit to a competitor's upload site. What may you conclude?
+ That browser profile requested the page
- The laptop's owner uploaded company files
- The owner planned to leave the company
- The visit was made from this laptop
> Synchronised history can come from another device. Anything about people or intent needs further evidence.

=== lesson timelines-and-reports | Timelines and evidence reports | 16
goals: Merge sources into one timeline; Handle clock differences; Write findings that state their confidence

## One timeline

Combine sources and convert everything to UTC:

| Time (UTC) | Source | Event |
|---|---|---|
| 13:02:11 | Mail log | Message with `Invoice_0923.zip` delivered |
| 13:05:47 | Browser | Archive downloaded |
| 13:06:20 | Prefetch | `INVOICE_0923.EXE` first run |
| 13:06:24 | Firewall | Connection to 198.51.100.23:443 |
| 13:09:58 | Security log | Scheduled task created |

Four sources agree, seconds apart. Independent sources that tell the same story are what make a conclusion strong.

Check each clock first. If the workstation was 4 minutes fast, correct for it and say so in the report. An unexplained four minutes can undermine everything.

Look for gaps as well. An event log that stops for forty minutes in the middle of an incident is itself an event.

## Writing the report

- **Scope and authority:** what you were asked, by whom.
- **Evidence:** items, hashes and custody.
- **Method:** tools and versions, so that someone else can repeat it.
- **Findings:** fact first, then interpretation, clearly separated.
- **Limitations:** what you could not examine.
- **Conclusion:** only what the findings support.

Say how sure you are. "Consistent with", "indicates" and "demonstrates" are different strengths. Report evidence that points the other way too. Your duty is to the facts, not to whoever pays for the report.

> **Further reading:** [RFC 3227](https://www.rfc-editor.org/rfc/rfc3227), [NIST SP 800-86](https://csrc.nist.gov/pubs/sp/800/86/final)

--- check
? The firewall uses UTC and the laptop used UTC+5. The laptop logged an event at 18:06. When was that in UTC?
+ 13:06
- 23:06
- 18:06
- 11:06
> UTC+5 is five hours ahead, so subtract five.

? You find one fact that contradicts your conclusion. What do you do?
+ Report it and explain how it affects your confidence
- Leave it out so that the report stays clear
- Mention it only if someone asks
- Change the timeline so that it fits
> An examiner's credibility depends on completeness. Hidden contradictions surface later, at the worst time.

=== final
? What is a write blocker for?
+ Letting you read a disk without changing it
- Stopping malware from encrypting a disk
- Deleting files so they cannot be recovered
- Copying a disk faster than usual
> It passes reads and blocks writes, so the original stays as it was found.

? Which item is most volatile?
+ The list of active network connections
- The browser history database
- The Windows registry hives stored on disk
- A log on a central server
> Connections exist only while the system is running.

? Custody records do not show who held a laptop for two days. What is the consequence?
+ Its integrity can be questioned
- The evidence is automatically fake
- The hash values stop matching
- The disk has to be imaged again
> The gap creates doubt. Matching hashes from before and after would help answer it.

? Which tool finds files by their headers in unallocated space?
+ A file carver
- A packet analyser
- A password manager
- A port scanner
> Carving works without file system records, by looking for known signatures.

? A file's $STANDARD_INFORMATION creation time is 2019, but $FILE_NAME says last week. What does this suggest?
+ Someone altered the visible timestamp
- The disk's clock ran backwards
- The file was restored from an older backup
- The file system is corrupted
> The first set is easy to change with ordinary programs, so a mismatch in this direction points to timestomping.

? What can memory analysis find that a disk image usually cannot?
+ Code that was injected and never saved to disk
- Files that were deleted from the disk last year
- The computer's serial number
- The size of the page file
> Fileless malware lives in the memory of legitimate processes.

? Which sentence is best supported by a USBSTOR entry?
+ A device with this serial number was connected
- The employee copied files to this device
- The employee owns this device
- The device contained malware
> The key records the connection. Copying, ownership and content need other artefacts.

? Why convert all times to UTC?
+ To compare events from different sources correctly
- Because courts accept only UTC
- Because Windows cannot store local time
- To hide where the systems are from the reader
> Mixed time zones and clock drift are the most common causes of a wrong sequence.
