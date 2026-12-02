import { Suspense } from 'react';
import { Nav, NavBar } from '@/components/nav';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto max-w-md px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28">{children}</main>
      <Suspense fallback={<NavBar current="" />}>
        <Nav />
      </Suspense>
    </>
  );
}
