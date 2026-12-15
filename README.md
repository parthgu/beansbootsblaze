# Beans, Boots & Blaze

A website for three dogs. [beansbootsblaze.com](https://beansbootsblaze.com)

The home page is a voxel dog park where the three of them wander about on
their own: running the agility tunnel, jumping the hurdle, splashing in the
paddling pool, digging in the sandpit and chasing butterflies. You can drag a
toy around and they will follow it, throw it and they will fetch it, drop the
rope between two of them and they will fight over it, pick a dog up and carry
it, set off the fire hydrant, point out the squirrel in the tree, and ring the
doorbell to ruin everything. The rest of the site is their
photos, a year at a time and sortable by who is in them and when they were
taken, plus a page for each dog dressed up as its name. On its own page a dog
is live: it watches the pointer, likes being petted, and will sit, lie down,
stand up, bow, spin, shake, nap and speak when asked.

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
| `src/play/dogStage.ts` | The live dog on each dog's page, and its tricks. |
| `src/play/portrait.ts` | One dog on a cushion: the scene behind both the portraits and the live dog. |
| `src/app/` | The routes: home, `/photos`, one page per dog. |
| `src/components/` | What those pages are made of. |
| `scripts/ingest.mjs` | The photo pipeline. |
| `scripts/portraits.mjs` | Draws the dog portraits to image files. |

While `npm run dev` is running, `/lab` shows every dog in every pose, which is
the quickest way to tune how they look.

The portraits on the dogs' cards, at the top of each dog's page and in the
footer are the same models as the park, drawn once and saved as images. After changing how a dog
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

The `mind` numbers from 0 to 1 also show on each dog's page, scored out of five
paws, so a dog's page always matches how it behaves in the park. The live dog on
that page uses them too: a barkier dog has more to say when told to speak.

## How it looks

One sunny day at the dog park: blue sky, a green lawn, and everything on it as
chunky as a toy.

- **Colours come from the park.** Sky, lawn, cream and navy for the page,
  tennis-ball yellow for buttons that take you somewhere, and one colour per
  dog, after its real collar (`accent` and `deep` in `src/data/dogs.ts`).
- **Everything has a thick underside.** Letters, buttons and cards all stand on
  a "lip" in a darker shade of their own colour. They hop when hovered and
  squash when pressed.
- **Big type goes behind the dogs.** The park's roof and trees stand in front of
  the heading on the home page, and each dog sits in front of its own name.
- **Photos hang on washing lines.** On the home page and the dog pages the
  prints are pegged out across the yard and stir in the breeze.
- **Every page ends on the lawn**, with the three of them sitting on it.

Headings are Bagel Fat One and everything else is Nunito. The colours are at the
top of `src/styles/base.css`; `site.css` holds the shared pieces and the home
and photo pages, `dogs.css` the dog pages, and `yard.css` the labels drawn over
the park.

## How it stays fast

- Every page is built ahead of time and served as plain files from a CDN.
- The 3D park (and three.js with it) loads on the home page after the heading
  has painted. A dog's page shows its portrait first, a small image, and only
  then fetches the 3D code and brings the same dog to life in its place. The
  photos page downloads no 3D code at all.
- Photos and portraits are named after their contents and cached for a year.
  Change a picture and its address changes with it.
- Fonts are served from the site itself, not from Google.

## Built with

Next.js, React, TypeScript and three.js, hosted on Vercel. No model files,
textures or sound files: the dogs, the park and the barks are all generated in
code.
