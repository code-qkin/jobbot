import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { setSetting, setting, takeSetting } from './store.ts';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export type GmailConnectMode = 'readonly' | 'send';
export type GmailConfig = { clientId: string; clientSecret: string; origin: string; email: string; encryptionKey: string };
type Attempt = { bindingHash: string; session: string; verifier: string; expiresAt: number; requiredScopes: string[] };
type Connection = { email: string; encryptedRefreshToken: string; connectedAt: string; scope: string };
export type GmailInboxMessage = {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
};
type AccessTokenCache = { clientId: string; token: string; expiresAt: number };
let accessTokenCache: AccessTokenCache | undefined;
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export function gmailConfig(): GmailConfig {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_ORIGIN, GMAIL_EXPECTED_EMAIL, GMAIL_ENCRYPTION_KEY } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !APP_ORIGIN || !GMAIL_EXPECTED_EMAIL || !GMAIL_ENCRYPTION_KEY) throw new Error('Gmail configuration is incomplete');
  const url = new URL(APP_ORIGIN);
  if (url.origin !== APP_ORIGIN || url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw new Error('Invalid APP_ORIGIN');
  if (!/^[a-f0-9]{64}$/i.test(GMAIL_ENCRYPTION_KEY)) throw new Error('GMAIL_ENCRYPTION_KEY must be 32 random bytes in hexadecimal');
  return { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, origin: url.origin, email: GMAIL_EXPECTED_EMAIL.toLowerCase(), encryptionKey: GMAIL_ENCRYPTION_KEY };
}

export function seal(value: string, key: string): string {
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error('Invalid encryption key');
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from('jobbot:gmail:v1'));
  const bytes = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('hex'), cipher.getAuthTag().toString('hex'), bytes.toString('hex')].join('.');
}
export function unseal(value: string, key: string): string {
  const [version, iv, tag, ciphertext, extra] = value.split('.');
  if (version !== 'v1' || extra || !/^[a-f0-9]{24}$/.test(iv ?? '') || !/^[a-f0-9]{32}$/.test(tag ?? '') || !/^(?:[a-f0-9]{2})*$/.test(ciphertext ?? '') || !/^[a-f0-9]{64}$/i.test(key)) throw new Error('Invalid encrypted credential');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'));
  decipher.setAAD(Buffer.from('jobbot:gmail:v1')); decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'hex')), decipher.final()]).toString('utf8');
}

export function beginGmail(config: GmailConfig, session: string, now = Date.now(), mode: GmailConnectMode = 'readonly') {
  const requiredScopes = mode === 'send' ? [GMAIL_SCOPE, GMAIL_SEND_SCOPE] : [GMAIL_SCOPE];
  const state = randomBytes(32).toString('hex'); const binding = randomBytes(32).toString('hex'); const verifier = randomBytes(32).toString('base64url');
  setSetting(`gmail-oauth:${digest(state)}`, seal(JSON.stringify({ bindingHash: digest(binding), session, verifier, expiresAt: now + 600_000, requiredScopes } satisfies Attempt), config.encryptionKey));
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${config.origin}/api/gmail/callback`, response_type: 'code', scope: requiredScopes.join(' '), access_type: 'offline', prompt: 'consent', state, login_hint: config.email, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
  return { url: url.toString(), binding, state };
}
export function consumeGmailAttempt(config: GmailConfig, state: string, binding: string | undefined, now = Date.now()): Attempt {
  if (!/^[a-f0-9]{64}$/.test(state) || !binding || !/^[a-f0-9]{64}$/.test(binding)) throw new Error('Invalid OAuth state');
  const key = `gmail-oauth:${digest(state)}`; const stored = setting<string>(key);
  if (!stored) throw new Error('Expired OAuth state');
  const attempt = JSON.parse(unseal(stored, config.encryptionKey)) as Attempt;
  if (attempt.bindingHash !== digest(binding) || attempt.expiresAt <= now) throw new Error('Invalid OAuth binding or expiry');
  if (!takeSetting<string>(key)) throw new Error('OAuth state already consumed');
  return attempt;
}
export function gmailStatus() { const connection = setting<Connection>('gmail-connection'); const scope = connection?.scope ?? ''; return connection ? { connected: true, email: connection.email, connectedAt: connection.connectedAt, scope, sendEnabled: scope.split(' ').includes(GMAIL_SEND_SCOPE) } : { connected: false, sendEnabled: false }; }

export async function gmailAccessToken(config: GmailConfig, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<string> {
  if (accessTokenCache?.clientId === config.clientId && accessTokenCache.expiresAt > now + 60_000) return accessTokenCache.token;
  const connection = setting<Connection>('gmail-connection');
  if (!connection) throw new Error('Gmail is not connected');
  const response = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: unseal(connection.encryptedRefreshToken, config.encryptionKey),
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Gmail token refresh failed (${response.status})`);
  const token = await response.json();
  if (typeof token.access_token !== 'string') throw new Error('Gmail token refresh returned no access token');
  const expiresIn = typeof token.expires_in === 'number' ? Math.max(60, token.expires_in) : 3600;
  accessTokenCache = { clientId: config.clientId, token: token.access_token, expiresAt: now + expiresIn * 1000 };
  return token.access_token;
}

