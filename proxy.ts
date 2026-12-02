import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isPublic = createRouteMatcher(['/', '/sign-in(.*)', '/manifest.webmanifest', '/offline', '/api/cron(.*)']);

export default clerkMiddleware(async (auth, req) => {
  if (req.nextUrl.pathname === '/') {
    const { userId } = await auth();
    if (userId) return NextResponse.redirect(new URL('/home', req.url));
  }
  if (!isPublic(req)) await auth.protect();
  return NextResponse.next();
});

export const config = {
  matcher: [
    '/((?!_next|sw\\.js|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|txt|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
