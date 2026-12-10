/**
 * Xtream Codes movies (VOD) and series.
 *
 * Catalogues are far too large to store with the playlist (hundreds of
 * categories, thousands of titles each), so they are fetched on demand one
 * category at a time and cached in memory for the session. Requests run one
 * at a time: accounts are often limited to a single connection, and some
 * panels reject an identical request repeated within about a second.
 */

export interface XtreamAccount {
  base: string;
  username: string;
  password: string;
}

export interface VodCategory {
  id: string;
  name: string;
}

export interface Movie {
  id: string;
  name: string;
  poster?: string;
  rating?: string;
  year?: string;
  extension: string;
  directUrl?: string;
  headers?: Record<string, string>;
}

export interface SeriesItem {
  id: string;
  name: string;
  cover?: string;
  plot?: string;
  genre?: string;
  rating?: string;
  year?: string;
}

export interface Episode {
  id: string;
  season: number;
  episode: number;
  title: string;
  plot?: string;
  duration?: string;
  image?: string;
  extension: string;
  directUrl?: string;
  headers?: Record<string, string>;
}

export interface SeriesDetail {
  name: string;
  cover?: string;
  plot?: string;
  genre?: string;
  cast?: string;
  releaseDate?: string;
  seasons: { season: number; episodes: Episode[] }[];
}

// ── Pure converters ─────────────────────────────────────────────────────────

const str = (v: unknown): string =>
  v === undefined || v === null ? "" : String(v).trim();

const optional = (v: unknown): string | undefined => str(v) || undefined;

const httpUrl = (v: unknown): string | undefined => {
  const s = str(v);
  return /^https?:\/\//i.test(s) ? s : undefined;
};

/** Year from a release date like "2026-09-02" or a name like "Title (2026)". */
function yearOf(...candidates: unknown[]): string | undefined {
  for (const c of candidates) {
    const m = /\b(19|20)\d{2}\b/.exec(str(c));
    if (m) return m[0];
  }
  return undefined;
}

function rating(v: unknown): string | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0
    ? (Math.round(n * 10) / 10).toString()
    : undefined;
}

export function toCategories(data: unknown): VodCategory[] {
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const out: VodCategory[] = [];
  for (const c of data) {
    const id = str(c?.category_id);
    const name = str(c?.category_name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name });
  }
  return out;
}

export function toMovies(data: unknown): Movie[] {
  if (!Array.isArray(data)) return [];
  const list = [...data].sort(
    (a, b) => (Number(a?.num) || 0) - (Number(b?.num) || 0),
  );
  const out: Movie[] = [];
  for (const m of list) {
    const id = str(m?.stream_id);
    if (!id) continue;
    const name = str(m?.name) || `Movie ${id}`;
    out.push({
      id,
      name,
      poster: httpUrl(m?.stream_icon),
      rating: rating(m?.rating),
      year: yearOf(m?.year, m?.releaseDate, name),
      extension: str(m?.container_extension) || "mp4",
      directUrl: httpUrl(m?.direct_source),
    });
  }
  return out;
}

export function toSeriesList(data: unknown): SeriesItem[] {
  if (!Array.isArray(data)) return [];
  const list = [...data].sort(
    (a, b) => (Number(a?.num) || 0) - (Number(b?.num) || 0),
  );
  const out: SeriesItem[] = [];
  for (const s of list) {
    const id = str(s?.series_id);
    if (!id) continue;
    const name = str(s?.name) || `Series ${id}`;
    out.push({
      id,
      name,
      cover: httpUrl(s?.cover),
      plot: optional(s?.plot),
      genre: optional(s?.genre),
      rating: rating(s?.rating),
      year: yearOf(s?.year, s?.releaseDate, s?.release_date, name),
    });
  }
  return out;
}

/**
 * Converts a get_series_info response. Episodes are keyed by season number;
 * the `seasons` array is often empty, so seasons come from the episode keys.
 */
export function toSeriesDetail(data: any, fallbackName = ""): SeriesDetail {
  const info = data?.info ?? {};
  const raw = data?.episodes;
  const groups: [string, unknown][] = Array.isArray(raw)
    ? raw.map((eps: unknown, i: number) => [String(i + 1), eps])
    : raw && typeof raw === "object"
      ? Object.entries(raw)
      : [];

  const seasons: SeriesDetail["seasons"] = [];
  for (const [key, eps] of groups) {
    if (!Array.isArray(eps)) continue;
    const seasonNum = Number(key) || 0;
    const episodes: Episode[] = [];
    for (const e of eps) {
      const id = str(e?.id);
      if (!id) continue;
      const num = Number(e?.episode_num) || episodes.length + 1;
      episodes.push({
        id,
        season: Number(e?.season) || seasonNum,
        episode: num,
        title: str(e?.title) || `Episode ${num}`,
        plot: optional(e?.info?.plot),
        duration: optional(e?.info?.duration),
        image: httpUrl(e?.info?.movie_image),
        extension: str(e?.container_extension) || "mp4",
        directUrl: httpUrl(e?.direct_source),
      });
    }
    if (episodes.length === 0) continue;
    episodes.sort((a, b) => a.episode - b.episode);
    seasons.push({ season: seasonNum, episodes });
  }
  seasons.sort((a, b) => a.season - b.season);

  return {
    name: str(info.name) || fallbackName,
    cover: httpUrl(info.cover),
    plot: optional(info.plot),
    genre: optional(info.genre),
    cast: optional(info.cast),
    releaseDate: optional(info.releaseDate ?? info.release_date),
    seasons,
  };
}

