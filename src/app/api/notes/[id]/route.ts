import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { explanations, notes, questions } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { user, error } = await requireUser();
  if (!user) return error!;
  const id = Number((await params).id);

  const [note] = await db
    .select()
    .from(notes)
    .where(eq(notes.id, id))
    .limit(1);
  if (!note || note.userId !== user.id) {
    return Response.json({ error: "Конспект не найден" }, { status: 404 });
  }

  const [exp] = await db
    .select()
    .from(explanations)
    .where(eq(explanations.noteId, id))
    .orderBy(desc(explanations.createdAt))
    .limit(1);

  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.noteId, id))
    .orderBy(asc(questions.ord), asc(questions.id));

  return Response.json({ note, explanation: exp ?? null, questions: qs });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { user, error } = await requireUser();
  if (!user) return error!;
  const id = Number((await params).id);
  const [note] = await db.select().from(notes).where(eq(notes.id, id)).limit(1);
  if (!note || note.userId !== user.id) {
    return Response.json({ error: "Не найдено" }, { status: 404 });
  }
  await db.delete(notes).where(eq(notes.id, id));
  return Response.json({ ok: true });
}
