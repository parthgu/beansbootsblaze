# Originals go here

This folder is ignored by git on purpose. Phone photos carry the exact GPS
coordinates of where they were taken, and this is a public repo.

Put photos in a folder named for who is in them:

```
photos/
  beans/
  boots/
  blaze/
  beans+boots/     any mix of names
  all/             all three
  places.json      optional, see below
```

Then run `npm run photos`. That writes resized copies with all metadata
removed to `public/photos/`, and those are what get committed and published.

## Places

`places.json` gives names to the spots you go. A photo taken within
`radiusKm` of one gets that name. Photos anywhere else get no place at all
(the script lists them so you can name them), so nothing is published by
accident. Mark a place `"private": true` to show its name but keep it off
any map.

```json
[
  { "name": "Home", "lat": 0.0, "lng": 0.0, "radiusKm": 0.5, "private": true },
  { "name": "The beach", "lat": 0.0, "lng": 0.0, "radiusKm": 5 }
]
```

## Captions and corrections

`content/photos.json` (committed) is keyed by the photo's path inside this
folder:

```json
{
  "boots/window.jpg": { "caption": "Supervising.", "date": "2024-08-03", "place": "Home" },
  "all/blurry.jpg": { "hide": true },
  "blaze/tag.jpg": { "blur": [[0.5, 0.53, 0.09, 0.05]] }
}
```

`blur` smudges out part of a photo before it is published, for things like a
phone number on a tag. Each entry is `[left, top, width, height]` as fractions
of the picture (so `0.5` is halfway across).
