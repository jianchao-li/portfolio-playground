'use client';

import { useCallback, useEffect, useRef } from 'react';
import { API_BASE, AnalysisResponse, ComparisonResponse } from '@/lib/api';
import { prefersSaveData, whenIdle } from '@/lib/idle';
import {
  InflightBatch, PrefetchPreset, PrefetchQuery, PrefetchStore, awaitPrefetched, backoffAfter,
  canPrefetch, emptyStore, inflightCovers, lookup, prefetchBody, prefetchKey, presetsToPrefetch,
  storeBatch,
} from '@/lib/presetPrefetch';

// Let the page's own requests go first, and skip keys the user is clicking through
const SETTLE_DELAY_MS = 1500;
// A cold Render instance takes ~45 s to answer; don't hold a click longer than this
const PREFETCH_TIMEOUT_MS = 90_000;

export interface PresetPrefetchOptions {
  /** All presets offered as chips. */
  presets: readonly PrefetchPreset[];
  /** Names of portfolios currently shown (these are not prefetched). */
  shownNames: readonly string[];
  /** The current query; results are only used for this exact query. */
  query: PrefetchQuery;
  /** False while the page is loading or refreshing (and before a shared link has loaded). */
  enabled: boolean;
}

export interface PresetPrefetch {
  /**
   * The prefetched /analyze-equivalent response for `preset` under `query`,
   * or null (not prefetched, still loading, or the query changed since).
   */
  get: (preset: PrefetchPreset, query: PrefetchQuery) => AnalysisResponse | null;
  /**
   * Like `get`, but if the batch holding `preset` is still in flight for this
   * query, waits for it. Resolves to null when there is nothing to wait for
   * or the batch failed (never rejects).
   */
  wait: (preset: PrefetchPreset, query: PrefetchQuery) => Promise<AnalysisResponse | null>;
}

/**
 * After the page settles and the browser is idle, load every preset that
 * isn't shown with ONE batched /prefetch (= /compare, unaligned like /analyze), so a
 * preset click can skip the network.
 *
 * - A click while the batch is in flight waits for it (see `wait`) instead
 *   of aborting it and sending its own request. The batch is only aborted
 *   when the query changes or the page unmounts.
 * - Results are dropped when the query (dates, currency, align, rebalance) changes.
 * - Skipped when the visitor asked to save data or the tab is hidden.
 * - Silent: errors are ignored; a 429 pauses prefetching for a minute.
 * - Uses the backend's /prefetch endpoint (same as /compare), which has its
 *   own rate-limit budget, so prefetching never uses up the visitor's
 *   /compare budget.
 */
export function usePresetPrefetch({ presets, shownNames, query, enabled }: PresetPrefetchOptions): PresetPrefetch {
  const storeRef = useRef<PrefetchStore>(emptyStore());
  const inflightRef = useRef<(InflightBatch & { controller: AbortController }) | null>(null);
  const backoffUntilRef = useRef(0);
  const key = prefetchKey(query);
  const missing = presetsToPrefetch(presets, shownNames);
  // Stable dependency for the set of presets to load
  const missingKey = missing.map((p) => p.name).join('\n');

  // A new query invalidates everything prefetched (or being prefetched) for the old one
  if (storeRef.current.key !== null && storeRef.current.key !== key) {
    storeRef.current = emptyStore();
  }
  if (inflightRef.current && inflightRef.current.key !== key) {
    inflightRef.current.controller.abort();
    inflightRef.current = null;
  }

  const queryRef = useRef(query);
  queryRef.current = query;
  const missingRef = useRef(missing);
  missingRef.current = missing;

  // Abort a batch still running when the page goes away
  useEffect(() => () => {
    inflightRef.current?.controller.abort();
    inflightRef.current = null;
  }, []);

  useEffect(() => {
    if (!enabled || !missingKey) return;
    // Already prefetched (or prefetching) these presets for this query
    const store = storeRef.current;
    if (store.key === key && missingRef.current.every((p) => store.entries.has(p.name))) return;
    if (inflightCovers(inflightRef.current, key, missingRef.current)) return;

    // Only the idle wait is cancelled when `enabled` flips (e.g. a click starts
    // loading); a request already sent keeps running for clicks to join
    return whenIdle(() => {
      const now = Date.now();
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (!canPrefetch({ saveData: prefersSaveData(), hidden, now, backoffUntil: backoffUntilRef.current })) return;
      const batch = missingRef.current;
      const q = queryRef.current;
      const batchKey = prefetchKey(q);
      if (inflightCovers(inflightRef.current, batchKey, batch)) return;
      inflightRef.current?.controller.abort();

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PREFETCH_TIMEOUT_MS);
      // Starts on the next microtask, so inflightRef is set before it can settle
      const promise = Promise.resolve().then(async (): Promise<PrefetchStore | null> => {
        try {
          const response = await fetch(`${API_BASE}/api/portfolio/prefetch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: prefetchBody(batch, q),
            signal: controller.signal,
          });
          backoffUntilRef.current = backoffAfter(response.status, Date.now(), backoffUntilRef.current);
          if (!response.ok) return null;
          const body = (await response.json()) as ComparisonResponse;
          const landed = storeBatch(batchKey, batch, body.portfolios);
          // Keep it only if the query is still the same
          if (prefetchKey(queryRef.current) === batchKey) storeRef.current = landed;
          return landed;
        } catch {
          return null; // silent: aborted, offline, backend asleep...
        } finally {
          clearTimeout(timeout);
          if (inflightRef.current?.controller === controller) inflightRef.current = null;
        }
      });
      inflightRef.current = { key: batchKey, names: new Set(batch.map((p) => p.name)), promise, controller };
    }, { delayMs: SETTLE_DELAY_MS });
  }, [enabled, key, missingKey]);

  const get = useCallback(
    (preset: PrefetchPreset, q: PrefetchQuery) => lookup(storeRef.current, prefetchKey(q), preset),
    []
  );
  const wait = useCallback(
    (preset: PrefetchPreset, q: PrefetchQuery) =>
      awaitPrefetched(storeRef.current, inflightRef.current, prefetchKey(q), preset),
    []
  );
  return { get, wait };
}
