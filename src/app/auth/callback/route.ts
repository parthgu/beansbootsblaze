import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { homeOf, isFamily, signIn, signInIsSetUp } from '../../../lib/family';
import { finishErrand, sameState, type Errand } from '../../../lib/google';

/** Where Google sends the visitor back to. Family are signed in; everyone else is told no. */
export async function GET(request: Request) {
  if (!signInIsSetUp()) return new Response('Sign-in has not been set up yet.', { status: 503 });

  const home = homeOf(request);
  const back = (why?: 'stranger' | 'again') => NextResponse.redirect(`${home}/family${why ? `?oops=${why}` : ''}`);

  const jar = await cookies();
  const kept = jar.get('family-errand')?.value;
  jar.delete({ name: 'family-errand', path: '/auth' });

  const params = new URL(request.url).searchParams;
  const code = params.get('code');
  const state = params.get('state');
  let errand: Errand | null = null;
  try {
    errand = kept ? (JSON.parse(kept) as Errand) : null;
  } catch {
    /* not ours */
  }
  if (!code || !state || !errand || !sameState(state, errand.state)) return back('again');

  const person = await finishErrand(code, errand, home);
  if (!person) return back('again');
  if (!isFamily(person.email)) return back('stranger');

  await signIn(person);
  return back();
}
