# Beans, Boots & Blaze

A website for three dogs. [beansbootsblaze.com](https://beansbootsblaze.com)

The home page is a voxel dog park where the three of them wander about on
their own: running the agility tunnel, jumping the hurdle, splashing in the
paddling pool, digging in the sandpit and chasing butterflies. You can drag a
toy around and they will follow it, throw it and they will fetch it, drop the
rope between two of them and they will fight over it, pick a dog up and carry
it, set off the fire hydrant, point out the squirrel in the tree, and ring the
doorbell to ruin everything. The rest of the site is their
photos, sortable by who is in them and when they were taken, plus a page for
each dog dressed up as its name.

The rest of the site is the same park seen from above: a checkered lawn, with
everything on it built from the same blocks as the dogs.

## Running it

```sh
npm install
npm run dev        # http://localhost:5183
npm run build      # type-checks and builds every page ahead of time
npm run start      # serves that build
```

## Adding photos

Drop originals into `photos/` in a folder named for who is in them
(`photos/beans/`, `photos/beans+boots/`, `photos/all/`), then:

```sh
npm run photos
```

That writes resized copies to `public/photos/` (three sizes each, so phones
get small files) and updates `src/data/photos.json`. Commit both.

The originals are never committed. Phone photos carry the exact coordinates of
where they were taken, and this repo is public, so `photos/` is git-ignored and
the published copies have all metadata removed. A photo only gets a place name
if you have named that place in `photos/places.json`; see
[`photos/README.md`](photos/README.md) for that and for captions.

iPhone `.heic` files work on a Mac (the script converts them with `sips`).

## Where things are

| | |
| --- | --- |
| `src/data/dogs.ts` | What each dog looks like, how it behaves, and the words on its page. Start here. |
| `src/play/sim.ts` | The behaviour: every dog is a small state machine (idle, chase, carry, tug, cheer, door…). |
| `src/play/dogRig.ts` | Builds a dog out of voxels and animates it. |
| `src/play/yard.ts` | The scenery. |
| `src/play/playground.ts` | Camera, dragging and throwing, speech bubbles. |
| `src/app/` | The routes: home, `/photos`, one page per dog. |
| `src/components/` | What those pages are made of. |
| `src/components/BlockWord.tsx` | The dogs' names as block lettering. Only the letters they need are drawn. |
| `src/lib/sprites.ts` | Every small picture (faces, paw, flowers, flames…), drawn a pixel at a time. |
| `src/styles/base.css` | The colours, the block size, and the three rules the look is built on. |
| `scripts/ingest.mjs` | The photo pipeline. |
| `scripts/portraits.mjs` | Draws the dog portraits to image files. |

While `npm run dev` is running, `/lab` shows every dog in every pose, which is
the quickest way to tune how they look, and `/lab/kit` shows every sprite and
block letter on one sheet.

The portraits on the home page and at the top of each dog's page are the same
models as the park, drawn once and saved as images. After changing how a dog
looks, run `npm run portraits` to redraw them (it uses your installed Chrome)
and commit the result.

To give a dog its real bark, put a recording at `public/sounds/beans.mp3` (or
`boots`, `blaze`). Dogs without one use the built-in bark.

### Tuning a dog

Each dog in `src/data/dogs.ts` has a `look` (size, coat, markings, ears, tail)
and a `mind`:

| | |
| --- | --- |
| `speed`, `stamina` | How fast they run and how soon they need a nap. |
| `toyDrive` | How hard a moving toy is to ignore. |
| `strength` | Pulling power in a tug of war. |
| `keeper` | How likely they are to parade a toy around instead of bringing it back. |
| `barky`, `voice` | How much they have to say, and how high-pitched it is. |
| `social` | How often they start a game of chase with the others. |
| `reaction` | Seconds before the doorbell registers. |

## How it stays fast

- Every page is built ahead of time and served as plain files from a CDN.
- The 3D park (and three.js with it) only loads on the home page, after the
  heading has painted. No other page downloads any 3D code.
- Photos and portraits are named after their contents and cached for a year.
  Change a picture and its address changes with it.
- Fonts are served from the site itself, not from Google.

## Built with

Next.js, React, TypeScript and three.js, hosted on Vercel. No model files,
textures, icon sets or sound files: the dogs, the park, the lettering, the
little pictures and the barks are all generated in code.
