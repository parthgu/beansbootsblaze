'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { Glyph } from './Glyph';
import { Viewer, Who, beside } from './PhotoWall';
import { DOGS, type DogId } from '../data/dogs';
import { alt, season, src, srcSet, year, type Photo } from '../data/photos';
import { fullScreen, inOrder, layout, shuffled, type Block, type Tile } from '../lib/bento';
import { Lookouts, lookout, useNear } from '../lib/near';

// ---------- The finer filters, read off the date each photo was taken ----------

// Two questions about when, and one about where. Each is one row in the filter panel:
// a single bar with a handful of choices on it, not a heap of loose buttons.
const FACETS = [
  { key: 'year', label: 'Year', of: year, order: null },
  { key: 'season', label: 'Season', of: season, order: ['Spring', 'Summer', 'Autumn', 'Winter'] },
  { key: 'place', label: 'Place', of: (p: Photo) => p.place, order: null },
] as const;

type FacetKey = (typeof FACETS)[number]['key'];
type Picked = Record<FacetKey, string[]>;

const NOTHING: Picked = { year: [], season: [], place: [] };

/** Only the values some photo actually has. A group with none is left out altogether. */
const groupsOf = (photos: Photo[]) =>
  FACETS.map((facet) => {
    const found = [...new Set(photos.map((p) => facet.of(p)).filter((v): v is string => !!v))];
    const order = facet.order as readonly string[] | null;
    found.sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : facet.key === 'year' ? +b - +a : a.localeCompare(b)));
    return { ...facet, values: found };
  }).filter((group) => group.values.length > 0);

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

