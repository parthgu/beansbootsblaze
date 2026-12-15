import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { SITE_URL } from './site';

/**
 * Who counts as family, and how the site remembers that someone has signed in.
 *
 * The list of family email addresses is the FAMILY_EMAILS setting (commas or spaces between
 * them). Signing in with Google proves who someone is; this file decides whether they are on
 * the list. The answer is kept in a signed cookie, and the list is checked again on every
 * request, so taking an address off the list locks that person out straight away.
 */

export interface Person {
  email: string;
  name: string;
}

const COOKIE = 'family';
const DAYS = 90;

export const familyEmails = () =>
  (process.env.FAMILY_EMAILS ?? '')
    .split(/[\s,]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

export const isFamily = (email: string) => familyEmails().includes(email.toLowerCase());

function secret(): Uint8Array | null {
  const value = process.env.SESSION_SECRET;
  return value && value.length >= 32 ? new TextEncoder().encode(value) : null;
}

/** True once the settings that sign-in needs are all there. */
export const signInIsSetUp = () => !!(secret() && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export async function signIn(person: Person) {
  const key = secret();
  if (!key) throw new Error('SESSION_SECRET is missing or shorter than 32 characters.');
  const token = await new SignJWT({ email: person.email, name: person.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(key);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 24 * 60 * 60,
  });
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in family member making this request, or null for everybody else. */
export async function whoIsThis(): Promise<Person | null> {
  const key = secret();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!key || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    if (typeof payload.email !== 'string' || !isFamily(payload.email)) return null;
    return { email: payload.email, name: typeof payload.name === 'string' ? payload.name : payload.email };
  } catch {
    return null;
  }
}

/**
 * The address this site is being reached at. Google only sends people back to addresses it has
 * been told about, so the live site always uses its real name rather than whatever host the
 * request happened to come in on.
 */
export function homeOf(request: Request): string {
  if (process.env.VERCEL_ENV === 'production') return SITE_URL;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const url = new URL(request.url);
  return host ? `${request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '')}://${host}` : url.origin;
}

/**
 * Whether a request that changes something came from one of this site's own pages. The cookie
 * is already withheld from other sites' requests; this is the second lock on the same door.
 */
export function fromThisSite(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
