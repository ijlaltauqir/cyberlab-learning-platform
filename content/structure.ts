export const courses = [
  { slug: "foundations", title: "Foundations", category: "Fundamentals", summary: "Computers, operating systems and networks: the ground everything else stands on." },
  { slug: "operator-toolkit", title: "Operator toolkit", category: "Systems and scripting", summary: "The Linux shell and Python, used the way security people use them." },
  { slug: "security-core", title: "Security core", category: "Fundamentals", summary: "The principles behind every control, and how to decide which ones are worth having." },
  { slug: "offensive-security", title: "Offensive security", category: "Offensive", summary: "Find weaknesses in web applications and networks, with permission and a method." },
  { slug: "defensive-operations", title: "Defensive operations", category: "Defensive", summary: "Detect, investigate and understand attacks, from the first alert to the evidence report." },
  { slug: "cloud-and-engineering", title: "Cloud and engineering", category: "Engineering", summary: "Build systems and pipelines that are hard to break and quick to repair." },
];

export const paths = [
  {
    slug: "start-from-zero", title: "Start from zero", audience: "You are new to IT or security",
    summary: "The shared base for every security job: systems, networks, Linux and the core principles.",
    modules: ["it-fundamentals", "networking-fundamentals", "linux-for-security", "security-fundamentals"],
  },
  {
    slug: "soc-analyst", title: "SOC analyst", audience: "You want to investigate alerts and incidents",
    summary: "From reading a log line to writing an incident report, forensics and malware triage included.",
    modules: ["it-fundamentals", "networking-fundamentals", "linux-for-security", "security-fundamentals", "soc-and-blue-team", "python-for-security", "digital-forensics", "malware-analysis"],
  },
  {
    slug: "web-and-pentest", title: "Web and penetration tester", audience: "You want to find flaws before attackers do",
    summary: "Understand how applications break, then test systems with scope, method and a useful report.",
    modules: ["it-fundamentals", "networking-fundamentals", "linux-for-security", "security-fundamentals", "web-application-security", "python-for-security", "penetration-testing"],
  },
  {
    slug: "security-engineer", title: "Security engineer", audience: "You build systems or run infrastructure",
    summary: "Cloud, pipelines and architecture on top of solid defensive knowledge. Ends in the expert module.",
    modules: ["it-fundamentals", "networking-fundamentals", "linux-for-security", "security-fundamentals", "python-for-security", "soc-and-blue-team", "cloud-and-devsecops", "security-engineering"],
  },
];
