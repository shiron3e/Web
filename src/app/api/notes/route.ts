import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { attempts, explanations, notes, questions } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireUser();
  if (!user) return error!;

  const rows = await db
    .select()
    .from(notes)
    .where(eq(notes.userId, user.id))
    .orderBy(desc(notes.createdAt));

  const explainedIds = new Set(
    (
      await db
        .select({ noteId: explanations.noteId })
        .from(explanations)
        .where(eq(explanations.userId, user.id))
    ).map((r) => r.noteId),
  );

  const qRows = await db
    .select({
      noteId: questions.noteId,
      total: count(),
      done: sql<number>`(
        select count(*) from ${attempts}
        where ${attempts.userId} = ${user.id} and ${attempts.noteId} = ${questions.noteId}
      )`,
    })
    .from(questions)
    .where(eq(questions.userId, user.id))
    .groupBy(questions.noteId);

  const byNote = new Map(qRows.map((r) => [r.noteId, r]));

  return Response.json({
    notes: rows.map((n) => {
      const q = byNote.get(n.id);
      return {
        ...n,
        explained: explainedIds.has(n.id),
        questions: q?.total ?? 0,
        answered: Number(q?.done ?? 0),
      };
    }),
  });
}

export async function POST(req: Request) {
  const { user, error } = await requireUser();
  if (!user) return error!;

  const body = await req.json().catch(() => ({}));
  const text = String(body.body ?? "").trim();
  const title = String(body.title ?? "").trim() || "Без названия";
  const subject = String(body.subject ?? "").trim() || "Общее";
  if (text.length < 80) {
    return Response.json(
      { error: "Конспект слишком короткий — минимум 80 символов" },
      { status: 400 },
    );
  }
  const [created] = await db
    .insert(notes)
    .values({ userId: user.id, title, subject, body: text })
    .returning();
  return Response.json({ note: created });
}
