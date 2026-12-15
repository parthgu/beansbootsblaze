import { revalidateTag } from 'next/cache';
import { fromThisSite, whoIsThis } from '../../../../lib/family';
import { PHOTOS_TAG, removePhoto } from '../../../../lib/photo-store';

const no = (status: number, error: string) => Response.json({ error }, { status });

/** Takes one photo down. Any signed-in family member can. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await whoIsThis();
  if (!who) return no(401, 'Sign in first.');
  if (!fromThisSite(request)) return no(403, 'That did not come from this site.');

  const { id } = await params;
  if (!/^[0-9a-f]{10}$/.test(id)) return no(404, 'No such photo.');
  try {
    if (!(await removePhoto(id))) return no(404, 'No such photo.');
  } catch (error) {
    console.error(error);
    return no(500, 'Something went wrong taking that photo down.');
  }
  console.log(`Photo ${id} taken down by ${who.email}`);
  revalidateTag(PHOTOS_TAG, { expire: 0 });
  return Response.json({ id });
}
