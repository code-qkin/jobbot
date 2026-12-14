'use client';
import { useState } from 'react';
import type { ApplicationRecord } from '../../lib/applications';
export default function ApplicationsClient({ initial }: { initial: ApplicationRecord[] }) {
  const [items, setItems] = useState(initial); const [error, setError] = useState('');
  async function approve(id: string) { const response = await fetch('/api/applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approve', id }) }); const body = await response.json(); if (!response.ok) { setError(body.error || 'Unable to approve'); return; } setItems(current => current.map(item => item.id === id ? body : item)); }
  return <main style={{ maxWidth: 900, margin: '40px auto', padding: 24, fontFamily: 'system-ui' }}><h1>Applications</h1><p>Review each tailored application before anything is sent.</p>{error && <p role="alert">{error}</p>}{items.length ? items.map(item => <article key={item.id} style={{ border: '1px solid #ddd', borderRadius: 12, padding: 20, marginTop: 16 }}><h2>{item.role}</h2><p>{item.company} · <a href={item.brief.opportunity.url} target="_blank" rel="noreferrer">View opportunity</a></p><p>CV version: {item.cvVersionId}</p><p>Status: <strong>{item.state}</strong></p><p>{item.brief.cvGuidance}</p>{item.state === 'draft' && <button onClick={() => approve(item.id)}>Approve application</button>}</article>) : <p>No application drafts yet.</p>}</main>;
}
