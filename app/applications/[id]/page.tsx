import { notFound } from 'next/navigation';
import { authenticated } from '../../../lib/auth';
import { listOpportunities } from '../../../lib/opportunity-queue';
import { listProjects } from '../../../lib/project-queue';
import { listApplications } from '../../../lib/applications';
import { listWatchlist, findActiveWatchForSource } from '../../../lib/watchlist';
import { loadDashboardInitial } from '../../../lib/dashboard-loader';
import Dashboard from '../../dashboard';
import Login from '../../login';

export const dynamic = 'force-dynamic';
export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />;
  const { id } = await params; const opportunity = listOpportunities().find(item => item.id === id); if (!opportunity) return notFound();
  return <Dashboard initialPage="applications" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities(), applications: listApplications(), projects: listProjects(), watchlist: listWatchlist() }} applicationDetail={{ source: opportunity, watch: findActiveWatchForSource('opportunity', id) ?? undefined }} />;
}
