'use client';

import { useSyncExternalStore } from 'react';
import type { DogId } from '../data/dogs';

/**
 * What the rest of the page knows about the park: which things the visitor has tried, and
 * what each dog was last seen doing. The park writes to it, the heading and the dog cards
 * read from it. It lives outside React so it survives moving from page to page.
 */

/** Things to try in the park, in the order the page suggests them. */
export const DEEDS = ['throw', 'pet', 'lift', 'bell', 'squirrel', 'hydrant', 'tug'] as const;
export type Deed = (typeof DEEDS)[number];

const KEY = 'bbb:deeds';

let done: readonly Deed[] = [];
let seen: Partial<Record<DogId, string>> = {};
let loaded = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

const subscribe = (fn: () => void) => {
  // The saved list is read on first use, after the page has woken up, so what the server
  // drew and what the browser first draws are the same.
  if (!loaded) {
    loaded = true;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) done = DEEDS.filter((d) => saved.includes(d));
    } catch {
      /* private mode, or nothing saved */
    }
    if (done.length) queueMicrotask(tell);
  }
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    /* private mode */
  }
};

export function didDeed(deed: Deed) {
  if (done.includes(deed)) return;
  done = DEEDS.filter((d) => d === deed || done.includes(d));
  save();
  tell();
}

export function forgetDeeds() {
  done = [];
  save();
  tell();
}

export function sawDogs(next: Record<DogId, string>) {
  if ((Object.keys(next) as DogId[]).every((id) => seen[id] === next[id])) return;
  seen = { ...next };
  tell();
}

const NONE: readonly Deed[] = [];
export const useDeeds = () => useSyncExternalStore(subscribe, () => done, () => NONE);

/** What this dog was last seen doing in the park, or null if the park has not run yet. */
export const useLastSeen = (id: DogId) => useSyncExternalStore(subscribe, () => seen[id] ?? null, () => null);
