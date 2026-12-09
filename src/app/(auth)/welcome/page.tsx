// Ensure the signed-in user has a DB account, then continue — done server-side
// so there is no client-side "syncing…" screen or polling pause.
import { redirect } from 'next/navigation';
import { nanoid } from 'nanoid';
import { db } from '@/server/db';
import { accounts } from '@/server/db/schema';
import { getServerSession } from '@/lib/session';

export default async function WelcomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/sign-in');
  }

  const existing = await db.query.accounts.findFirst({
    where: (accounts, { eq }) => eq(accounts.externalId, session.user.id)
  });

  if (!existing) {
    await db
      .insert(accounts)
      .values({
        id: nanoid(),
        externalId: session.user.id,
        email: session.user.email ?? ''
      })
      // externalId is unique — ignore a race where a parallel request won.
      .onConflictDoNothing({ target: accounts.externalId });
  }

  redirect('/dashboard/profile');
}
