import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { homeOf, signInIsSetUp } from '../../../lib/family';
import { startErrand } from '../../../lib/google';

/** Sends the visitor to Google to say who they are. */
export async function GET(request: Request) {
  if (!signInIsSetUp()) return new Response('Sign-in has not been set up yet.', { status: 503 });

  const { errand, url } = startErrand(homeOf(request));
  (await cookies()).set('family-errand', JSON.stringify(errand), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth',
    maxAge: 10 * 60,
  });
  return NextResponse.redirect(url);
}
