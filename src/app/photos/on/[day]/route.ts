import { getPhotos } from '../../../../lib/photo-store';

/**
 * The photos taken on one day of the year, in any year: /photos/on/06-01.
 *
 * The home page asks for today's, to hang out as "On this day". Each day's answer is worked
 * out the first time it is asked for and then kept as a plain file, like the pages, until a
 * photo is added or taken down.
 */
export const dynamic = 'force-static';
export const generateStaticParams = () => [];

const DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export async function GET(_request: Request, { params }: { params: Promise<{ day: string }> }) {
  const { day } = await params;
  if (!DAY.test(day)) return Response.json([], { status: 404 });
  const on = `-${day}T`;
  return Response.json((await getPhotos()).filter((photo) => photo.date?.includes(on)));
}
