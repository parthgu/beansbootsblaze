'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../lib/sfx';
import type { Playground } from '../play/playground';
import { Glyph } from './Glyph';

// The park is the heaviest thing on the site (it brings three.js with it), so it is
// fetched on its own after the heading has painted, and never runs on the server.
const Yard = dynamic(() => import('./Yard').then((m) => m.Yard), { ssr: false });

/**
 * The title, one piece at a time. `at` is where the middle of each piece falls along the
 * line, from -1 at the left end to 1 at the right: it is what bends the title into an arch
 * (and, played as a xylophone, what makes the middle letters the high notes). The numbers
 * are the letter widths of the display font, measured once.
 */
type Piece = { ch: string; at: number } | { mark: 'beans' | 'boots' | 'blaze'; ch: string; at: number };
const LINES: Piece[][] = [
  [
    { ch: 'B', at: -0.94 },
    { ch: 'e', at: -0.82 },
    { ch: 'a', at: -0.72 },
    { ch: 'n', at: -0.61 },
    { ch: 's', at: -0.51 },
    { mark: 'beans', ch: ',', at: -0.42 },
  ],
  [
    { ch: 'B', at: -0.27 },
    { ch: 'o', at: -0.16 },
    { ch: 'o', at: -0.05 },
    { ch: 't', at: 0.06 },
    { ch: 's', at: 0.16 },
  ],
  [
    { mark: 'boots', ch: '&', at: 0.34 },
    { ch: 'B', at: 0.5 },
    { ch: 'l', at: 0.58 },
    { ch: 'a', at: 0.66 },
    { ch: 'z', at: 0.76 },
    { ch: 'e', at: 0.87 },
    { mark: 'blaze', ch: '.', at: 0.96 },
  ],
];

const HOP: Keyframe[] = [
  { transform: 'translateY(0) scale(1, 1)' },
  { transform: 'translateY(0.04em) scale(1.12, 0.84)', offset: 0.18 },
  { transform: 'translateY(-0.26em) scale(0.92, 1.12)', offset: 0.45 },
  { transform: 'translateY(0.02em) scale(1.06, 0.94)', offset: 0.75 },
  { transform: 'translateY(0) scale(1, 1)' },
];

/**
 * How tall one screen is, in pixels, on a phone; null to leave it to the stylesheet.
 *
 * The park's window is one screen tall, measured with the browser's bars showing (100svh),
 * so that it holds still when the bars slide away as you scroll. Some browsers built into
 * other apps (the Google app is one) get that wrong: they resize the whole page as their
 * bars come and go, and every measure of the screen's height changes with it. The park then
 * re-fits itself on each frame of the scroll, growing and shrinking as it goes. So on a
 * touch screen the height is held here instead. It follows a turn of the phone, takes a
 * smaller screen at once (nothing may end up under a bar), and ignores the screen growing
 * by a bar's worth.
 */
