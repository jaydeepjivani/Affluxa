import { redirect } from 'next/navigation';
import { currentUserKind } from '@/lib/auth/current-home';
import { homeFor } from '@/lib/auth/home-route';

/** Sends each signed-in user to their own home (admin console or affiliate portal). */
export default async function HomePage() {
  const { signedIn, kind } = await currentUserKind();
  if (!signedIn) redirect('/login');
  if (!kind) redirect('/login?error=forbidden');
  redirect(homeFor(kind));
}
