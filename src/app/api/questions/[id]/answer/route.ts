import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts, questions } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const { user, error } = await requireUser();
  if (!user) return error!;

  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  const chosen = Number(body.chosen);
  if (!Number.isInteger(chosen) || chosen < 0 || chosen > 3) {
    return Response.json({ error: "Вариант не распознан" }, { status: 400 });
  }

  const [q] = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
  if (!q || q.userId !== user.id) {
    return Response.json({ error: "Вопрос не найден" }, { status: 404 });
  }

  const isRight = chosen === q.correct;
  const [attempt] = await db
    .insert(attempts)
    .values({ questionId: q.id, noteId: q.noteId, userId: user.id, chosen, correct: isRight })
    .returning();

  return Response.json({
    id: attempt.id,
    correct: isRight,
    chosen,
    correctIndex: q.correct,
    hint: q.hint,
    options: q.options,
    prompt: q.prompt,
  });
}
