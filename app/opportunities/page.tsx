import Dashboard from '../dashboard';
import Login from '../login';
import { authenticated } from '../../lib/auth';
import { listOpportunities } from '../../lib/opportunity-queue';
import { loadDashboardInitial } from '../../lib/dashboard-loader';

export default async function OpportunitiesPage() {
  if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />;
  return <Dashboard initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities() }} initialPage="opportunities" />;
}
