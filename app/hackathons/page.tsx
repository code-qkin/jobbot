import Login from '../login';
import { authenticated } from '../../lib/auth';
import Dashboard from '../dashboard';
import { listOpportunities } from '../../lib/opportunity-queue';
import { loadDashboardInitial } from '../../lib/dashboard-loader';
export const dynamic = 'force-dynamic';
export default async function HackathonsPage() { if (!await authenticated()) return <Login configured={Boolean(process.env.OWNER_PASSWORD_HASH && process.env.SESSION_SECRET)} />; return <Dashboard initialPage="hackathons" initial={{ ...(await loadDashboardInitial()), opportunities: listOpportunities(), watchlist: [] }} />; }
