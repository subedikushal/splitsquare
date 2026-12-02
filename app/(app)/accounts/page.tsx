import { redirect } from 'next/navigation';

/** Cards are managed on the profile page now. */
export default function AccountsPage() {
  redirect('/profile#cards');
}
