---
slug: python-for-security
title: Python for cybersecurity
course: operator-toolkit
level: intermediate
minutes: 170
requires: linux-for-security
summary: Enough Python to parse logs, check integrity and automate the dull parts of security work, safely.
objectives:
- Write small programs with functions, loops and clear error handling
- Parse text and JSON logs into structured events
- Make HTTP requests and understand sockets without creating new risks
- Avoid the mistakes that turn a security script into a vulnerability
---
You do not need to be a software engineer to benefit from Python. An analyst who can turn ten thousand log lines into a five-line summary is more useful than one who cannot. The four projects in this module are the ones people really build first: a log analyser, a password checker, a file integrity monitor and an event parser.

CyberLab does not execute your Python on its servers, for safety. You will read, trace and assemble programs here, and we recommend running the examples on your own machine as you go.

=== lesson python-basics | Values, decisions, loops and functions | 18
goals: Use strings, numbers, lists, dictionaries and sets; Write a function with a clear purpose; Choose the right data type for a job

```python
failed = 7                          # int
source = "203.0.113.50"             # str
ports = [22, 80, 443]               # list: ordered, can change
seen = {"203.0.113.50"}             # set: unique values, fast lookup
event = {"user": "amira", "ok": False}   # dict: named values
```

Picking the right type is half the work. Need to know whether an address is on a blocklist? Use a **set**. Checking membership in a list of 100,000 items compares them one at a time; a set goes almost straight to the answer.

## Decisions and loops

```python
def severity(failures: int, succeeded: bool) -> str:
    """Rate a burst of failed logins."""
    if succeeded and failures >= 5:
        return "high"
    if failures >= 20:
        return "medium"
    return "low"

for count, success in [(3, False), (42, False), (9, True)]:
    print(count, severity(count, success))
```

This prints `3 low`, `42 medium`, `9 high`. The order of the conditions carries the meaning: nine failures followed by a success matters more than forty-two that went nowhere.

## Functions keep you honest

A function should do one thing, take what it needs as parameters and return a result. `severity` prints nothing and reads no files, so you can test it with a single line:

```python
assert severity(9, True) == "high"
```

Indentation is part of the language. A line indented by the wrong amount belongs to a different block and changes what the program does.

--- check
? What does severity(20, True) return?
+ high
- medium
- low
- An error
> The first condition is checked first: it succeeded and 20 is at least 5, so the function returns immediately.

? You must check a million log lines against 50,000 blocked addresses. Which type should hold the blocklist?
+ set
- list
- str
- tuple
> Membership tests on a set take roughly constant time. A list or tuple would be scanned from the start for every line.

=== lesson files-regex-json | Files, regular expressions and JSON | 20
goals: Read files safely line by line; Extract fields with a regular expression; Parse JSON events and handle bad input

## Reading files

```python
from pathlib import Path

with Path("auth.log").open(encoding="utf-8", errors="replace") as handle:
    for line in handle:
        ...
```

`with` closes the file even if something fails. Looping over the handle reads one line at a time, so a 20 GB log does not need 20 GB of memory. Logs contain attacker-controlled bytes, and `errors="replace"` stops one bad character from ending your script.

## Regular expressions

```python
import re

FAILED = re.compile(
    r"Failed password for (?:invalid user )?(?P<user>\S+) from (?P<ip>\d+\.\d+\.\d+\.\d+)"
)

match = FAILED.search(line)
if match:
    print(match["user"], match["ip"])
```

| Piece | Means |
|---|---|
| `\d+` | One or more digits |
| `\S+` | One or more non-space characters |
| `(?P<ip>...)` | Capture and name this part |
| `(?:...)?` | An optional group that is not captured |

Use a raw string, `r"..."`, so that Python leaves the backslashes alone. Beware of patterns such as `(a+)+$`: on some inputs they take exponential time, and an attacker who controls the text can hang your program. This is called **ReDoS**.

## JSON

Modern tools log one JSON object per line.

