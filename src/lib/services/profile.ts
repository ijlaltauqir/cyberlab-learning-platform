import { eq } from "drizzle-orm";
import type { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { db, schema } from "@/lib/db";
import type { profileSchema } from "@/lib/validation";
import type { Viewer } from "./curriculum";

export async function updateProfile(viewer: Viewer, input: z.output<typeof profileSchema>) {
  if (!Object.keys(input).length) throw new ApiError(400, "invalid_input", "There is nothing to change.");
  if (input.activePathSlug) {
    const [path] = await db.select({ id: schema.learningPath.id }).from(schema.learningPath).where(eq(schema.learningPath.slug, input.activePathSlug));
    if (!path) throw new ApiError(400, "invalid_input", "That learning path does not exist.");
  }
  await db.update(schema.user).set(input).where(eq(schema.user.id, viewer.id));
  return input;
}

/** Everything stored about one person, except secrets such as the password hash and session tokens. */
export async function exportData({ id }: Viewer) {
  const s = schema;
  const [profile, lessons, quizzes, labs, modules, bookmarks, xp, activity, badges, issues] = await Promise.all([
    db.select({ name: s.user.name, email: s.user.email, role: s.user.role, goalMinutes: s.user.goalMinutes, activePath: s.user.activePathSlug, createdAt: s.user.createdAt }).from(s.user).where(eq(s.user.id, id)),
    db.select().from(s.lessonProgress).where(eq(s.lessonProgress.userId, id)), db.select().from(s.quizAttempt).where(eq(s.quizAttempt.userId, id)),
    db.select().from(s.labProgress).where(eq(s.labProgress.userId, id)), db.select().from(s.moduleCompletion).where(eq(s.moduleCompletion.userId, id)),
    db.select().from(s.bookmark).where(eq(s.bookmark.userId, id)), db.select().from(s.xpEvent).where(eq(s.xpEvent.userId, id)),
    db.select().from(s.dailyActivity).where(eq(s.dailyActivity.userId, id)), db.select().from(s.userAchievement).where(eq(s.userAchievement.userId, id)),
    db.select({ location: s.issueReport.location, message: s.issueReport.message, status: s.issueReport.status, createdAt: s.issueReport.createdAt }).from(s.issueReport).where(eq(s.issueReport.userId, id)),
  ]);
  return { exportedAt: new Date().toISOString(), profile: profile[0], lessons, quizzes, labs, modules, bookmarks, xp, activity, achievements: badges, issues };
}
