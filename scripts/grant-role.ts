import "./env";
import { eq } from "drizzle-orm";
import { ROLES, type Role } from "@/lib/auth/permissions";
import { closeDb, db, schema } from "@/lib/db";

const [email, role = "admin"] = process.argv.slice(2);
if (!email || !ROLES.includes(role as Role)) {
  console.error(`Usage: npm run admin:grant -- EMAIL [${ROLES.join("|")}]`);
  process.exit(1);
}
const rows = await db.transaction(async (tx) => {
  const updated = await tx.update(schema.user).set({ role: role as Role }).where(eq(schema.user.email, email.trim().toLowerCase())).returning({ id: schema.user.id });
  if (updated[0]) await tx.insert(schema.auditLog).values({ actorId: "command-line", actorRole: "admin", action: "user.role", target: `user:${updated[0].id}`, detail: { to: role } });
  return updated;
});
console.log(rows.length ? `${email} is now ${role}.` : `No account uses ${email}. Register it in the app first.`);
await closeDb();
process.exit(rows.length ? 0 : 1);
