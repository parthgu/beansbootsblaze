import { revalidateTag } from 'next/cache';
import { DOG_BY_ID, type DogId } from '../../../data/dogs';
import { fromThisSite, whoIsThis } from '../../../lib/family';
import { NotAPhoto, PHOTOS_TAG, addPhoto } from '../../../lib/photo-store';

// The page shrinks each photo before sending it, so anything larger than this is not from the page.
const LIMIT = 4 * 1024 * 1024;
const WALL_CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

const no = (status: number, error: string) => Response.json({ error }, { status });

/** One photo from a signed-in family member. Everybody else is turned away before it is read. */
export async function POST(request: Request) {
  const who = await whoIsThis();
  if (!who) return no(401, 'Sign in first.');
  if (!fromThisSite(request)) return no(403, 'That did not come from this site.');
  if (Number(request.headers.get('content-length')) > LIMIT) return no(413, 'That photo is too big.');

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return no(400, 'That was not a photo.');
  }
  const file = form.get('photo');
  if (!(file instanceof File)) return no(400, 'That was not a photo.');
  if (file.size > LIMIT) return no(413, 'That photo is too big.');

  const dogs = [...new Set(String(form.get('dogs') ?? '').split(','))].filter((id): id is DogId => id in DOG_BY_ID);
  const said = form.get('date');
  const date = typeof said === 'string' && WALL_CLOCK.test(said) && !Number.isNaN(Date.parse(said)) ? said : null;

  try {
    const { record, fresh } = await addPhoto(Buffer.from(await file.arrayBuffer()), { dogs, date });
    if (fresh) {
      console.log(`Photo ${record.id} added by ${who.email}`);
      // Clear it now, not after the next visit: the next person to open a page gets the new photo.
      revalidateTag(PHOTOS_TAG, { expire: 0 });
    }
    return Response.json({ id: record.id, fresh });
  } catch (error) {
    if (error instanceof NotAPhoto) return no(400, 'That file could not be opened as a photo.');
    console.error(error);
    return no(500, 'Something went wrong saving that photo.');
  }
}
