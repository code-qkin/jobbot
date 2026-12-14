import { redirect } from 'next/navigation';
import { authenticated } from '../../../lib/auth';
import { gmailConfig, gmailStatus, readRecentGmail } from '../../../lib/gmail-oauth';
import { classifyMessages, type ClassifiedEmail } from '../../../lib/email-classifier';

export const dynamic = 'force-dynamic';

const displayDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
const jobCategories = new Set(['application', 'interview', 'assessment', 'recruiter', 'rejection']);
const jobSignal = /\b(job|jobs|job opening|career|careers|hiring|recruit|recruiter|interview|assessment|internship|position|role|opportunit(?:y|ies)|virtual vocations)\b/i;

export default async function GmailInboxPage() {
  if (!await authenticated()) redirect('/');
  if (!gmailStatus().connected) redirect('/gmail');
  let messages: ClassifiedEmail[] = [];
  let error: string | null = null;
  try {
    messages = (await classifyMessages(await readRecentGmail(gmailConfig(), 20))).filter(message => jobCategories.has(message.classification.category) || jobSignal.test(`${message.subject} ${message.from}`) || /\b(job opening|job alert|jobs to explore|interview invitation)\b/i.test(message.snippet));
  } catch (cause) {
    console.error('[gmail-inbox-page]', cause instanceof Error ? cause.message : 'unknown');
    error = 'The inbox could not be loaded. Reconnect Gmail if the problem continues.';
  }
  return <main className="content gmail-inbox">
    <section className="page-heading">
      <div><p className="eyebrow">GMAIL · READ ONLY</p><h1>Recent inbox</h1><p>Latest 20 inbox messages. Jobbot reads headers and Gmail snippets only.</p></div>
      <a className="secondary gmail-action" href="/gmail/inbox">Refresh inbox</a>
    </section>
    <p><a href="/gmail">← Gmail settings</a> · <a href="/">Dashboard</a></p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!error && messages.length === 0 && <section className="panel large-empty"><h2>No inbox messages found</h2><p>Your connected mailbox returned an empty inbox.</p></section>}
    {!error && messages.length > 0 && <section className="panel gmail-list" aria-label="Recent Gmail messages">
      {messages.map(message => <article className={`gmail-message${message.unread ? ' unread' : ''}`} key={message.id}>
        <div className="gmail-message-heading"><strong>{message.subject}</strong><span><span className="badge">{message.classification.category}</span>{message.unread && <span className="badge">Unread</span>}</span></div>
        <div className="record-meta"><span>{message.from || 'Unknown sender'}</span><time dateTime={message.date}>{displayDate(message.date)}</time></div>
        <p>{message.snippet || 'No preview available.'}</p><small className="gmail-classification">{message.classification.reason} · {Math.round(message.classification.confidence * 100)}% confidence · {message.classification.source}</small>
        <a href={`https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(message.threadId)}`} target="_blank" rel="noreferrer">Open in Gmail</a>
      </article>)}
    </section>}
  </main>;
}
