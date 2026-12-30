---
slug: it-fundamentals
title: Computer and IT fundamentals
course: foundations
level: beginner
minutes: 110
summary: What a computer actually does when it runs a program, and how Windows and Linux organise that work.
objectives:
- Explain what happens between double-clicking a program and seeing its window
- Tell a program, a process and a service apart
- Move around Windows and Linux filesystems from a command line
- Describe what a hypervisor isolates and what it does not
---
Security work is mostly about noticing when a computer does something it should not. That is only possible once you know what normal looks like. This module builds that picture: hardware, operating systems, processes, files and the two command lines you will use for the rest of the course.

No prior knowledge is assumed. If you already administer systems, skim the lessons, pass the checks and move on.

=== lesson how-computers-work | How a computer runs a program | 14
goals: Name the main parts of a computer and what each one does; Follow a program from disk to CPU; Explain what the operating system adds

A computer does one simple thing very quickly: it reads an instruction, carries it out, and moves to the next one. Everything else exists to feed it instructions and data.

## The parts that matter

| Part | Job | Keeps data without power? |
|---|---|---|
| CPU | Executes instructions | No |
| RAM | Holds running programs and their data | No |
| SSD or hard disk | Stores files | Yes |
| Network card | Sends and receives packets | Not applicable |

The last column matters more than it looks. Anything that exists only in RAM disappears at shutdown. That is why an incident responder thinks twice before pulling the plug on a compromised machine: encryption keys, network connections and some malware live only in memory.

## From double-click to window

1. You ask the operating system to run `notes.exe`.
2. The OS reads the file from disk and checks whether you are allowed to run it.
3. It creates a **process**, which is an area of memory plus a record of who started it and when.
4. It copies the program's instructions into that memory and tells the CPU where to begin.
5. The program asks the OS for anything it needs: a window, a file, a network connection.

Step 5 is the important one. Programs do not touch hardware directly. They make **system calls**, and the operating system decides whether to allow each one. Almost every security control on a computer is a decision made at that point.

## Kernel mode and user mode

The CPU enforces two privilege levels. The operating system's core, the **kernel**, runs in kernel mode and can do anything. Your programs run in user mode and must ask. A bug in a text editor is limited to what your account can do. A bug in a kernel driver can give an attacker the entire machine, which is why driver vulnerabilities are taken so seriously.

> **Try to explain it:** a program crashes, but the computer keeps running. Which design decision made that possible?

--- check
? A responder shuts down an infected laptop before collecting anything. What is lost for certain?
+ Data that existed only in RAM, such as open connections
- Files that were deleted from the disk last week
- The operating system's event logs on the disk
- The list of installed programs in the registry
> RAM needs power to hold its contents. Logs, installed programs and even many deleted files are on disk and survive a shutdown.

? Why can an ordinary program not read another user's files just by asking the disk?
+ It must ask the kernel, which checks permissions first
- The disk encrypts every file with a different password
- The CPU refuses to run programs from other users
- Files are stored in RAM while a user is signed in
> Programs in user mode reach hardware only through system calls. The kernel compares the request with the file's permissions before doing anything.

=== lesson processes-and-services | Programs, processes and services | 13
goals: Distinguish a program from a process and a service; Read a process list; Recognise signs that a process deserves a closer look

A **program** is a file. A **process** is that file running. Open two text editor windows and you may have one program and two processes, each with its own process ID, or **PID**.

A **service** (Linux people often say *daemon*) is a process that runs in the background without a window, usually started at boot. Web servers, print spoolers and antivirus engines are services.

## What a process record tells you

```
USER       PID  PPID  COMMAND
root         1     0  /sbin/init
www-data   812     1  nginx: worker process
amira     2044  1990  /usr/bin/python3 report.py
```

- **USER** is the account it runs as, which limits what it can do.
- **PPID** is the parent: the process that started it.
- **COMMAND** is what was run, often including its arguments.

