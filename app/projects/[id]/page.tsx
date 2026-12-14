import { notFound } from 'next/navigation';
import Login from '../../login';
import { authenticated } from '../../../lib/auth';
import { listProjects } from '../../../lib/project-queue';
import { filterEarlyProjects } from '../../../lib/project-qualifier';
import { listWatchlist } from '../../../lib/watchlist';
import Dashboard from '../../dashboard';
import { loadDashboardInitial } from '../../../lib/dashboard-loader';
export const dynamic = 'force-dynamic';
export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; const { id } = await params; const project = filterEarlyProjects(listProjects()).find(item => item.id === id); if (!project) return notFound(); return <Dashboard initialPage="projects" initial={{ ...(await loadDashboardInitial()), opportunities: [], projects: filterEarlyProjects(listProjects()) }} projectDetail={{ source: project, watch: listWatchlist().find(item => item.sourceKind === 'project' && item.sourceId === id) }} />; }
