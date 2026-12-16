import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { githubStatus, pushNotes, pullNotes } from "@/lib/github";

export async function GET() {
  await ensureSeed();
  return Response.json(githubStatus());
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });

  try {
    const body = (await req.json()) as { action?: string };

    if (body.action === "push") {
      const rows = await db
        .select({
          id: notes.id,
          title: notes.title,
          subject: notes.subject,
          sourceText: notes.sourceText,
          owner: users.username,
        })
        .from(notes)
        .innerJoin(users, eq(notes.userId, users.id))
        .orderBy(desc(notes.createdAt));

      const result = await pushNotes(rows);
      if (rows.length) {
        for (const n of rows) {
          await db
            .update(notes)
            .set({ githubPath: `notes/note-${n.id}.md`, updatedAt: new Date() })
            .where(eq(notes.id, n.id));
        }
      }
      return Response.json(result);
    }

    if (body.action === "pull") {
      const result = await pullNotes();
      if (!result.ok) return Response.json(result);

      const existing = await db.select({ path: notes.githubPath }).from(notes);
      const have = new Set(existing.map((n) => n.path).filter(Boolean));
      let created = 0;

      for (const n of result.notes) {
        if (have.has(n.path)) continue;
        await db.insert(notes).values({
          userId: user.id,
          title: n.title,
          subject: n.subject,
          sourceText: n.sourceText,
          githubPath: n.path,
        });
        created++;
      }
      return Response.json({ ...result, message: `${result.message}. Добавлено в локальную реплику: ${created}.` });
    }

    return Response.json({ ok: false, error: "Неизвестное действие." }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: `Ошибка синхронизации: ${(e as Error).message}` }, { status: 500 });
  }
}
