import { authenticated } from '../../lib/auth';
import Dashboard from '../dashboard';
import Login from '../login';
import { loadDashboardInitial } from '../../lib/dashboard-loader';

export const dynamic = 'force-dynamic';

export default async function PreparationPage() {
  if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />;
  return <Dashboard initialPage="preparation" initial={await loadDashboardInitial()} />;
}
