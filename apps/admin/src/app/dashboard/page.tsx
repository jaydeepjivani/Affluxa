import { redirect } from 'next/navigation';
import { signOut } from '@/app/auth/actions';
import { requireAdminSession } from '@/lib/auth/session';
import styles from '../auth.module.css';

export default async function DashboardPage() {
  try {
    const profile = await requireAdminSession();
    return (
      <main className={styles.shell}>
        <section className={styles.panel}>
          <p className={styles.brand}>AFFLUXA</p>
          <h1>Admin dashboard</h1>
          <p className={styles.lede}>
            Signed in as {profile.display_name || profile.email || profile.id} (
            {profile.role}).
          </p>
          <form action={signOut}>
            <button type="submit">Sign out</button>
          </form>
        </section>
      </main>
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    if (message === 'FORBIDDEN' || message === 'INACTIVE') {
      redirect('/login?error=forbidden');
    }
    throw error;
  }
}
