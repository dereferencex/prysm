import { useEffect, useMemo, useState } from "react";

import { usePlaylist } from "@/context/PlaylistContext";
import { fetchText } from "@/lib/m3u-parser";
import { m3uSource, VodAvailability, VodSource, xtreamSource } from "@/lib/vod-source";
import { parseXtreamGetUrl } from "@/lib/xtream";
import { createVodClient } from "@/lib/xtream-vod";

// One Xtream source (and cache) per account for the whole app session, so
// moving between tabs never repeats a request.
const xtreamSources = new Map<string, VodSource>();

/**
 * The movies/series source for the active playlist: the Xtream API for an
 * Xtream login, or the movies and episodes found in an M3U. Null when the
 * playlist has neither.
 */
export function useVod(): VodSource | null {
  const { playlist } = usePlaylist();
  const url = playlist?.url;
  const vod = playlist?.vod;
  return useMemo(() => {
    const account = url ? parseXtreamGetUrl(url) : null;
    if (account) {
      const key = `${account.base}|${account.username}|${account.password}`;
      let source = xtreamSources.get(key);
      if (!source) {
        source = xtreamSource(createVodClient(account, fetchText));
        xtreamSources.set(key, source);
      }
      return source;
    }
    return vod ? m3uSource(vod) : null;
  }, [url, vod]);
}

const NONE: VodAvailability = { movies: false, series: false };

/** Which of the Movies / Series tabs have something to show. */
export function useVodAvailability(): VodAvailability {
  const source = useVod();
  const [available, setAvailable] = useState<VodAvailability>(NONE);
  useEffect(() => {
    let cancelled = false;
    setAvailable(NONE);
    source
      ?.availability()
      .then((a) => !cancelled && setAvailable(a))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [source]);
  return available;
}
