import { notFound } from 'next/navigation';
import Login from '../../login';
import { authenticated } from '../../../lib/auth';
import { listOpportunities } from '../../../lib/opportunity-queue';
import { listWatchlist } from '../../../lib/watchlist';
import Dashboard from '../../dashboard';
import { loadDashboardInitial } from '../../../lib/dashboard-loader';
export const dynamic = 'force-dynamic';
export default async function OpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; const { id } = await params; const opportunity = listOpportunities().find(item => item.id === id); if (!opportunity) return notFound(); return <Dashboard initialPage="opportunities" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities() }} opportunityDetail={{ source: opportunity, watch: listWatchlist().find(item => item.sourceKind === 'opportunity' && item.sourceId === id) }} />; }
