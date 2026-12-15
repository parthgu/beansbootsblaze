import { createContext, useContext, useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Knowing what is near the screen, so that only that much of a long page has to be built.
 *
 * A page of a thousand photos is mostly out of sight. Each piece of it (a block of tiles, a
 * band, a print on a wall) keeps its place and its size but is left empty until it comes
 * within a couple of screens, and is emptied again once it is well behind. The page is the
 * same height either way, so nothing moves.
 */

type Heard = (near: boolean) => void;

export interface Lookout {
  /** Whether `el` is near right now, measured on the spot. */
  near(el: Element): boolean;
  /** Calls `heard` whenever `el` comes near or goes away again. Returns how to stop. */
  watch(el: Element, heard: Heard): () => void;
}

/**
 * Watches for things coming within `x` pixels sideways and `y` pixels up or down of the
 * screen, or of a scroller, for what is inside one. `root` finds the scroller from any one
 * of the things in it (they all share it); returning null means the screen.
 *
 * It is found from the thing itself, not handed over by whoever drew the scroller, because
 * the things inside are ready to be measured before the scroller's own ref is.
 *
 * `twin` is for a row that goes round and round by laying the same photos out several times
 * and jumping from one copy to the next. It names what a thing is a copy of. Copies are near
 * together or not at all, so the place the row jumps to is always already filled in.
 */
export function lookout(root: (el: Element) => Element | null, x: number, y: number, twin?: (el: Element) => string | undefined): Lookout {
  let observer: IntersectionObserver | null = null;
  const watched = new Map<Element, Heard>();
  /** What the observer last said of each thing, and which things are copies of which. */
  const seen = new Map<Element, boolean>();
  const twins = new Map<string, Set<Element>>();

  const tell = (el: Element) => {
    const name = twin?.(el);
    const copies = name === undefined ? undefined : twins.get(name);
    if (!copies) return watched.get(el)?.(seen.get(el) ?? false);
    let any = false;
    for (const copy of copies) any ||= seen.get(copy) === true;
    for (const copy of copies) watched.get(copy)?.(any);
  };

  return {
    near(el) {
      const box = el.getBoundingClientRect();
      const within = root(el)?.getBoundingClientRect() ?? { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth };
      return box.bottom >= within.top - y && box.top <= within.bottom + y && box.right >= within.left - x && box.left <= within.right + x;
    },
    watch(el, heard) {
      observer ??= new IntersectionObserver(
        (entries) => {
          for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
          for (const entry of entries) tell(entry.target);
        },
        { root: root(el), rootMargin: `${y}px ${x}px` },
      );
      const name = twin?.(el);
      if (name !== undefined) twins.set(name, (twins.get(name) ?? new Set()).add(el));
      watched.set(el, heard);
      observer.observe(el);
      return () => {
        watched.delete(el);
        seen.delete(el);
        if (name !== undefined) twins.get(name)?.delete(el);
        observer?.unobserve(el);
      };
    },
  };
}

/** The page itself: anything within about two screens above or below what is showing. */
const PAGE = lookout(() => null, 0, 1800);

/** Which lookout the pieces underneath answer to. A sideways scroller supplies its own. */
export const Lookouts = createContext<Lookout>(PAGE);

/**
 * True while `ref` is near. `first` is the answer until it can be measured, which is what
 * the page is built with ahead of time: true for whatever is at the top.
 */
export function useNear(ref: RefObject<Element | null>, first = false): boolean {
  const from = useContext(Lookouts);
  const [near, setNear] = useState(first);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measured before anything is painted, so what is on screen is never seen empty.
    if (from.near(el)) setNear(true);
    // Whatever holds the keyboard's place is kept, however far away it gets.
    return from.watch(el, (now) => setNear(now || el.contains(document.activeElement)));
  }, [from, ref]);
  return near;
}
