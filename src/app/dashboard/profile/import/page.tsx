import { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import PageContainer from '@/components/layout/page-container';
import { ResumeImport } from '@/features/profile/components/resume-import';

export const metadata: Metadata = {
  title: 'Import Resume | CVTailor',
  description: 'Import your resume to create a profile in seconds.'
};

export default function ImportProfilePage() {
  return (
    <PageContainer scrollable>
      <div className='mx-auto w-full max-w-2xl'>
        <Link
          href='/dashboard/profile'
          className='text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-2 text-sm'
        >
          <ArrowLeft className='size-4' /> Back to profiles
        </Link>
        <h1 className='text-2xl font-semibold tracking-tight'>
          Import your resume
        </h1>
        <p className='text-muted-foreground mt-1 mb-6 text-sm'>
          We&apos;ll pull out every section — experience, education, skills,
          projects, certifications — and show it to you for review before
          anything is saved.
        </p>
        <ResumeImport />
      </div>
    </PageContainer>
  );
}
