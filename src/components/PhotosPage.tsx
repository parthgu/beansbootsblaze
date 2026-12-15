'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Viewer } from './PhotoWall';
import { DOGS, DOG_BY_ID, type DogId } from '../data/dogs';
import { PHOTOS, alt, monthName, season, src, srcSet, year, type Photo } from '../data/photos';
import { inOrder, layout, shuffled, type Block, type Tile } from '../lib/bento';

// ---------- The finer filters, all read off the date each photo was taken ----------

function timeOfDay(p: Photo): string | null {
  if (!p.date) return null;
  const hour = +p.date.slice(11, 13);
  return hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 21 ? 'Evening' : 'Night';
}

const MONTH_ORDER = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const FACETS = [
  { key: 'year', label: 'Year', of: year, order: null },
  { key: 'season', label: 'Season', of: season, order: ['Spring', 'Summer', 'Autumn', 'Winter'] },
  { key: 'month', label: 'Month', of: monthName, order: MONTH_ORDER },
  { key: 'time', label: 'Time of day', of: timeOfDay, order: ['Morning', 'Afternoon', 'Evening', 'Night'] },
  { key: 'place', label: 'Place', of: (p: Photo) => p.place, order: null },
] as const;

type FacetKey = (typeof FACETS)[number]['key'];
type Picked = Record<FacetKey, string[]>;

const NOTHING: Picked = { year: [], season: [], month: [], time: [], place: [] };

/** Only the values some photo actually has. A group with none is left out altogether. */
const GROUPS = FACETS.map((facet) => {
  const found = [...new Set(PHOTOS.map((p) => facet.of(p)).filter((v): v is string => !!v))];
  const order = facet.order as readonly string[] | null;
  found.sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : facet.key === 'year' ? +b - +a : a.localeCompare(b)));
  return { ...facet, values: found };
}).filter((group) => group.values.length > 0);

/** The whole collection, shuffled once. Filtering thins this out but never reorders it. */
const MIXED = shuffled(PHOTOS);

// ---------- Phone or not ----------

const narrowQuery = '(max-width: 720px)';
const watchNarrow = (changed: () => void) => {
  const media = window.matchMedia(narrowQuery);
  media.addEventListener('change', changed);
  return () => media.removeEventListener('change', changed);
};
// The page is built ahead of time, where there is no window to measure: it is laid out for a
// wide screen, and a phone swaps to its own layout the moment the page wakes up.
const useNarrow = () => useSyncExternalStore(watchNarrow, () => window.matchMedia(narrowQuery).matches, () => false);

// ---------- The page ----------

