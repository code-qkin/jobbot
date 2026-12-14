import { authenticated } from '../../../lib/auth';
import { researchCompany } from '../../../lib/company-research';

export async function GET(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  const url = new URL(request.url);
  const company = (url.searchParams.get('company') ?? '').trim().slice(0, 160);
  const domain = (url.searchParams.get('domain') ?? '').trim().slice(0, 240);
  if (!company) return Response.json({ error: 'Company is required' }, { status: 400 });
  return Response.json(await researchCompany(company, domain || undefined), { headers: { 'Cache-Control': 'no-store' } });
}
