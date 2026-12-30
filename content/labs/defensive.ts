import type { Lab } from "@/lib/sim/lab";
import { sha256 } from "@/lib/sim/sha256";
import { cloudEvents, connections, processEvents, windowsEvents } from "./data";

const eventColumns = [
  { key: "time", label: "Time (UTC)" }, { key: "event_id", label: "Event ID" }, { key: "user", label: "User" }, { key: "host", label: "Host" },
  { key: "source", label: "Source" }, { key: "logon_type", label: "Logon type" }, { key: "detail", label: "Detail", wide: true },
];
const evidence = "Mock disk image for case HB-114\nblock 0001: boot\nblock 0002: users/r.okafor\n";
const script = "cmd=/c start http://updates.badzone.example/gate.php";
const mockSample = [
  "MZ\u0000\u0001\u0002mock artefact, inert text for training\u0000", "\u0003\u0004!This program cannot be run in DOS mode.\u0000\u0005",
  "KERNEL32.dll\u0000WriteProcessMemory\u0000CreateRemoteThread\u0000", "ADVAPI32.dll\u0000RegSetValueExA\u0000",
  "Software\\Microsoft\\Windows\\CurrentVersion\\Run\u0000", "C:\\Users\\Public\\svchost32.exe\u0000", "Global\\HarbrMutx_77\u0000",
  "Y21kPS9jIHN0YXJ0IGh0dHA6Ly91cGRhdGVzLmJhZHpvbmUuZXhhbXBsZS9nYXRlLnBocA==\u0000",
].join("\u0001\u0002");

