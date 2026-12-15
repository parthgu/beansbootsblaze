# Beans, Boots & Blaze

A website for three dogs. [beansbootsblaze.com](https://beansbootsblaze.com)

The home page is a voxel dog park where the three of them wander about on
their own: running the agility tunnel, jumping the hurdle, splashing in the
paddling pool, digging in the sandpit and chasing butterflies. You can drag a
toy around and they will follow it, throw it and they will fetch it, drop the
rope between two of them and they will fight over it, pick a dog up and carry
it, set off the fire hydrant, point out the squirrel in the tree, and ring the
doorbell to ruin everything. The line under the heading suggests one of these
at a time and moves on once you have tried it. The rest of the site is their
photos, sortable by who is in them and when they were taken, plus a page for
each dog dressed up as its name, with its facts written round it and a note of
what it was last seen doing in the park.

Everything that is not a dog or the park is drawn like a sketchbook: one navy
felt tip for the lettering, outlines and doodles, and flat colour that never
quite lines up with them.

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
| `src/play/status.ts` | Turns what a dog is doing into the words after "Last seen". |
| `src/lib/park.ts` | What the page knows about the park: what you have tried, and what each dog is up to. |
| `src/app/` | The routes: home, `/photos`, one page per dog. |
| `src/components/` | What those pages are made of. `Doodle.tsx` holds the felt-tip drawings. |
| `src/styles/base.css` | The colours, the lettering and the pen. The four rules of the look are at the top. |
| `scripts/ingest.mjs` | The photo pipeline. |
| `scripts/portraits.mjs` | Draws the dog portraits to image files. |
| `scripts/card.mjs` | Draws the picture that shows when the site is shared. |

While `npm run dev` is running, `/lab` shows every dog in every pose, which is
the quickest way to tune how they look.

The portraits on the dogs' cards and pages, and the small faces beside their
names, are the same models as the park, drawn once and saved as images. After
changing how a dog looks, run `npm run portraits` to redraw them (it uses your
installed Chrome), then `npm run card` to redraw the picture used when the site
is shared, and commit the results.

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
- The one font is served from the site itself, not from Google.

## Built with

Next.js, React, TypeScript and three.js, hosted on Vercel. No model files,
textures or sound files: the dogs, the park and the barks are all generated in
code.
