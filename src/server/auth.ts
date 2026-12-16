import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { and, eq, gt, isNull, lt, notExists, sql } from 'drizzle-orm';
import { db } from '@/db';
import { profiles, sessions, type Profile } from '@/db/schema';
import { MAX_PROFILES, type Library } from '@/lib/study';

const derive = promisify(scrypt);
const COOKIE = 'kratko_session';
const DURATION = 30 * 24 * 60 * 60;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const createKey = () => randomBytes(32).toString('base64');

export class PublicError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function conflict(): never {
  throw new PublicError('Библиотека изменилась в другой вкладке. Обнови страницу.', 409);
}

export async function readProfile() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [result] = await db.select({ profile: profiles }).from(sessions)
    .innerJoin(profiles, eq(sessions.profileId, profiles.id))
    .where(and(eq(sessions.digest, digest(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return result?.profile ?? null;
}

export async function openSession(id: string | null, req: Request) {
  const jar = await cookies();
  const oldToken = jar.get(COOKIE)?.value;
  const token = randomBytes(32).toString('base64url');
  await db.transaction(async tx => {
    if (oldToken) await tx.delete(sessions).where(eq(sessions.digest, digest(oldToken)));
    await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await tx.delete(profiles).where(and(isNull(profiles.seat), lt(profiles.createdAt, new Date(Date.now() - DURATION * 1000)),
      notExists(tx.select({ id: sessions.digest }).from(sessions).where(eq(sessions.profileId, profiles.id)))));
    if (id) await tx.insert(sessions).values({ digest: digest(token), profileId: id, expiresAt: new Date(Date.now() + DURATION * 1000) });
  });
  const secure = req.headers.get('x-forwarded-proto')?.split(',')[0] === 'https' ||
    req.headers.get('origin')?.startsWith('https://') === true || new URL(req.url).protocol === 'https:';
  jar.set(COOKIE, id ? token : '', {
    httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', partitioned: secure,
    maxAge: id ? DURATION : 0, path: '/',
  });
}

function normalize(name: string) {
  if (typeof name !== 'string') throw new PublicError('Введи имя профиля.');
  const display = name.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\d][\p{L}\d ._-]{1,29}$/u.test(display) || display.toLowerCase() === 'гость') {
    throw new PublicError('Выбери имя от 2 до 30 символов: буквы, цифры, пробел, точка или дефис.');
  }
  return { name: display, login: display.toLowerCase() };
}

async function hashPassword(password: string) {
  if (typeof password !== 'string' || password.trim().length < 6 || password.length > 128) {
    throw new PublicError('Пароль должен содержать от 6 до 128 символов.');
  }
  const salt = randomBytes(18).toString('hex');
  const key = await derive(password, salt, 64) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}

const failures = new Map<string, { until: number; count: number }>();
async function verify(login: string, password: string, stored: string | null) {
  const now = Date.now();
  for (const [k, attempt] of failures) if (attempt.until < now) failures.delete(k);
  const tries = failures.get(login) ?? { until: now + 120_000, count: 0 };
  if (tries.count >= 10 || failures.size > 2000) throw new PublicError('Слишком много попыток. Повтори через пару минут.', 429);
  if (typeof password !== 'string' || password.length > 128) throw new PublicError('Введи пароль.');
  const [salt, hash] = stored?.split(':') ?? [createKey(), ''];
  const key = await derive(password, salt, 64) as Buffer;
  if (!stored || !timingSafeEqual(key, Buffer.from(hash, 'hex'))) {
    tries.count++;
    failures.set(login, tries);
    throw new PublicError('Не удалось войти. Проверь имя и пароль.', 401);
  }
  failures.delete(login);
}

export async function signIn(name: string, password: string) {
  const { login } = normalize(name);
  const [profile] = await db.select().from(profiles).where(eq(profiles.login, login)).limit(1);
  await verify(login, password, profile?.passwordHash ?? null);
  return profile;
}

export async function signUp(name: string, password: string, library: Library, guest: Profile | null) {
  const normalized = normalize(name);
  const passwordHash = await hashPassword(password);
  return db.transaction(async tx => {
    // Allocate a seat and enforce the four-profile limit even on simultaneous registrations.
    await tx.execute(sql`select pg_advisory_xact_lock(72190344)`);
    const users = await tx.select({ seat: profiles.seat, login: profiles.login }).from(profiles).where(sql`${profiles.seat} is not null`);
    if (users.some(u => u.login === normalized.login)) throw new PublicError('Это имя уже занято. Выбери другое или войди.');
    const seat = Array.from({ length: MAX_PROFILES }, (_, i) => i + 1).find(n => !users.some(u => u.seat === n));
    if (!seat) throw new PublicError('Все четыре профиля уже созданы. Войди в свой профиль.');
    const [member] = await tx.insert(profiles).values({ ...normalized, passwordHash, library, seat, vaultKey: createKey() }).returning();
    if (guest && !guest.seat) {
      const rows = await tx.delete(profiles).where(and(eq(profiles.id, guest.id), eq(profiles.revision, guest.revision), isNull(profiles.seat))).returning({ id: profiles.id });
      if (!rows.length) conflict();
    }
    return member;
  });
}

export async function changePassword(profile: Profile, password: string, newPassword: string) {
  if (!profile.login) throw new PublicError('Сначала войди в профиль.');
  await verify(profile.login, password, profile.passwordHash);
  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async tx => {
    await tx.update(profiles).set({ passwordHash }).where(eq(profiles.id, profile.id));
    await tx.delete(sessions).where(eq(sessions.profileId, profile.id));
  });
}
