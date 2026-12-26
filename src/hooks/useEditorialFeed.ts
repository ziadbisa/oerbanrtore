import { useCallback, useEffect, useState } from 'react';
import {
  type ContentFeedWithRuns,
  fetchEditorialFeed,
  getSeedFallbackFeed,
} from '../services/contentApi';

export function useEditorialFeed(options?: { includeRuns?: boolean }) {
  const includeRuns = Boolean(options?.includeRuns);
  const [feed, setFeed] = useState<ContentFeedWithRuns>(() => getSeedFallbackFeed());
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(
    async (forceRefresh = false) => {
      setIsLoading(true);
      try {
        const next = await fetchEditorialFeed({ forceRefresh, includeRuns });
        setFeed(next);
      } finally {
        setIsLoading(false);
      }
    },
    [includeRuns]
  );

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    fetchEditorialFeed({ includeRuns })
      .then((next) => {
        if (active) setFeed(next);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [includeRuns]);

  return {
    items: feed.items,
    editionDate: feed.editionDate,
    lastUpdatedAt: feed.lastUpdatedAt,
    source: feed.source,
    latestRun: feed.latestRun,
    runs: feed.runs || [],
    agentAutoSyncedToday: feed.agentAutoSyncedToday,
    isLoading,
    refresh: () => load(true),
  };
}
