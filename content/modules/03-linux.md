---
slug: linux-for-security
title: Linux for cybersecurity
course: operator-toolkit
level: beginner
minutes: 160
requires: it-fundamentals
summary: Work confidently in a Linux shell, read its permissions and logs, and spot what an intruder changes.
objectives:
- Find and filter information with pipes instead of scrolling
- Read and set Linux permissions, including the special bits
- Inspect users, processes and services on a host
- Pull a clear answer out of an authentication log
---
Most servers, containers and security tools run on Linux. This module is hands-on: each lesson introduces a few commands and the labs ask you to use them on a simulated host. You cannot damage anything, so experiment.

=== lesson shell-and-filesystem | The shell and the filesystem hierarchy | 15
goals: Describe the parts of a Linux system; Know what lives in each top-level directory; Search with find and grep

A Linux system is layered. The **kernel** manages hardware, memory and processes. System libraries and tools sit on top. The **shell**, usually Bash, reads what you type and starts programs. Distributions such as Debian, Fedora and Kali are the same kernel with different packages and defaults.

## The hierarchy

| Path | Holds | Why you care |
|---|---|---|
| `/etc` | Configuration | Accounts, SSH settings, scheduled tasks |
| `/var/log` | Logs | Evidence |
| `/home`, `/root` | User files | Shell history, SSH keys |
| `/tmp`, `/dev/shm` | Temporary files | World-writable, a favourite drop location |
| `/usr/bin` | Programs | Replaced binaries are a sign of compromise |
| `/proc` | Live kernel and process data | Details about running processes |

## Finding things

`find` searches by *attributes of files*. `grep` searches *inside* them.

```bash
find /var/www -name "*.php" -type f     # PHP files under the web root
find / -user www-data -type f           # everything one account owns
grep -rn "password" /etc/app            # text inside files, with line numbers
```

## Pipes

A pipe sends one command's output into the next. Small tools become a query language:

```bash
cat access.log | awk '{print $1}' | sort | uniq -c | sort -rn | head -5
```

Read it left to right: take the first column (the client address), sort so that equal values are adjacent, count each run, sort by count with the largest first, and show five. That is "who are my top five visitors?" in one line. `uniq` only merges *adjacent* lines, which is why `sort` must come first.

> `>` overwrites a file and `>>` adds to it. Mixing them up is a rite of passage. Try to have it here, not on a server.

--- check
? Why does sort come before uniq -c in the example?
+ uniq only merges lines that are next to each other
- uniq can only read input that is already numbered
- sort removes the duplicates that uniq then prints
- awk needs sorted input to split the columns
> Without sorting, the same address scattered through a log would be counted as many separate runs.

