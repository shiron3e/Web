import { pgTable, serial, varchar, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import type { Summary, Question } from "@/lib/ai";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 200 }).notNull(),
  subject: varchar("subject", { length: 80 }).notNull().default("Общее"),
  sourceText: text("source_text").notNull(),
  summary: jsonb("summary").$type<Summary | null>(),
  githubPath: text("github_path"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  noteId: integer("note_id")
    .notNull()
    .references(() => notes.id, { onDelete: "cascade" }),
  idx: integer("idx").notNull().default(0),
  kind: varchar("kind", { length: 16 }).notNull(),
  prompt: text("prompt").notNull(),
  options: jsonb("options").$type<string[]>().notNull(),
  answer: text("answer").notNull(),
  quote: text("quote").notNull(),
  key: text("key").notNull().default(""),
});

export const attempts = pgTable("attempts", {
  id: serial("id").primaryKey(),
  noteId: integer("note_id")
    .notNull()
    .references(() => notes.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  misses: jsonb("misses")
    .$type<{ qid: number; prompt: string; given: string; answer: string; quote: string }[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type QuestionRow = typeof questions.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
export type { Summary, Question };
