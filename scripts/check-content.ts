import { labs } from "@content/labs";
import { loadModules } from "@/lib/content/sync";

const modules = loadModules();
const questions = modules.reduce((n, m) => n + m.final.length + m.lessons.reduce((k, l) => k + l.check.length, 0), 0);
console.log(`${modules.length} modules, ${modules.reduce((n, m) => n + m.lessons.length, 0)} lessons, ${questions} questions, ${labs.length} labs. No problems found.`);
