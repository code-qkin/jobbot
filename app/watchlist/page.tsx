import Login from '../login';
import { authenticated } from '../../lib/auth';
import { listOpportunities } from '../../lib/opportunity-queue';
import { listProjects } from '../../lib/project-queue';
import { listWatchlist } from '../../lib/watchlist';
import Dashboard from '../dashboard';
import { loadDashboardInitial } from '../../lib/dashboard-loader';
export const dynamic = 'force-dynamic';
export default async function WatchlistPage() { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; return <Dashboard initialPage="watchlist" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities(), projects: listProjects(), watchlist: listWatchlist() }} />; }