export const defensiveLabs: Lab[] = [
  {
    slug: "alert-queue", title: "Clear the alert queue", module: "soc-and-blue-team", level: "intermediate", minutes: 20, category: "Triage",
    summary: "Decide what four alerts really are, with only the context an analyst would have.",
    brief: "It is 08:00 and four alerts are waiting. Read the context first. Then choose a verdict for each one.\n\nRemember that a *benign true positive* is real activity that was authorised.",
    workspaces: [{ type: "documents", title: "Queue", documents: [
      { name: "alerts.txt", body: "A-501  02:10  Port scan detected\n       source 10.0.4.9  ->  10.0.9.0/24  1,000 ports per host\n\nA-502  06:48  Impossible travel\n       user jonas   Stockholm 06:31  ->  Frankfurt 06:44\n       same device ID, same session, MFA satisfied\n\nA-503  07:02  Office application started a shell\n       host PC-31  user lena  winword.exe -> powershell.exe -w hidden -enc SQBFAFgA...\n       file: Invoice_0923.docm, received 07:00 from an unknown sender\n\nA-504  07:15  Malware hash match\n       host PC-12  file C:\\Tools\\putty.exe\n       feed: single source, added yesterday, comment \"seen near incident\"\n       signature valid, hash equals the vendor's published value" },
      { name: "context.txt", body: "10.0.4.9     vulnerability scanner, IT security\nCHG-2214     authorised scan of 10.0.9.0/24, 3 March, 02:00-04:00\nVPN          company traffic leaves through a gateway in Frankfurt.\n             Connecting to the VPN changes a user's apparent location.\nlena         works in Marketing, does not use PowerShell" },
    ] }],
    tasks: [
      { id: "a501", kind: "choice", prompt: "A-501, port scan", options: ["Benign true positive", "True positive, escalate", "False positive", "False negative"], hint: "Compare the source and the time with the change record.", explanation: "The scan really happened, and it was authorised by CHG-2214. Close it with that number, and consider a rule exception for this source during approved windows." },
      { id: "a502", kind: "choice", prompt: "A-502, impossible travel", options: ["False positive", "True positive, escalate", "Benign true positive", "True negative"], hint: "What changes when somebody turns on the VPN?", explanation: "Nobody travelled. The VPN moved the user's apparent location, and the device and session stayed the same. The rule needs to know the VPN's exit addresses." },
      { id: "a503", kind: "choice", prompt: "A-503, Office started a shell", options: ["True positive, escalate", "False positive", "Benign true positive", "True negative"], hint: "Consider the sender, the user's job, the parent process and the arguments together.", explanation: "Unknown sender, macro document, hidden window, encoded command and a user who never uses PowerShell. Isolate PC-31 and escalate." },
      { id: "a504", kind: "choice", prompt: "A-504, hash match", options: ["False positive", "True positive, escalate", "False negative", "Benign true positive"], hint: "How good is the evidence on each side?", explanation: "The file is the vendor's genuine release. One vague feed entry does not outweigh a valid signature and a matching published hash. Report the bad entry to the feed." },
      { id: "order", kind: "choice", prompt: "Which alert should you have opened first?", options: ["A-503", "A-501", "A-502", "A-504"], hint: "Which one could be getting worse while you read the others?", explanation: "A queue is not a line. Read the titles, then start with the alert that could be an attack in progress." },
    ],
    debrief: "Three of the four were not attacks, and a tired analyst would have closed the fourth with them. Context decided each one.",
  },
  {
    slug: "suspicious-login", title: "The 02:00 logon", module: "soc-and-blue-team", level: "intermediate", minutes: 30, category: "Investigation",
    summary: "Query Windows events, reconstruct an intrusion and report it with the Five Ws.",
    brief: "An alert says: *audit log cleared on FILE-02*. You have one day of security events.\n\nSearch with `field=value`, combine with `AND`, `OR` and `NOT`, and use `*` as a wildcard, for example `event_id=4625 AND user=svc_*`. Useful IDs: 4624 logon, 4625 failed logon, 4672 special privileges, 4688 process, 4720 user created, 4732 added to group, 1102 log cleared.",
    workspaces: [{ type: "dataset", title: "Security events", rows: windowsEvents, columns: eventColumns, placeholder: "event_id=4625 AND user=svc_*", examples: ["event_id=1102", "host=FILE-02 AND NOT event_id=4624", "logon_type=10"] }],
    tasks: [
      { id: "account", kind: "answer", prompt: "Which account was attacked with many failed logons?", accept: ["svc_backup"], hint: "event_id=4625, then look for a user that repeats.", explanation: "34 failures for `svc_backup` in under two minutes. Service accounts often have old passwords and no MFA." },
      { id: "source", kind: "answer", prompt: "From which address?", accept: ["10.0.8.77"], placeholder: "a.b.c.d", hint: "It is in the Source column of the same rows.", explanation: "10.0.8.77 is internal. The attacker is already inside, or this machine belongs to someone who should not be doing this." },
      { id: "persist", kind: "answer", prompt: "Which account did the intruder create?", accept: ["helpdesk2"], hint: "Event 4720.", explanation: "`helpdesk2` was created and added to Administrators eleven seconds later." },
      { id: "goal", kind: "choice", prompt: "What did the intruder do just before clearing the log?", options: ["Copied the finance folder to another machine", "Encrypted the file server for a ransom", "Installed a new service for remote access", "Reset the passwords of the finance team"], hint: "Search event_id=4688 and read the command.", explanation: "`robocopy` copied `D:\\Finance` to a share on 10.0.8.77. Treat this as a data breach, with legal and privacy consequences." },
      { id: "technique", kind: "choice", prompt: "Which ATT&CK technique matches event 4720?", options: ["T1136 Create Account", "T1110 Brute Force", "T1566 Phishing", "T1059 Command and Scripting Interpreter"], hint: "It is a Persistence technique.", explanation: "T1136, Create Account. The failed logons are T1110, and the logon with the guessed password is T1078, Valid Accounts." },
      { id: "summary", kind: "choice", prompt: "Which sentence belongs in the \"What\" part of your report?", options: ["34 failed logons, one success, a new administrator, a copy of D:\\Finance, then the log was cleared", "A careless administrator chose a weak password, which allowed a skilled group to steal our data", "FILE-02 behaved strangely last night, and we are looking into what might have happened there", "An advanced attacker probably used malware to take over the server and remove all of the evidence"], hint: "Facts from the evidence, in order, without blame or guesses.", explanation: "Every part of it can be checked against an event. The others blame, guess or say nothing." },
      { id: "contain", kind: "choice", prompt: "What do you recommend first?", options: ["Isolate FILE-02 and 10.0.8.77, and keep both powered on", "Switch both machines off and reinstall them today", "Delete helpdesk2 and watch whether it comes back", "Change the password of svc_backup and close the case"], hint: "Two machines are involved. What would a shutdown destroy?", explanation: "Isolation stops the theft and keeps memory for the investigation. Then find out where else `svc_backup` and 10.0.8.77 appear." },
    ],
    debrief: "The alert concerned a cleared log. By pivoting from host to user to source, you found the break-in, the back door and the stolen data.",
  },
  {
    slug: "evidence-room", title: "The evidence room", module: "digital-forensics", level: "advanced", minutes: 25, category: "Evidence handling",
    summary: "Verify an image, expose a disguised file and question a gap in the custody log.",
    brief: "Case **HB-114**: an employee is suspected of copying customer data. All people and files are fictional.\n\nThe evidence is in `/evidence`. It is read-only, so work in `/home/examiner/work`. Useful: `sha256sum -c`, `file`, `strings`, `stat`, `cat`.",
    workspaces: [{ type: "terminal", title: "forensic-ws", shell: {
      user: "examiner", host: "forensic-ws", cwd: "/evidence",
      fs: {
        "/evidence/hb114.img": { content: evidence, mode: 0o444 },
        "/evidence/hb114.img.sha256": { content: `${sha256(evidence)}  hb114.img\n`, mode: 0o444 },
        "/evidence/usb.img": { content: "Mock USB image, altered after acquisition\n", mode: 0o444 },
        "/evidence/usb.img.sha256": { content: `${sha256("Mock USB image\n")}  usb.img\n`, mode: 0o444 },
        "/evidence/custody.txt": { content: "Item HB-114/1  laptop, seal A-1187\n2026-03-04 09:10 UTC  collected by L. Marin from desk 14\n2026-03-04 11:35 UTC  L. Marin -> locker 3\n2026-03-05 08:50 UTC  locker 3 -> examiner, imaged, hash recorded\n\nItem HB-114/2  USB stick, seal A-1188\n2026-03-04 09:15 UTC  collected by L. Marin from desk 14\n2026-03-04 16:20 UTC  L. Marin -> locker 3\n2026-03-06 14:05 UTC  examiner -> locker 3, seal A-1193\n", mode: 0o444 },
        "/evidence/recovered/holiday.jpg": { content: "PK\u0003\u0004mock archive\u0000customers_2026.csv\u0000passwords_old.txt\u0000", mode: 0o444, mtime: "Mar 03 18:42" },
        "/evidence/recovered/beach.jpg": { content: "\u00ff\u00d8\u00ffmock photo\u0000Exif\u0000Phone X2\u0000", mode: 0o444, mtime: "Aug 11 14:20" },
        "/evidence/recovered/notes.txt": { content: "Dentist Tuesday\n", mode: 0o444 },
        "/home/examiner/work": { dir: true },
      },
    } }],
    tasks: [
      { id: "hash", kind: "answer", prompt: "Two images have recorded hashes. Which image no longer matches?", accept: ["usb.img"], hint: "Run sha256sum -c on each .sha256 file.", explanation: "`usb.img` changed after its hash was recorded. Nothing found in it can be relied on until this is explained. Image the original again if you can." },
      { id: "custody", kind: "choice", prompt: "What is wrong with the custody record of the USB stick?", options: ["It never records who took it out of the locker", "It was collected by the wrong person", "Its times are not given in UTC", "Its seal number belongs to the laptop"], hint: "Follow the item line by line. How did it get from the locker to the examiner?", explanation: "It went into locker 3 on 4 March and came *back* from the examiner on 6 March with a new seal. No entry says who removed it, or when. Together with the changed hash, this is serious." },
      { id: "disguise", kind: "answer", prompt: "Which recovered file is not what its name says?", accept: ["holiday.jpg", "recovered/holiday.jpg", "/evidence/recovered/holiday.jpg"], hint: "The file command looks at content, not at the extension.", explanation: "`holiday.jpg` starts with PK, so it is a ZIP archive." },
      { id: "inside", kind: "answer", prompt: "Which CSV file does it contain?", accept: ["customers_2026.csv"], hint: "strings prints readable text from any file.", explanation: "ZIP archives store file names in readable form. `customers_2026.csv` matches the suspicion, and its content still has to be examined." },
      { id: "conclusion", kind: "choice", prompt: "Which conclusion do the findings support so far?", options: ["The laptop image contains a renamed archive that lists a customer file", "The employee stole customer data and sold it to a competitor", "The employee copied customer data to the USB stick on 3 March", "The laptop was used by someone else to frame the employee"], hint: "What have you actually seen, and in which piece of evidence?", explanation: "The first is what the evidence shows. Copying, motive and identity are open questions, and the USB image cannot be trusted at the moment." },
    ],
    debrief: "You found something incriminating and also a reason to be careful. A good examiner reports both.",
  },
  {
    slug: "mock-sample-triage", title: "Triage a mock sample", module: "malware-analysis", level: "advanced", minutes: 25, category: "Static analysis",
    summary: "Extract indicators from an inert file and choose a detection that will last.",
    brief: "`invoice.bin` is an **inert text file** made for this lab. It imitates what strings from a real sample look like, and it cannot run.\n\nTriage it without executing anything: `file`, `sha256sum`, `strings`, `grep`, `base64 -d`.",
    workspaces: [{ type: "terminal", title: "analysis-vm", shell: {
      user: "analyst", host: "analysis-vm",
      fs: { "/home/analyst/samples/invoice.bin": { content: mockSample, mode: 0o400 }, "/home/analyst/README.txt": "Isolated VM. No network. Never run samples outside the sandbox procedure.\n" },
    } }],
    tasks: [
      { id: "type", kind: "choice", prompt: "What kind of file does invoice.bin claim to be, judged by its first bytes?", options: ["A Windows executable", "A PDF document", "A ZIP archive", "A Linux executable"], hint: "file samples/invoice.bin", explanation: "It starts with `MZ`, the signature of Windows programs. Names and extensions prove nothing." },
      { id: "persistence", kind: "choice", prompt: "Which persistence method do the strings suggest?", options: ["A registry Run key", "A scheduled task", "A new Windows service", "A start-up folder shortcut"], hint: "Search the strings for a registry path.", explanation: "`Software\\Microsoft\\Windows\\CurrentVersion\\Run`, together with the import `RegSetValueExA`. Programs listed there start at every logon." },
      { id: "capability", kind: "choice", prompt: "WriteProcessMemory and CreateRemoteThread appear together. What does that suggest?", options: ["Code injection into another process", "Encryption of the user's documents", "Recording of the user's keystrokes", "Spreading to other hosts on the network"], hint: "Which process does the memory belong to?", explanation: "Together they place code in another process and start it. It is a hypothesis for dynamic analysis to confirm." },
      { id: "c2", kind: "answer", prompt: "One string is Base64. Decode it. Which domain does it contain?", accept: ["updates.badzone.example", "badzone.example", "http://updates.badzone.example/gate.php"], hint: "Copy the long string that ends with == and use echo TEXT | base64 -d.", explanation: `It decodes to \`${script}\`. The author hid the address from a simple search, which makes it more interesting.` },
      { id: "yara", kind: "choice", prompt: "Which string is the best basis for a YARA rule?", options: ["Global\\HarbrMutx_77", "This program cannot be run in DOS mode", "KERNEL32.dll", "CurrentVersion\\Run"], hint: "Which one would you never see in clean software?", explanation: "The mutex has a misspelling and belongs to this family only. The others appear in thousands of harmless programs." },
      { id: "sharing", kind: "answer", prompt: "Write the domain updates.badzone.example in defanged form, as you would in a report.", accept: ["updates[.]badzone[.]example", "updates.badzone[.]example", "updates[.]badzone.example", "hxxp://updates[.]badzone[.]example"], placeholder: "name[.]example", hint: "Put square brackets around the dots.", explanation: "Defanging prevents accidental clicks and automatic links." },
    ],
    debrief: "Without running anything, you have a type, a likely persistence method, a capability, a server and a rule. The next step would be an isolated sandbox, to confirm or reject each hypothesis.",
  },
  {
    slug: "cloud-review", title: "Review before it ships", module: "cloud-and-devsecops", level: "advanced", minutes: 25, category: "Cloud review",
    summary: "Read an IAM policy, a Dockerfile and a workflow, and stop what should not reach production.",
    brief: "A pull request adds a reporting service. You are the security reviewer. Three files are attached. Find the problems that matter and choose repairs that a developer can apply today.",
    workspaces: [{ type: "documents", title: "Pull request 88", documents: [
      { name: "policy.json", body: "{\n  \"Statement\": [\n    {\n      \"Sid\": \"ReadReports\",\n      \"Effect\": \"Allow\",\n      \"Action\": \"s3:GetObject\",\n      \"Resource\": \"arn:aws:s3:::acme-reports/monthly/*\"\n    },\n    {\n      \"Sid\": \"Convenience\",\n      \"Effect\": \"Allow\",\n      \"Action\": [\"s3:*\", \"iam:PassRole\"],\n      \"Resource\": \"*\"\n    },\n    {\n      \"Sid\": \"ProtectBackups\",\n      \"Effect\": \"Deny\",\n      \"Action\": \"s3:DeleteObject\",\n      \"Resource\": \"arn:aws:s3:::acme-backups/*\"\n    }\n  ]\n}" },
      { name: "Dockerfile", body: " 1  FROM python:latest\n 2  WORKDIR /app\n 3  COPY . .\n 4  COPY deploy_key /root/.ssh/id_ed25519\n 5  RUN pip install -r requirements.txt\n 6  RUN rm /root/.ssh/id_ed25519\n 7  EXPOSE 8080\n 8  CMD [\"python\", \"report.py\"]" },
      { name: "deploy.yml", body: "on:\n  push:\n    branches: [main]\npermissions: write-all\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: quick-tools/cloud-deploy@main\n        with:\n          key: ${{ secrets.CLOUD_KEY }}" },
    ] }],
    tasks: [
      { id: "sid", kind: "answer", prompt: "Which policy statement should be removed? Give its Sid.", accept: ["Convenience"], hint: "Look for stars in both Action and Resource.", explanation: "`Convenience` allows every S3 action on every bucket, and `iam:PassRole` on `*` can be a route to more privileges. The service only needs `ReadReports`." },
      { id: "backup", kind: "choice", prompt: "With the policy as written, can the service delete a file in acme-backups?", options: ["No, the explicit deny wins", "Yes, s3:* includes DeleteObject", "Yes, because Allow is listed first", "Only if the bucket is public"], hint: "What happens when an allow and a deny both match?", explanation: "An explicit deny always wins, whatever the order. The service could still overwrite objects, because `PutObject` is not denied." },
      { id: "layer", kind: "choice", prompt: "Line 6 deletes the deploy key. What is still wrong?", options: ["The key can be extracted from the layer made by line 4", "The key is still visible in the running container's shell", "Deleting a file in a RUN instruction is not allowed", "The key was copied with the wrong file permissions"], hint: "What does each instruction in a Dockerfile create?", explanation: "Layers only add up. Use a BuildKit secret mount, and rotate this key, because it has already been in an image." },
      { id: "root", kind: "answer", prompt: "Which Dockerfile instruction is missing so that the program does not run as root?", accept: ["USER", "USER app", "USER nobody"], placeholder: "INSTRUCTION", hint: "It takes a user name and usually stands just before CMD.", explanation: "Without `USER`, the process runs as root inside the container, which makes an escape far more damaging." },
      { id: "action", kind: "choice", prompt: "What is the most serious risk in deploy.yml?", options: ["An unpinned third-party action receives the cloud key", "The workflow runs on a hosted Ubuntu machine", "The deployment starts only from the main branch", "The checkout action uses a version tag"], hint: "Who controls the code behind @main, and what does it receive?", explanation: "Whoever can push to `quick-tools/cloud-deploy` can take the key, and `write-all` lets it change your repository too. Pin a reviewed commit, reduce permissions, and replace the key with OpenID Connect." },
    ],
    debrief: "Three small files, and any one of them could have cost the company its cloud account. Reviewing configuration as code is cheap compared with that.",
  },
  {
    slug: "tune-the-rule", title: "Tune a noisy detection", module: "security-engineering", level: "expert", minutes: 25, category: "Detection engineering",
    summary: "Measure precision and recall on labelled events and design a rule that people will trust.",
    brief: "The current rule is `process=powershell.exe`. Analysts ignore it. You have 74 labelled events, of which 4 are malicious.\n\nTry candidate rules in the filter and use the `verdict` column to count. **Precision** is malicious matches divided by all matches. **Recall** is malicious matches divided by all malicious events.",
    workspaces: [{ type: "dataset", title: "Labelled process events", rows: processEvents, placeholder: "process=powershell.exe", examples: ["process=powershell.exe", "args contains \"-enc\"", "verdict=malicious"],
      columns: [{ key: "id", label: "ID" }, { key: "host", label: "Host" }, { key: "parent", label: "Parent" }, { key: "process", label: "Process" }, { key: "args", label: "Arguments", wide: true }, { key: "user", label: "User" }, { key: "signed", label: "Signed" }, { key: "verdict", label: "Verdict" }] }],
    tasks: [
      { id: "volume", kind: "answer", prompt: "How many events does the current rule match?", accept: ["34"], placeholder: "Number", hint: "Run the rule as a filter. The number of matches is shown above the table.", explanation: "34 of 74 events." },
      { id: "precision", kind: "answer", prompt: "What is its precision, rounded to a whole percentage?", accept: ["12", "12%"], placeholder: "Percent", hint: "4 malicious matches divided by the number of all matches.", explanation: "4 / 34 is about 12%. Nearly nine out of ten alerts are a waste of time." },
      { id: "enc", kind: "answer", prompt: "What is the precision of args contains \"-enc\", rounded to a whole percentage?", accept: ["57", "57%"], placeholder: "Percent", hint: "Count all matches, then add AND verdict=malicious.", explanation: "7 matches, 4 of them malicious, is 57%. The software deployment tool also uses encoded commands." },
      { id: "best", kind: "choice", prompt: "Which rule gives 100% precision and 100% recall on this data?", options: ["PowerShell started by winword, excel or outlook", "PowerShell with an argument that contains hidden", "PowerShell started by any user except SYSTEM", "PowerShell with -enc started by winword.exe"], hint: "Test each one as a filter. Parentheses and OR work: process=powershell.exe AND (parent=winword.exe OR ...).", explanation: "Office programs starting PowerShell matches all four attacks and nothing else. `hidden` misses one, and `winword.exe` alone misses two." },
      { id: "limits", kind: "choice", prompt: "The rule scores perfectly here. What do you write under \"known limitations\"?", options: ["Attacks through other parents or other shells are missed", "None, because precision and recall are both 100%", "The rule stops working when hosts are renamed", "The rule can only be used on data with a verdict column"], hint: "What would an attacker change after reading your rule?", explanation: "Four examples are a tiny sample. An attacker can use another parent, `mshta`, `wscript` or a renamed binary. Writing that down tells the next engineer where to work." },
      { id: "lifecycle", kind: "order", prompt: "Put the detection lifecycle in order.", lines: ["Choose a behaviour worth detecting", "Confirm that the needed events are collected", "Write the logic in version control", "Test on malicious and normal data", "Deploy, measure and tune"], hint: "Without data, a rule can never fire.", explanation: "Many rules are written against logs that nobody collects. They look like coverage and detect nothing." },
    ],
    debrief: "The number of alerts fell from 34 to 4 without losing a single attack in the sample. That is what makes analysts read alerts again.",
  },
  {
    slug: "breadcrumbs", title: "Breadcrumbs", module: null, level: "beginner", minutes: 15, category: "Command line",
    summary: "Follow a trail of hidden, encoded and buried clues with basic Linux tools.",
    brief: "Four short steps, each needing one tool you already know. Start in your home directory with `cat start.txt`.",
    workspaces: [{ type: "terminal", title: "trail", shell: {
      user: "guest", host: "trail",
      fs: {
        "/home/guest/start.txt": "The first clue is in a file whose name begins with a dot, in this directory.\n",
        "/home/guest/.clue1": "bG9vayBpbiAvdmFyL2xvZy90cmFpbC5sb2cgZm9yIHRoZSB3b3JkIExBTlRFUk4=\n",
        "/var/log/trail.log": Array.from({ length: 220 }, (_, i) => (i === 163 ? "164 LANTERN the last step is a file larger than the others in /opt/boxes" : `${i + 1} nothing to see here`)).join("\n") + "\n",
        ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`/opt/boxes/box${String(i + 1).padStart(2, "0")}.txt`, i === 6 ? "empty box? not quite. The word you are looking for is FERRYMAN.\n" : "empty box\n"])),
      },
    } }],
    tasks: [
      { id: "decode", kind: "answer", prompt: "Decode the first clue. Which word does it tell you to look for?", accept: ["lantern"], hint: "ls -a shows the file. base64 -d .clue1 decodes it.", explanation: "Base64 is an encoding, so anyone can reverse it." },
      { id: "line", kind: "answer", prompt: "In which directory is the last step?", accept: ["/opt/boxes", "/opt/boxes/"], hint: "grep WORD file prints only the matching lines.", explanation: "`grep LANTERN /var/log/trail.log` finds one line among 220." },
      { id: "final", kind: "answer", prompt: "What is the final word?", accept: ["ferryman"], hint: "ls -l shows sizes. Or search all the boxes at once with grep.", explanation: "`ls -l /opt/boxes` shows one larger file. `grep -v \"empty box$\" /opt/boxes/*` would find it too." },
    ],
    debrief: "Listing, decoding, searching and comparing sizes. A lot of forensic work is these four moves with higher stakes.",
  },
  {
    slug: "persistence-hunt", title: "They changed the password. He came back.", module: null, after: "linux-for-security", level: "advanced", minutes: 30, category: "Threat hunting",
    summary: "Find and remove four ways an intruder kept access to a Linux server.",
    brief: "Last week `web2` was compromised. The administrator changed every password, and the intruder logged in again the next night.\n\nYou have `sudo`. Look in the places that survive a password change: accounts, SSH keys, scheduled tasks and services. Remove what does not belong, and leave legitimate items alone.\n\nThe documentation in `/srv/docs/inventory.txt` lists what should be there. To rewrite a file without one line, filter it into a temporary file and copy it back: `grep -v PATTERN file > /tmp/new && sudo cp /tmp/new file`.",
    workspaces: [{ type: "terminal", title: "web2", shell: {
      user: "amira", host: "web2", groups: ["sudo"], sudo: true,
      fs: {
        "/srv/docs/inventory.txt": "web2\nAccounts with a shell: root, amira, deploy\nSSH keys: amira@laptop (amira), ci@build (deploy)\nCron: logrotate (daily), backup (02:30)\nServices: ssh, nginx\n",
        "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\namira:x:1000:1000:Amira:/home/amira:/bin/bash\ndeploy:x:1001:1001:Deploy:/home/deploy:/bin/bash\nntpsync:x:0:0:time sync:/var/lib/ntp:/bin/bash\n",
        "/home/amira/.ssh/authorized_keys": { content: "ssh-ed25519 AAAAmock1 amira@laptop\n", mode: 0o600 },
        "/home/deploy/.ssh/authorized_keys": { content: "ssh-ed25519 AAAAmock2 ci@build\nssh-ed25519 AAAAmock9 kali@kali\n", mode: 0o600, owner: "deploy" },
        "/etc/cron.d/logrotate": "0 0 * * * root /usr/sbin/logrotate /etc/logrotate.conf\n",
        "/etc/cron.d/backup": "30 2 * * * root /usr/local/bin/backup.sh\n",
        "/etc/cron.d/.sysstat-update": "*/10 * * * * root /dev/shm/.u/run.sh\n",
        "/dev/shm/.u/run.sh": { content: "#!/bin/bash\n# mock, inert\nconnect 203.0.113.50 4444\n", mode: 0o755 },
        "/usr/local/bin/backup.sh": { content: "#!/bin/bash\ntar cf /srv/backup.tar /var/www\n", mode: 0o755 },
        "/etc/systemd/system/dbus-helper.service": "[Service]\nExecStart=/usr/lib/.dbus/helper --listen 31337\nRestart=always\n",
      },
      processes: [
        { pid: 1, user: "root", name: "init", command: "/sbin/init" }, { pid: 640, user: "root", name: "sshd", command: "/usr/sbin/sshd -D", service: "ssh" },
        { pid: 702, user: "root", name: "nginx", command: "nginx: master process", service: "nginx" }, { pid: 1188, user: "root", name: "helper", command: "/usr/lib/.dbus/helper --listen 31337", service: "dbus-helper" },
      ],
      services: [
        { name: "ssh", description: "OpenBSD Secure Shell server", active: true, enabled: true }, { name: "nginx", description: "Web server", active: true, enabled: true },
        { name: "dbus-helper", description: "D-Bus helper", active: true, enabled: true, log: ["Mar 02 03:44 web2 helper[1188]: listening on 0.0.0.0:31337"] },
      ],
      sockets: [
        { proto: "tcp", local: "0.0.0.0:22", state: "LISTEN", pid: 640 }, { proto: "tcp", local: "0.0.0.0:80", state: "LISTEN", pid: 702 }, { proto: "tcp", local: "0.0.0.0:31337", state: "LISTEN", pid: 1188 },
      ],
    } }],
    tasks: [
      { id: "uid", kind: "answer", prompt: "Which account secretly has root privileges?", accept: ["ntpsync"], hint: "Read /etc/passwd. The third field is the user ID.", explanation: "`ntpsync` has UID 0. For Linux, that *is* root, whatever the name says." },
      { id: "key", kind: "goal", via: "terminal", prompt: "Remove the planted SSH key and keep the legitimate one.", check: (s) => { const k = s.fs.get("/home/deploy/.ssh/authorized_keys")?.content ?? ""; return !k.includes("kali@kali") && k.includes("ci@build"); }, hint: "The key is in deploy's authorized_keys. sudo grep -v kali FILE > /tmp/new, then sudo cp /tmp/new FILE.", explanation: "A key keeps working after a password change. This is the most likely way he came back." },
      { id: "cron", kind: "goal", via: "terminal", prompt: "Remove the malicious scheduled task and leave the real ones.", check: (s) => !s.fs.get("/etc/cron.d/.sysstat-update") && !!s.fs.get("/etc/cron.d/backup") && !!s.fs.get("/etc/cron.d/logrotate"), hint: "ls -la /etc/cron.d. One name begins with a dot.", explanation: "It ran a script from `/dev/shm` every ten minutes. That directory is in memory, and nothing legitimate is started from there." },
      { id: "service", kind: "goal", via: "terminal", prompt: "Stop the rogue service and make sure it does not start at boot.", check: (s) => { const d = s.services.find((x) => x.name === "dbus-helper"); return !!d && !d.active && !d.enabled && s.services.filter((x) => x.name !== "dbus-helper").every((x) => x.active); }, hint: "ss -tulpn shows an unexpected port. sudo systemctl stop and sudo systemctl disable take the service name.", explanation: "`dbus-helper` listened on port 31337. Stopping it is not enough: without `disable`, it would return after a reboot." },
      { id: "trust", kind: "choice", prompt: "You removed everything you found. What do you recommend for web2?", options: ["Rebuild it from a clean image and restore the data", "Return it to service, because it is now clean", "Change all the passwords again and watch it for a week", "Block 203.0.113.50 and return it to service"], hint: "The intruder had root. What could you have missed?", explanation: "With root, he could have replaced any program, including the ones you used to look. Hunting tells you how he worked, so that you can check other servers. Rebuilding is how you trust this one again." },
    ],
    debrief: "Four footholds, and a password change touched none of them. Now you have a checklist for every other server.",
  },
  {
    slug: "beacon-hunt", title: "Something calls home", module: null, after: "soc-and-blue-team", level: "advanced", minutes: 25, category: "Threat hunting",
    summary: "Find a beacon in two hours of ordinary web traffic, and tell it apart from a software updater.",
    brief: "Two hours of outbound connections, all on port 443, all encrypted. No alert fired. Your hypothesis: *one machine contacts a control server at regular intervals.*\n\nHumans are irregular and programs are not. Look for equal gaps and equal sizes. Careful: some regular traffic is harmless.",
    workspaces: [{ type: "dataset", title: "Outbound connections", rows: connections, placeholder: "src=10.0.5.51", examples: ["bytes_out < 700", "domain=updates.example", "bytes_out > 1000000"],
      columns: [{ key: "time", label: "Time" }, { key: "src", label: "Source" }, { key: "dst", label: "Destination" }, { key: "domain", label: "Server name", wide: true }, { key: "port", label: "Port" }, { key: "bytes_out", label: "Bytes out" }, { key: "bytes_in", label: "Bytes in" }] }],
    tasks: [
      { id: "domain", kind: "answer", prompt: "Which server name receives the beacon?", accept: ["static-assets.example"], hint: "Beacons are small. Filter bytes_out < 700 and look at who talks to whom.", explanation: "The same source sends exactly 412 bytes to `static-assets.example` again and again. The name is meant to look dull." },
      { id: "interval", kind: "answer", prompt: "How many minutes are there between the beacons?", accept: ["5", "5 minutes", "five", "5 min"], placeholder: "Number", hint: "Filter by the domain and compare the times.", explanation: "Every 300 seconds. Real attackers add random variation, called jitter, to blur this pattern." },
      { id: "decoy", kind: "choice", prompt: "10.0.5.60 also makes regular small connections, to updates.example. Why is that less suspicious?", options: ["Many hosts use that server, so it is probably an updater", "Its connections are encrypted with a stronger key", "Its interval is longer than five minutes", "It sends more bytes than it receives"], hint: "Filter by domain=updates.example and look at the Source column.", explanation: "Several machines use the same destination, which fits a shared service. Only one host talks to `static-assets.example`. Rarity was the deciding clue." },
      { id: "exfil", kind: "answer", prompt: "At what time did a very large upload to that server take place?", accept: ["10:21:30"], placeholder: "hh:mm:ss", hint: "bytes_out > 1000000", explanation: "About 48 MB left the network. The beacon was waiting for an instruction, and here it is." },
      { id: "next", kind: "choice", prompt: "What is the best next step?", options: ["Isolate 10.0.5.51 and search all logs for that server", "Block port 443 for the entire office immediately", "Wait for a second upload to confirm the theory", "Ask the user of 10.0.5.51 to restart the computer"], hint: "Contain one machine, then find out whether it is the only one.", explanation: "Isolation stops further loss. Searching for the domain and address in DNS, proxy and firewall logs shows whether other hosts are affected." },
    ],
    debrief: "You found an intruder in encrypted traffic without decrypting any of it. Turn your filter into a scheduled detection, and the next hunt starts a step ahead.",
  },
  {
    slug: "leaked-key", title: "The key in the repository", module: null, after: "cloud-and-devsecops", level: "advanced", minutes: 25, category: "Cloud investigation",
    summary: "Follow a leaked access key through a cloud audit log and decide what it cost.",
    brief: "A developer pushed an access key to a public repository at 12:10 and deleted it ten minutes later. \"Nobody can have seen it.\"\n\nThe table is a simplified cloud audit log. Find out whether that is true.",
    workspaces: [{ type: "dataset", title: "Audit log", rows: cloudEvents, placeholder: "identity=user/ci-deploy", examples: ["result=AccessDenied", "event=GetObject", "NOT region=eu-west-1"],
      columns: [{ key: "time", label: "Time" }, { key: "identity", label: "Identity" }, { key: "source", label: "Source" }, { key: "region", label: "Region" }, { key: "event", label: "Event" }, { key: "resource", label: "Resource", wide: true }, { key: "result", label: "Result" }] }],
    tasks: [
      { id: "identity", kind: "answer", prompt: "Which identity did the leaked key belong to?", accept: ["user/ci-deploy", "ci-deploy"], hint: "Look for an identity that suddenly uses a new source address or region.", explanation: "`user/ci-deploy` normally works from 192.0.2.200 in eu-west-1. At 12:15 it appears from another address in another region." },
      { id: "address", kind: "answer", prompt: "From which address was it misused?", accept: ["203.0.113.9"], placeholder: "a.b.c.d", hint: "identity=user/ci-deploy AND NOT source=192.0.2.200", explanation: "203.0.113.9 called `GetCallerIdentity` first. That is the usual opening move: whose key is this?" },
      { id: "data", kind: "answer", prompt: "Which bucket did the attacker read from?", accept: ["acme-customer-exports"], hint: "Combine the address with event=GetObject.", explanation: "14 objects from `acme-customer-exports`. This is a personal data breach, so the privacy team has deadlines to meet." },
      { id: "persist", kind: "choice", prompt: "Which successful action lets the attacker stay after the leaked key is revoked?", options: ["CreateAccessKey", "CreateUser", "StopLogging", "RunInstances"], hint: "Check the Result column for each of them.", explanation: "`CreateAccessKey` succeeded, so a second key exists that was never in the repository. The other three were denied. Revoke *all* keys of this identity." },
      { id: "logging", kind: "choice", prompt: "StopLogging was denied. What does that tell you about the design?", options: ["The deploy identity was not allowed to touch the audit trail", "The attacker did not know the name of the audit trail", "Audit logging cannot be turned off in any cloud", "The audit trail had been disabled already"], hint: "Why would a deployment identity need to stop logging?", explanation: "Least privilege saved the evidence you are reading. The same principle should have kept this identity away from customer exports." },
      { id: "prevent", kind: "choice", prompt: "Which change prevents this kind of incident best?", options: ["Short-lived credentials through OpenID Connect", "A reminder not to commit any secrets", "Changing the key once every quarter", "Making the repository private"], hint: "What if there were no key to leak?", explanation: "Without a stored key, nothing can be pushed by accident. Secret scanning before each push is a good second layer." },
    ],
    debrief: "Five minutes were enough. Bots watch public repositories for keys, so the only safe assumption is that a published secret is already in use.",
  },
];
