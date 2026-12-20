import { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import PageContainer from '@/components/layout/page-container';
import { Skeleton } from '@/components/ui/skeleton';
import CreateProfileContent from '@/features/profile/components/create-profile-content';

export const metadata: Metadata = {
  title: 'New Profile | CVTailor',
  description:
    'Create a new profile with your experience, education, skills and projects.'
};

export default function CreateProfilePage() {
  return (
    <PageContainer scrollable>
      <div className='mx-auto w-full max-w-4xl'>
        <Link
          href='/dashboard/profile'
          className='text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-2 text-sm'
        >
          <ArrowLeft className='size-4' /> Back to profiles
        </Link>
        <h1 className='mb-6 text-2xl font-semibold tracking-tight'>
          New profile
        </h1>
        {/* useSearchParams needs a Suspense boundary. */}
        <Suspense fallback={<Skeleton className='h-[500px] w-full' />}>
          <CreateProfileContent />
        </Suspense>
      </div>
    </PageContainer>
  );
}
