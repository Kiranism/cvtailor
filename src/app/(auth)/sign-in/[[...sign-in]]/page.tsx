import { GoogleSignInButton } from '@/features/auth/components/google-sign-in-button';
import { Icons } from '@/components/icons';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In | CVTailor',
  description: 'Sign in to CVTailor to build and manage your AI resumes.'
};

export default function Page() {
  return (
    <div className='flex min-h-screen items-center justify-center p-4'>
      <div className='w-full max-w-sm space-y-8'>
        <div className='flex flex-col items-center space-y-3 text-center'>
          <div className='bg-primary text-primary-foreground flex aspect-square size-11 items-center justify-center rounded-lg'>
            <Icons.resume className='size-6' />
          </div>
          <div className='space-y-1'>
            <h1 className='text-2xl font-semibold tracking-tight'>
              Welcome back
            </h1>
            <p className='text-muted-foreground text-sm'>
              Sign in to CVTailor to continue
            </p>
          </div>
        </div>

        <GoogleSignInButton />

        <p className='text-muted-foreground px-6 text-center text-xs'>
          By continuing, you agree to our Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
}
