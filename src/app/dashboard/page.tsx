import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Dashboard | CVTailor',
  description:
    'Manage your resumes and profiles in one place. Create, edit, and track your job applications.',
  openGraph: {
    title: 'Dashboard | CVTailor',
    description:
      'Manage your resumes and profiles in one place. Create, edit, and track your job applications.'
  },
  twitter: {
    title: 'Dashboard | CVTailor',
    description:
      'Manage your resumes and profiles in one place. Create, edit, and track your job applications.'
  }
};

export default async function Dashboard() {
  const session = await getServerSession();

  if (!session) {
    redirect('/sign-in');
  }

  redirect('/dashboard/profile');
}
