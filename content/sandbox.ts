import type { ShellConfig } from "@/lib/sim/shell";

const network = [
  { ip: "10.10.5.1", name: "gateway.lab.example" },
  { ip: "10.10.5.10", name: "web1.lab.example", ports: [{ port: 22, service: "ssh", version: "OpenSSH 9.6" }, { port: 443, service: "https", version: "nginx 1.26" }] },
  { ip: "10.10.5.11", name: "mail.lab.example", ports: [{ port: 25, service: "smtp", version: "Postfix" }, { port: 993, service: "imaps", version: "Dovecot" }] },
];
const dns = { "web1.lab.example": [{ type: "A", value: "10.10.5.10" }], "mail.lab.example": [{ type: "A", value: "10.10.5.11" }], "lab.example": [{ type: "MX", value: "10 mail.lab.example" }, { type: "TXT", value: "\"v=spf1 mx -all\"" }] };

/** Free-practice machines. Nothing here is graded. */
export const sandboxes: { id: "linux" | "windows"; title: string; shell: ShellConfig }[] = [
  {
    id: "linux", title: "Linux practice machine",
    shell: {
      user: "sam", host: "practice", groups: ["sudo", "adm"], sudo: true, network, dns,
      fs: {
        "/home/sam/notes.txt": "3 check the backup\n1 read the logs\n2 list open ports\n1 read the logs\n",
        "/home/sam/photo.jpg": "PK\u0003\u0004mock archive\u0000not-a-photo.txt\u0000",
        "/home/sam/scan.sh": { content: "#!/bin/bash\nnmap -sn 10.10.5.0/24\n", mode: 0o644 },
        "/home/sam/.hidden": "You found the hidden file.\n",
        "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\nsam:x:1000:1000:Sam:/home/sam:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\n",
        "/etc/shadow": { content: "root:$argon2id$mock:19700\nsam:$argon2id$mock:19700\n", mode: 0o640, group: "shadow" },
        "/etc/app/app.conf": "port=8443\npassword=change-me\n",
        "/var/log/auth.log": { content: "Mar 03 08:00:01 practice sshd[812]: Accepted publickey for sam from 10.10.5.20 port 50112 ssh2\nMar 03 08:14:40 practice sshd[840]: Failed password for root from 203.0.113.9 port 40122 ssh2\nMar 03 08:14:44 practice sshd[841]: Failed password for root from 203.0.113.9 port 40130 ssh2\nMar 03 08:20:02 practice sudo:     sam : TTY=pts/0 ; USER=root ; COMMAND=/usr/bin/apt update\n", group: "adm", mode: 0o640 },
        "/usr/bin/passwd": { content: "\u007fELF mock", mode: 0o4755 },
        "/var/www/index.html": "<h1>It works</h1>\n",
      },
      processes: [
        { pid: 1, ppid: 0, user: "root", name: "init", command: "/sbin/init" }, { pid: 640, user: "root", name: "sshd", command: "/usr/sbin/sshd -D", service: "ssh" },
        { pid: 702, user: "root", name: "in.telnetd", command: "/usr/sbin/in.telnetd", service: "telnet" }, { pid: 1432, user: "sam", cpu: "97.0", name: "yes", command: "yes" },
      ],
      services: [
        { name: "ssh", description: "OpenBSD Secure Shell server", active: true, enabled: true, log: ["Mar 03 08:00:01 practice sshd[812]: Accepted publickey for sam from 10.10.5.20"] },
        { name: "telnet", description: "Telnet server (why is this running?)", active: true, enabled: true },
      ],
      sockets: [{ proto: "tcp", local: "0.0.0.0:22", state: "LISTEN", pid: 640 }, { proto: "tcp", local: "0.0.0.0:23", state: "LISTEN", pid: 702 }],
    },
  },
  {
    id: "windows", title: "Windows practice machine",
    shell: {
      os: "windows", user: "sam", host: "PRACTICE-PC", groups: ["Users", "Remote Desktop Users"], network, dns,
      fs: { "/Users/sam/notes.txt": "error 4625 is a failed logon\nEvent 4624 is a successful logon\n", "/Users/sam/Documents/plan.txt": "Learn one command a day.\n", "/Users/sam/.config": "hidden\n", "/Windows/System32/cmd.exe": "MZ mock\n" },
      users: [{ name: "Administrator", groups: ["Administrators"], note: "Built-in account", lastLogon: "Never" }, { name: "sam", groups: ["Users"], lastLogon: "3/3/2026 08:00" }, { name: "Guest", groups: ["Guests"], note: "Disabled" }],
      processes: [
        { pid: 4, user: "SYSTEM", name: "System", command: "System" }, { pid: 704, ppid: 580, user: "SYSTEM", name: "services.exe", command: "C:\\Windows\\System32\\services.exe" },
        { pid: 912, ppid: 704, user: "SYSTEM", name: "svchost.exe", command: "C:\\Windows\\System32\\svchost.exe -k DcomLaunch", service: "DcomLaunch" }, { pid: 4312, ppid: 3120, user: "sam", name: "notepad.exe", command: "C:\\Windows\\System32\\notepad.exe" },
      ],
      services: [{ name: "Spooler", description: "Print Spooler", active: true }, { name: "WinDefend", description: "Microsoft Defender Antivirus Service", active: true }],
      sockets: [{ proto: "tcp", local: "0.0.0.0:135", state: "LISTENING", pid: 912 }],
    },
  },
];
