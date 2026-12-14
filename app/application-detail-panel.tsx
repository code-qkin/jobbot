'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, CircleAlert, CircleCheck, Download, ExternalLink, FileCheck, Lock, Mail, Sparkles } from 'lucide-react';
import type { QueuedOpportunity } from '../lib/opportunity-queue';
import type { WatchEntry } from '../lib/watchlist';
import type { CandidateFact } from '../lib/candidate-facts';
import type { ApplicationRecord } from '../lib/applications';
import { matchOpportunity } from '../lib/matching';
import type { CompanyResearch } from '../lib/company-research';

type Readiness = { label: string; detail: string; state: 'ready' | 'review' | 'create' | 'optional' };

export default function ApplicationDetailPanel({ source, watch, facts }: { source: QueuedOpportunity; watch?: WatchEntry; facts: CandidateFact[] }) {
  const [application, setApplication] = useState<ApplicationRecord | null>(null);
  const [companyResearch, setCompanyResearch] = useState<CompanyResearch | null>(null);
  const [researchBusy, setResearchBusy] = useState(true);
  const [researchError, setResearchError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const match = matchOpportunity(source, facts);
  const matched = source.skills.filter(skill => facts.some(fact => fact.state === 'confirmed' && fact.label.toLowerCase() === skill.toLowerCase()));
  const missing = source.skills.filter(skill => !matched.includes(skill));
  const version = application?.versions.find(item => item.id === application.currentVersionId) ?? application?.versions.at(-1);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/applications').then(response => response.ok ? response.json() : []).then((items: ApplicationRecord[]) => {
      const existing = Array.isArray(items) ? items.find(item => item.opportunityKey === `${source.source}:${source.externalId}`) : undefined;
      if (!cancelled && existing) setApplication(existing);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [source.externalId, source.source]);

  async function prepare() {
    if (!watch) { setError('Save this opportunity to Watchlist before preparing an application.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/applications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'prepare', opportunityId: source.id, watchEntryId: watch.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to prepare application');
      setApplication(result);
    } catch (value) { setError(value instanceof Error ? value.message : 'Unable to prepare application'); }
    finally { setBusy(false); }
  }

  function downloadCv() {
    const content = version?.tailoredCv?.content;
    if (!content) return;
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `${source.company}-${source.title}-tailored-cv.txt`.replace(/[^a-z0-9._-]+/gi, '-'); link.click(); URL.revokeObjectURL(url);
  }

  useEffect(() => {
    let cancelled = false;
    setResearchBusy(true); setResearchError('');
    let detectedDomain = source.companyDomain;
    if (!detectedDomain) { try { detectedDomain = new URL(source.sourceUrl || source.url).hostname; } catch { /* Invalid source URL. */ } }
    const domain = detectedDomain ? `&domain=${encodeURIComponent(detectedDomain)}` : '';
    fetch(`/api/company-research?company=${encodeURIComponent(source.company)}${domain}`)
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Company research failed'); if (!cancelled) setCompanyResearch(result); })
      .catch(value => { if (!cancelled) setResearchError(value instanceof Error ? value.message : 'Company research failed'); })
      .finally(() => { if (!cancelled) setResearchBusy(false); });
    return () => { cancelled = true; };
  }, [source.company, source.companyDomain, source.sourceUrl, source.url]);

  const readiness = useMemo<Readiness[]>(() => [
    { label: 'Role requirements', state: missing.length ? 'review' : 'ready', detail: missing.length ? `Review these gaps: ${missing.join(', ')}` : 'Your confirmed profile matches the listed skills.' },
    { label: 'Eligibility', state: source.eligibility === 'eligible' ? 'ready' : 'review', detail: source.eligibilityEvidence?.join(' · ') || 'Confirm work authorisation and location requirements.' },
    { label: 'Tailored CV', state: version?.tailoredCv ? 'ready' : 'create', detail: version?.tailoredCv ? `CV version ${version.number} is attached to this draft.` : 'Create a draft to generate a role-specific CV.' },
    { label: 'Screening answers', state: version ? (Object.values(version.screeningAnswers ?? {}).every(answer => answer.trim()) ? 'ready' : 'review') : 'create', detail: version ? 'Review every answer before approving the exact version.' : 'Questions are prepared with the draft when required.' },
    { label: 'Portfolio and references', state: version?.portfolioUrl || version?.referenceNotes ? 'ready' : 'optional', detail: version?.portfolioUrl || version?.referenceNotes ? 'Saved in this application version.' : 'Add only if the role asks for them or they strengthen your case.' },
  ], [missing, source.eligibility, source.eligibilityEvidence, version]);
  const companyQuery = encodeURIComponent(source.company);
  const companyWebsite = source.companyDomain ? `https://${source.companyDomain.replace('https://', '').replace('http://', '').replace(/\/$/, '')}` : undefined;
  const researchLinks = [companyWebsite ? { label: 'Official website', href: companyWebsite } : null, { label: 'LinkedIn company search', href: `https://www.linkedin.com/search/results/companies/?keywords=${companyQuery}` }, { label: 'GitHub organization search', href: `https://github.com/search?q=${companyQuery}&type=users` }, { label: 'Crunchbase search', href: `https://www.crunchbase.com/textsearch?q=${companyQuery}` }, { label: 'Product Hunt search', href: `https://www.producthunt.com/search?q=${companyQuery}` }].filter((item): item is { label: string; href: string } => Boolean(item));
  const needsReview = readiness.some(item => item.state === 'review' || item.state === 'create');

  return <section className="panel application-detail-panel">
    <div className="application-detail-header"><Link className="secondary" href="/applications"><ArrowLeft size={14} />Applications</Link><span className="eyebrow">APPLICATION BRIEF</span><h2>{source.title}</h2><p>{source.company} · {source.location || 'Location to verify'} · {source.workMode ?? (source.remote ? 'Remote' : 'Work mode to verify')}</p><div className="record-meta"><span className="badge">{source.sourceBoard || source.source}</span><span>{source.employmentType || 'Employment type to verify'}</span><span>{source.eligibility || 'Eligibility to verify'}</span></div></div>
    {error && <p className="error notice">{error}</p>}
    <div className="application-detail-grid">
      <section className="panel application-detail-wide application-readiness-panel"><div className="section-heading"><div><h3>Ready-to-apply check</h3><p>See what is complete before you open an employer form or prepare outreach.</p></div><span className={`badge readiness-overall ${needsReview ? 'review' : 'ready'}`}>{needsReview ? 'Needs review' : 'Ready to apply'}</span></div><div className="application-readiness-grid">{readiness.map(item => <div key={item.label} className={`application-readiness-item ${item.state}`}>{item.state === 'ready' ? <CircleCheck size={16} /> : <CircleAlert size={16} />}<div><strong>{item.label}</strong><p>{item.detail}</p></div><span>{item.state === 'create' ? 'Create' : item.state === 'optional' ? 'Optional' : item.state === 'review' ? 'Review' : 'Ready'}</span></div>)}</div></section>
      <section className="panel application-detail-wide"><h3>What the role entails</h3><p>{source.descriptionText || 'Review the original listing for the full role description.'}</p><h4>Applicant requirements</h4><div className="detail-list"><strong>Required skills</strong><span>{source.skills.join(' · ') || 'Not listed'}</span><strong>Company and sector</strong><span>{source.company} · {source.sectors.join(' · ') || 'Sector to verify'}</span><strong>Eligibility</strong><span>{source.eligibilityEvidence?.join(' · ') || 'Confirm requirements on the source page'}</span></div><a className="secondary inline-link" href={source.sourceUrl || source.url} target="_blank" rel="noreferrer">Open original job <ExternalLink size={13} /></a></section>
      <section className="panel application-detail-wide"><h3>Your match</h3><div className="detail-match-score"><Sparkles size={16} />{match.score}<small>match score</small></div><p>{match.reasons.join(' · ') || 'Review the requirements against your profile.'}</p><div className="detail-list"><strong>Matched skills</strong><span>{matched.join(' · ') || 'No exact matches yet'}</span><strong>Gaps to review</strong><span>{missing.join(' · ') || 'No gaps identified'}</span></div></section>
      <section className="panel application-detail-wide company-research-panel"><div className="section-heading"><div><h3>Company research</h3><p>Jobbot checks public company sources automatically before you tailor or contact anyone.</p></div><span className="badge">{researchBusy ? 'Researching…' : companyResearch ? 'Auto researched' : 'Needs review'}</span></div>{researchBusy && <p className="company-research-loading">Checking the official site, public company records, and leadership data…</p>}{researchError && <p className="error notice">{researchError}</p>}{companyResearch && <><div className="company-research-grid"><div><strong>Company</strong><span>{companyResearch.company}</span><small>{companyResearch.domain || 'Official domain not listed by the job source'}</small></div><div><strong>About</strong><span>{companyResearch.websiteDescription || companyResearch.summary || 'No public company summary was found.'}</span><small>{companyResearch.websiteTitle || 'Summary requires manual verification'}</small></div>{companyResearch.identifiers && <div><strong>Public registry</strong><span>{companyResearch.identifiers.jurisdiction || 'Jurisdiction unavailable'}{companyResearch.identifiers.companyNumber ? ` · ${companyResearch.identifiers.companyNumber}` : ''}</span><small>{companyResearch.identifiers.status || 'Status unavailable'}</small></div>}</div><div className="company-research-people"><div className="section-heading"><div><h4>Leadership and contact</h4><p>Only publicly listed people and emails are shown; verify them before outreach.</p></div></div>{companyResearch.people.length ? companyResearch.people.map(person => <div className="company-person" key={`${person.role}-${person.name}`}><strong>{person.name}</strong><span>{person.role}</span>{person.email ? <a href={`mailto:${person.email}`}>{person.email}</a> : <small>No public email found</small>}</div>) : <p className="muted">No public CEO or founder record was matched automatically.</p>}{companyResearch.publicEmails.length ? <div className="company-email-list"><strong>Public company emails</strong>{companyResearch.publicEmails.map(email => <a key={email} href={`mailto:${email}`}>{email}</a>)}</div> : <p className="muted">No public company email was found on the official homepage.</p>}</div>{companyResearch.warnings.map(warning => <p className="company-research-warning" key={warning}>{warning}</p>)}</>}{<div className="company-research-links">{researchLinks.map(link => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ExternalLink size={12} /></a>)}</div>}</section>
      <section className="panel application-detail-wide application-route-panel"><div><h3>Choose how to apply</h3><p>Use the employer form for the official application. Use cold outreach only when a relevant public contact makes sense.</p></div><div className="application-route-grid"><div><FileCheck size={18} /><strong>Employer application</strong><p>Review your exact tailored version, approve it, open the verified form, and save the confirmation.</p><a className="secondary inline-link" href={source.sourceUrl || source.url} target="_blank" rel="noreferrer">Open employer form <ExternalLink size={13} /></a></div><div><Mail size={18} /><strong>Cold outreach</strong><p>Use a verified public email from the company research, create a personalised draft, then approve before Gmail sends it.</p><Link className="secondary inline-link" href="/applications#cold-email">Create cold-email draft <ArrowLeft size={13} /></Link></div></div></section>
      <section className="panel application-detail-wide"><h3>Application steps</h3><ol className="application-steps"><li><Check size={15} /><span><strong>Review the brief</strong><small>Confirm the role, requirements, eligibility, and your match.</small></span></li><li><Check size={15} /><span><strong>Prepare materials</strong><small>Generate and edit the tailored CV, answers, portfolio, and references.</small></span></li><li><Check size={15} /><span><strong>Approve the exact version</strong><small>Changing a document creates a new version and requires a new approval.</small></span></li><li><Check size={15} /><span><strong>Submit and follow up</strong><small>Complete the external form, save evidence, and set your follow-up date.</small></span></li></ol>{!application ? <button disabled={busy || !watch} onClick={() => void prepare()}><FileCheck size={15} />{busy ? 'Preparing…' : watch ? 'Create tailored application' : 'Add to Watchlist first'}</button> : <div className="application-created"><span className="badge">{application.state === 'draft' ? 'Draft ready for review' : application.state.replaceAll('_', ' ')} · Version {version?.number ?? 1}</span>{version?.tailoredCv && <button className="secondary" onClick={downloadCv}><Download size={14} />Download tailored CV</button>}<Link className="secondary" href="/applications">Review application draft</Link></div>}</section>
    </div>
    <div className="application-detail-footer"><Lock size={15} />External applications and emails always require your review and approval first.</div>
  </section>;
}