? Which command finds files anywhere under /srv that end in .bak?
+ find /srv -name "*.bak"
- grep -r ".bak" /srv
- ls /srv/*.bak
- cat /srv | grep .bak
> grep looks inside files, and ls with that pattern only checks the top directory.

=== lesson users-and-permissions | Users, groups and permissions | 18
goals: Read a permission string; Convert between symbolic and octal modes; Explain SUID, SGID and the sticky bit

Every file has an owner, a group and nine permission bits:

```
-rw-r-----  1 amira  finance  2048  payroll.csv
 └┬┘└┬┘└┬┘
owner group others
```

| Symbol | Value | On a file | On a directory |
|---|---|---|---|
| r | 4 | Read it | List names |
| w | 2 | Change it | Create and delete entries |
| x | 1 | Run it | Enter it |

Add the values per class: `rw-` is 6, `r--` is 4, `---` is 0, so the file above is **640**.

```bash
chmod 640 payroll.csv       # exact mode
chmod o-r report.txt        # remove read from others
chmod u+x backup.sh         # let the owner run it
sudo chown amira:finance payroll.csv
```

One surprise: **deleting a file needs write permission on its directory**, not on the file. A read-only file in a world-writable directory can still be removed.

## Special bits

- **SUID** (4000) on a program runs it as the file's *owner*. `passwd` needs this to update `/etc/shadow`. It shows as `s`: `-rwsr-xr-x`.
- **SGID** (2000) does the same for the group. On a directory, new files inherit the directory's group.
- **Sticky bit** (1000) on a directory lets only owners delete their files. `/tmp` has it: `drwxrwxrwt`.

A SUID program owned by root that lets you run other commands is a direct route to root. Auditors list them on every host and question any they do not recognise:

```bash
find / -perm -4000 -type f 2>/dev/null
```

## Accounts

`/etc/passwd` lists accounts and is readable by everyone. `/etc/shadow` holds password hashes and must not be. Any account with **UID 0** is root, whatever its name, so a second UID 0 line in `/etc/passwd` is a serious finding.

--- check
? What is the octal mode of -rwxr-x---?
+ 750
- 740
- 755
- 640
> rwx is 7, r-x is 5 and --- is 0.

? A private SSH key has mode 644. What is the problem and the fix?
+ Everyone can read it; use chmod 600
- Nobody can run it; use chmod 700
- The owner cannot edit it; use chmod 666
- The group owns it; use chown root
> 644 gives read access to the group and to others. SSH itself refuses to use a private key that is this exposed.

=== lesson processes-services-logs | Processes, services and logs | 16
goals: Inspect running services and listening ports; Know where key logs live; Recognise a brute-force pattern

## Services

`systemd` starts and supervises services on most distributions.

```bash
systemctl status ssh          # is it running? recent log lines
systemctl list-units          # everything loaded
sudo systemctl disable telnet # do not start at boot
journalctl -u ssh             # that service's log
ss -tulpn                     # listening ports and the process behind each
```

`ss -tulpn` is one of the best first questions on any host: *what is listening, and why?* Each listener is attack surface. If nobody can explain one, turn it off.

## Logs

| Log | Contents |
|---|---|
| `/var/log/auth.log` (Debian) or `/var/log/secure` (Red Hat) | Logins, sudo, SSH |
| `/var/log/syslog` or `/var/log/messages` | General system events |
| `/var/log/nginx/access.log` | Web requests |

A brute-force attack against SSH looks like this:

```
Mar 03 02:14:07 web1 sshd[4410]: Failed password for root from 203.0.113.50 port 51122 ssh2
Mar 03 02:14:09 web1 sshd[4412]: Failed password for admin from 203.0.113.50 port 51140 ssh2
Mar 03 02:15:31 web1 sshd[4490]: Accepted password for deploy from 203.0.113.50 port 51902 ssh2
```

The failures are background noise on any internet-facing server. The third line is the incident: a success, from the same address, after many failures. Always search for what came *after* the failures.

```bash
grep "Accepted" /var/log/auth.log | grep "203.0.113.50"
```

## Can you trust the log?

Someone with root can edit local logs. Gaps in time, or a log that is suspiciously empty, are evidence in their own right. The fix is to forward logs to another machine as they are written.

--- check
? Which finding matters most in an SSH log?
+ A successful login from an address with many failures
- Hundreds of failures for root from many addresses
- A failed login for a user name that does not exist
- A session that closed after ten minutes
> Failures are attempts. A success after them from the same source may mean that a password was guessed.

? What does ss -tulpn help you decide?
+ Which listening services should not be there
- Which users have weak passwords
- Which files changed in the last day
- Which log entries were deleted by an intruder
> It lists listening TCP and UDP ports with the process behind each, which is the host's network attack surface.

=== lesson bash-and-ssh | Bash scripting, SSH and administration | 17
goals: Read and write a short script; Explain SSH key authentication; List hardening steps for a new server

## A script is commands you can trust to repeat

```bash
#!/usr/bin/env bash
set -euo pipefail

log="${1:?usage: failed.sh LOGFILE}"

grep "Failed password" "$log" \
  | grep -oE "[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+" \
  | sort | uniq -c | sort -rn \
  | while read -r count ip; do
      if [ "$count" -ge 5 ]; then
        echo "$ip: $count failures"
      fi
    done
```

- `set -euo pipefail` stops on errors, unset variables and failures inside a pipe.
- `"$log"` is quoted. Without quotes, a file name with a space becomes two arguments, and untrusted input can become options.
- `${1:?...}` stops with a message when the argument is missing.

Never build a command from untrusted text with `eval`, and never put passwords on a command line: other users can see arguments in `ps`.

## SSH keys

With key authentication you hold a **private key**, and the server holds the matching **public key** in `~/.ssh/authorized_keys`. The server checks a signature, so the private key never crosses the network. There is no password to guess.

The first time you connect, SSH shows the server's fingerprint. If it later warns that the key has changed, either the server was rebuilt or someone is in the middle. Find out which before continuing.

Attackers like `authorized_keys` too. Adding one line gives lasting access that survives a password change, so check it during any investigation.

## A new server, first hour

1. Install updates and turn on automatic security updates.
2. Create a named account with sudo; stop using root directly.
3. In `sshd_config`: `PasswordAuthentication no` and `PermitRootLogin no`.
4. Allow only needed ports in the firewall.
5. Disable services you do not use.
6. Forward logs elsewhere.
7. Test a restore from backup.

> **Further reading:** [OpenSSH manual pages](https://www.openssh.com/manual.html), [GNU Bash manual](https://www.gnu.org/software/bash/manual/)

--- check
? Passwords were reset after an intrusion, but the attacker still logs in over SSH. Where do you look first?
+ ~/.ssh/authorized_keys on each account
- /etc/hosts on the workstation
- The server's DNS records
- The access log of the web server on that host
> A planted public key is unaffected by password changes and is a very common persistence method.

? Why quote "$file" in a script?
+ So that spaces and special characters stay one argument
- So that the variable is hidden from other users
- So that the script runs faster in a loop
- So that the file is opened read-only
> Unquoted variables are split on whitespace and expanded as patterns, which causes bugs and sometimes vulnerabilities.

=== final
? Which command lists every file owned by www-data?
+ find / -user www-data
- grep -r www-data /
- ls -u www-data /
- ps -u www-data
> find tests file attributes such as owner. ps would list that user's processes, not files.

? What does mode 4755 on a root-owned program mean?
+ Anyone who runs it runs it as root
- Only root can run or read it
- It can be deleted only by its owner
- It runs automatically at start-up
> 4000 is the SUID bit. Such programs must be few, known and carefully written.

? A world-writable directory has no sticky bit. What can any user do there?
+ Delete other people's files
- Read files with mode 600
- Become the directory's owner
- Run programs as root
> Deleting depends on write permission for the directory. The sticky bit adds the rule that only owners may delete.

? Two lines in /etc/passwd have UID 0: root and sysbackup. What does that mean?
+ sysbackup has full root privileges
- sysbackup is disabled and cannot log in
- sysbackup is a normal service account
- sysbackup shares only root's home directory
> Linux identifies users by number. Any UID 0 account is root, so an unexpected one is a likely backdoor.

? Which pipeline counts requests per client address in access.log?
+ awk '{print $1}' access.log | sort | uniq -c
- grep -c '$1' access.log | sort
- uniq -c access.log | awk '{print $1}'
- wc -l access.log | sort | uniq
> Take the address column, bring equal values together, then count each run.

? What protects an SSH private key if someone copies the file?
+ Its passphrase
- The server's firewall
- The public key on the server
- The file's original permissions
> Permissions stay behind when a file is copied. A passphrase encrypts the key itself.

? An intruder with root empties /var/log/auth.log. Which preparation would have helped most?
+ Forwarding logs to a separate server
- Giving the log file mode 600
- Rotating the log file every day
- Renaming the log file
> Root can override permissions and rename files. A copy on another machine is out of reach.

? Which setting stops password guessing against SSH altogether?
+ PasswordAuthentication no
- PermitRootLogin no
- Port 2222
- MaxAuthTries 3 with LoginGraceTime 20
> The others reduce noise or attempts. Turning off passwords removes the thing being guessed.
