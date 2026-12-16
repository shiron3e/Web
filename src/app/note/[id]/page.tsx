import { notFound, redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, questions, attempts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { buildSummary } from "@/lib/ai";
import { Shell } from "@/components/shell";
import NoteView from "@/components/note-view";

export const dynamic = "force-dynamic";

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const noteId = Number(id);
  if (!Number.isFinite(noteId)) notFound();

  const rows = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
    .limit(1);
  const note = rows[0];
  if (!note) notFound();

  if (!note.summary) {
    const summary = buildSummary(note.sourceText);
    await db.update(notes).set({ summary }).where(eq(notes.id, note.id));
    note.summary = summary;
  }

  const qs = await db
    .select({ id: questions.id, kind: questions.kind, prompt: questions.prompt, options: questions.options, idx: questions.idx })
    .from(questions)
    .where(eq(questions.noteId, noteId))
    .orderBy(questions.idx);

  const history = await db
    .select({ id: attempts.id, score: attempts.score, total: attempts.total, createdAt: attempts.createdAt })
    .from(attempts)
    .where(and(eq(attempts.noteId, noteId), eq(attempts.userId, user.id)))
    .orderBy(desc(attempts.createdAt))
    .limit(6);

  return (
    <Shell
      fullName={user.fullName}
      username={user.username}
      items={[
        { n: "01", label: "Конспекты", href: "/" },
        { n: "02", label: "Объяснение", href: "#obyasnenie" },
        { n: "03", label: "Тест", href: "#test" },
      ]}
    >
      <NoteView
        note={{
          id: note.id,
          title: note.title,
          subject: note.subject,
          sourceText: note.sourceText,
          summary: note.summary,
          createdAt: note.createdAt.toISOString(),
          githubPath: note.githubPath,
        }}
        questions={qs.map((q) => ({ id: q.id, kind: q.kind as "cloze" | "boolean", prompt: q.prompt, options: q.options }))}
        history={history.map((h) => ({ id: h.id, score: h.score, total: h.total, createdAt: h.createdAt.toISOString() }))}
      />
    </Shell>
  );
}