export function Photos() {
  // Pick one dog to see just them, or two to see them together.
  const [who, setWho] = useState<DogId[]>([]);
  const [picked, setPicked] = useState<Picked>(NOTHING);
  const [filtering, setFiltering] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const narrow = useNarrow();
  const panelId = useId();
  const filterButton = useRef<HTMLButtonElement>(null);

  const active = GROUPS.reduce((sum, group) => sum + picked[group.key].length, 0);

  // Within a group any choice will do; across groups (and dogs) a photo must match them all.
  // What is left is told a year at a time, newest first. Inside a year the photos keep
  // their shuffled order, so three shots of the same moment do not land side by side.
  const chapters = useMemo(() => {
    const kept = MIXED.filter(
      (p) =>
        who.every((dog) => p.dogs.includes(dog)) &&
        GROUPS.every((group) => {
          const want = picked[group.key];
          if (!want.length) return true;
          const value = group.of(p);
          return value !== null && want.includes(value);
        }),
    );
    const years = [...new Set(kept.map(year))].sort((a, b) => (b ?? '').localeCompare(a ?? ''));
    return years.map((y) => ({ year: y, segments: layout(kept.filter((p) => year(p) === y), narrow) }));
  }, [who, picked, narrow]);

  // What is showing, in the order it is showing: this is what the viewer steps through.
  const shown = useMemo(() => chapters.flatMap((chapter) => inOrder(chapter.segments)), [chapters]);
  const index = open ? shown.findIndex((p) => p.id === open) : -1;

  const toggleDog = (id: DogId) => setWho((now) => (now.includes(id) ? now.filter((d) => d !== id) : [...now, id]));
  const toggle = (key: FacetKey, value: string) =>
    setPicked((now) => ({ ...now, [key]: now[key].includes(value) ? now[key].filter((v) => v !== value) : [...now[key], value] }));
  const fetchOne = () => {
    if (shown.length) setOpen(shown[Math.floor(Math.random() * shown.length)].id);
  };
  const showEverything = () => {
    setWho([]);
    setPicked(NOTHING);
  };

  // Escape closes the filter panel and hands focus back to its button.
  useEffect(() => {
    if (!filtering) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setFiltering(false);
      filterButton.current?.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [filtering]);

  let seen = 0;

  return (
    <div className="photos-page">
      <header className="page-head">
        <h1 className="toy">Every photo.</h1>
      </header>

      <div className="chips" role="group" aria-label="Who is in the photo">
        {DOGS.map((dog) => (
          <button
            key={dog.id}
            type="button"
            className="chip"
            aria-pressed={who.includes(dog.id)}
            style={{ '--accent': dog.accent } as React.CSSProperties}
            onClick={() => toggleDog(dog.id)}
          >
            <i aria-hidden="true" />
            {dog.name}
          </button>
        ))}
        <button
          ref={filterButton}
          type="button"
          className="chip is-filter"
          aria-expanded={filtering}
          aria-controls={panelId}
          data-active={active > 0}
          onClick={() => setFiltering((now) => !now)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 6h14M3 14h14" />
            <circle cx="7.5" cy="6" r="2.4" />
            <circle cx="12.5" cy="14" r="2.4" />
          </svg>
          Filter
          {active > 0 && (
            <span className="chip-count">
              {active}
              <span className="sr-only"> on</span>
            </span>
          )}
        </button>
        <button type="button" className="chip is-fetch" onClick={fetchOne} disabled={!shown.length}>
          Fetch me one
        </button>
      </div>

      <div id={panelId} className="filters" hidden={!filtering}>
        {GROUPS.map((group) => (
          <div key={group.key} className="filter-group" role="group" aria-labelledby={`${panelId}-${group.key}`}>
            <h2 id={`${panelId}-${group.key}`}>{group.label}</h2>
            <div className="filter-values">
              {group.values.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip is-small"
                  aria-pressed={picked[group.key].includes(value)}
                  onClick={() => toggle(group.key, value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="filter-foot">
          <button type="button" className="text-button" onClick={() => setPicked(NOTHING)} disabled={!active}>
            Clear filters
          </button>
          <button
            type="button"
            className="chip is-done"
            onClick={() => {
              setFiltering(false);
              filterButton.current?.focus();
            }}
          >
            Show {shown.length} {shown.length === 1 ? 'photo' : 'photos'}
          </button>
        </div>
      </div>

      <p className="tally" role="status">
        <span>
          {shown.length} {shown.length === 1 ? 'photo' : 'photos'}
        </span>
        {active > 0 && (
          <button type="button" className="text-button" onClick={() => setPicked(NOTHING)}>
            Clear {active === 1 ? 'filter' : `${active} filters`}
          </button>
        )}
      </p>

      {shown.length === 0 ? (
        <div className="empty">
          <p>No photos like that yet. Somebody should take one.</p>
          <button type="button" className="chip" onClick={showEverything}>
            Show every photo
          </button>
        </div>
      ) : (
        chapters.map((chapter, c) => (
          <section key={chapter.year ?? 'undated'} className="year">
            <h2 className="toy">{chapter.year ?? 'Some time ago'}</h2>
            {chapter.segments.map((segment, s) => {
              const first = seen;
              seen += segment.blocks.reduce((sum, b) => sum + b.tiles.length, 0);
              if (segment.kind === 'band') return <Band key={s} blocks={segment.blocks} start={first} onOpen={setOpen} />;
              let at = first;
              const blocks = segment.blocks.map((block) => {
                const start = at;
                at += block.tiles.length;
                return <BentoBlock key={block.key} block={block} start={start} eager={c === 0 && s === 0} onOpen={setOpen} />;
              });
              return (
                <div key={s} className="bento">
                  {blocks}
                </div>
              );
            })}
          </section>
        ))
      )}

      {index >= 0 && (
        <Viewer
          photo={shown[index]}
          index={index}
          count={shown.length}
          onClose={() => setOpen(null)}
          onStep={(by) => setOpen(shown[(index + by + shown.length) % shown.length].id)}
        />
      )}
    </div>
  );
}

interface BlockProps {
  block: Block<Photo>;
  /** Where this block's first photo comes in the page order. */
  start: number;
  eager?: boolean;
  band?: boolean;
  /** A repeat of a block already on the page, there only to keep the band going round. */
  echo?: boolean;
  onOpen: (id: string) => void;
}

/**
 * The band that breaks up the page: one row of photos drifting slowly sideways, for ever.
 *
 * It is an ordinary sideways scroller, so a trackpad, a swipe or the arrow keys move it as
 * usual. The photos are laid out three laps over and the position quietly jumps back one
 * lap whenever it strays from the middle one, which is what makes it endless. The drift
 * stops while it is being hovered, touched or focused, and never starts for anyone
 * who has asked their device for less motion.
 */
function Band({ blocks, start, onOpen }: { blocks: Block<Photo>[]; start: number; onOpen: (id: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const lap = blocks.map((b) => b.key).join(' ');
  // A short run is repeated within each lap, so a lap is always wider than the screen.
  const repeats = Math.max(1, Math.ceil(16 / blocks.reduce((sum, b) => sum + b.cols, 0)));

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    // The width of one lap: from the first block to its first repeat.
    const span = () => (el.children[blocks.length * repeats] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;

    let pos = span();
    el.scrollLeft = pos;
    let hover = false;
    let holdUntil = 0;
    let before = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const dt = Math.min(now - before, 100);
      before = now;
      const one = span();
      // If the reader moved it, carry on from where they left it.
      if (Math.abs(el.scrollLeft - pos) > 1.5) pos = el.scrollLeft;
      const still = calm.matches || hover || now < holdUntil || el.matches(':focus-within') || !!document.querySelector('dialog[open]');
      if (!still) pos += dt * 0.035;
      // Stay within the middle lap, so there is always more on both sides.
      const wrapped = pos >= one * 1.5 ? pos - one : pos < one * 0.5 ? pos + one : pos;
      if (wrapped !== pos || !still) {
        pos = wrapped;
        el.scrollLeft = pos;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hover = true;
    };
    // Moving away sets it going again straight away, however it was last moved.
    const leave = () => {
      hover = false;
      holdUntil = 0;
    };
    // A short wait after each nudge, so the drift does not fight a scroll in progress.
    const hold = () => (holdUntil = performance.now() + 500);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    for (const type of ['wheel', 'touchstart', 'touchmove', 'touchend', 'keydown'] as const) el.addEventListener(type, hold, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      for (const type of ['wheel', 'touchstart', 'touchmove', 'touchend', 'keydown'] as const) el.removeEventListener(type, hold);
    };
  }, [lap, blocks.length, repeats]);

  let at = start;
  const real = blocks.map((block) => {
    const from = at;
    at += block.tiles.length;
    return <BentoBlock key={block.key} block={block} start={from} band onOpen={onOpen} />;
  });
  const echo = (lapKey: string, from = 0) =>
    Array.from({ length: repeats - from }, (_, r) =>
      blocks.map((block) => <BentoBlock key={`${lapKey}${r}-${block.key}`} block={block} start={0} band echo onOpen={onOpen} />),
    );

  return (
    <section className="band" aria-label="A row of photos that scrolls sideways">
      {/* Focusable so the arrow keys can scroll it. */}
      <div ref={scroller} className="band-scroll" tabIndex={0} role="group" aria-label="Photos, scroll sideways for more">
        {echo('before-')}
        {real}
        {echo('rest-', 1)}
        {echo('after-')}
      </div>
    </section>
  );
}

function BentoBlock({ block, start, eager, band, echo, onOpen }: BlockProps) {
  const style = {
    '--cols': block.cols,
    '--rows': block.rows,
    aspectRatio: band ? undefined : `${block.ratio ?? block.cols / block.rows}`,
    maxWidth: block.maxWidth ? `${block.maxWidth}rem` : undefined,
  } as React.CSSProperties;

  return (
    <ul className="bento-block" style={style} aria-hidden={echo || undefined}>
      {block.tiles.map((tile, i) => (
        <BentoTile key={tile.photo.id} tile={tile} order={start + i} eager={eager} band={band} echo={echo} onOpen={onOpen} />
      ))}
    </ul>
  );
}

function BentoTile({ tile, order, eager, band, echo, onOpen }: Omit<BlockProps, 'block' | 'start'> & { tile: Tile<Photo>; order: number }) {
  const { photo } = tile;
  // The big feature tiles are wider than the 800px file on a sharp screen, so let the browser choose.
  const big = !band && tile.share >= 0.45;
  // Big tiles lean less, or the corners swing a long way.
  const lean = (((order * 37) % 5) - 2) * (tile.w * tile.h >= 9 ? 0.4 : 1);

  return (
    <li
      className="tile"
      data-big={tile.w * tile.h >= 9 || undefined}
      style={{ gridColumn: `${tile.col + 1} / span ${tile.w}`, gridRow: `${tile.row + 1} / span ${tile.h}`, '--tilt': `${lean}deg` } as React.CSSProperties}
    >
      <button type="button" className="wall-photo" tabIndex={echo ? -1 : undefined} onClick={() => onOpen(photo.id)}>
        <img
          src={src(photo, 800)}
          // Let the browser pick the smallest file that still looks sharp at this tile's size.
          srcSet={srcSet(photo)}
          sizes={band ? '(max-width: 720px) 60vw, 420px' : `min(${Math.round(tile.share * 100)}vw, ${Math.round(tile.share * 1180)}px)`}
          alt={alt(photo)}
          width={photo.w}
          height={photo.h}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ backgroundColor: photo.color }}
        />
        <span className="wall-dots" aria-hidden="true">
          {photo.dogs.map((d) => (
            <i key={d} style={{ background: DOG_BY_ID[d].accent }} />
          ))}
        </span>
      </button>
    </li>
  );
}
