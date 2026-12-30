import type { Lab } from "@/lib/sim/lab";
import { packets } from "./data";

export const foundationLabs: Lab[] = [
  {
    slug: "linux-first-steps", title: "Find your way around a Linux server", module: "it-fundamentals", level: "beginner", minutes: 15, category: "Command line",
    summary: "Navigate a server you have never seen, find a misplaced file and create a folder for it.",
    brief: "It is your first day at **Harbour Books**. A colleague went on leave and left a hand-over note somewhere in your home directory on the server `web1`.\n\nUse the terminal to look around. Useful commands: `ls`, `ls -a`, `cd`, `cat`, `pwd`, `find` and `mkdir`. Type `help` to see everything the simulator supports.",
    workspaces: [{
      type: "terminal", title: "web1",
      shell: {
        user: "sam", host: "web1", groups: ["staff"],
        fs: {
          "/home/sam/welcome.txt": "Welcome to web1, Sam.\nThe hand-over note is somewhere in your home directory. It is not where you would first look.\n",
          "/home/sam/projects/shop/README.md": "# Shop\nThe online shop. Configuration lives in /etc/shop.\n",
          "/home/sam/projects/shop/todo.txt": "- renew certificate\n- test the backup\n",
          "/home/sam/documents/.archive/handover.txt": "Hand-over note\n--------------\nThe nightly backup writes to /srv/backups.\nThe door code changed, ask at the front desk.\nNext certificate renewal: 14 March\n",
          "/home/sam/documents/travel.txt": "Train at 08:10, platform 3.\n",
          "/etc/shop/shop.conf": "port=8443\nlog=/var/log/shop/shop.log\n",
          "/srv/backups/shop-2026-03-01.tar": "PK mock backup\n",
          "/srv/backups/shop-2026-03-02.tar": "PK mock backup\n",
          "/srv/backups/shop-2026-03-03.tar": "PK mock backup\n",
          "/var/log/shop/shop.log": "started\n",
        },
      },
    }],
    tasks: [
      { id: "cwd", kind: "answer", prompt: "Which directory are you in when the terminal opens? Give the absolute path.", accept: ["/home/sam", "/home/sam/"], placeholder: "/path/to/directory", hint: "One short command prints the current directory. Its name stands for print working directory.", explanation: "`pwd` prints the current directory. The `~` in the prompt is shorthand for the same place." },
      { id: "handover", kind: "answer", prompt: "On which date is the next certificate renewal, according to the hand-over note?", accept: ["14 march", "march 14", "14 mar", "14/03"], hint: "Names that start with a dot are hidden from a plain ls. Try ls -a inside documents, or search with find ~ -name \"*hand*\".", explanation: "The note is in `~/documents/.archive/handover.txt`. A leading dot hides a name from `ls`. It does not protect the content." },
      { id: "backups", kind: "answer", prompt: "The note says where backups are stored. How many backup files are there?", accept: ["3", "three"], hint: "List the directory named in the note, using its absolute path.", explanation: "`ls /srv/backups` works from anywhere, because the path starts at `/`." },
      { id: "folder", kind: "goal", via: "terminal", prompt: "Create a directory called `inbox` in your home directory.", check: (s) => s.fs.get("/home/sam/inbox")?.kind === "dir", hint: "mkdir followed by a name creates a directory where you are now. ~ always means your home.", explanation: "`mkdir ~/inbox` works from any directory, because the path does not depend on where you are." },
    ],
    debrief: "You used absolute and relative paths, found a hidden file and changed the filesystem. Those are the moves that every later Linux lab builds on.",
  },
  {
    slug: "windows-workstation-check", title: "Something odd on a Windows workstation", module: "it-fundamentals", level: "beginner", minutes: 20, category: "Endpoint",
    summary: "List processes, compare paths and parents, and stop the one that does not belong.",
    brief: "A user in accounts says her computer has been slow since yesterday. You have a command prompt on `ACC-PC-07`.\n\nWindows ships with several processes called `svchost.exe`, which is why malware likes to borrow the name. Compare where each one runs from. Try `tasklist`, `wmic process get name,processid,commandline`, `netstat -ano` and `help`.",
    workspaces: [{
      type: "terminal", title: "ACC-PC-07",
      shell: {
        os: "windows", user: "lena", host: "ACC-PC-07", groups: ["Users"],
        fs: {
          "/Users/lena/Documents/budget.csv": "month,total\njan,1200\nfeb,1340\n",
          "/Users/lena/Downloads/invoice_viewer.exe": "MZ mock file, not a real program\n",
          "/Users/Public/svchost.exe": "MZ mock file, not a real program\n",
          "/Windows/System32/svchost.exe": "MZ mock file\n",
          "/Windows/System32/drivers/etc/hosts": "127.0.0.1 localhost\n",
        },
        processes: [
          { pid: 4, ppid: 0, user: "SYSTEM", name: "System", command: "System" },
          { pid: 704, ppid: 580, user: "SYSTEM", name: "services.exe", command: "C:\\Windows\\System32\\services.exe" },
          { pid: 912, ppid: 704, user: "SYSTEM", name: "svchost.exe", command: "C:\\Windows\\System32\\svchost.exe -k DcomLaunch" },
          { pid: 1044, ppid: 704, user: "NETWORK SERVICE", name: "svchost.exe", command: "C:\\Windows\\System32\\svchost.exe -k NetworkService" },
          { pid: 3120, ppid: 3080, user: "lena", name: "explorer.exe", command: "C:\\Windows\\explorer.exe" },
          { pid: 4488, ppid: 3120, user: "lena", name: "excel.exe", command: "C:\\Program Files\\Office\\excel.exe" },
          { pid: 5216, ppid: 3120, user: "lena", name: "invoice_viewer.exe", command: "C:\\Users\\lena\\Downloads\\invoice_viewer.exe" },
          { pid: 5932, ppid: 5216, user: "lena", name: "svchost.exe", command: "C:\\Users\\Public\\svchost.exe", mem: "212,480 K" },
        ],
        sockets: [
          { proto: "tcp", local: "0.0.0.0:135", state: "LISTENING", pid: 912 },
          { proto: "tcp", local: "10.10.5.41:51422", remote: "10.10.5.12:445", state: "ESTABLISHED", pid: 4 },
          { proto: "tcp", local: "10.10.5.41:51877", remote: "203.0.113.77:8443", state: "ESTABLISHED", pid: 5932 },
        ],
      },
    }],
    tasks: [
      { id: "pid", kind: "answer", prompt: "What is the PID of the svchost.exe that runs from the wrong place?", accept: ["5932"], placeholder: "Number", hint: "wmic process shows the full path in the CommandLine column. The real one lives in C:\\Windows\\System32.", explanation: "PID 5932 runs from `C:\\Users\\Public`, a folder that every user can write to. The name is borrowed." },
      { id: "parent", kind: "answer", prompt: "Which program started it?", accept: ["invoice_viewer.exe", "invoice_viewer"], hint: "Find its ParentProcessId, then look for the process with that ID.", explanation: "The parent is `invoice_viewer.exe`, PID 5216, from the Downloads folder. A real svchost.exe is started by `services.exe`." },
      { id: "remote", kind: "answer", prompt: "Which external IP address is it connected to?", accept: ["203.0.113.77", "203.0.113.77:8443"], hint: "netstat -ano prints the PID in the last column.", explanation: "It holds a connection to 203.0.113.77 on port 8443. Wrong path, wrong parent and an outside connection together make a strong case." },
      { id: "stop", kind: "goal", via: "terminal", prompt: "Stop the suspicious svchost.exe process.", check: (s) => !s.processes.some((p) => p.pid === 5932) && s.processes.some((p) => p.pid === 912) && s.processes.some((p) => p.pid === 1044), hint: "taskkill /PID followed by the number and /F. Leave the real ones running.", explanation: "`taskkill /PID 5932 /F` ends the process. In a real incident you would isolate the machine and capture memory first, because ending a process destroys evidence." },
    ],
    debrief: "None of the three clues proves anything alone. Path, parent and network connection together do. That habit, collecting independent weak signals, is the core of endpoint investigation.",
  },
  {
    slug: "subnet-planner", title: "Plan the clinic's network", module: "networking-fundamentals", level: "beginner", minutes: 20, category: "Networking",
    summary: "Split one address range between departments and check which hosts share a network.",
    brief: "**Northlight Clinic** has the range `10.40.8.0/24` for a new building. Work out the numbers on paper or in your head. The plan is in the document panel.",
    workspaces: [{ type: "documents", title: "Network plan", documents: [
      { name: "requirements.md", body: "# Building B\n\nRange available: 10.40.8.0/24\n\n| Network       | Hosts needed | Prefix |\n|---------------|--------------|--------|\n| Reception     | 50           | ?      |\n| Medical       | 25           | ?      |\n| Cameras       | 12           | ?      |\n\nRules\n- Use the smallest block that fits each network.\n- Allocate in this order, starting at 10.40.8.0, without gaps.\n- Cameras must not be in the same subnet as Medical." },
      { name: "helper.md", body: "Usable hosts = 2^(32 - prefix) - 2\n\n/25  126 usable   blocks of 128\n/26   62 usable   blocks of 64\n/27   30 usable   blocks of 32\n/28   14 usable   blocks of 16\n/29    6 usable   blocks of 8" },
    ] }],
    tasks: [
      { id: "reception", kind: "answer", prompt: "Which prefix does Reception need?", accept: ["/26", "26", "10.40.8.0/26"], placeholder: "/nn", hint: "50 hosts do not fit in 30 usable addresses. Go one size up.", explanation: "A /27 has 30 usable addresses, which is too few. A /26 has 62." },
      { id: "medical", kind: "answer", prompt: "What is the network address of Medical, with its prefix?", accept: ["10.40.8.64/27"], placeholder: "a.b.c.d/nn", hint: "Reception uses .0 to .63. Medical starts straight after it and needs 25 hosts.", explanation: "25 hosts fit in a /27, which has 30 usable addresses. The next free block of 32 starts at 10.40.8.64." },
      { id: "camera", kind: "answer", prompt: "What is the last usable address in the Cameras network?", accept: ["10.40.8.110"], placeholder: "a.b.c.d", hint: "Medical ends at .95. A /28 covers 16 addresses, and the last of them is the broadcast.", explanation: "Cameras is 10.40.8.96/28, which runs from .96 to .111. The broadcast is .111, so the last usable address is .110." },
      { id: "same", kind: "choice", prompt: "A camera at 10.40.8.100 sends a packet to a medical device at 10.40.8.70. What happens?", options: ["It goes to the gateway, where a rule can block it", "It goes straight to the device through the switch", "It is dropped because both use private addresses", "It is broadcast to every device in the building"], hint: "Are the two addresses in the same subnet?", explanation: "They are in different subnets, so the packet has to pass the router. That is the point where a firewall rule can stop a compromised camera." },
    ],
    debrief: "Sizing subnets is arithmetic. Deciding what must be separated is security. The camera network got its own subnet so that there is a place to say no.",
  },
  {
    slug: "packet-detective", title: "Read a packet capture", module: "networking-fundamentals", level: "beginner", minutes: 25, category: "Packet analysis",
    summary: "Use Wireshark-style display filters to find a port scan and a DNS tunnel.",
    brief: "The capture in this lab is a simplified packet list. Filter it with the same syntax as Wireshark's display filters:\n\n- `dns` shows one protocol\n- `ip.src == 10.0.5.23` compares a field\n- `tcp.port == 443` matches either side\n- `info contains \"SYN\"` searches text\n- Combine with `&&`, `||` and `!`\n\nTwo hosts in this capture are up to something.",
    workspaces: [{
      type: "dataset", title: "capture.pcap", rows: packets, placeholder: "ip.src == 10.0.5.23 && dns",
      examples: ["dns", "tcp.flags == \"SYN\"", "http"],
      aliases: { "ip.addr": ["ip.src", "ip.dst"], "tcp.port": ["srcport", "dstport"], "udp.port": ["srcport", "dstport"], "tcp.dstport": ["dstport"], "tcp.srcport": ["srcport"], "tcp.flags": ["flags"], "frame.number": ["no"], "dns.qry.name": ["query"], "frame.len": ["length"] },
      columns: [
        { key: "no", label: "No." }, { key: "time", label: "Time" }, { key: "ip.src", label: "Source" }, { key: "ip.dst", label: "Destination" },
        { key: "protocol", label: "Protocol" }, { key: "srcport", label: "Src port" }, { key: "dstport", label: "Dst port" }, { key: "flags", label: "Flags" }, { key: "length", label: "Length" }, { key: "query", label: "Query" }, { key: "info", label: "Info", wide: true },
      ],
    }],
    tasks: [
      { id: "scanner", kind: "answer", prompt: "Which internal address is scanning ports on another host?", accept: ["10.0.5.66"], placeholder: "10.0.5.x", hint: "A scan is many SYN packets from one source to many ports. Filter tcp.flags == \"SYN\" and look for a repeated source.", explanation: "10.0.5.66 sends SYN packets to many ports on 10.0.9.10 within a second." },
      { id: "open", kind: "answer", prompt: "Which two ports on the scanned host are open? Give both, lowest first, separated by a comma.", accept: ["22,443", "22, 443", "22 and 443", "22 443"], placeholder: "80,8080", hint: "Open ports answer SYN, ACK. Look at packets coming from 10.0.9.10.", explanation: "`ip.src == 10.0.9.10 && tcp.flags == \"SYN, ACK\"` leaves ports 22 and 443. Closed ports answered with RST." },
      { id: "tunnel", kind: "answer", prompt: "Which registered domain is being used as a DNS tunnel?", accept: ["cdn-metrics.example", "x.cdn-metrics.example"], placeholder: "name.example", hint: "Filter dns and look for long labels that never repeat.", explanation: "One host sends many long, unique labels under `cdn-metrics.example`. Unique names defeat caching, so every query reaches the attacker's server." },
      { id: "client", kind: "answer", prompt: "Which internal host is sending that DNS traffic?", accept: ["10.0.5.31"], placeholder: "10.0.5.x", hint: "Filter dns.qry.name contains \"cdn-metrics\" and read the Source column.", explanation: "10.0.5.31 is the machine to isolate and examine." },
      { id: "filter", kind: "choice", prompt: "Which filter shows only traffic between 10.0.5.31 and the DNS server 10.0.5.53?", options: ["ip.addr == 10.0.5.31 && ip.addr == 10.0.5.53", "ip.src == 10.0.5.31 || ip.dst == 10.0.5.53", "ip.addr == 10.0.5.31 || ip.addr == 10.0.5.53", "ip.src == 10.0.5.31 && ip.src == 10.0.5.53"], hint: "Both addresses must appear in each packet, in either direction.", explanation: "`ip.addr` matches source or destination, so requiring both addresses gives the conversation in both directions." },
    ],
    debrief: "You found a scan by its shape and a tunnel by its names, without reading a single payload. Most network detection works this way, which is why it still helps when traffic is encrypted.",
  },
  {
    slug: "office-outage", title: "The website is down, or is it?", module: "networking-fundamentals", level: "beginner", minutes: 15, category: "Troubleshooting",
    summary: "Work from the bottom layer up to find out why one office cannot reach a site.",
    brief: "Staff report that `shop.harbour.example` is down. You are on a workstation in the office. Test one layer at a time with `ip addr`, `ip route`, `ping`, `dig` and `nmap`.\n\nThe web server's correct address, from the asset list, is `10.60.1.20`.",
    workspaces: [{
      type: "terminal", title: "office-pc",
      shell: {
        user: "sam", host: "office-pc",
        ip: { address: "10.50.2.31", prefix: 24, gateway: "10.50.2.1", dns: "10.50.2.53" },
        fs: { "/home/sam/ticket.txt": "Ticket 4471\nshop.harbour.example does not load from the office.\nIt works from my phone.\nintranet.harbour.example is fine.\n" },
        dns: { "shop.harbour.example": [{ type: "A", value: "10.60.1.99" }], "intranet.harbour.example": [{ type: "A", value: "10.60.1.10" }] },
        network: [
          { ip: "10.50.2.1", name: "gateway" }, { ip: "10.50.2.53", name: "dns1", ports: [{ port: 53, service: "domain" }] },
          { ip: "10.60.1.10", name: "intranet.harbour.example", ports: [{ port: 443, service: "https" }] },
          { ip: "10.60.1.20", ports: [{ port: 80, service: "http" }, { port: 443, service: "https" }] }, { ip: "10.60.1.99", up: false },
        ],
      },
    }],
    tasks: [
      { id: "gateway", kind: "answer", prompt: "What is this workstation's default gateway?", accept: ["10.50.2.1"], placeholder: "a.b.c.d", hint: "ip route prints a line that begins with default via.", explanation: "The gateway is 10.50.2.1, and it answers ping. Layers 1 to 3 work on this side." },
      { id: "resolved", kind: "answer", prompt: "Which address does the office DNS server return for shop.harbour.example?", accept: ["10.60.1.99"], placeholder: "a.b.c.d", hint: "dig +short name prints only the answer.", explanation: "It returns 10.60.1.99, but the asset list says 10.60.1.20." },
      { id: "cause", kind: "choice", prompt: "What is the cause?", options: ["The DNS record points to the wrong address", "The web server has crashed", "The office has lost its internet connection", "The firewall blocks port 443 to the server"], hint: "Test the correct address directly: ping 10.60.1.20, then nmap 10.60.1.20.", explanation: "The server is up at 10.60.1.20 with port 443 open. Only the name is wrong, which also explains why phones on another network, with another DNS server, work." },
    ],
    debrief: "\"The site is down\" turned out to be one wrong DNS record. Testing layer by layer stopped you from restarting a healthy server.",
  },
];
