import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, questions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { normalize } from "@/lib/ai";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });
  const { id } = await ctx.params;
  const noteId = Number(id);

  try {
    const body = (await req.json()) as { questionId?: number; given?: string };
    if (!body.questionId || typeof body.given !== "string") {
      return Response.json({ ok: false, error: "Нет ответа." }, { status: 400 });
    }

    const owned = await db
      .select({ id: notes.id })
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1);
    if (!owned.length) return Response.json({ ok: false, error: "Конспект не найден." }, { status: 404 });

    const rows = await db.select().from(questions).where(eq(questions.id, body.questionId)).limit(1);
    const q = rows[0];
    if (!q || q.noteId !== noteId) return Response.json({ ok: false, error: "Вопрос не найден." }, { status: 404 });

    const correct = normalize(body.given) === normalize(q.answer);
    return Response.json({
      ok: true,
      correct,
      answer: q.answer,
      quote: q.quote,
      key: q.key,
      given: body.given,
      kind: q.kind,
    });
  } catch (e) {
    return Response.json({ ok: false, error: `Ошибка проверки: ${(e as Error).message}` }, { status: 500 });
  }
}
