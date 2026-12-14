import { authenticated } from '../../lib/auth';
import { loadDashboardInitial } from '../../lib/dashboard-loader';
import Dashboard from '../dashboard';
import Login from '../login';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />;
  return <Dashboard initialPage="inbox" initial={await loadDashboardInitial()} />;
}
