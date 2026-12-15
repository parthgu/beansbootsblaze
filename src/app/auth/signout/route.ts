import { NextResponse } from 'next/server';
import { homeOf, signOut } from '../../../lib/family';

export async function POST(request: Request) {
  await signOut();
  // 303: come back with an ordinary page load, not another POST.
  return NextResponse.redirect(`${homeOf(request)}/family`, 303);
}