The parent is the most useful column for security. Processes form a tree, and unusual parent and child pairs stand out. A word processor that starts a command shell is worth investigating, because documents do not normally need one.

## Questions to ask about an unfamiliar process

1. Does the file sit where that program normally lives? `svchost.exe` belongs in `C:\Windows\System32`, not in a Downloads folder.
2. Does the parent make sense?
3. Is it running as the right user?
4. Is it talking to the network, and does it need to?

None of these proves anything alone. A good analyst collects several weak signals before drawing a conclusion.

## Looking for yourself

| Task | Windows | Linux |
|---|---|---|
| List processes | `tasklist` | `ps aux` |
| List services | `sc query` | `systemctl list-units` |
| Stop a process | `taskkill /PID 2044` | `kill 2044` |

--- check
? Which pair would you look at first?
+ winword.exe starting cmd.exe
- explorer.exe starting winword.exe
- services.exe starting svchost.exe
- cmd.exe starting ipconfig.exe
> Word documents rarely need a command shell, so this pair is a classic sign of a malicious macro. The other three happen on healthy machines all day.

? You see three entries for the same browser with different PIDs. What does that mean?
+ One program is running as several processes
- Three copies of the browser are installed
- Two of the entries must be malware
- The browser has been restarted three times
> A PID identifies a running process, not a program on disk. Modern browsers use many processes on purpose, to isolate tabs from each other.

=== lesson filesystems-and-permissions | Filesystems on Windows and Linux | 14
goals: Navigate both directory trees; Compare absolute and relative paths; Explain what file permissions protect

A **filesystem** turns a disk full of numbered blocks into named files inside directories. Windows normally uses NTFS. Most Linux systems use ext4 or XFS.

## Two ways to draw the tree

Windows gives each volume a letter. Linux has one tree that starts at `/`, and other disks are attached somewhere inside it.

| Purpose | Windows | Linux |
|---|---|---|
| Your own files | `C:\Users\amira` | `/home/amira` |
| Operating system | `C:\Windows` | `/usr`, `/boot` |
| Configuration | Registry, `C:\ProgramData` | `/etc` |
| Logs | Event Log | `/var/log` |
| Temporary files | `%TEMP%` | `/tmp` |

Learn the last row early. Temporary directories are writable by ordinary users, so they are a common place for attackers to drop files.

## Absolute and relative paths

An **absolute** path starts at the top: `/var/log/auth.log`. A **relative** path starts where you are now: `../log/auth.log`. Two shortcuts work on both systems: `.` is the current directory and `..` is its parent.

If you are in `/home/amira/reports`, then `../photos` means `/home/amira/photos`.

## Permissions in one minute

Both systems attach an owner and a set of rules to each file. Linux keeps it compact: read, write and execute, for the owner, the group and everyone else. Windows uses **access control lists**, which can name any number of users and groups.

The principle is the same. When a process opens a file, the kernel compares the process's user with the file's rules. Hidden files are not a security feature on either system: a leading dot on Linux or a hidden attribute on Windows only affects what is *displayed*.

--- check
? You are in /home/sam/work and run cd ../../amira. Where are you now?
+ /home/amira
- /home/sam/amira
- /amira
- /home/sam/work/amira
> The first .. moves to /home/sam and the second to /home. From there, amira is /home/amira.

? A colleague protects a password list by naming it .passwords on a Linux server. What did that achieve?
+ It is left out of a plain ls, and nothing more
- Only the owner can open it from now on
- The file is encrypted until it is renamed
- Other users can see the name but not the text
> A leading dot only hides the name from a default listing. Anyone with read permission can still open it, and ls -a shows it.

=== lesson command-line-and-virtual-machines | Command lines and virtual machines | 15
goals: Read the structure of a command; Use a few core commands on each system; Explain what virtualization isolates

## Why a command line

A graphical interface shows you what its designer expected you to need. A command line lets you combine small tools to answer questions nobody planned for, and to repeat the answer tomorrow. It is also often the only interface a server offers.

Most commands follow one shape:

