import { z } from "zod";

const line = (min: number, max: number) => z.string().trim().min(min, min === 1 ? "This field is required" : `Use at least ${min} characters`).max(max, `Use at most ${max} characters`);
const slug = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens").max(80);
const id = z.number().int().positive().max(2_147_483_647);
const minutes = z.number().int().min(1).max(600);
const objectives = z.array(line(1, 200)).max(12);

export const levelSchema = z.enum(["beginner", "intermediate", "advanced", "expert"]);
export const roleSchema = z.enum(["student", "instructor", "admin"]);

export const courseSchema = z.strictObject({ slug, title: line(3, 120), category: line(2, 60), summary: line(10, 400), position: z.number().int().min(0).max(999), published: z.boolean() });
export const moduleSchema = z.strictObject({
  courseId: id, slug, title: line(3, 120), summary: line(10, 400), overview: z.string().max(20_000), level: levelSchema, minutes, objectives,
  position: z.number().int().min(0).max(999), published: z.boolean(), requires: z.array(id).max(12),
});
export const lessonSchema = z.strictObject({ moduleId: id, slug, title: line(3, 160), objectives, body: line(20, 100_000), minutes, position: z.number().int().min(0).max(999), published: z.boolean() });

export const questionSchema = z
  .strictObject({
    prompt: line(5, 1000),
    options: z.array(z.strictObject({ id: z.string().regex(/^[a-h]$/), text: line(1, 500) })).min(2).max(8),
    correct: z.array(z.string().regex(/^[a-h]$/)).min(1).max(8),
    explanation: line(5, 2000),
  })
  .refine((q) => new Set(q.options.map((o) => o.id)).size === q.options.length, { message: "Option ids must be unique", path: ["options"] })
  .refine((q) => q.correct.every((c) => q.options.some((o) => o.id === c)) && new Set(q.correct).size === q.correct.length, { message: "Mark at least one existing option as correct", path: ["correct"] });

export const quizSchema = z
  .strictObject({ moduleId: id, lessonId: id.nullable(), kind: z.enum(["check", "final"]), title: line(3, 200), passPercent: z.number().int().min(1).max(100), questions: z.array(questionSchema).min(1, "Add at least one question").max(60) })
  .refine((q) => (q.kind === "check") === (q.lessonId !== null), { message: "A knowledge check belongs to a lesson, and a final assessment does not", path: ["lessonId"] });

export const answersSchema = z.strictObject({
  answers: z.record(z.string().regex(/^\d{1,10}$/), z.array(z.string().regex(/^[a-h]$/)).max(8)).refine((r) => Object.keys(r).length <= 80, "Too many answers"),
});

const webRequest = z.strictObject({ method: z.enum(["GET", "POST"]), path: z.string().max(600), body: z.string().max(1000).optional(), fixed: z.boolean().optional() });
export const taskSchema = z.strictObject({
  taskId: z.string().regex(/^[a-z0-9-]{1,40}$/),
  answer: z.string().max(200).optional(),
  order: z.array(z.string().max(300)).max(30).optional(),
  transcript: z.array(z.string().max(500)).max(200).optional(),
  requests: z.array(webRequest).max(60).optional(),
});
export const hintSchema = z.strictObject({ taskId: z.string().regex(/^[a-z0-9-]{1,40}$/) });

export const profileSchema = z.strictObject({
  name: line(2, 60).regex(/^[^<>\u0000-\u001f]*$/, "Leave out < and >").optional(),
  goalMinutes: z.number().int().min(5).max(240).optional(),
  activePathSlug: slug.nullable().optional(),
});
export const issueSchema = z.strictObject({ location: z.string().regex(/^\/(?!\/)[A-Za-z0-9/_-]{0,200}$/, "Unknown page"), message: line(10, 2000) });
export const issueStatusSchema = z.strictObject({ status: z.enum(["open", "resolved", "dismissed"]) });
export const userRoleSchema = z.strictObject({ role: roleSchema });
export const searchQuery = z.object({ q: z.string().trim().max(80).default("") });
export const pageQuery = z.object({ q: z.string().trim().max(80).default(""), page: z.coerce.number().int().min(1).max(10_000).default(1) });
