import Link from 'next/link';
import { Logo } from '@/components/logo';

const FEATURES = [
  { title: 'Your own money', body: 'Log income and spending in a couple of taps.' },
  { title: 'Clear insights', body: 'See where it goes, month by month and by category.' },
  { title: 'Split with friends', body: 'Share a group by link and settle up in the fewest payments.' },
];

export default function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-10">
      <Logo />
      <div className="mt-auto pt-16">
        <h1 className="text-[34px] leading-[1.1] font-semibold tracking-tight">Money, made simple.</h1>
        <p className="mt-3 text-[17px] text-ink-2">Track what you earn and spend, and split costs with friends without the awkward maths.</p>
        <ul className="mt-8 space-y-4">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" aria-hidden />
              <span>
                <span className="block font-medium">{f.title}</span>
                <span className="text-[15px] text-ink-2">{f.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <Link href="/sign-in" className="btn-primary mt-10 w-full">
          Continue with Google
        </Link>
        <p className="mt-3 text-center text-[13px] text-muted">Free. Works in your browser; add it to your home screen like an app.</p>
      </div>
    </main>
  );
}
