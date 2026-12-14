import Dashboard from '../dashboard';
import Login from '../login';
import { authenticated } from '../../lib/auth';
import { listOpportunities } from '../../lib/opportunity-queue';
import { listProjects } from '../../lib/project-queue';
import { filterEarlyProjects } from '../../lib/project-qualifier';
import { loadDashboardInitial } from '../../lib/dashboard-loader';
export const dynamic = 'force-dynamic';
export default async function ProjectsPage() { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; return <Dashboard initialPage="projects" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities(), projects: filterEarlyProjects(listProjects()) }} />; }
