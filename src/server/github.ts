import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { profiles, type Profile } from '@/db/schema';
import type { Library } from '@/lib/study';

function repoSlug() {
  const value = process.env.GITHUB_REPO?.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '');
  return value && /^[a-z0-9][a-z0-9-]*\/[a-z0-9_-][a-z0-9_.-]*$/i.test(value) ? value : undefined;
}
export const githubConfigured = () => Boolean(repoSlug() && process.env.GITHUB_TOKEN);

type Snapshot = { revision: number; library: Library };

// Per-profile AES-GCM key is kept in PostgreSQL only. The file and commit message contain no credentials or names.
function seal(profile: Profile) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(profile.vaultKey, 'base64'), iv);
  cipher.setAAD(Buffer.from(profile.id));
  const compressed = gzipSync(JSON.stringify({ revision: profile.revision, library: profile.library }));
  const content = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const data = Buffer.from(JSON.stringify({ format: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: content.toString('base64') }));
  if (data.length > 990_000) throw new Error('GitHub snapshot size exceeded');
  return data.toString('base64');
}

function unseal(profile: Profile, encoded: string): Snapshot {
  const blob = JSON.parse(Buffer.from(encoded, 'base64').toString());
  if (blob.format !== 1) throw new Error('Unknown format');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(profile.vaultKey, 'base64'), Buffer.from(blob.iv, 'base64'));
  decipher.setAAD(Buffer.from(profile.id));
  decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));
  const body = Buffer.concat([decipher.update(Buffer.from(blob.data, 'base64')), decipher.final()]);
  return JSON.parse(gunzipSync(body, { maxOutputLength: 16_000_000 }).toString('utf8'));
}

async function github(path: string, body?: object) {
  return fetch(`https://api.github.com/repos/${repoSlug()}${path}`, {
    method: body ? 'PUT' : 'GET', body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500),
    headers: {
      Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json', 'User-Agent': 'Kratko-study', 'X-GitHub-Api-Version': '2022-11-28',
    },
  });
}

// Pull if GitHub holds a more recent authenticated document. Otherwise push the local
// revision with GitHub's compare-and-swap SHA. Outages never roll back a local edit.
export async function syncLibrary(profile: Profile): Promise<Profile> {
  if (!profile.seat || !githubConfigured()) return profile;
  const condition = and(eq(profiles.id, profile.id), eq(profiles.revision, profile.revision));
  try {
    const repo = await github('');
    if (!repo.ok || (await repo.json()).private !== true) throw new Error('Private repository required');
    const path = `/contents/kratko/${profile.id}.json`;
    const read = await github(path);
    if (!read.ok && read.status !== 404) throw new Error('Cannot read repository');
    const file = read.ok ? await read.json() as { content: string; sha: string } : null;
    const remote = file ? unseal(profile, file.content) : null;
    if (remote && remote.revision > profile.revision) {
      const [updated] = await db.update(profiles).set({ library: remote.library, revision: remote.revision, githubRevision: remote.revision }).where(condition).returning();
      return updated ?? profile;
    }
    if (!remote || remote.revision < profile.revision) {
      const write = await github(path, {
        message: `Kratko: library revision ${profile.revision}`, content: seal(profile), sha: file?.sha,
      });
      if (!write.ok) throw new Error('Cannot write repository');
    }
    const [synced] = await db.update(profiles).set({ githubRevision: profile.revision }).where(condition).returning();
    return synced ?? profile;
  } catch {
    if (profile.githubRevision === profile.revision) await db.update(profiles).set({ githubRevision: -1 }).where(condition);
    return { ...profile, githubRevision: -1 };
  }
}
