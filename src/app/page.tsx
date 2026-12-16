import { redirect } from "next/navigation";
import { desc, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { notes, questions, attempts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { Shell } from "@/components/shell";
import Dashboard from "@/components/dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeed();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const noteRows = await db
    .select()
    .from(notes)
    .where(eq(notes.userId, user.id))
    .orderBy(desc(notes.createdAt));

  const qCounts = await db.select({ noteId: questions.noteId, c: count() }).from(questions).groupBy(questions.noteId);
  const qMap = new Map(qCounts.map((q) => [q.noteId, q.c]));

  const attemptRows = await db
    .select()
    .from(attempts)
    .where(eq(attempts.userId, user.id))
    .orderBy(desc(attempts.createdAt));

  const best = new Map<number, { score: number; total: number; at: string }>();
  for (const a of attemptRows) {
    const cur = best.get(a.noteId);
    if (!cur || a.score / Math.max(a.total, 1) > cur.score / Math.max(cur.total, 1)) {
      best.set(a.noteId, { score: a.score, total: a.total, at: a.createdAt.toISOString() });
    }
  }

  const items = noteRows.map((n) => ({
    id: n.id,
    title: n.title,
    subject: n.subject,
    createdAt: n.createdAt.toISOString(),
    words: n.summary?.stats.words || 0,
    terms: (n.summary?.terms || []).length,
    questions: qMap.get(n.id) || 0,
    best: best.get(n.id) || null,
    githubPath: n.githubPath,
    attempts: attemptRows.filter((a) => a.noteId === n.id).length,
  }));

  return (
    <Shell
      fullName={user.fullName}
      username={user.username}
      items={[
        { n: "01", label: "Конспекты", href: "#konspety" },
        { n: "02", label: "Новый", href: "#novyy" },
        { n: "03", label: "Хранилище", href: "#hranilishche" },
      ]}
    >
      <Dashboard notes={items} fullName={user.fullName} attemptsTotal={attemptRows.length} />
    </Shell>
  );
}
