import { authenticated, sameOrigin } from '../../../../lib/auth';
import { listOpportunities } from '../../../../lib/opportunity-queue';
import { listCandidateFacts } from '../../../../lib/candidate-facts';
import { matchOpportunity } from '../../../../lib/matching';
import { commitAiWork, groqProvider, reserveAiWork, failAiWork } from '../../../../lib/ai-runtime';

export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const body = await request.json().catch(() => null); const item = typeof body?.id === 'string' ? listOpportunities().find(opportunity => opportunity.id === body.id) : null;
  if (!item) return Response.json({ error: 'Opportunity not found' }, { status: 404 });
  const facts = listCandidateFacts(); const deterministic = matchOpportunity(item, facts);
  if (!process.env.GROQ_API_KEY || !process.env.GROQ_MODEL) return Response.json({ source: 'deterministic', ...deterministic });
  const reservation = reserveAiWork({ provider: 'groq', kind: 'generation', model: process.env.GROQ_MODEL, operation: 'opportunity_match_explanation', payload: { opportunity: item, facts: facts.filter(fact => fact.state === 'confirmed') } });
  if (reservation.cached) return Response.json({ source: 'cache', explanation: reservation.cached, ...deterministic });
  if (!reservation.reservation) return Response.json({ source: 'deterministic', ...deterministic });
  try { const explanation = await groqProvider().generateJSON<{ summary: string; strengths: string[]; gaps: string[] }>(JSON.stringify({ opportunity: { title: item.title, company: item.company, description: item.descriptionText?.slice(0, 8000) }, confirmedFacts: facts.filter(fact => fact.state === 'confirmed').map(fact => ({ id: fact.id, label: fact.label, value: fact.value })) })); commitAiWork(reservation.reservation.id, explanation, { inputUnits: 0, outputUnits: 0 }); return Response.json({ source: 'groq', explanation, ...deterministic }); } catch (error) { failAiWork(reservation.reservation.id, error instanceof Error ? error.message : 'Groq request failed'); return Response.json({ source: 'deterministic', ...deterministic }); }
}