```python
import json

for line in handle:
    try:
        event = json.loads(line)
    except json.JSONDecodeError:
        skipped += 1
        continue
    if event.get("action") == "login_failed":
        ...
```

`event.get("action")` returns `None` when the key is missing, while `event["action"]` raises an error. Count what you skip and report it: a parser that silently drops lines gives you false confidence.

Never use `pickle` or `eval` on data you did not create. Both can run code that is hidden in the input. `json` only produces data.

--- check
? Why loop over the file handle instead of calling read()?
+ It holds one line in memory at a time
- It locks the file so that nobody can edit it
- It decodes the file as JSON automatically
- It skips the lines that contain errors
> read() loads the whole file. Iterating streams it, which matters for large logs.

? Which call is unsafe on data from an unknown source?
+ pickle.loads(data)
- json.loads(data)
- data.split(",")
- re.search(r"\d+", data)
> Unpickling can execute arbitrary code by design. JSON parsing only builds plain values.

=== lesson http-and-sockets | HTTP requests and sockets | 16
goals: Make a request with a timeout and error handling; Explain what a socket is; Keep secrets out of source code

## HTTP

The `requests` library is the usual choice:

```python
import os
import requests

response = requests.get(
    "https://api.example.com/v1/reputation/203.0.113.50",
    headers={"Authorization": f"Bearer {os.environ['REP_API_KEY']}"},
    timeout=10,
)
response.raise_for_status()
print(response.json()["score"])
```

Three habits are visible here:

- **A timeout.** Without one, a server that never answers hangs your script forever.
- **`raise_for_status()`** turns a 401 or 500 into an error instead of letting you parse an error page as data.
- **The key comes from the environment.** Keys in source code end up in Git history, where deleting the line does not remove them.

Never "fix" a certificate error with `verify=False`. The error means you cannot tell who you are talking to.

## Sockets

HTTP libraries are built on **sockets**, the operating system's interface to TCP and UDP. A client connects, sends bytes and receives bytes:

```python
import socket

def banner(host: str, port: int) -> str:
    with socket.create_connection((host, port), timeout=3) as conn:
        return conn.recv(1024).decode(errors="replace").strip()
```

Some services, SSH among them, announce themselves on connection, so this returns something like `SSH-2.0-OpenSSH_9.6`. It is the idea behind service detection in scanners.

`recv(1024)` returns *up to* 1024 bytes. TCP is a stream with no message boundaries, so real protocols must say how long each message is.

> **Authorisation:** connecting to systems you do not own or have written permission to test can be a crime, even with ten lines of Python. Use your own lab.

--- check
? An API key was committed and then deleted in the next commit. What now?
+ Revoke the key and issue a new one
- Nothing, because the key is gone from the code
- Rename the repository and make it private
- Move the key to a different source file
> The key is still in the repository's history and may already have been copied. Only revocation makes it useless.

? Why set timeout=10 on a request?
+ So that a silent server cannot hang the script
- So that the request is retried ten times
- So that the server limits its answer to 10 KB
- So that the connection uses a stronger cipher
> By default, requests waits indefinitely.

=== lesson security-automation | Four small security tools | 22
goals: Assemble a log analyser; Explain how integrity monitoring detects change; Judge what a password checker can and cannot say

## 1. Log analyser

```python
from collections import Counter

def top_sources(lines, threshold=5):
    counts = Counter()
    for line in lines:
        match = FAILED.search(line)
        if match:
            counts[match["ip"]] += 1
    return [(ip, n) for ip, n in counts.most_common() if n >= threshold]
```

`Counter` is a dictionary built for counting. The function accepts any iterable of lines, so it works on a file, a list in a test, or a network stream.

## 2. File integrity monitor

A cryptographic hash changes completely when any byte of the input changes. Record hashes while a system is known to be good, then compare later.

