import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { profiles, type Profile } from '@/db/schema';
import { analyze } from '@/lib/analyze';
import { validPageMap } from '@/lib/document-text';
import { initialLibrary } from '@/lib/examples';
import { MAX_NOTES, MAX_SOURCE, type ActionResult, type Command, type Library, type Note, type NoteInput, type Workspace } from '@/lib/study';
import { changePassword, conflict, createKey, openSession, PublicError, readProfile, signIn, signUp } from './auth';
import { githubConfigured, syncLibrary } from './github';
import { quizVersion, recordAttempt, type Submission } from './quiz-results';

export function toWorkspace(profile: Profile | null): Workspace {
  const guest = !profile?.seat;
  const library = profile?.library ?? initialLibrary();
  return {
    ...library,
    quizVersions: Object.fromEntries(library.notes.map(note => [note.id, quizVersion(note)])),
    profile: { id: profile?.id ?? null, name: profile?.name ?? 'Гость', guest },
    revision: profile?.revision ?? 0,
    github: !githubConfigured() ? 'disabled' : guest ? 'available' : profile?.githubRevision === profile?.revision ? 'synced' : 'pending',
    openAI: Boolean(process.env.OPENAI_API_KEY) && !guest,
    inviteRequired: Boolean(process.env.STUDY_INVITE_CODE),
  };
}

function noteInput(input: NoteInput): NoteInput {
  if (typeof input.title !== 'string' || typeof input.subject !== 'string' || typeof input.source !== 'string') throw new PublicError('Проверь данные конспекта.');
  const title = input.title.trim().replace(/\s+/g, ' ');
  const subject = input.subject.trim().replace(/\s+/g, ' ');
  const source = input.source.trim();
  if (title.length > 90 || subject.length > 35 || (title + subject + source).includes('\u0000')) throw new PublicError('Проверь название, предмет и текст конспекта.');
  if (source.length < 12 || !/\p{L}/u.test(source)) throw new PublicError('Добавь хотя бы одно предложение с фактами по теме.');
  if (source.length > MAX_SOURCE) throw new PublicError('Сократи текст до 60 000 символов.');
  return { title, subject, source };
}

function withoutExamples(value: Library) {
  const notes = value.notes.filter(n => n.engine !== 'example');
  return { notes, attempts: value.attempts.filter(a => notes.some(n => n.id === a.noteId)) };
}

async function store(profile: Profile | null, library: Library, req: Request) {
  if (!profile) {
    const [created] = await db.insert(profiles).values({ library, vaultKey: createKey(), revision: 1 }).returning();
    await openSession(created.id, req);
    return created;
  }
  const [updated] = await db.update(profiles).set({ library, revision: profile.revision + 1 })
    .where(and(eq(profiles.id, profile.id), eq(profiles.revision, profile.revision))).returning();
  if (!updated) conflict();
  return syncLibrary(updated);
}

async function submitQuiz(req: Request, current: Profile | null, revision: number, cmd: Submission): Promise<ActionResult> {
  function append(library: Library, latestRevision: number) {
    const result = recordAttempt(library, cmd, latestRevision === revision);
    if (!result.ok) throw new PublicError(result.message, result.status);
    return result;
  }

  if (!current) {
    const { library, attemptId } = append(initialLibrary(), 0);
    return { workspace: toWorkspace(await store(null, library, req)), attemptId };
  }

  // A test is append-only. Lock and read the latest copy before appending, so
  // two open tabs cannot overwrite each other's results or other library edits.
  const saved = await db.transaction(async tx => {
    const [latest] = await tx.select().from(profiles).where(eq(profiles.id, current.id)).for('update');
    if (!latest) conflict();
    const { library, attemptId } = append(latest.library, latest.revision);
    if (library === latest.library) return { profile: latest, attemptId, changed: false };
    const [profile] = await tx.update(profiles).set({ library, revision: latest.revision + 1 })
      .where(eq(profiles.id, latest.id)).returning();
    return { profile, attemptId, changed: true };
  });
  const profile = saved.changed ? await syncLibrary(saved.profile) : saved.profile;
  return { workspace: toWorkspace(profile), attemptId: saved.attemptId };
}

