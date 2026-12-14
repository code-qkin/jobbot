import { createHash } from 'node:crypto';
import type { ApplicationBrief } from './application-prep.ts';
import type { CandidateFact } from './candidate-facts.ts';
import { commitAiWork, failAiWork, groqProvider, reserveAiWork } from './ai-runtime.ts';
export type TailoredCv = { version: string; content: string; sha256: string; createdAt: string; sourceFactIds: string[] };
function fallbackContent(brief: ApplicationBrief, facts: CandidateFact[]) { const confirmed = facts.filter(fact => fact.state === 'confirmed'); return [`${brief.opportunity.title.toUpperCase()}`, brief.opportunity.company, '', 'PROFESSIONAL PROFILE', brief.cvGuidance, '', 'CORE SKILLS', confirmed.filter(fact => fact.kind === 'skill').map(fact => `${fact.label} — ${fact.value}`).join('\n') || 'No confirmed skills recorded.', '', 'ROLE ALIGNMENT', ...brief.coverLetterOutline.map(note => note), '', 'DOCUMENT NOTE', 'This tailored CV uses confirmed profile facts only. Review every section before approval.'].join('\n'); }
export async function buildTailoredCv(brief: ApplicationBrief, facts: CandidateFact[]): Promise<TailoredCv> {
  const confirmed = facts.filter(fact => fact.state === 'confirmed'); const sourceFactIds = confirmed.map(fact => fact.id); const fallback = fallbackContent(brief, facts);
  let content = fallback;
  if (process.env.GROQ_API_KEY && process.env.GROQ_MODEL) {
    let reservation: ReturnType<typeof reserveAiWork> | null = null;
    try { reservation = reserveAiWork({ provider: 'groq', kind: 'generation', model: process.env.GROQ_MODEL, operation: 'tailored_cv', payload: { brief, sourceFactIds } }); } catch { reservation = null; }
    if (typeof reservation?.cached === 'string') content = reservation.cached;
    else if (reservation?.reservation) {
      try { const result = await groqProvider().generateJSON<{ content: string }>(JSON.stringify({ task: 'Create a tailored plain-text CV for this role.', rules: ['Use only the supplied confirmed facts.', 'Do not invent employers, dates, metrics, degrees, certifications, or experience.', 'Use clear professional sections and plain text, without markdown symbols.', 'Focus the summary and skills on the role requirements.'], role: brief.opportunity, confirmedFacts: confirmed.map(fact => ({ label: fact.label, value: fact.value })) })); if (typeof result.content === 'string' && result.content.trim().length >= 80 && result.content.length <= 100000) { content = result.content.trim(); commitAiWork(reservation.reservation.id, content, { inputUnits: 0, outputUnits: 0 }); } else failAiWork(reservation.reservation.id, 'Groq returned invalid tailored CV content'); } catch (error) { failAiWork(reservation.reservation.id, error instanceof Error ? error.message : 'Tailored CV generation failed'); }
    }
  }
  return { version: `tailored-${Date.now()}`, content, sha256: createHash('sha256').update(content).digest('hex'), createdAt: new Date().toISOString(), sourceFactIds };
}
