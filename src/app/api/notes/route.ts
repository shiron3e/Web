import { db } from "@/db";
import { notes, questions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { buildSummary, generateQuestions } from "@/lib/ai";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });

  try {
    const body = (await req.json()) as { title?: string; subject?: string; text?: string };
    const title = (body.title || "").trim();
    const subject = (body.subject || "").trim() || "Общее";
    const text = (body.text || "").trim();

    if (title.length < 3) return Response.json({ ok: false, error: "Нужен заголовок конспекта." }, { status: 400 });
    if (text.length < 120) {
      return Response.json(
        { ok: false, error: "Конспект слишком короткий: минимум 120 знаков, чтобы объяснение и тест были осмысленными." },
        { status: 400 }
      );
    }

    const summary = buildSummary(text);
    const qs = generateQuestions(text, 8);

    const [note] = await db
      .insert(notes)
      .values({ userId: user.id, title, subject, sourceText: text, summary })
      .returning();

    if (qs.length) {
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
    }

    return Response.json({ ok: true, id: note.id, questions: qs.length });
  } catch (e) {
    return Response.json({ ok: false, error: `Не удалось сохранить: ${(e as Error).message}` }, { status: 500 });
  }
}