const header = (message: { payload?: { headers?: Array<{ name?: string; value?: string }> } }, name: string) =>
  message.payload?.headers?.find(item => item.name?.toLowerCase() === name.toLowerCase())?.value?.trim() ?? '';

export async function readRecentGmail(config: GmailConfig, limit = 20, fetchImpl: typeof fetch = fetch): Promise<GmailInboxMessage[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw new Error('Gmail message limit must be between 1 and 25');
  const token = await gmailAccessToken(config, fetchImpl);
  const authorization = { Authorization: `Bearer ${token}` };
  const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
  listUrl.searchParams.set('maxResults', String(limit));
  listUrl.searchParams.append('labelIds', 'INBOX');
  listUrl.searchParams.set('includeSpamTrash', 'false');
  const listResponse = await fetchImpl(listUrl, { headers: authorization, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (!listResponse.ok) throw new Error(`Gmail message list failed (${listResponse.status})`);
  const list = await listResponse.json() as { messages?: Array<{ id?: string; threadId?: string }> };
  const references = (list.messages ?? []).filter((item): item is { id: string; threadId?: string } => typeof item.id === 'string').slice(0, limit);
  const results = await Promise.allSettled(references.map(async reference => {
    const messageUrl = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(reference.id)}`);
    messageUrl.searchParams.set('format', 'metadata');
    for (const name of ['From', 'Subject', 'Date']) messageUrl.searchParams.append('metadataHeaders', name);
    const response = await fetchImpl(messageUrl, { headers: authorization, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
    if (!response.ok) throw new Error(`Gmail message read failed (${response.status})`);
    const message = await response.json() as {
      id?: string; threadId?: string; snippet?: string; internalDate?: string; labelIds?: string[];
      payload?: { headers?: Array<{ name?: string; value?: string }> };
    };
    const timestamp = Number(message.internalDate);
    return {
      id: message.id ?? reference.id,
      threadId: message.threadId ?? reference.threadId ?? reference.id,
      from: header(message, 'From').slice(0, 500),
      subject: (header(message, 'Subject') || '(No subject)').slice(0, 500),
      date: Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toISOString() : header(message, 'Date').slice(0, 200),
      snippet: (message.snippet ?? '').slice(0, 500),
      unread: message.labelIds?.includes('UNREAD') ?? false,
    } satisfies GmailInboxMessage;
  }));
  const messages = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (references.length > 0 && messages.length === 0) throw new Error('Gmail messages could not be read');
  return messages;
}

export async function finishGmail(config: GmailConfig, code: string, verifier: string, fetchImpl: typeof fetch = fetch, requiredScopes = [GMAIL_SCOPE]) {
  const response = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: `${config.origin}/api/gmail/callback` }), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error('Google authorization exchange failed');
  const token = await response.json();
  const grantedScopes = typeof token.scope === 'string' ? token.scope.split(' ').filter(Boolean) : [];
  if (typeof token.access_token !== 'string' || typeof token.refresh_token !== 'string' || requiredScopes.some(scope => !grantedScopes.includes(scope))) throw new Error('Required Gmail authorization was not granted');
  const profileResponse = await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(15_000) });
  if (!profileResponse.ok) throw new Error(`Could not verify Gmail account (${profileResponse.status})`);
  const profile = await profileResponse.json();
  if (typeof profile.emailAddress !== 'string' || profile.emailAddress.toLowerCase() !== config.email) throw new Error('Wrong Gmail account');
  setSetting('gmail-connection', { email: config.email, encryptedRefreshToken: seal(token.refresh_token, config.encryptionKey), connectedAt: new Date().toISOString(), scope: grantedScopes.join(' ') } satisfies Connection);
  accessTokenCache = undefined;
}
