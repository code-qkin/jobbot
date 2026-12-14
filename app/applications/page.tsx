import { authenticated } from '../../lib/auth';
import { listApplications } from '../../lib/applications';
import Dashboard from '../dashboard';
import Login from '../login';
import { listOpportunities } from '../../lib/opportunity-queue';
import { listProjects } from '../../lib/project-queue';
import { loadDashboardInitial } from '../../lib/dashboard-loader';
import { listWatchlist } from '../../lib/watchlist';
export const dynamic = 'force-dynamic';
export default async function ApplicationsPage() { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; return <Dashboard initialPage="applications" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities(), applications: listApplications(), projects: listProjects(), watchlist: listWatchlist() }} />; }
