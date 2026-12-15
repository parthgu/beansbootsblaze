# Beans, Boots & Blaze

A website for three dogs. [beansbootsblaze.com](https://beansbootsblaze.com)

The home page is a voxel dog park where the three of them wander about on
their own: running the agility tunnel, jumping the hurdle, splashing in the
paddling pool, digging in the sandpit and chasing butterflies. You can drag a
toy around and they will follow it, throw it and they will fetch it, drop the
rope between two of them and they will fight over it, pick a dog up and carry
it, set off the fire hydrant, point out the squirrel in the tree, and ring the
doorbell to ruin everything. The three buttons on the lawn do the last three
for you. The rest of the site is their photos, sortable by who is in them and
when they were taken, plus a page for each dog dressed up as its name.

The title above the park is a xylophone: run the pointer along it and each
letter hops and plays its note. The newest photos hang on a washing line that
swings when you pull it along, with a peg in the colour of each dog in the
picture. Only the park and the title make any noise; the speaker button on the
lawn turns that off.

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
| `src/play/audio.ts` | The park's sounds. The sound switch and the synthesiser they are built from are in `src/lib/sfx.ts`. |
| `src/styles/base.css` | The colours and the two fonts. Each dog has one colour and one mark (a bean, a boot, a flame), used everywhere. |
| `src/app/` | The routes: home, `/photos`, one page per dog. |
| `src/components/` | What those pages are made of. |
| `scripts/ingest.mjs` | The photo pipeline. |
| `scripts/portraits.mjs` | Draws the dog portraits to image files. |

While `npm run dev` is running, `/lab` shows every dog in every pose, which is
the quickest way to tune how they look.

The portraits in "Meet the pack" and at the top of each dog's page are the same
models as the park, drawn once and saved as images. After changing how a dog
looks, run `npm run portraits` to redraw them (it uses your installed Chrome)
and commit the result.

The barks are recordings of real dogs, one file per dog in `public/sounds/`
(`beans.mp3`, `boots.mp3`, `blaze.mp3`). They are stand-ins: to give a dog its
own voice, replace its file with a short recording of it (one bark, under a
second). A dog with no file gets a synthesised bark instead.

The stand-ins are public-domain (CC0) recordings from Freesound, trimmed:
Beans is ["WoofBig2" by Wdomino](https://freesound.org/s/517132/), Boots is
["single bark - small to medium dog" by haulaway](https://freesound.org/s/630648/)
and Blaze is ["Tiny Dog Bark" by qubodup](https://freesound.org/s/813120/).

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

Next.js, React, TypeScript and three.js, hosted on Vercel. No model files or
textures: the dogs and the park are generated in code, and so is every sound
except the barks.