export async function runCommand(req: Request, actor: string | null, revision: number, cmd: Command): Promise<ActionResult> {
  const current = await readProfile();
  if (!cmd || typeof cmd.type !== 'string') throw new PublicError('Неизвестное действие.');
  // A previously anonymous tab may share a newly established guest cookie.
  // Never transfer attempts to another account or accept a missing profile cookie.
  const initialGuestQuiz = actor === null && current?.seat === null && cmd.type === 'submit' &&
    !!cmd.quizVersion && current.library.notes.some(n => n.id === cmd.id && n.engine === 'example');
  if ((current?.id ?? null) !== actor && !initialGuestQuiz) throw new PublicError('Сеанс изменился. Обнови страницу, чтобы продолжить.', 409);
  if (cmd.type === 'submit') return submitQuiz(req, current, revision, cmd);
  if (cmd.type === 'logout') {
    await openSession(null, req);
    return { workspace: toWorkspace(null) };
  }
  if (cmd.type === 'login') {
    const member = await signIn(cmd.name, cmd.password);
    await openSession(member.id, req);
    return { workspace: toWorkspace(await syncLibrary(member)) };
  }
  if ((current?.revision ?? 0) !== revision) conflict();
  const library = current?.library ?? initialLibrary();
  if (cmd.type === 'signup') {
    if (current?.seat) throw new PublicError('Сначала выйди из текущего профиля.');
    if (process.env.STUDY_INVITE_CODE && cmd.invite !== process.env.STUDY_INVITE_CODE) throw new PublicError('Неверный код приглашения.', 403);
    const member = await signUp(cmd.name, cmd.password, cmd.keepExamples ? library : withoutExamples(library), current);
    await openSession(member.id, req);
    return { workspace: toWorkspace(await syncLibrary(member)) };
  }
  if (cmd.type === 'password') {
    if (!current?.seat) throw new PublicError('Войди в профиль.');
    await changePassword(current, cmd.password, cmd.newPassword);
    await openSession(current.id, req);
    return { workspace: toWorkspace(current) };
  }
  if (cmd.type === 'sync') {
    if (!current?.seat || !githubConfigured()) throw new PublicError('Синхронизация недоступна.');
    return { workspace: toWorkspace(await syncLibrary(current)) };
  }
  const existing = library.notes.find(n => n.id === cmd.id);
  if (!existing && (cmd.type !== 'save' || cmd.id)) throw new PublicError('Такого конспекта нет в твоей библиотеке.', 404);
  let noteId: string | undefined;
  if (cmd.type === 'save') {
    const input = noteInput(cmd);
    if (!existing && library.notes.length >= MAX_NOTES) throw new PublicError('В библиотеке уже 100 конспектов. Удали ненужные, чтобы добавить новый.');
    noteId = existing?.id ?? randomUUID();
    const unchanged = existing && existing.source === input.source;
    const analysis = unchanged ? { ...existing, title: input.title || existing.title, subject: input.subject || existing.subject } : await analyze(input, !!current?.seat);
    if (!analysis.questions.length) throw new PublicError('Не получилось выделить вопросы. Добавь несколько полных предложений с фактами.');
    const pdfPages = validPageMap(input.source, cmd.pdfPages) ? cmd.pdfPages.map(({ number, start }) => ({ number, start })) : undefined;
    const note: Note = {
      ...analysis, pdfPages, id: noteId, source: input.source, favorite: existing?.favorite ?? false, updatedAt: Date.now(),
    };
    library.notes = [note, ...library.notes.filter(n => n.id !== note.id)];
    if (!unchanged) library.attempts = library.attempts.filter(a => a.noteId !== note.id);
  } else if (cmd.type === 'favorite' && existing) {
    existing.favorite = !existing.favorite;
  } else if (cmd.type === 'delete' && existing) {
    library.notes = library.notes.filter(n => n.id !== cmd.id);
    library.attempts = library.attempts.filter(a => a.noteId !== cmd.id);
  } else {
    throw new PublicError('Неизвестное действие.');
  }
  return { workspace: toWorkspace(await store(current, library, req)), noteId };
}