export function Photos({ photos }: { photos: Photo[] }) {
  const groups = useMemo(() => groupsOf(photos), [photos]);
  // The whole collection, shuffled once. Filtering thins this out but never reorders it.
  const mixed = useMemo(() => shuffled(photos), [photos]);
  // Pick one dog to see just them, or two to see them together.
  const [who, setWho] = useState<DogId[]>([]);
  const [picked, setPicked] = useState<Picked>(NOTHING);
  const [filtering, setFiltering] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // The photo a full screen of them starts from, while there is one.
  const [full, setFull] = useState<string | null>(null);
  const narrow = useNarrow();
  const panelId = useId();
  const filterButton = useRef<HTMLButtonElement>(null);

  const active = groups.reduce((sum, group) => sum + picked[group.key].length, 0);

  // Within a group any choice will do; across groups (and dogs) a photo must match them all.
  const segments = useMemo(() => {
    const kept = mixed.filter(
      (p) =>
        who.every((dog) => p.dogs.includes(dog)) &&
        groups.every((group) => {
          const want = picked[group.key];
          if (!want.length) return true;
          const value = group.of(p);
          return value !== null && want.includes(value);
        }),
    );
    return layout(kept, narrow);
  }, [mixed, groups, who, picked, narrow]);

  // What is showing, in the order it is showing: this is what the viewer steps through.
  const shown = useMemo(() => inOrder(segments), [segments]);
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

  // Every photo that is showing, starting with the band the button was on.
  const fullPhotos = useMemo(() => {
    const from = shown.findIndex((p) => p.id === full);
    return from < 0 ? [] : [...shown.slice(from), ...shown.slice(0, from)];
  }, [shown, full]);

  const goFull = (from: string) => {
    setFull(from);
    // Asked for in the press itself, the only moment a browser will allow it. Where it cannot
    // be had at all (an iPhone), the photos still take over the whole window.
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) void Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {});
    } catch {
      /* not allowed here: the window will do */
    }
  };
  const leaveFull = useCallback(() => {
    setFull(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  // Escape leaves the browser's full screen without telling the page, so watch for it. And
  // if the screen is handed over only after the photos were shut again, hand it straight back.
  const isFull = useRef(false);
  useEffect(() => {
    isFull.current = full !== null;
  }, [full]);
  useEffect(() => {
    const changed = () => {
      if (!document.fullscreenElement) setFull(null);
      else if (!isFull.current) void document.exitFullscreen().catch(() => {});
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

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
        <h1>Every photo.</h1>
      </header>

      <div className="tools">
        {/* Who: one bar with the three dogs on it. */}
        <div className="bar is-who" role="group" aria-label="Who is in the photo">
          {DOGS.map((dog) => (
            <button
              key={dog.id}
              type="button"
              aria-pressed={who.includes(dog.id)}
              style={{ '--accent': dog.accent } as React.CSSProperties}
              onClick={() => toggleDog(dog.id)}
            >
              <Glyph id={dog.id} />
              {dog.name}
            </button>
          ))}
        </div>
        {/* When and where: tucked away until asked for. */}
        {groups.length > 0 && (
          <button
            ref={filterButton}
            type="button"
            className="tool-filter"
            aria-expanded={filtering}
            aria-controls={panelId}
            onClick={() => setFiltering((now) => !now)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 6h14M3 14h14" />
              <circle cx="7.5" cy="6" r="2.4" />
              <circle cx="12.5" cy="14" r="2.4" />
            </svg>
            Filter
            {active > 0 && (
              <span className="tool-count">
                {active}
                <span className="sr-only"> on</span>
              </span>
            )}
          </button>
        )}
        <button type="button" className="tool-fetch" onClick={fetchOne} disabled={!shown.length}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M4.6 5.6c3.6 2.6 4.6 8.6 1 13.4M19.4 5.6c-3.6 2.6-4.6 8.6-1 13.4" />
          </svg>
          Fetch me one
        </button>
      </div>

      <div id={panelId} className="filters" hidden={!filtering}>
        {groups.map((group) => (
          <div key={group.key} className="filter-row" role="group" aria-labelledby={`${panelId}-${group.key}`}>
            <h2 id={`${panelId}-${group.key}`}>{group.label}</h2>
            <div className="bar" style={{ '--n': group.values.length } as React.CSSProperties}>
              {group.values.map((value) => (
                <button key={value} type="button" aria-pressed={picked[group.key].includes(value)} onClick={() => toggle(group.key, value)}>
                  {value}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Only worth saying once something has been picked; otherwise it is all of them. */}
      <p className={`tally${who.length || active ? '' : ' sr-only'}`} role="status">
        <span>
          {shown.length} {shown.length === 1 ? 'photo' : 'photos'}
        </span>
        {(who.length > 0 || active > 0) && (
          <button type="button" className="text-button" onClick={showEverything}>
            Show all
          </button>
        )}
      </p>

      {shown.length === 0 ? (
        <div className="empty">
          <p>No photos like that yet. Somebody should take one.</p>
          <button type="button" className="button" onClick={showEverything}>
            Show every photo
          </button>
        </div>
      ) : (
        segments.map((segment, s) => {
          const first = seen;
          seen += segment.blocks.reduce((sum, b) => sum + b.tiles.length, 0);
          if (segment.kind === 'band')
            return (
              <Band
                key={s}
                blocks={segment.blocks}
                more={segment.more}
                start={first}
                first={s <= 1}
                onOpen={setOpen}
                onFull={() => goFull(segment.blocks[0].tiles[0].photo.id)}
              />
            );
          let at = first;
          const blocks = segment.blocks.map((block) => {
            const start = at;
            at += block.tiles.length;
            return <BentoBlock key={block.key} block={block} start={start} eager={s === 0} first={s === 0} onOpen={setOpen} />;
          });
          return (
            <div key={s} className="bento">
              {blocks}
            </div>
          );
        })
      )}

      {fullPhotos.length > 0 && <FullScreen photos={fullPhotos} onOpen={setOpen} onClose={leaveFull} />}

      {index >= 0 && (
        <Viewer
          photo={shown[index]}
          count={shown.length}
          near={beside(shown, index)}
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
  /** The size of one cell in pixels, where that is known: full screen. */
  unit?: number;
  /** Filled in from the start, without waiting to find out whether it is near the screen. */
  first?: boolean;
  /** In a row that repeats itself: which block of a lap this is. */
  twin?: string;
  onOpen: (id: string) => void;
}

/** How far to either side of a sideways row its photos are kept filled in, in pixels. */
const REACH = 1000;
/**
 * A lookout for the blocks of one sideways row. What matters is where they are in the row,
 * which is what holds them. A row goes round by repeating itself, and each block says which
 * block of a lap it is, so that all its copies are filled in together (see `lookout`).
 */
const rowLookout = () =>
  lookout(
    (block) => block.parentElement,
    REACH,
    0,
    (block) => (block as HTMLElement).dataset.twin,
  );

/** How fast the photos drift: 35 pixels a second, slow enough to look at each one going by. */
const DRIFT = 0.035;

/**
 * Sets a row of photos drifting slowly sideways, for ever.
 *
 * The row is an ordinary sideways scroller, so a trackpad, a swipe or the arrow keys move it
 * as usual. Its photos are laid out two or three laps over (`perLap` blocks to a lap), and
 * the position quietly jumps a lap whenever it strays too near either end, which is what
 * makes it endless. The drift never starts for anyone who has asked their device for less
 * motion, and waits while a photo is open.
 *
 * On the page it also stops while the row is hovered, touched or focused. Full screen
 * (`whole`) the pointer is always over it, so there it only waits out a nudge.
 *
 * A row that has been scrolled out of sight stops altogether, and picks up where it was
 * when it comes back: a long page has dozens of these, and only one or two can be seen.
 */
function useDrift(scroller: RefObject<HTMLDivElement | null>, lap: string, perLap: number, laps: number, whole = false) {
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.children.length <= perLap) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    // The width of one lap: from the first block to its first repeat.
    const span = () => (el.children[perLap] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
    // The furthest left it may sit, which leaves as much spare to the left as to the right.
    const least = (one: number) => Math.max(0, ((laps - 1) * one - el.clientWidth) / 2);

    // Start on the second lap, the one a keyboard can reach.
    let pos = span();
    el.scrollLeft = pos;
    let hover = false;
    let holdUntil = 0;
    let before = performance.now();
    let frame = 0;
    let inSight = false;

    const tick = (now: number) => {
      if (!inSight) {
        frame = 0;
        return;
      }
      const dt = Math.min(now - before, 100);
      before = now;
      const one = span();
      const low = least(one);
      // If the reader moved it, carry on from where they left it.
      if (Math.abs(el.scrollLeft - pos) > 1.5) pos = el.scrollLeft;
      const busy = whole ? !!document.querySelector('dialog.viewer[open]') : el.matches(':focus-within') || !!document.querySelector('dialog[open]');
      const still = calm.matches || hover || now < holdUntil || busy;
      if (!still) pos += dt * DRIFT;
      const wrapped = pos >= low + one ? pos - one : pos < low ? pos + one : pos;
      if (wrapped !== pos || !still) {
        pos = wrapped;
        el.scrollLeft = pos;
      }
      frame = requestAnimationFrame(tick);
    };
    const sight = new IntersectionObserver(([entry]) => {
      inSight = entry.isIntersecting;
      if (!inSight || frame) return;
      before = performance.now();
      frame = requestAnimationFrame(tick);
    });
    sight.observe(el);

    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !whole) hover = true;
    };
    // Moving away sets it going again straight away, however it was last moved.
    const leave = () => {
      hover = false;
      holdUntil = 0;
    };
    // A short wait after each nudge, so the drift does not fight a scroll in progress.
    const hold = () => (holdUntil = performance.now() + 500);
    const nudges = ['wheel', 'touchstart', 'touchmove', 'touchend', 'keydown'] as const;
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    for (const type of nudges) el.addEventListener(type, hold, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      sight.disconnect();
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      for (const type of nudges) el.removeEventListener(type, hold);
    };
  }, [scroller, lap, perLap, laps, whole]);
}

/**
 * The band that breaks up the page: one row of photos drifting slowly sideways, for ever.
 *
 * It opens with photos of its own, which are nowhere else on the page, and carries on with
 * `more`: the rest of the page's photos in an order of its own. So a lap takes minutes, not
 * seconds. The button on its corner gives the photos the whole screen.
 *
 * Until it is near the screen it is only its own height of empty space.
 */
function Band({
  blocks,
  more,
  start,
  first,
  onOpen,
  onFull,
}: {
  blocks: Block<Photo>[];
  more: () => Block<Photo>[];
  start: number;
  first?: boolean;
  onOpen: (id: string) => void;
  onFull: () => void;
}) {
  const section = useRef<HTMLElement>(null);
  const near = useNear(section, first);

  return (
    <section ref={section} className="band" aria-label="A row of photos that scrolls sideways">
      {near ? (
        <BandRow blocks={blocks} more={more} start={start} first={first} onOpen={onOpen} />
      ) : (
        <div className="band-scroll" aria-hidden="true">
          <ul className="bento-block" style={{ '--cols': 1, '--rows': 3 } as React.CSSProperties} />
        </div>
      )}
      <button type="button" className="band-full" onClick={onFull} title="Full screen">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 9.5v-5h5M19.5 9.5v-5h-5M4.5 14.5v5h5M19.5 14.5v5h-5" />
        </svg>
        <span className="sr-only">Full screen</span>
      </button>
    </section>
  );
}

/** The row inside a band. Only the blocks in view, and a little to either side, have their photos in. */
function BandRow({ blocks, more, start, first, onOpen }: { blocks: Block<Photo>[]; more: () => Block<Photo>[]; start: number; first?: boolean; onOpen: (id: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const within = useMemo(rowLookout, []);
  const run = useMemo(() => [...blocks, ...more()], [blocks, more]);
  const lap = run.map((b) => b.key).join(' ');
  const cols = run.reduce((sum, b) => sum + b.cols, 0);
  // A short run is repeated within each lap, so a lap is always wider than the screen.
  const repeats = Math.max(1, Math.ceil(16 / cols));
  // A long one is wider than any screen by itself, and needs only one spare lap, not two.
  const laps = cols * repeats >= 36 ? 2 : 3;
  useDrift(scroller, lap, run.length * repeats, laps);

  let at = start;
  /** One lap. Only the band's own photos, the first time round the second lap, count as being on the page. */
  const lapOf = (n: number) => {
    // How far into the lap each block begins, in cells.
    let across = 0;
    return Array.from({ length: repeats }, (_, r) =>
      run.map((block, i) => {
        const real = n === 1 && r === 0 && i < blocks.length;
        const from = real ? at : 0;
        if (real) at += block.tiles.length;
        // The drift starts at the head of the second lap, so that is filled in from the start.
        // A band built ahead of time is seen before it moves there, at the head of the first.
        const opening = across < 16 && (n === 1 || (n === 0 && first));
        across += block.cols;
        return <BentoBlock key={`${n}-${r}-${block.key}`} block={block} start={from} band echo={!real} first={opening} twin={`${r}-${i}`} onOpen={onOpen} />;
      }),
    );
  };

  return (
    // Focusable so the arrow keys can scroll it.
    <div ref={scroller} className="band-scroll" tabIndex={0} role="group" aria-label="Photos, scroll sideways for more">
      <Lookouts value={within}>{Array.from({ length: laps }, (_, n) => lapOf(n))}</Lookouts>
    </div>
  );
}

/**
 * The same drift with the whole screen to itself: every photo that is showing, in blocks as
 * tall as the screen, going by at the band's pace. Pressing a photo still opens it.
 *
 * How many rows there are depends on the screen: enough that the tiles are about the size
 * they are in the band, and fewer when there are not many photos to go round.
 */
function FullScreen({ photos, onOpen, onClose }: { photos: Photo[]; onOpen: (id: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ rows: number; unit: number; across: number } | null>(null);
  const count = photos.length;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const ideal = Math.min(200, Math.max(112, w * 0.12));
      const rows = Math.max(3, Math.min(Math.round(h / ideal), Math.floor(count / 4)));
      // A little generous, since the gaps come out of it. Near enough for choosing image sizes.
      const unit = Math.round(h / rows);
      const across = Math.ceil(w / unit);
      setFit((now) => (now && now.rows === rows && now.unit === unit && now.across === across ? now : { rows, unit, across }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count]);

  // A mouse wheel only goes up and down, and there is nowhere to go but sideways.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const rows = fit?.rows ?? 0;
  const blocks = useMemo(() => (rows ? fullScreen(photos, rows) : []), [photos, rows]);
  const cols = blocks.reduce((sum, b) => sum + b.cols, 0);
  // With few photos one lap can be narrower than the screen: repeat it until it is not.
  const repeats = fit && cols ? Math.max(1, Math.ceil((fit.across * 1.25 + 2) / cols)) : 1;
  useDrift(scroller, blocks.map((b) => b.key).join(' '), blocks.length * repeats, 2, true);
  const within = useMemo(rowLookout, []);

  let at = 0;
  return (
    <dialog ref={dialog} className="full" aria-label="Every photo, full screen" onClose={onClose} style={{ '--rows': rows || undefined } as React.CSSProperties}>
      <div ref={scroller} className="band-scroll full-scroll" tabIndex={0} role="group" aria-label="Photos, scroll sideways for more">
        <Lookouts value={within}>
          {fit &&
            [0, 1].map((n) => {
              // How far into the lap each block begins, in cells.
              let across = 0;
              return Array.from({ length: repeats }, (_, r) =>
                blocks.map((block, i) => {
                  const real = n === 1 && r === 0;
                  const from = real ? at : 0;
                  if (real) at += block.tiles.length;
                  // It opens at the head of the second lap: that screenful is filled in from the start.
                  const opening = n === 1 && across < fit.across + 2;
                  across += block.cols;
                  return <BentoBlock key={`${n}-${r}-${block.key}`} block={block} start={from} band echo={!real} unit={fit.unit} first={opening} twin={`${r}-${i}`} onOpen={onOpen} />;
                }),
              );
            })}
        </Lookouts>
      </div>
      <button type="button" className="full-close" onClick={() => dialog.current?.close()} aria-label="Leave full screen">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        </svg>
      </button>
    </dialog>
  );
}

/** One block of tiles. It always holds its shape and its place; the tiles are only in it while it is near. */
function BentoBlock({ block, start, eager, band, echo, unit, first, twin, onOpen }: BlockProps) {
  const ref = useRef<HTMLUListElement>(null);
  const near = useNear(ref, first);
  const style = {
    '--cols': block.cols,
    '--rows': block.rows,
    aspectRatio: band ? undefined : `${block.ratio ?? block.cols / block.rows}`,
    maxWidth: block.maxWidth ? `${block.maxWidth}rem` : undefined,
  } as React.CSSProperties;

  return (
    <ul ref={ref} className="bento-block" style={style} aria-hidden={echo || undefined} data-twin={twin}>
      {near &&
        block.tiles.map((tile, i) => (
          <BentoTile key={`${tile.photo.id}-${i}`} tile={tile} order={start + i} eager={eager} band={band} echo={echo} unit={unit} onOpen={onOpen} />
        ))}
    </ul>
  );
}

function BentoTile({ tile, order, eager, band, echo, unit, onOpen }: Omit<BlockProps, 'block' | 'start' | 'first' | 'twin'> & { tile: Tile<Photo>; order: number }) {
  const { photo } = tile;
  // In a row of square cells the picture fills its tile, so it is drawn as wide as the tile
  // or as wide as its own shape makes it at the tile's height, whichever is more. In cells.
  const cells = Math.max(tile.w, (tile.h * photo.w) / photo.h);
  // A cell in the band is 11vw, but never under 6.4rem or over 10.5rem (see site.css).
  const sizes = unit
    ? `${Math.round(cells * unit)}px`
    : band
      ? `(max-width: 930px) ${Math.round(cells * 102)}px, (max-width: 1527px) ${Math.round(cells * 11)}vw, ${Math.round(cells * 168)}px`
      : `min(${Math.round(tile.share * 100)}vw, ${Math.round(tile.share * 1180)}px)`;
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
          sizes={sizes}
          alt={alt(photo)}
          width={photo.w}
          height={photo.h}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ backgroundColor: photo.color }}
        />
        <Who dogs={photo.dogs} />
      </button>
    </li>
  );
}