```python
import hashlib

def fingerprint(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        while chunk := handle.read(65536):
            digest.update(chunk)
    return digest.hexdigest()

def compare(baseline: dict, current: dict):
    added = current.keys() - baseline.keys()
    removed = baseline.keys() - current.keys()
    changed = {p for p in baseline.keys() & current.keys() if baseline[p] != current[p]}
    return added, removed, changed
```

Store the baseline somewhere the monitored host cannot write. If an attacker can edit the baseline, they can hide the change.

## 3. Password strength checker

Length matters most. A useful checker rejects short passwords, passwords in known breach lists, and ones containing the user's own name. It should not demand a symbol and a capital: that rule produces `Password1!`, which every attacker tries early. NIST SP 800-63B recommends length and breach checks over composition rules.

If you compare secrets in code, use `hmac.compare_digest(a, b)`. A plain `==` can stop at the first difference, and that timing can leak information.

## 4. Event parser

Real environments mix formats. Convert each source into one shape as early as possible:

```python
def normalise(raw: dict) -> dict:
    return {
        "time": raw.get("ts") or raw.get("@timestamp"),
        "user": (raw.get("user") or raw.get("username") or "unknown").lower(),
        "source": raw.get("src_ip") or raw.get("client"),
        "action": raw.get("event") or raw.get("action"),
    }
```

Everything after this step can be written once. SIEM products do the same thing on a larger scale.

--- check
? An integrity monitor keeps its baseline in the same directory it watches. What is the weakness?
+ An attacker can update the baseline to match
- The hashes will differ between two runs
- The baseline is too large to read quickly
- SHA-256 cannot be used on text files
> The comparison is only as trustworthy as the baseline. Keep it on another system or on read-only storage.

? What does compare() return in "changed"?
+ Files in both sets whose hashes differ
- Files that exist only in the current set
- Files that exist only in the baseline
- Every file that has been opened since
> It looks at paths present on both sides and keeps those with different fingerprints.

=== final
? What does this print?  counts = Counter(["a","b","a"]); print(counts["a"], counts["z"])
+ 2 0
- 2 None
- 2, then a KeyError
- 1 0
> Counter returns 0 for a missing key instead of raising an error.

? Which pattern captures only the user in "Failed password for amira from 10.0.5.9"?
+ r"for (\S+) from"
- r"for (.*)"
- r"(\d+) from"
- r"password (\S+) from"
> \S+ takes one run of non-space characters between "for " and " from". The greedy .* would also swallow the address.

? What is wrong with subprocess.run(f"ping {host}", shell=True) when host comes from a form?
+ The value can add its own shell commands
- ping cannot be started from Python
- The output is lost without a timeout
- f-strings are not allowed with subprocess
> Input such as "x; rm -rf ~" becomes part of the command line. Pass a list and leave shell off: subprocess.run(["ping", host]).

? A script calls requests.get(url, verify=False). What is the risk?
+ Someone in the middle can impersonate the server
- The request is sent without any encryption
- The server learns the script's API keys
- The response may be larger than expected
> The traffic is still encrypted, but to whoever answered. Without verification, that could be an attacker.

? Which is the best place for an API key used by a scheduled script?
+ A secret manager or environment variable
- A constant at the top of the script
- A comment in the project's README
- The name of the log file
> Secrets must live outside the code so that they are not committed, shared or logged.

? Why hash files in chunks rather than all at once?
+ Large files do not need to fit in memory
- Chunks give a stronger hash value
- SHA-256 accepts at most 64 KB
- It lets the hash be reversed later
> The digest is the same either way. Reading in chunks keeps memory use small and constant.

? A parser meets a malformed line. What should a security tool do?
+ Skip it, count it and report the count
- Skip it silently and continue
- Stop and discard all results
- Replace it with the previous line
> Continuing keeps the tool useful, and the count tells you when the parser no longer fits the data.

? Which check does most to stop weak passwords?
+ Rejecting passwords found in breach lists
- Requiring one symbol and one capital letter
- Forcing a change every 30 days
- Limiting passwords to 12 characters
> Attackers try leaked passwords first. Composition rules and forced rotation push people towards predictable variations.
