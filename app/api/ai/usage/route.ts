import { authenticated } from '../../../../lib/auth';
import { aiUsageSummary } from '../../../../lib/ai-runtime';
export async function GET() { if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 }); return Response.json(aiUsageSummary(), { headers: { 'Cache-Control': 'no-store' } }); }
