import { authenticated } from '../lib/auth';
import { loadDashboardInitial } from '../lib/dashboard-loader';
import Dashboard from './dashboard';
import Login from './login';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ section?: string; gmailError?: string }> }) {
  if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />;
  const params = await searchParams;
  return <Dashboard initialPage={params.section === 'settings' ? 'settings' : 'overview'} gmailError={params.gmailError} initial={await loadDashboardInitial()} />;
}
