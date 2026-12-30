import { relations, sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, uuid, bigint,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

export const roleEnum = pgEnum("role", ["student", "instructor", "admin"]);
export const levelEnum = pgEnum("level", ["beginner", "intermediate", "advanced", "expert"]);
export const quizKindEnum = pgEnum("quiz_kind", ["check", "final"]);
export const issueStatusEnum = pgEnum("issue_status", ["open", "resolved", "dismissed"]);

/* ---------- Identity (tables owned by Better Auth) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: roleEnum("role").notNull().default("student"),
  goalMinutes: integer("goal_minutes").notNull().default(20),
  activePathSlug: text("active_path_slug"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Fixed-window counters shared by the auth endpoints and the application API. */
export const rateLimit = pgTable("rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: bigint("window_start", { mode: "number" }).notNull(),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
});

/* ---------- Curriculum ---------- */

export const course = pgTable("course", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  summary: text("summary").notNull(),
  position: integer("position").notNull().default(0),
  published: boolean("published").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// eslint-disable-next-line @next/next/no-assign-module-variable -- an ES module export, not the CommonJS global
export const module = pgTable(
  "module",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id").notNull().references(() => course.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    overview: text("overview").notNull().default(""),
    level: levelEnum("level").notNull(),
    minutes: integer("minutes").notNull().default(60),
    objectives: jsonb("objectives").$type<string[]>().notNull().default([]),
    position: integer("position").notNull().default(0),
    published: boolean("published").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("module_course_idx").on(t.courseId)],
);

export const modulePrerequisite = pgTable(
  "module_prerequisite",
  {
    moduleId: integer("module_id").notNull().references(() => module.id, { onDelete: "cascade" }),
    requiresId: integer("requires_id").notNull().references(() => module.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.moduleId, t.requiresId] }),
    check("module_prerequisite_not_self", sql`${t.moduleId} <> ${t.requiresId}`),
  ],
);

export const lesson = pgTable(
  "lesson",
  {
    id: serial("id").primaryKey(),
    moduleId: integer("module_id").notNull().references(() => module.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    objectives: jsonb("objectives").$type<string[]>().notNull().default([]),
    body: text("body").notNull(),
    minutes: integer("minutes").notNull().default(10),
    position: integer("position").notNull().default(0),
    published: boolean("published").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("lesson_module_slug_idx").on(t.moduleId, t.slug)],
);

export const quiz = pgTable(
  "quiz",
  {
    id: serial("id").primaryKey(),
    moduleId: integer("module_id").notNull().references(() => module.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").references(() => lesson.id, { onDelete: "cascade" }),
    kind: quizKindEnum("kind").notNull(),
    title: text("title").notNull(),
    passPercent: integer("pass_percent").notNull().default(75),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("quiz_module_idx").on(t.moduleId),
    uniqueIndex("quiz_lesson_idx").on(t.lessonId),
    check("quiz_pass_percent_range", sql`${t.passPercent} between 1 and 100`),
  ],
);

export type QuestionOption = { id: string; text: string };

export const question = pgTable(
  "question",
  {
    id: serial("id").primaryKey(),
    quizId: integer("quiz_id").notNull().references(() => quiz.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    options: jsonb("options").$type<QuestionOption[]>().notNull(),
    correct: jsonb("correct").$type<string[]>().notNull(),
    explanation: text("explanation").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("question_quiz_idx").on(t.quizId)],
);

export const learningPath = pgTable("learning_path", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  audience: text("audience").notNull(),
  position: integer("position").notNull().default(0),
});

export const pathModule = pgTable(
  "path_module",
  {
    pathId: integer("path_id").notNull().references(() => learningPath.id, { onDelete: "cascade" }),
    moduleId: integer("module_id").notNull().references(() => module.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.pathId, t.moduleId] })],
);

/* ---------- Learner records ---------- */

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lesson.id, { onDelete: "cascade" }),
    firstViewedAt: timestamp("first_viewed_at", { withTimezone: true }).notNull().defaultNow(),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

export const quizAttempt = pgTable(
  "quiz_attempt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    quizId: integer("quiz_id").notNull().references(() => quiz.id, { onDelete: "cascade" }),
    scorePercent: integer("score_percent").notNull(),
    passed: boolean("passed").notNull(),
    answers: jsonb("answers").$type<Record<string, string[]>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("quiz_attempt_user_quiz_idx").on(t.userId, t.quizId)],
);

export const labProgress = pgTable(
  "lab_progress",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** Labs live in version control; the slug is their stable identifier. */
    labSlug: text("lab_slug").notNull(),
    solvedTasks: jsonb("solved_tasks").$type<string[]>().notNull().default([]),
    revealedHints: jsonb("revealed_hints").$type<string[]>().notNull().default([]),
    attempts: integer("attempts").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.labSlug] })],
);

export const moduleCompletion = pgTable(
  "module_completion",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    moduleId: integer("module_id").notNull().references(() => module.id, { onDelete: "cascade" }),
    certificateCode: uuid("certificate_code").notNull().unique().defaultRandom(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.moduleId] })],
);

export const bookmark = pgTable(
  "bookmark",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lesson.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

/** Append-only XP ledger. The unique source stops the same work being rewarded twice. */
export const xpEvent = pgTable(
  "xp_event",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    label: text("label").notNull(),
    amount: integer("amount").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("xp_event_user_source_idx").on(t.userId, t.source),
    index("xp_event_user_created_idx").on(t.userId, t.createdAt),
  ],
);

/** One row per learner per UTC day with real completed work. Drives streaks and the activity chart. */
export const dailyActivity = pgTable(
  "daily_activity",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    lessons: integer("lessons").notNull().default(0),
    tasks: integer("tasks").notNull().default(0),
    quizzes: integer("quizzes").notNull().default(0),
    minutes: integer("minutes").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const userAchievement = pgTable(
  "user_achievement",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    achievement: text("achievement").notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievement] })],
);

/* ---------- Operations ---------- */

export const issueReport = pgTable(
  "issue_report",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    location: text("location").notNull(),
    message: text("message").notNull(),
    status: issueStatusEnum("status").notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("issue_status_idx").on(t.status)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    /** Kept after the account is deleted so the trail stays complete; holds no email address. */
    actorId: text("actor_id").notNull(),
    actorRole: roleEnum("actor_role").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);

export const errorEvent = pgTable("error_event", {
  id: serial("id").primaryKey(),
  digest: text("digest"),
  route: text("route").notNull(),
  message: text("message").notNull(),
  createdAt: createdAt(),
});

/* ---------- Relations used by relational queries ---------- */

export const courseRelations = relations(course, ({ many }) => ({ modules: many(module) }));
export const moduleRelations = relations(module, ({ one, many }) => ({
  course: one(course, { fields: [module.courseId], references: [course.id] }),
  lessons: many(lesson),
  quizzes: many(quiz),
}));
export const lessonRelations = relations(lesson, ({ one }) => ({
  module: one(module, { fields: [lesson.moduleId], references: [module.id] }),
}));
export const quizRelations = relations(quiz, ({ one, many }) => ({
  module: one(module, { fields: [quiz.moduleId], references: [module.id] }),
  questions: many(question),
}));
export const questionRelations = relations(question, ({ one }) => ({
  quiz: one(quiz, { fields: [question.quizId], references: [quiz.id] }),
}));
