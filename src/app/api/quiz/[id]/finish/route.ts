import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { notes, questions, attempts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { grade } from "@/lib/ai";

type Given = { qid: number; given: string; correct: boolean };

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });
  const { id } = await ctx.params;
  const noteId = Number(id);

  try {
    const body = (await req.json()) as { answers?: Given[] };
    const answers = Array.isArray(body.answers) ? body.answers : [];

    const owned = await db
      .select({ id: notes.id, title: notes.title })
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1);
    if (!owned.length) return Response.json({ ok: false, error: "Конспект не найден." }, { status: 404 });

    const rows = await db.select().from(questions).where(eq(questions.noteId, noteId));
    const byId = new Map(rows.map((q) => [q.id, q]));

    const misses: { qid: number; prompt: string; given: string; answer: string; quote: string }[] = [];
    let score = 0;
    for (const a of answers) {
      const q = byId.get(a.qid);
      if (a.correct) score++;
      else if (q) misses.push({ qid: q.id, prompt: q.prompt, given: a.given || "—", answer: q.answer, quote: q.quote });
    }
    const total = rows.length || answers.length;

    const [attempt] = await db
      .insert(attempts)
      .values({ noteId, userId: user.id, score, total, misses })
      .returning();

    const history = await db
      .select()
      .from(attempts)
      .where(eq(attempts.noteId, noteId))
      .orderBy(desc(attempts.createdAt))
      .limit(5);

    return Response.json({
      ok: true,
      score,
      total,
      grade: grade(score, total),
      misses,
      attemptId: attempt.id,
      history,
    });
  } catch (e) {
    return Response.json({ ok: false, error: `Не удалось сохранить попытку: ${(e as Error).message}` }, { status: 500 });
  }
}
