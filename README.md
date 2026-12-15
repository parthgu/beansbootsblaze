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

On the photos page, the bands that drift sideways go through every photo, not
just a handful, and the button on a band's corner gives them the whole screen:
a wall of photos as tall as the screen, drifting by at the same pace.

## Running it

```sh
npm install
npm run dev        # http://localhost:5183
npm run build      # type-checks and builds every page ahead of time
npm run start      # serves that build
```

## Photos

Family add photos from the site itself: the "Add photos" link at the bottom of
every page goes to `/family`, which asks them to sign in with Google. Anyone
whose address is on the family list can add photos, say which dogs are in each,
and take a photo down again. Nobody else gets past the sign-in button, and the
server checks the list again on every upload and every removal.

Phone photos carry the exact coordinates of where they were taken, so a photo
is redrawn in the browser before it is sent: only the picture and the date it
was taken leave the device. The server then re-encodes it at three sizes (so
phones get small files) with all metadata removed.

iPhone `.heic` files are converted in the browser when it cannot open them
itself. A ProRAW `.dng` holds sensor data no browser can open, so the page
uses the ready-made picture the camera stores inside it.

The photos are kept in a [Vercel Blob](https://vercel.com/docs/vercel-blob)
store, not in this repo. A new photo is on the site a few seconds after it is
sent; the gallery pages are still built once and rebuilt only when a photo is
added or removed.

### Settings

Set these on the Vercel project (and in `.env.local` to sign in on your own
machine):

| | |
| --- | --- |
| `FAMILY_EMAILS` | The Google addresses allowed to add photos, with commas between them. Taking one off locks that person out at once. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From a Google Cloud "Web application" OAuth client whose redirect URIs are `https://beansbootsblaze.com/auth/callback` and `http://localhost:5183/auth/callback`. |
| `SESSION_SECRET` | Any long random string (32 characters or more). It signs the cookie that remembers who is signed in; changing it signs everyone out. |

The Blob store's own settings are added by Vercel when the store is connected
to the project.

With no Blob store settings on your machine, `npm run dev` keeps photos in
`public/photos/` (git-ignored) instead, so uploading can be tried out without
touching the real ones. If `.env.local` does have them (after `vercel env pull`,
say), your machine reads and writes the real store.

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
| `src/app/` | The routes: home, `/photos`, one page per dog, and `/family` for adding photos. |
| `src/components/` | What those pages are made of. |
| `src/lib/photo-store.ts` | Where photos are kept, and how one is resized and published. |
| `src/lib/photo-index.ts` | The one file that lists every photo, and how it is kept right. |
| `src/lib/near.ts` | How a long page builds only the part of itself near the screen. |
| `src/lib/family.ts`, `src/lib/google.ts` | Who counts as family, and signing in with Google. |
| `src/lib/shrink.ts` | What happens to a photo in the browser before it is sent. |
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
- A long page only builds what is near the screen. Everything further off
  keeps its place and its size but stays empty until it is scrolled to, so a
  page of thousands of photos costs about what a page of fifty does. The
  sideways bands only drift while they can be seen.
- The home page is sent the newest few photos, not the whole collection. The
  photos for "On this day" are asked for by date.
- The list of photos is read from one index file kept beside them, not from
  one small file for each photo.
- Fonts are served from the site itself, not from Google.

## Built with

Next.js, React, TypeScript and three.js, hosted on Vercel. No model files or
textures: the dogs and the park are generated in code, and so is every sound
except the barks.