function useSteadyScreen(probe: React.RefObject<HTMLElement | null>) {
  const [screen, setScreen] = useState<number | null>(null);
  useEffect(() => {
    const el = probe.current;
    if (!el || !window.matchMedia('(pointer: coarse)').matches) return;
    let width = 0;
    let height = 0;
    const measure = () => {
      const w = document.documentElement.clientWidth;
      const h = el.offsetHeight;
      if (!h) return;
      // Bars hiding: no wider, and taller by less than a quarter. Anything more is a new window.
      if (w === width && h > height && h - height < height * 0.25) return;
      width = w;
      height = h;
      setScreen(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [probe]);
  return screen;
}

export function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const screen = useSteadyScreen(probe);
  const copy = useRef<HTMLDivElement>(null);
  const park = useRef<Playground | null>(null);
  const last = useRef<Element | null>(null);
  const [headroom, setHeadroom] = useState(0.24);
  const [busy, setBusy] = useState(false);
  const muted = useSyncExternalStore(sfx.subscribe, () => sfx.muted, () => false);

  // Keep the yard clear of the heading, however the heading wraps.
  useEffect(() => {
    const measure = () => {
      if (!stage.current || !copy.current) return;
      // The heading stays at the top of the window (see site.css), so its height is how
      // much of the park's window it takes up.
      setHeadroom(Math.round((copy.current.offsetHeight / stage.current.offsetHeight) * 100) / 100);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (stage.current) ro.observe(stage.current);
    if (copy.current) ro.observe(copy.current);
    return () => ro.disconnect();
  }, []);

  // The squirrel and the hydrant have to wait their turn while the dogs are busy with something.
  useEffect(() => {
    const id = window.setInterval(() => setBusy(!!park.current?.busy), 200);
    return () => window.clearInterval(id);
  }, []);

  /**
   * The title is a toy too: run the pointer along it and each letter hops and plays its
   * note. It sits behind the park's canvas so the trees can slide over it, which means it
   * never sees the pointer itself; the park passes on whatever lands on open sky.
   */
  const touchSky = useCallback((x: number, y: number, pressed: boolean) => {
    let hit: HTMLElement | null = null;
    for (const el of copy.current?.querySelectorAll<HTMLElement>('.wm-piece') ?? []) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 4) {
        hit = el;
        break;
      }
    }
    if (!hit) {
      last.current = null;
      return;
    }
    if (hit === last.current && !pressed) return;
    last.current = hit;
    sfx.note((+(hit.dataset.at ?? 0) + 1) / 2);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    hit.firstElementChild?.animate(HOP, { duration: pressed ? 620 : 480, easing: 'ease-out' });
  }, []);

  const remote = (
    <div className="remote" role="group" aria-label="Set something off in the park">
      <button type="button" className="remote-button is-bell" onClick={() => park.current?.ringBell()}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 4.5c-4.7 0-7.6 3.5-7.6 8.2 0 4.4-1.1 6.3-2.4 7.8-.9 1 0 2.5 1.3 2.5h17.4c1.3 0 2.2-1.5 1.3-2.5-1.3-1.5-2.4-3.4-2.4-7.8 0-4.7-2.9-8.2-7.6-8.2Z" />
          <circle cx="16" cy="26.3" r="2.5" />
        </svg>
        <span>Doorbell</span>
      </button>
      <button type="button" className="remote-button is-squirrel" disabled={busy} onClick={() => park.current?.spotSquirrel()}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8.6 14.5h14.8c.3 6.8-2.8 12-7.4 13.5-4.6-1.5-7.7-6.7-7.4-13.5Z" />
          <path className="cap" d="M6.6 13.6c0-4.3 4.2-7.2 9.4-7.2s9.4 2.9 9.4 7.2c0 .9-.7 1.5-1.6 1.5H8.2c-.9 0-1.6-.6-1.6-1.5Z" />
          <path className="cap" d="M15 7c0-1.7.8-3 2.4-3.6" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span>Squirrel!</span>
      </button>
      <button type="button" className="remote-button is-hydrant" disabled={busy} onClick={() => park.current?.spray()}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 3.8c3.4 4.6 8.2 9.4 8.2 14.7a8.2 8.2 0 0 1-16.4 0c0-5.3 4.8-10.1 8.2-14.7Z" />
          <path className="shine" d="M12.4 18.6c0 2.2 1.3 3.9 3.2 4.5" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span>Hydrant</span>
      </button>
      {/* Only the park and the title make any noise, so the switch lives here with them. */}
      <button
        type="button"
        className="remote-sound"
        aria-pressed={!muted}
        onClick={() => {
          sfx.unlock();
          sfx.muted = !muted;
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" />
          {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" />}
        </svg>
        <span className="sr-only">{muted ? 'Turn sound on' : 'Turn sound off'}</span>
      </button>
    </div>
  );

  let n = 0;
  return (
    <section className="hero" style={{ '--headroom': headroom, ...(screen && { '--screen': `${screen}px` }) } as React.CSSProperties}>
      <span className="hero-probe" ref={probe} aria-hidden="true" />
      {/* The park's window: the sky, the title in front of it, and the park in front of that. */}
      <div className="hero-stage" ref={stage}>
        {/* Between the sky and the park: in front of the sun, behind the hills. First in the
            window so that it can hold to the top of it while the rest scrolls (see site.css). */}
        <div className="hero-pin">
          <div className="hero-copy" ref={copy}>
            <h1 className="wordmark" aria-label="Beans, Boots & Blaze">
              {LINES.map((line, l) => (
                <span key={l} className="wm-line" aria-hidden="true">
                  {line.map((piece) => {
                    const i = n++;
                    const mark = 'mark' in piece ? piece.mark : null;
                    return (
                      <span
                        key={i}
                        className={`wm-piece${mark ? ` is-mark is-${mark}` : ''}`}
                        data-at={piece.at}
                        style={{ '--at': piece.at, '--i': i } as React.CSSProperties}
                      >
                        <span>{mark === 'beans' ? <Glyph id="beans" /> : mark === 'blaze' ? <Glyph id="blaze" /> : piece.ch}</span>
                      </span>
                    );
                  })}
                </span>
              ))}
            </h1>
          </div>
        </div>
        <div className="sky" aria-hidden="true">
          <span className="sun" />
          <i /><i /><i /><i />
        </div>
        <Yard headroom={headroom} footroom={0.15} park={park} onElsewhere={touchSky} />
        {remote}
      </div>
    </section>
  );
}
