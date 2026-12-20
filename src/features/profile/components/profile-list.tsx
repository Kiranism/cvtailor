'use client';

import Link from 'next/link';
import {
  Briefcase,
  FileUp,
  GraduationCap,
  MapPin,
  PlusCircle
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfiles } from '../api';
import { ProfileDeleteButton } from './profile-delete-button';

const tileClass =
  'from-sidebar/60 to-sidebar hover:border-primary focus-visible:border-ring focus-visible:ring-ring/50 flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-gradient-to-br p-6 text-center transition-colors outline-none focus-visible:ring-[3px] sm:p-8';

export default function ProfileList() {
  const { data: profiles, isLoading } = useProfiles();

  if (isLoading) {
    return <Skeleton className='h-[400px] w-full' />;
  }

  return (
    <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3'>
      <Link href='/dashboard/profile/import' className={tileClass}>
        <FileUp className='size-9' />
        <span className='text-sm font-medium'>Import resume</span>
        <span className='text-muted-foreground text-xs'>
          PDF, DOCX or pasted text — review before saving
        </span>
      </Link>

      <Link href='/dashboard/profile/create' className={tileClass}>
        <PlusCircle className='size-9' />
        <span className='text-sm font-medium'>Create from scratch</span>
        <span className='text-muted-foreground text-xs'>
          Fill in your details by hand
        </span>
      </Link>

      {profiles?.map((profile) => {
        const location = [profile.city, profile.country]
          .filter(Boolean)
          .join(', ');
        return (
          <Card
            key={profile.id}
            className='from-sidebar/60 to-sidebar hover:border-primary focus-within:border-ring relative bg-gradient-to-br transition-colors'
          >
            <CardHeader>
              <div className='flex items-start justify-between gap-2'>
                <div className='min-w-0'>
                  <CardTitle className='truncate'>
                    {/* Stretched link: the whole card is clickable, and it is
                        a real link for keyboard + screen-reader users. */}
                    <Link
                      href={`/dashboard/profile/edit/${profile.id}`}
                      className='outline-none after:absolute after:inset-0 after:content-[""]'
                    >
                      {[profile.firstname, profile.lastname]
                        .filter(Boolean)
                        .join(' ') || 'Untitled profile'}
                    </Link>
                  </CardTitle>
                  <CardDescription className='truncate'>
                    {profile.headline || profile.email || '—'}
                  </CardDescription>
                </div>
                <div className='relative z-10'>
                  <ProfileDeleteButton profileId={profile.id} />
                </div>
              </div>
            </CardHeader>
            <CardContent className='text-muted-foreground flex flex-col gap-1.5 text-sm'>
              {location && (
                <span className='flex items-center gap-2'>
                  <MapPin className='size-4' /> {location}
                </span>
              )}
              <span className='flex items-center gap-2'>
                <Briefcase className='size-4' /> {profile.jobs?.length ?? 0}{' '}
                {profile.jobs?.length === 1 ? 'role' : 'roles'}
              </span>
              <span className='flex items-center gap-2'>
                <GraduationCap className='size-4' />{' '}
                {profile.educations?.length ?? 0} education
              </span>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
