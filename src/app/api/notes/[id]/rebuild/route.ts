import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, questions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { generateQuestions } from "@/lib/ai";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });
  const { id } = await ctx.params;
  const noteId = Number(id);

  try {
    const rows = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1);
    const note = rows[0];
    if (!note) return Response.json({ ok: false, error: "Конспект не найден." }, { status: 404 });

    const qs = generateQuestions(note.sourceText, 8);
    if (!qs.length) {
      return Response.json({ ok: false, error: "Из конспекта не удалось собрать вопросы." }, { status: 422 });
    }

    await db.delete(questions).where(eq(questions.noteId, note.id));
    await db.insert(questions).values(
      qs.map((q, i) => ({
        noteId: note.id,
        idx: i,
        kind: q.kind,
        prompt: q.prompt,
        options: q.options,
        answer: q.answer,
        quote: q.quote,
        key: q.key,
      }))
    );

    return Response.json({ ok: true, count: qs.length });
  } catch (e) {
    return Response.json({ ok: false, error: `Не удалось пересобрать: ${(e as Error).message}` }, { status: 500 });
  }
}
