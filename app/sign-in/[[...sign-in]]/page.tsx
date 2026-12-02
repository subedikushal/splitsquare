import { Suspense } from 'react';
import { SignIn } from '@clerk/nextjs';
import { Logo } from '@/components/logo';

export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-10">
      <Logo />
      <Suspense fallback={<div className="h-96 w-full max-w-[25rem] animate-pulse rounded-2xl bg-surface-2" />}>
        <SignIn fallbackRedirectUrl="/home" signUpFallbackRedirectUrl="/home" />
      </Suspense>
    </main>
  );
}
