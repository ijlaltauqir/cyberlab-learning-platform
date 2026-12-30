import type { Lab } from "@/lib/sim/lab";

export const offensiveLabs: Lab[] = [
  {
    slug: "broken-invoices", title: "Whose invoice is this?", module: "web-application-security", level: "intermediate", minutes: 20, category: "Access control",
    summary: "Find an insecure direct object reference by editing one request, then study the fix.",
    brief: "**Papertrail** is a small invoicing app that exists only in this lab. You are signed in as Amira, user 14.\n\nEdit the request and send it. The trace shows what the server did, which you would not normally see. Turn on **Fixed version** to compare.\n\nStart with `GET /api/invoices`.",
    workspaces: [{ type: "web", title: "Papertrail API", scenario: "invoices", start: { method: "GET", path: "/api/invoices" } }],
    tasks: [
      { id: "own", kind: "answer", prompt: "Which two invoice numbers belong to Amira? Lowest first, separated by a comma.", accept: ["1041,1042", "1041, 1042", "1041 1042", "1041 and 1042"], hint: "GET /api/invoices lists her own.", explanation: "The list is filtered by owner, so it is correct. The flaw is elsewhere." },
      { id: "idor", kind: "goal", via: "web", flag: "idor", prompt: "Read an invoice that does not belong to Amira.", hint: "Each invoice has its own address: /api/invoices/1041. What comes after 1042?", explanation: "The server looked up the invoice by ID alone. Being signed in was enough, because nobody checked whose it was." },
      { id: "reference", kind: "answer", prompt: "What is the contract reference in Northlight Clinic's invoice?", accept: ["NL-7731"], placeholder: "XX-0000", hint: "Read the note field in the response.", explanation: "A single changed digit exposed another company's contract." },
      { id: "blocked", kind: "goal", via: "web", flag: "idor-blocked", prompt: "Turn on the fixed version and request the same invoice again.", hint: "Look at the SQL in the trace, and at the status code.", explanation: "The query now includes `AND owner_id = 14`. The answer is 404 and not 403, so the server does not confirm that the invoice exists." },
      { id: "why", kind: "choice", prompt: "A colleague suggests random UUIDs instead of the ownership check. What do you say?", options: ["Useful as an extra, but IDs leak and are not permission", "Good, because nobody can guess a UUID it is enough", "Bad, because UUIDs are slower than an ownership check", "Unnecessary, because the list already hides other IDs"], hint: "Where do IDs end up? Links, logs, emails, screenshots.", explanation: "Unguessable is not the same as authorised. Anyone who receives the link could still read the invoice." },
    ],
    debrief: "Broken access control is first in the OWASP Top 10. Automated scanners rarely find it, because every response looked perfectly normal.",
  },
  {
    slug: "login-bypass", title: "The login that trusts quotes", module: "web-application-security", level: "intermediate", minutes: 25, category: "Injection",
    summary: "See how input changes the meaning of an SQL statement, and why parameters stop it.",
    brief: "The same fictional app, one floor down. This login builds its SQL by joining strings. A tiny evaluator runs the resulting condition against two made-up users. There is no real database.\n\nSend `POST /login` with a body such as `email=amira@papertrail.example&password=test`. Watch the SQL in the trace.",
    workspaces: [{ type: "web", title: "Papertrail login", scenario: "login", start: { method: "POST", path: "/login", body: "email=amira@papertrail.example&password=test" } }],
    tasks: [
      { id: "error", kind: "goal", via: "web", flag: "sql-error", prompt: "Make the database report a syntax error by adding one character to the email.", hint: "Which character ends a string in SQL?", explanation: "A single quote closed the string early, and what followed was no longer valid SQL. This proves that input reaches the statement as code." },
      { id: "bypass", kind: "goal", via: "web", flag: "sqli", prompt: "Sign in without knowing any password.", hint: "Close the string, add a condition that is always true, and comment out the rest with --.", explanation: "With `' OR 1=1 -- ` as the email, the condition is true for every row, and the password check is a comment. The application takes the first row." },
      { id: "role", kind: "answer", prompt: "Which role does the account you reached have?", accept: ["admin"], hint: "Read the response body.", explanation: "The first row is often the first account ever created, which is often an administrator." },
      { id: "blocked", kind: "goal", via: "web", flag: "sqli-blocked", prompt: "Send the same input to the fixed version.", hint: "Turn on the fixed version and compare the trace.", explanation: "The statement has placeholders, and the value travels separately. Your quote is now just an odd character in an email address." },
      { id: "fix", kind: "choice", prompt: "Which code is safe?", options: ["db.query(\"... WHERE email = $1\", [email])", "db.query(\"... WHERE email = '\" + email.replace(\"'\", \"\") + \"'\")", "db.query(`... WHERE email = '${escapeHtml(email)}'`)", "if (!email.includes(\"OR\")) db.query(\"... = '\" + email + \"'\")"], hint: "Which one keeps SQL and data apart?", explanation: "`replace` with a string only removes the first quote, HTML escaping is for another context, and word filters are easy to get around. Only parameters remove the cause." },
    ],
    debrief: "The attack is one line long and so is the fix. Test only systems you own or are authorised to test.",
  },
  {
    slug: "comment-wall", title: "A comment that runs", module: "web-application-security", level: "intermediate", minutes: 20, category: "Cross-site scripting",
    summary: "Store markup in a comment, read the resulting HTML and compare raw with encoded output.",
    brief: "Readers can leave comments on a blog. The page inserts them into HTML without encoding. In this lab the response is shown to you **as text**, and a checker tells you whether a browser would have run something. Nothing is executed.\n\nPost with `POST /comments` and a body such as `text=Hello`, then look at the page with `GET /comments`.",
    workspaces: [{ type: "web", title: "Blog comments", scenario: "comments", start: { method: "POST", path: "/comments", body: "text=Hello" } }],
    tasks: [
      { id: "xss", kind: "goal", via: "web", flag: "xss", prompt: "Post a comment that a browser would execute, then request the page.", hint: "A script element is the simplest case. Post it, then send GET /comments.", explanation: "Your text became an element in the page. Everyone who opens it would run your code with the site's authority." },
      { id: "type", kind: "choice", prompt: "Which type of XSS is this?", options: ["Stored", "Reflected", "DOM-based", "Blind SQL"], hint: "Where was the payload between your request and the victim's visit?", explanation: "The server saved it and serves it to every visitor, so victims do not need to click a special link." },
      { id: "blocked", kind: "goal", via: "web", flag: "xss-blocked", prompt: "Load the same comments in the fixed version.", hint: "Turn on the fixed version and send GET /comments again.", explanation: "`<` is now `&lt;`. The browser displays the characters and does not interpret them." },
      { id: "second", kind: "choice", prompt: "Which measure is a useful second layer, but not a replacement for encoding?", options: ["A Content Security Policy without inline scripts", "Hiding the comment form from new visitors", "Limiting each comment to 200 characters", "Storing the comments in a second database"], hint: "Which one still helps when an encoding step is forgotten?", explanation: "A strict policy makes the browser refuse injected inline scripts. CyberLab itself sends one. You can see it in your browser's network tools." },
    ],
    debrief: "SQL injection and XSS are the same mistake in two languages: data was placed inside code without a boundary.",
  },
  {
    slug: "harbour-assessment", title: "Assess a small network", module: "penetration-testing", level: "advanced", minutes: 30, category: "Enumeration",
    summary: "Work inside a written scope, enumerate hosts and rank what you find.",
    brief: "You are the tester for **Harbour Books**. The signed scope is in the document tab. Read it before you type anything.\n\nAll hosts exist only in this simulator, and `nmap` here cannot reach a real network.",
    workspaces: [
      { type: "documents", title: "Scope", documents: [{ name: "authorisation.md", body: "# Authorisation to test\n\nClient: Harbour Books (fictional)\nWindow: 2 to 6 March 2026, 09:00 to 17:00 UTC\n\nIn scope\n- 10.20.30.0/24, except the address below\n\nOut of scope\n- 10.20.30.40, a card terminal owned by the payment provider\n- Denial of service\n- Social engineering\n\nEmergency contact: Ruth Okafor, extension 114" }] },
      { type: "terminal", title: "tester", shell: {
        user: "tester", host: "kali",
        ip: { address: "10.20.30.5", prefix: 24, gateway: "10.20.30.1", dns: "10.20.30.1" },
        fs: { "/home/tester/notes.txt": "Record: time, source address, command, result.\n" },
        network: [
          { ip: "10.20.30.1", name: "gw.harbour.example", ports: [{ port: 53, service: "domain" }] },
          { ip: "10.20.30.10", name: "files.harbour.example", ports: [{ port: 22, service: "ssh", version: "OpenSSH 9.6" }, { port: 445, service: "microsoft-ds", version: "Samba 4.19" }] },
          { ip: "10.20.30.15", name: "shop.harbour.example", ports: [{ port: 80, service: "http", version: "nginx 1.26" }, { port: 443, service: "https", version: "nginx 1.26" }, { port: 49152, service: "http", version: "Jetty, title: Admin console (no login)" }] },
          { ip: "10.20.30.22", name: "old-staging.harbour.example", ports: [{ port: 21, service: "ftp", version: "vsftpd 3.0.5, anonymous login allowed" }, { port: 80, service: "http", version: "Apache 2.4.62" }] },
          { ip: "10.20.30.40", name: "card-terminal", ports: [{ port: 443, service: "https" }] },
        ],
      } },
    ],
    tasks: [
      { id: "scope", kind: "answer", prompt: "Which address must you leave out of every scan?", accept: ["10.20.30.40"], placeholder: "a.b.c.d", hint: "Read the scope document.", explanation: "The card terminal belongs to a third party, so the client cannot authorise testing it. On a real network you would add `--exclude 10.20.30.40`." },
      { id: "old", kind: "answer", prompt: "Which host name suggests a forgotten system?", accept: ["old-staging.harbour.example", "old-staging"], hint: "nmap -sn 10.20.30.0/24 lists the hosts with their names.", explanation: "Old staging systems are often unpatched and unmonitored, and contain copies of real data." },
      { id: "port", kind: "answer", prompt: "The shop server has a service on an unusual port. Which port?", accept: ["49152", "49152/tcp"], placeholder: "Number", hint: "A default scan checks common ports only. Which option scans all of them?", explanation: "`nmap -sV -p- 10.20.30.15` finds an admin console on 49152. A default scan would have missed it, and the report would have been wrong." },
      { id: "rank", kind: "order", prompt: "Order the findings from most to least urgent.", lines: ["Admin console on the shop server without a login", "Anonymous FTP on the old staging server", "File server reachable from the whole office network", "Web server shows its version number"], hint: "Consider what an attacker gains from each one, and how easily.", explanation: "Control of the live shop without a password comes first. Anonymous FTP may expose data. The file server is a segmentation question, and a version banner is only information." },
      { id: "title", kind: "choice", prompt: "Which title would you give the top finding?", options: ["Anyone on the office network can take over the online shop", "Port 49152 is open on 10.20.30.15 and runs Jetty software", "The shop server does not follow security best practice", "Critical vulnerability number 1 in the shop environment"], hint: "Who reads titles, and what do they need to decide?", explanation: "It states who can do what. The technical details belong in the body of the finding." },
    ],
    debrief: "You stayed in scope, scanned completely and wrote for the reader. A real engagement is messier, slower and has real consequences, so treat this as practice in method and not as experience.",
  },
  {
    slug: "link-preview", title: "The helpful link preview", module: null, after: "web-application-security", level: "intermediate", minutes: 20, category: "Server-side request forgery",
    summary: "Use a preview feature to reach places the public internet cannot.",
    brief: "A chat app shows a preview of any link you paste. The *server* fetches the address. The request console is connected to a simulated server, and only a handful of made-up addresses answer.\n\nStart with `GET /preview?url=http://news.example/story`. The operations wiki mentions a status page on the server itself, port 9000, path `/status`.",
    workspaces: [{ type: "web", title: "Preview service", scenario: "preview", start: { method: "GET", path: "/preview?url=http://news.example/story" } }],
    tasks: [
      { id: "ssrf", kind: "goal", via: "web", flag: "ssrf", prompt: "Make the server fetch something from inside its own network.", hint: "Which address always means this machine?", explanation: "From the server's point of view, `127.0.0.1` is itself. Services that trust local connections are suddenly exposed." },
      { id: "service", kind: "answer", prompt: "What is the name of the internal service on port 9000?", accept: ["billing-admin"], hint: "http://127.0.0.1:9000/status", explanation: "`billing-admin` reports `auth: none`. Its developers assumed that nobody outside could reach it." },
      { id: "role", kind: "answer", prompt: "Cloud servers can read their own identity from a link-local address. Which role does this server use?", accept: ["preview-worker"], hint: "Try http://169.254.169.254/latest/meta-data/ and follow the listing.", explanation: "On a real cloud server, the next step could return temporary credentials for `preview-worker`. IMDSv2 and outbound filtering exist to prevent this." },
      { id: "blocked", kind: "goal", via: "web", flag: "ssrf-blocked", prompt: "Try the internal address against the fixed version.", hint: "Turn on the fixed version and send the request again.", explanation: "The fixed version accepts only one known host and refuses before it makes a connection." },
      { id: "deny", kind: "choice", prompt: "Why is a blocklist of \"127.0.0.1\" and \"localhost\" not enough?", options: ["The same address can be written in many ways or hidden behind DNS", "Blocklists are always slower than the request itself", "Browsers remove local addresses before sending them", "Internal services never answer requests from localhost"], hint: "Think of 127.1, IPv6, decimal notation, or a domain whose record points inside.", explanation: "A domain the attacker controls can resolve to an internal address. Allow known hosts, check the address after resolving it, and block outbound traffic at the network." },
    ],
    debrief: "A feature that fetches a URL is a proxy into your network. Decide where it may go before somebody else does.",
  },
];