/** Strips a provider prefix like "4K-AR-DO - Show - " from "S01E01 - Title". */
export function shortEpisodeTitle(title: string, series: string): string {
  const m = /S\d{1,3}\s*E\d{1,4}\s*-\s*(.+)$/i.exec(title);
  if (m) return m[1].trim();
  const idx = series ? title.lastIndexOf(series) : -1;
  if (idx >= 0) {
    const rest = title.slice(idx + series.length).replace(/^[\s\-–:|]+/, "");
    if (rest) return rest;
  }
  return title;
}

// ── Stream URLs ─────────────────────────────────────────────────────────────

const cred = (a: XtreamAccount) =>
  `${encodeURIComponent(a.username)}/${encodeURIComponent(a.password)}`;

export function movieUrl(a: XtreamAccount, m: Movie): string {
  return m.directUrl || `${a.base}/movie/${cred(a)}/${m.id}.${m.extension}`;
}

export function episodeUrl(a: XtreamAccount, e: Episode): string {
  return e.directUrl || `${a.base}/series/${cred(a)}/${e.id}.${e.extension}`;
}

// ── Whole-catalogue search ──────────────────────────────────────────────────

/** URL of the full (all-category) list, indexed natively for search. */
export function fullCatalogUrl(
  a: XtreamAccount,
  kind: "movie" | "series",
): string {
  return (
    `${a.base}/player_api.php?username=${encodeURIComponent(a.username)}` +
    `&password=${encodeURIComponent(a.password)}` +
    `&action=${kind === "movie" ? "get_vod_streams" : "get_series"}`
  );
}

export interface CatalogHitLike {
  id: string;
  name: string;
  image: string;
  extension: string;
  rating: string;
}

export function hitToMovie(h: CatalogHitLike): Movie {
  return {
    id: h.id,
    name: h.name,
    poster: httpUrl(h.image),
    rating: rating(h.rating),
    year: yearOf(h.name),
    extension: h.extension || "mp4",
  };
}

export function hitToSeries(h: CatalogHitLike): SeriesItem {
  return {
    id: h.id,
    name: h.name,
    cover: httpUrl(h.image),
    rating: rating(h.rating),
    year: yearOf(h.name),
  };
}

// ── API client ──────────────────────────────────────────────────────────────

type TextFetcher = (
  url: string,
  timeoutMs?: number,
) => Promise<{ ok: boolean; text: string; error: string }>;

const MIN_GAP_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Creates a client bound to one account. `fetchText` is injected so the
 * client can be unit-tested without network access.
 */
export function createVodClient(
  account: XtreamAccount,
  fetchText: TextFetcher,
) {
  const cache = new Map<string, Promise<any>>();
  let queue: Promise<unknown> = Promise.resolve();
  let lastAt = 0;

  const apiUrl = (action: string) =>
    `${account.base}/player_api.php?username=${encodeURIComponent(account.username)}` +
    `&password=${encodeURIComponent(account.password)}&action=${action}`;

  const request = async (url: string): Promise<any> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const wait = lastAt + MIN_GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      const res = await fetchText(url, 120000);
      lastAt = Date.now();
      if (res.ok) {
        try {
          return JSON.parse(res.text);
        } catch {
          throw new Error("Server did not return valid data");
        }
      }
      if (attempt === 0 && /HTTP (404|429)/.test(res.error)) {
        await sleep(2000);
        continue;
      }
      throw new Error(res.error || "No response from server");
    }
    throw new Error("No response from server");
  };

  /** Serialised, cached GET. Failed requests are evicted so they can retry. */
  const get = (action: string): Promise<any> => {
    const url = apiUrl(action);
    const hit = cache.get(url);
    if (hit) return hit;
    const p = queue.then(() => request(url));
    queue = p.catch(() => undefined);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
    return p;
  };

  return {
    account,
    movieCategories: async () => toCategories(await get("get_vod_categories")),
    movies: async (categoryId: string) =>
      toMovies(
        await get(
          `get_vod_streams&category_id=${encodeURIComponent(categoryId)}`,
        ),
      ),
    seriesCategories: async () =>
      toCategories(await get("get_series_categories")),
    series: async (categoryId: string) =>
      toSeriesList(
        await get(`get_series&category_id=${encodeURIComponent(categoryId)}`),
      ),
    seriesInfo: async (seriesId: string, fallbackName?: string) =>
      toSeriesDetail(
        await get(`get_series_info&series_id=${encodeURIComponent(seriesId)}`),
        fallbackName,
      ),
  };
}

export type VodClient = ReturnType<typeof createVodClient>;