```
command  options  arguments
ls       -l       /var/log
```

The command says what to do, options change how, and arguments say what to act on.

| Task | Windows cmd | Linux shell |
|---|---|---|
| Where am I? | `cd` | `pwd` |
| List files | `dir` | `ls -la` |
| Change directory | `cd Documents` | `cd documents` |
| Read a file | `type notes.txt` | `cat notes.txt` |
| Search text | `findstr error log.txt` | `grep error log.txt` |
| Who am I? | `whoami` | `whoami` |

Linux paths and file names are case-sensitive. On Windows, `Notes.txt` and `notes.txt` are normally the same file.

## Virtual machines

A **hypervisor** lets one physical computer run several operating systems at once, each believing it has its own hardware. The physical machine is the **host** and each virtual one is a **guest**.

- **Type 1** hypervisors run directly on the hardware, for example VMware ESXi or KVM.
- **Type 2** hypervisors run as an application on a normal desktop, for example VirtualBox.

For security learners, two features matter. **Isolation** keeps software in the guest away from the host. **Snapshots** record the exact state of a machine so you can break something and return to a clean copy in seconds.

Isolation has limits. Shared folders, a shared clipboard and bridged networking are all deliberate holes in it, and hypervisors have had escape vulnerabilities. When you practise with anything risky, use a host-only network, turn sharing off and keep the hypervisor updated.

--- check
? Before testing an untrusted program in a virtual machine, which change reduces risk the most?
+ Turn off shared folders and use a host-only network
- Give the guest more memory and a second CPU
- Install the program on the host first to compare
- Use a bridged network so that traffic is visible
> Shared folders and bridged networking connect the guest to things you care about. Removing them restores the isolation you wanted the virtual machine for.

? In the command ls -l /var/log, what is /var/log?
+ An argument: the thing to act on
- An option: it changes how ls behaves
- The command: it names the program
- The output: it is what ls prints
> ls is the command, -l is an option that asks for the long format, and /var/log is the argument.

=== final
? Which component keeps its contents when the power is off?
+ SSD
- RAM
- CPU registers
- CPU cache
> Only the SSD is non-volatile storage.

? A program needs to open a network connection. What happens?
+ It makes a system call and the kernel decides
- It writes directly to the network card
- It asks the hypervisor for permission
- It restarts in kernel mode to do so
> User-mode programs reach hardware through system calls, which is where the operating system can apply its rules.

? What does the PPID of a process tell you?
+ Which process started it
- How much memory it uses
- Which user is signed in
- How long it has been running
> PPID is the parent process ID. Parent and child relationships are some of the best evidence on an endpoint.

? A process named svchost.exe runs from C:\Users\sam\Downloads. What is the best next step?
+ Investigate it, because the real one lives in System32
- Ignore it, because svchost.exe is part of Windows
- Delete System32\svchost.exe, since it is a duplicate
- Reboot, because services sometimes move
> Attackers borrow trusted names. The path is wrong for this program, so collect more evidence: its hash, parent and network connections.

? Where would you look first for system logs on a typical Linux server?
+ /var/log
- /etc
- /tmp
- /boot
> /etc holds configuration, /tmp holds temporary files and /boot holds the kernel.

? You are in /srv/app/config. Which relative path reaches /srv/data?
+ ../../data
- ../data
- /data
- ../../../data
> One .. reaches /srv/app, a second reaches /srv, and then data.

? What makes a service different from other processes?
+ It runs in the background, often from boot
- It always runs with administrator rights
- It can only be started by another service
- It never appears in a process list
> Services can run as low-privilege accounts, and well-configured ones do. They are visible in process lists like anything else.

? Which statement about virtual machine isolation is accurate?
+ It is strong, but sharing features weaken it
- It is perfect as long as snapshots are used
- It only works with Type 1 hypervisors
- It stops all network traffic from the guest
> Shared folders, clipboards and bridged networks are intentional openings, and hypervisors themselves can have bugs.
