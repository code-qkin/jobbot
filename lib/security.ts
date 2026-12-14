import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash || !/^[a-f0-9]{128}$/.test(hash)) return false;
  const actual = scryptSync(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

export function createSession(secret: string, now = Date.now()): string {
  const body = `${now + 8 * 60 * 60 * 1000}.${randomBytes(24).toString('hex')}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('hex')}`;
}

export function validSession(token: string | undefined, secret: string | undefined, now = Date.now()): boolean {
  if (!token || !secret) return false;
  const [expiry, nonce, signature, extra] = token.split('.');
  if (extra || !/^\d+$/.test(expiry ?? '') || !/^[a-f0-9]{48}$/.test(nonce ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '')) return false;
  const expires = Number(expiry);
  if (expires <= now || expires > now + 8 * 60 * 60 * 1000) return false;
  const expected = createHmac('sha256', secret).update(`${expiry}.${nonce}`).digest();
  return timingSafeEqual(Buffer.from(signature, 'hex'), expected);
}
