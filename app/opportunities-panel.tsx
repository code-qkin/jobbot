'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check, Compass, ExternalLink, Filter, Search, Sparkles } from 'lucide-react';
import type { QueuedOpportunity } from '../lib/opportunity-queue';
import type { CandidateFact } from '../lib/candidate-facts';
import { matchOpportunity } from '../lib/matching';

type Props = { initialOpportunities: QueuedOpportunity[]; facts: CandidateFact[]; onMessage?: (message: string) => void; onError?: (message: string) => void; onData?: (items: QueuedOpportunity[]) => void };

function preview(value?: string) {
  const text = value?.trim() ?? '';
  if (!text) return 'Description preview unavailable. Open the details page to review the source evidence.';
  return text.length > 300 ? `${text.slice(0, 297)}…` : text;
}

function dateLabel(value?: string) {
  if (!value) return 'Deadline not listed';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : `Deadline ${parsed.toLocaleDateString()}`;
}

function displaySource(item: QueuedOpportunity) {
  return item.source === 'usajobs' ? 'USAJOBS' : item.sourceBoard || item.source;
}

export default function OpportunitiesPanel({ initialOpportunities, facts, onMessage, onError, onData }: Props) {
  const [opportunities, setOpportunities] = useState(initialOpportunities);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [mode, setMode] = useState('all');
  const [state, setState] = useState('open');
  const [source, setSource] = useState('all');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const types = useMemo(() => [...new Set(opportunities.map(item => item.opportunityType).filter(Boolean))] as string[], [opportunities]);
  const sources = useMemo(() => [...new Set(opportunities.map(displaySource).filter(Boolean))].sort(), [opportunities]);
  const sourceCounts = useMemo(() => opportunities.reduce<Record<string, number>>((counts, item) => {
    const value = displaySource(item);
    if (value) counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {}), [opportunities]);
  const filtered = useMemo(() => opportunities
    .filter(item => state === 'all' || (state === 'open' ? item.state === 'new' || item.state === 'approved' : item.state === state))
    .filter(item => type === 'all' || item.opportunityType === type)
    .filter(item => mode === 'all' || (mode === 'remote' ? item.remote || item.workMode === 'remote' : item.workMode === mode))
    .filter(item => source === 'all' || displaySource(item) === source)
    .filter(item => `${item.title} ${item.company} ${item.location} ${item.skills.join(' ')} ${item.sectors.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => matchOpportunity(b, facts).score - matchOpportunity(a, facts).score), [facts, mode, opportunities, query, source, state, type]);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  function resetPage() { setPage(1); }

  async function act(action: () => Promise<void>, success: string) {
    setBusy(true); onError?.('');
    try { await action(); onMessage?.(success); } catch (error) { onError?.(error instanceof Error ? error.message : 'Unable to update opportunity'); } finally { setBusy(false); }
  }

  async function update(id: string, nextState: 'saved' | 'rejected') {
    const response = await fetch('/api/opportunities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, state: nextState }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to update opportunity');
    setOpportunities(items => items.map(item => item.id === id ? result : item));
  }

  async function refresh() {
    const response = await fetch('/api/opportunities/refresh', { method: 'POST' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to refresh boards');
    const items = Array.isArray(result.opportunities) ? result.opportunities : []; setOpportunities(items); onData?.(items); setPage(1);
  }

  return <section className="panel opportunities-panel">
    <div className="panel-title opportunity-panel-heading"><div><span className="eyebrow">WORLDWIDE OPENINGS</span><h3>Matched opportunities</h3><p className="muted">Review real openings across sectors. Save a role to Watchlist before preparing an application.</p></div><button className="secondary" disabled={busy} onClick={() => void act(refresh, 'Opportunities refreshed')}>Refresh boards</button></div>
    <div className="opportunity-filters" aria-label="Opportunity filters">
      <label className="search-field"><Search size={16} /><input aria-label="Search opportunities" placeholder="Search title, company, skill…" value={query} onChange={event => { setQuery(event.target.value); resetPage(); }} /></label>
      <label className="filter-control"><Filter size={14} /><span>Type</span><select aria-label="Filter opportunity type" value={type} onChange={event => { setType(event.target.value); resetPage(); }}><option value="all">All types</option>{types.map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="filter-control source-filter"><Filter size={14} /><span>Source</span><select aria-label="Filter opportunity source" value={source} onChange={event => { setSource(event.target.value); resetPage(); }}><option value="all">All sources</option>{sources.map(value => <option key={value} value={value}>{value} ({sourceCounts[value]})</option>)}</select></label>
      <label className="filter-control"><span>Work mode</span><select aria-label="Filter work mode" value={mode} onChange={event => { setMode(event.target.value); resetPage(); }}><option value="all">All work modes</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">Onsite</option></select></label>
      <label className="filter-control"><span>Status</span><select aria-label="Filter review state" value={state} onChange={event => { setState(event.target.value); resetPage(); }}><option value="open">Open to review</option><option value="saved">Saved</option><option value="rejected">Hidden</option><option value="all">All states</option></select></label>
      <span className="muted">{filtered.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length}` : '0 shown'}</span>
    </div>
    {filtered.length ? <><div className="opportunity-list">{visible.map(item => {
      const match = matchOpportunity(item, facts);
      const isSaved = item.state === 'saved';
      return <article className="record opportunity-card" key={item.id}>
        <div className="record-icon"><Compass size={19} /></div>
        <div className="record-body">
          <div className="opportunity-card-title"><div><strong>{item.title}</strong><p>{item.company} · {item.location || 'Location to verify'}</p></div><span className="match-score"><Sparkles size={13} />{match.score} match</span></div>
          <div className="record-meta"><span className="badge">{(item.opportunityType || 'job').replaceAll('_', ' ')}</span><span className="badge">{item.openingStatus === 'confirmed_opening' ? 'confirmed opening' : 'potential lead'}</span><span>{displaySource(item)}</span><span>{item.workMode ?? (item.remote ? 'remote' : 'onsite')}</span><span>{item.eligibility ?? 'eligibility to verify'}</span><span>{dateLabel(item.lastSeenAt || item.postedAt)}</span></div>
          <small>{preview(item.descriptionText)}</small>
          <div className="opportunity-match"><span><Check size={13} />{match.reasons.join(' · ') || 'Profile match is being calculated'}</span>{match.gaps.length > 0 && <span className="match-gap">Gaps: {match.gaps.slice(0, 3).join(', ')}</span>}</div>
          <div className="opportunity-actions"><Link href={`/opportunities/${item.id}`}>View full details</Link><a href={item.sourceUrl || item.url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12} /></a>{isSaved ? <span className="badge">On Watchlist</span> : <button className="secondary" disabled={busy} onClick={() => void act(() => update(item.id, 'saved'), 'Opportunity saved to Watchlist')}>Save to Watchlist</button>}<button className="text-button" disabled={busy} onClick={() => void act(() => update(item.id, 'rejected'), 'Opportunity hidden')}>Hide</button></div>
        </div>
      </article>;
    })}</div><nav className="opportunity-pagination" aria-label="Opportunity pages"><span className="muted">Page {currentPage} of {pageCount}</span><div><button className="secondary" disabled={busy || currentPage <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button className="secondary" disabled={busy || currentPage >= pageCount} onClick={() => setPage(value => Math.min(pageCount, value + 1))}>Next</button></div></nav></> : <div className="large-empty"><Compass size={32} /><h2>{opportunities.length ? 'No opportunities match these filters' : 'No opportunities loaded yet'}</h2><p>{opportunities.length ? 'Try a broader search or reset the filters.' : 'Refresh the configured company boards to discover roles matching your profile.'}</p>{opportunities.length > 0 && <button className="secondary" onClick={() => { setQuery(''); setType('all'); setSource('all'); setMode('all'); setState('open'); resetPage(); }}>Reset filters</button>}</div>}
  </section>;
}
