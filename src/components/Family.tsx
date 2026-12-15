'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DOGS, type DogId } from '../data/dogs';
import { alt, src, type Photo } from '../data/photos';
import { shrink } from '../lib/shrink';
import { Glyph } from './Glyph';
import { Paw } from './Paw';
import { Who } from './PhotoWall';

// ---------- Adding ----------

interface Pick {
  key: string;
  dogs: DogId[];
  /** queued -> shrinking -> ready -> sending -> sent, then cleared from the page; or stuck, with why. */
  state: 'queued' | 'shrinking' | 'ready' | 'sending' | 'sent' | 'stuck';
  why?: string;
  blob?: Blob;
  date?: string;
  preview?: string;
}

let nextKey = 0;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends one photo, and has two more goes if the request does not arrive or the server trips up.
 * Trying again is safe: the server recognises a picture it already has and does not add it twice.
 */
async function post(body: FormData): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch('/family/upload', { method: 'POST', body });
      if (response.status < 500 || attempt === 3) return response;
    } catch (error) {
      if (attempt === 3) throw error;
    }
    await wait(attempt * 1500);
  }
}

/** Choose photos, say who is in each, send them. */
export function Uploader() {
  const router = useRouter();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [sending, setSending] = useState(false);
  /** Set once Add has been pressed with a photo still untagged, to point out which. */
  const [nudged, setNudged] = useState(false);
  const [added, setAdded] = useState(0);
  /** While sending: which one of how many. */
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const previews = useRef(new Set<string>());
  /** Photos left out before their turn to be got ready came, so that turn can be skipped. */
  const leftOut = useRef(new Set<string>());
  /** Photos are got ready one after another. A phone opening forty large photos at once runs out of memory. */
  const line = useRef<Promise<unknown>>(Promise.resolve());

  // Previews are held by the browser until let go of.
  useEffect(() => {
    const held = previews.current;
    return () => held.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const change = (key: string, to: Partial<Pick>) => setPicks((now) => now.map((p) => (p.key === key ? { ...p, ...to } : p)));
  const letGo = (pick: Pick) => {
    if (!pick.preview) return;
    URL.revokeObjectURL(pick.preview);
    previews.current.delete(pick.preview);
  };
  const drop = (pick: Pick) => {
    letGo(pick);
    leftOut.current.add(pick.key);
    setPicks((now) => now.filter((p) => p.key !== pick.key));
  };

  const choose = (files: File[]) => {
    setAdded(0);
    for (const file of files) {
      const key = `pick-${nextKey++}`;
      setPicks((now) => [...now, { key, dogs: [], state: 'queued' }]);
      line.current = line.current.then(() => {
        if (leftOut.current.has(key)) return;
        change(key, { state: 'shrinking' });
        return shrink(file).then(
          ({ blob, date }) => {
            if (leftOut.current.has(key)) return;
            const preview = URL.createObjectURL(blob);
            previews.current.add(preview);
            change(key, { state: 'ready', blob, date, preview });
          },
          () => change(key, { state: 'stuck', why: `${file.name} could not be opened as a photo.` }),
        );
      });
    }
  };

  // Worked out from the list as it is now, not as it was drawn, so two quick taps both count.
  const toggleDog = (key: string, id: DogId) =>
    setPicks((now) => now.map((p) => (p.key === key ? { ...p, dogs: p.dogs.includes(id) ? p.dogs.filter((d) => d !== id) : [...p.dogs, id] } : p)));

  const ready = picks.filter((p) => p.state === 'ready');
  const untagged = ready.some((p) => p.dogs.length === 0);

  const send = async () => {
    if (untagged) {
      setNudged(true);
      return;
    }
    setSending(true);
    setNudged(false);
    let count = 0;
    // One at a time: phones on a weak signal manage that far better than several at once.
    for (const [i, pick] of ready.entries()) {
      setProgress({ at: i + 1, of: ready.length });
      change(pick.key, { state: 'sending' });
      try {
        const body = new FormData();
        body.set('photo', pick.blob!, 'photo.jpg');
        body.set('dogs', pick.dogs.join(','));
        body.set('date', pick.date!);
        const response = await post(body);
        if (!response.ok) {
          const { error } = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(response.status === 401 ? 'You have been signed out. Reload the page and sign in again.' : (error ?? 'That did not work.'));
        }
        count++;
        // It stays where it is, ticked, until the whole batch is through: nothing jumps about mid-send.
        change(pick.key, { state: 'sent' });
      } catch (error) {
        change(pick.key, {
          state: 'stuck',
          // A request that never arrived is a TypeError, worded differently by every browser.
          why: error instanceof Error && !(error instanceof TypeError) ? error.message : 'Could not reach the site.',
        });
      }
    }
    setSending(false);
    setProgress(null);
    setAdded(count);
    setPicks((now) => {
      now.filter((p) => p.state === 'sent').forEach(letGo);
      return now.filter((p) => p.state !== 'sent');
    });
    if (count) router.refresh();
  };

  // A photo that failed to send still has its shrunk copy, so it can simply be tried again.
  const retry = (pick: Pick) => change(pick.key, { state: 'ready', why: undefined });

  return (
    <section className="adder">
      <label className="adder-choose">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v16M4 12h16" />
        </svg>
        Choose photos
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={sending}
          onChange={(e) => {
            choose([...(e.target.files ?? [])]);
            // So the same photo can be chosen again after being removed.
            e.target.value = '';
          }}
        />
      </label>

      {picks.length > 0 && (
        <ul className="picks">
          {picks.map((pick) => {
            const unopened = pick.state === 'stuck' && !pick.blob;
            return (
              <li key={pick.key} className="pick" data-state={pick.state}>
                <div className="pick-photo">
                  {pick.preview && <img src={pick.preview} alt="" />}
                  {(pick.state === 'queued' || pick.state === 'shrinking') && (
                    <span className="pick-wait">
                      <Paw />
                      <span className="sr-only">Getting it ready</span>
                    </span>
                  )}
                  {pick.state === 'sending' && (
                    <span className="pick-wait is-over">
                      <Paw />
                      <span className="sr-only">Sending</span>
                    </span>
                  )}
                  {pick.state === 'sent' && (
                    <span className="pick-sent">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5.5 12.5l4.2 4.2 8.8-9.4" />
                      </svg>
                      <span className="sr-only">On the site</span>
                    </span>
                  )}
                  {unopened && <p className="pick-why">{pick.why}</p>}
                  {/* Once sending has begun the batch is settled: nothing can be left out or retagged. */}
                  {!sending && pick.state !== 'sent' && (
                    <button type="button" className="pick-drop" onClick={() => drop(pick)} aria-label="Leave this one out">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                      </svg>
                    </button>
                  )}
                </div>
                {!unopened && (
                  <div className="bar is-who" role="group" aria-label="Who is in this photo">
                    {DOGS.map((dog) => (
                      <button
                        key={dog.id}
                        type="button"
                        aria-label={dog.name}
                        aria-pressed={pick.dogs.includes(dog.id)}
                        disabled={sending || pick.state !== 'ready'}
                        style={{ '--accent': dog.accent } as React.CSSProperties}
                        onClick={() => toggleDog(pick.key, dog.id)}
                      >
                        <Glyph id={dog.id} />
                        <span>{dog.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {pick.state === 'stuck' && pick.blob && (
                  <p className="pick-why">
                    {pick.why}{' '}
                    <button type="button" className="text-button" onClick={() => retry(pick)}>
                      Try again
                    </button>
                  </p>
                )}
                {nudged && pick.state === 'ready' && pick.dogs.length === 0 && <p className="pick-why">Who is in this one?</p>}
              </li>
            );
          })}
        </ul>
      )}

      {(ready.length > 0 || progress) && (
        <button type="button" className="button adder-send" onClick={send} disabled={sending}>
          {progress ? `Adding ${progress.at} of ${progress.of}` : `Add ${ready.length === 1 ? 'this photo' : `these ${ready.length} photos`}`}
        </button>
      )}

      <p className="adder-done" role="status">
        {added > 0 && !sending ? `${added === 1 ? 'That photo is' : `Those ${added} photos are`} on the site.` : ''}
      </p>
    </section>
  );
}

// ---------- Taking down ----------

/** Every photo on the site, each with a way to take it off again. */
export function TakeDown({ photos }: { photos: Photo[] }) {
  const router = useRouter();
  /** The photo being asked about, and the one on its way out. */
  const [asking, setAsking] = useState<string | null>(null);
  const [going, setGoing] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);

  const takeDown = async (id: string) => {
    setGoing(id);
    setFailed(null);
    try {
      const response = await fetch(`/family/photos/${id}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 404) throw new Error();
      setGone((now) => [...now, id]);
      router.refresh();
    } catch {
      setFailed(id);
    }
    setGoing(null);
    setAsking(null);
  };

  const shown = photos.filter((p) => !gone.includes(p.id));
  if (!shown.length) return null;

  return (
    <section className="takedown">
      <h2>Take one down.</h2>
      <ul>
        {shown.map((photo) => (
          <li key={photo.id}>
            <div className="takedown-photo">
              <img
                src={src(photo, 400)}
                alt={alt(photo)}
                width={photo.w}
                height={photo.h}
                loading="lazy"
                decoding="async"
                style={{ backgroundColor: photo.color }}
              />
              <Who dogs={photo.dogs} />
            </div>
            {asking === photo.id ? (
              <div className="takedown-sure">
                <button type="button" className="takedown-yes" onClick={() => takeDown(photo.id)} disabled={going === photo.id}>
                  {going === photo.id ? 'Taking it down' : 'Yes, take it down'}
                </button>
                <button type="button" className="text-button" onClick={() => setAsking(null)} disabled={going === photo.id}>
                  Keep it
                </button>
              </div>
            ) : (
              <button type="button" className="text-button" onClick={() => setAsking(photo.id)}>
                Take down
              </button>
            )}
            {failed === photo.id && <p className="pick-why">That did not work. Try again.</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
