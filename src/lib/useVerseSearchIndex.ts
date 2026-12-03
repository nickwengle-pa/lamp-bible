"use client";

import { useEffect, useState } from "react";
import {
  SearchTextFile,
  VerseSearchIndex,
  buildSearchIndex,
} from "./verse-search";

/**
 * Loads the offline search text once per visit and shares it across opens.
 * The BSB arrives first so search works right away; the KJV follows in the
 * background so older wording ("thy", "unto") is found too.
 */
type Listener = (index: VerseSearchIndex | null, error: string | null) => void;

let current: VerseSearchIndex | null = null;
let failure: string | null = null;
let started = false;
const listeners = new Set<Listener>();

function publish() {
  listeners.forEach((l) => l(current, failure));
}

async function fetchText(id: "bsb" | "kjv"): Promise<SearchTextFile> {
  const res = await fetch(`/search/${id}.json`);
  if (!res.ok) throw new Error(`Search text did not load (${res.status})`);
  return (await res.json()) as SearchTextFile;
}

/** Let the screen paint before a long synchronous step. */
const nextFrame = () => new Promise((r) => setTimeout(r, 16));

async function start() {
  try {
    const kjvPromise = fetchText("kjv").catch(() => null);
    const bsb = await fetchText("bsb");
    await nextFrame();
    current = buildSearchIndex([bsb]);
    publish();
    const kjv = await kjvPromise;
    if (kjv) {
      await nextFrame();
      current = buildSearchIndex([bsb, kjv]);
      publish();
    }
  } catch (err) {
    failure = err instanceof Error ? err.message : "Search could not load";
    started = false; // allow a retry next time the search opens
    publish();
  }
}

export function useVerseSearchIndex(active: boolean) {
  const [state, setState] = useState<{ index: VerseSearchIndex | null; error: string | null }>({
    index: current,
    error: failure,
  });

  useEffect(() => {
    const listener: Listener = (index, error) => setState({ index, error });
    listeners.add(listener);
    if (active && !started) {
      started = true;
      failure = null;
      void start();
    }
    return () => {
      listeners.delete(listener);
    };
  }, [active]);

  return state;
}
