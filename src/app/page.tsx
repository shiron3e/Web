import { readProfile } from '@/server/auth';
import { toWorkspace } from '@/server/workspace';
import { StudyApp } from '@/components/study-app';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const profile = await readProfile();
  return <StudyApp initial={toWorkspace(profile)} />;
}
