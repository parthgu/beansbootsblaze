import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Person } from './family';

/**
 * "Sign in with Google", the standard way: send the visitor to Google, and when they come back
 * swap the code they carry for a signed statement of who they are.
 */

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const KEYS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/** What is remembered, in a short-lived cookie, between leaving for Google and coming back. */
export interface Errand {
  state: string;
  nonce: string;
  verifier: string;
}

const random = (bytes: number) => randomBytes(bytes).toString('base64url');

export const callbackUrl = (home: string) => `${home}/auth/callback`;

export function startErrand(home: string): { errand: Errand; url: string } {
  const errand = { state: random(24), nonce: random(24), verifier: random(32) };
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callbackUrl(home),
    response_type: 'code',
    scope: 'openid email profile',
    state: errand.state,
    nonce: errand.nonce,
    code_challenge: createHash('sha256').update(errand.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    // Always ask which account, so a shared laptop does not quietly sign in as whoever used it last.
    prompt: 'select_account',
  }).toString();
  return { errand, url: url.toString() };
}

export function sameState(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Who Google says this is, or null if anything about the answer does not check out. */
export async function finishErrand(code: string, errand: Errand, home: string): Promise<Person | null> {
  const response = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: callbackUrl(home),
      grant_type: 'authorization_code',
      code_verifier: errand.verifier,
    }),
    cache: 'no-store',
  });
  if (!response.ok) return null;
  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  if (!idToken) return null;

  try {
    const { payload } = await jwtVerify(idToken, KEYS, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: process.env.GOOGLE_CLIENT_ID!,
    });
    if (payload.nonce !== errand.nonce) return null;
    // Only an address Google has itself confirmed belongs to this person.
    if (typeof payload.email !== 'string' || payload.email_verified !== true) return null;
    return { email: payload.email.toLowerCase(), name: typeof payload.name === 'string' ? payload.name : payload.email };
  } catch {
    return null;
  }
}
