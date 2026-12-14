'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Check, FileText, Lock, Plus, Send, X } from 'lucide-react';

type Version = { id: string; number: number; to: string[]; cc: string[]; recipientProvenance?: Record<string, string>; subject: string; textBody: string; manifestSha256: string };
type Draft = { id: string; revision: number; currentVersionId: string; versions: Version[]; approvals: { status: string; draftVersionId: string }[]; attempts: { id: string; draftVersionId: string; state: string; providerMessageId?: string }[] };
const blank = { to: '', provenance: '', subject: '', textBody: '' };

export default function DraftPanel({ mode = 'drafts' }: { mode?: 'drafts' | 'sent' }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [form, setForm] = useState(blank);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [sendPrompt, setSendPrompt] = useState<Draft | null>(null);
  const [deletePrompt, setDeletePrompt] = useState<Draft | null>(null);
  const [sendEnabled, setSendEnabled] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/gmail/drafts').then(response => response.json()),
      fetch('/api/gmail/status').then(response => response.json()),
    ]).then(([items, status]) => {
      setDrafts(Array.isArray(items) ? items : []);
      setSendEnabled(Boolean(status.sendEnabled));
    }).catch(() => setError('Unable to load drafts.'));
  }, []);

  async function request(body: Record<string, unknown>) {
    setBusy(true); setError(''); setSent('');
    try {
      const response = await fetch('/api/gmail/drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Draft update failed');
      setDrafts(items => items.some(item => item.id === result.id) ? items.map(item => item.id === result.id ? result : item) : [result, ...items]);
      return result as Draft;
    } catch (value) { setError(value instanceof Error ? value.message : 'Draft update failed'); return null; }
    finally { setBusy(false); }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const to = form.to.split(',').map(item => item.trim()).filter(Boolean);
    const provenance = Object.fromEntries(to.map(address => [address.toLowerCase(), form.provenance.trim()]));
    const action = editing ? { action: 'revise', id: editing.id, expectedRevision: editing.revision } : { action: 'create', purpose: 'cold_outreach' };
    const result = await request({ ...action, to, recipientProvenance: provenance, subject: form.subject, textBody: form.textBody });
    if (result) { setForm(blank); setOpen(false); setEditing(null); }
  }

  function openDetails(draft: Draft) {
    const version = draft.versions.find(item => item.id === draft.currentVersionId) ?? draft.versions.at(-1)!;
    setEditing(draft);
    setForm({ to: version.to.join(', '), provenance: version.recipientProvenance?.[version.to[0]] ?? '', subject: version.subject, textBody: version.textBody });
    setOpen(true);
  }

  async function approve(draft: Draft) {
    const version = draft.versions.find(item => item.id === draft.currentVersionId) ?? draft.versions.at(-1);
    if (!version) return;
    const result = await request({ action: 'approve', id: draft.id, versionId: version.id, manifestSha256: version.manifestSha256, expectedRevision: draft.revision });
    if (result && sendEnabled) setSendPrompt(result);
  }

  async function send(draft: Draft) {
    setSendPrompt(null); setBusy(true); setError(''); setSent('');
    try {
      const response = await fetch('/api/gmail/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId: draft.id, expectedRevision: draft.revision }) });
      const result = await response.json();
      if (!response.ok || result.state !== 'sent') throw new Error(result.error || 'Gmail send failed');
      setSent(`Sent successfully. Gmail message ID: ${result.providerMessageId}`);
    } catch (value) { setError(value instanceof Error ? value.message : 'Gmail send failed'); }
    finally { setBusy(false); }
  }

  async function remove(draft: Draft) {
    setDeletePrompt(null); setBusy(true); setError('');
    try {
      const response = await fetch('/api/gmail/drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'delete', id: draft.id, expectedRevision: draft.revision }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Draft deletion failed');
      setDrafts(items => items.filter(item => item.id !== draft.id));
    } catch (value) { setError(value instanceof Error ? value.message : 'Draft deletion failed'); }
    finally { setBusy(false); }
  }

  async function reconcile(attemptId: string) {
    setBusy(true); setError(''); setSent('');
    try {
      const response = await fetch(`/api/gmail/send/${encodeURIComponent(attemptId)}/reconcile`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Gmail reconciliation failed');
      if (!result.matched) throw new Error('No matching message was found in Sent mail. The attempt remains unknown and will not be retried.');
      setSent(`Sent message verified. Gmail message ID: ${result.providerMessageId}`);
      const refreshed = await fetch('/api/gmail/drafts').then(response => response.json());
      if (Array.isArray(refreshed)) setDrafts(refreshed);
    } catch (value) { setError(value instanceof Error ? value.message : 'Gmail reconciliation failed'); }
    finally { setBusy(false); }
  }

  async function resolveUnknown(attemptId: string) {
    if (!window.confirm('Mark this attempt as failed? Jobbot will not retry it automatically.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/gmail/send/${encodeURIComponent(attemptId)}/reconcile`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'mark-failed' }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to resolve send attempt');
      const refreshed = await fetch('/api/gmail/drafts').then(response => response.json());
      if (Array.isArray(refreshed)) setDrafts(refreshed);
    } catch (value) { setError(value instanceof Error ? value.message : 'Unable to resolve send attempt'); }
    finally { setBusy(false); }
  }

  return <section className="panel draft-panel" id="cold-email">
    <div className="panel-title"><div><p className="eyebrow">{mode === 'sent' ? 'SENT COLD EMAILS' : 'COLD EMAIL DRAFTS'}</p><h2>{mode === 'sent' ? 'Your sent cold emails.' : 'Review before sending cold email.'}</h2><p className="muted">{mode === 'sent' ? 'Approved outreach emails successfully sent through Gmail.' : 'Every exact draft requires your approval. Editing creates a new version and removes the old approval.'}</p></div><FileText size={24} /></div>
    {sent && <p role="status" className="success">{sent}</p>}
    {error && <p role="alert" className="error notice">{error}</p>}
    {mode === 'drafts' && !sendEnabled && <div className="notice"><p><Lock size={14} />Reconnect Gmail once to grant send permission before dispatching an approved draft.</p><form action="/api/gmail/connect?mode=send" method="post"><button type="submit">Reconnect Gmail for sending</button></form></div>}
    {mode === 'drafts' && (open ? <form className="draft-form" onSubmit={save}>
      <div className="panel-title"><h3>{editing ? 'Edit draft details' : 'New cold-email draft'}</h3><button className="icon-button" type="button" aria-label="Close draft details" onClick={() => { setOpen(false); setEditing(null); }}><X size={18} /></button></div>
      <label>To<input required placeholder="person@company.com" value={form.to} onChange={event => setForm({ ...form, to: event.target.value })} /></label>
      <label>Recipient source<input required placeholder="Owner-confirmed company contact source" value={form.provenance} onChange={event => setForm({ ...form, provenance: event.target.value })} /></label>
      <label>Subject<input required value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })} /></label>
      <label>Message<textarea required rows={6} value={form.textBody} onChange={event => setForm({ ...form, textBody: event.target.value })} /></label>
      <div className="modal-actions"><button className="secondary" type="button" onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button><button disabled={busy}><Check size={15} />{editing ? 'Save revision' : 'Save draft'}</button></div>
    </form> : <button className="secondary" onClick={() => { setForm(blank); setEditing(null); setOpen(true); }}><Plus size={15} />New cold-email draft</button>)}
    {drafts.filter(draft => { const version = draft.versions.find(item => item.id === draft.currentVersionId) ?? draft.versions.at(-1); const attempt = version ? draft.attempts?.find(item => item.draftVersionId === version.id) : undefined; return mode === 'sent' ? attempt?.state === 'sent' : attempt?.state !== 'sent'; }).length ? <div className="draft-list">{drafts.filter(draft => { const version = draft.versions.find(item => item.id === draft.currentVersionId) ?? draft.versions.at(-1); const attempt = version ? draft.attempts?.find(item => item.draftVersionId === version.id) : undefined; return mode === 'sent' ? attempt?.state === 'sent' : attempt?.state !== 'sent'; }).map(draft => {
      const version = draft.versions.find(item => item.id === draft.currentVersionId) ?? draft.versions.at(-1)!;
      const approved = draft.approvals.some(item => item.status === 'active' && item.draftVersionId === version.id);
      const attempt = draft.attempts?.find(item => item.draftVersionId === version.id);
      return <article className="draft-card" key={draft.id} onClick={() => openDetails(draft)}>
        <div><strong>{version.subject}</strong><p>{version.to.join(', ')}</p><small>{version.textBody}</small><div className="record-meta"><span className="badge">Version {version.number}</span><span>{approved ? 'Approved exact version' : 'Needs approval'}</span><span>Revision {draft.revision}</span></div></div>
        <div className="draft-actions">
          {!approved && <button className="draft-action draft-approve" disabled={busy} onClick={event => { event.stopPropagation(); void approve(draft); }}><Check size={14} />Approve</button>}
          {approved && sendEnabled && !attempt && <button className="draft-action draft-send" disabled={busy} onClick={event => { event.stopPropagation(); setSendPrompt(draft); }}><Send size={14} />Send</button>}
          {approved && !sendEnabled && !attempt && <button className="text-button" disabled title="Reconnect Gmail with send permission"><Lock size={14} />Reconnect to send</button>}
          {attempt?.state === 'unknown' && <><button className="secondary" disabled={busy} onClick={event => { event.stopPropagation(); void reconcile(attempt.id); }}>Check Sent mail</button><button className="text-button" disabled={busy} onClick={event => { event.stopPropagation(); void resolveUnknown(attempt.id); }}>Mark failed</button></>}
          {mode === 'drafts' && !attempt && <button className="text-button draft-delete" disabled={busy} onClick={event => { event.stopPropagation(); setDeletePrompt(draft); }}><X size={14} />Delete draft</button>}
          {attempt?.state === 'sent' && <span className="sent-pill"><Check size={12} />Sent</span>}
        </div>
      </article>;
    })}</div> : <div className="small-empty"><FileText size={28} /><h4>{mode === 'sent' ? 'No sent cold emails yet.' : 'No drafts yet.'}</h4><p>{mode === 'sent' ? 'Approved emails that are successfully sent through Gmail will appear here.' : 'Create a cold-email draft to review its exact content and recipient provenance.'}</p></div>}
    {sendPrompt && <div className="modal-backdrop"><section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="send-confirm-title"><h2 id="send-confirm-title">Send this email?</h2><p>Do you want to send this approved draft now? This action sends the exact reviewed version through Gmail.</p><div className="modal-actions"><button className="secondary" onClick={() => setSendPrompt(null)}>Cancel</button><button onClick={() => void send(sendPrompt)}><Send size={15} />Send email</button></div></section></div>}
    {deletePrompt && <div className="modal-backdrop"><section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-draft-title"><h2 id="delete-draft-title">Delete this draft?</h2><p>This removes the saved draft and its revisions. Sent or in-progress messages cannot be deleted.</p><div className="modal-actions"><button className="secondary" onClick={() => setDeletePrompt(null)}>Cancel</button><button onClick={() => void remove(deletePrompt)}><X size={15} />Delete draft</button></div></section></div>}
  </section>;
}
