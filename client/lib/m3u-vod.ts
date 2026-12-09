/**
 * Movies and series found inside a plain M3U playlist.
 *
 * Many playlists (including Xtream's own m3u_plus export) mix on-demand
 * titles in with live channels. They are recognised by their stream URL,
 * which is far more reliable than group names:
 *   - Xtream-style paths: `/movie/…` and `/series/…`
 *   - a video-file extension (`.mp4`, `.mkv`, …); these become episodes when
 *     the title carries a season/episode marker (`S01E03`, `1x03`), otherwise
 *     movies.
 * Group names alone ("VOD", "Movies") are not trusted: plenty of live
 * channels sit in groups with those words.
 */
import type {
  Episode,
  Movie,
  SeriesDetail,
  SeriesItem,
  VodCategory,
} from "@/lib/xtream-vod";

export interface M3uVodEntry {
  name: string;
  url: string;
  logo?: string;
  group: string;
  /** Request headers from the playlist (user-agent, referrer, …). */
  headers?: Record<string, string>;
}

export interface M3uEpisodeEntry extends M3uVodEntry {
  show: string;
  season: number;
  episode: number;
  /** Episode title with the show name and SxxEyy marker removed. */
  title: string;
}

export interface M3uVod {
  movies: M3uVodEntry[];
  episodes: M3uEpisodeEntry[];
}

const VIDEO_FILE = /\.(mp4|mkv|avi|mov|m4v|wmv|webm|flv|mpg|mpeg|divx|xvid)$/i;

function urlPath(url: string): string {
  return url.split(/[?#]/)[0];
}

/** Season/episode marker: "S01E03", "S1 E3", "s01.e03" or "1x03". */
const EPISODE_MARKER =
  /^(.*?)[\s\-–—:|._([]*\b(?:S(\d{1,3})[\s._-]*E(\d{1,4})|(\d{1,2})x(\d{1,3}))\b[\s\-–—:|.)\]]*(.*)$/i;

export function parseEpisodeName(
  name: string,
): { show: string; season: number; episode: number; title: string } | null {
  const m = EPISODE_MARKER.exec(name.trim());
  if (!m) return null;
  const show = m[1].replace(/[\s\-–—:|._([]+$/, "").trim();
  if (!show) return null;
  const season = Number(m[2] ?? m[4]);
  const episode = Number(m[3] ?? m[5]);
  return { show, season, episode, title: m[6].trim() };
}

/**
 * Decides whether a playlist entry is a movie, a series episode, or neither
 * (a live channel).
 */
export function classifyEntry(
  url: string,
  name: string,
): "movie" | "episode" | null {
  const path = urlPath(url).toLowerCase();
  if (/\/series\//.test(path)) return "episode";
  if (/\/movie\//.test(path)) return "movie";
  if (VIDEO_FILE.test(path)) {
    return parseEpisodeName(name) ? "episode" : "movie";
  }
  return null;
}

/** Adds an entry to `vod` if it is on-demand. Returns false for live channels. */
export function addVodEntry(vod: M3uVod, entry: M3uVodEntry): boolean {
  const kind = classifyEntry(entry.url, entry.name);
  if (!kind) return false;
  if (kind === "episode") {
    const ep = parseEpisodeName(entry.name);
    // An Xtream /series/ URL without a marker is still an episode: file it
    // under its own name as a one-episode show rather than as a movie.
    vod.episodes.push({
      ...entry,
      show: ep?.show ?? entry.name,
      season: ep?.season ?? 1,
      episode: ep?.episode ?? 1,
      title: ep?.title ?? "",
    });
  } else {
    vod.movies.push(entry);
  }
  return true;
}

// ── Read-only views used by the Movies / Series screens ─────────────────────

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

function categoriesOf(entries: { group: string }[]): VodCategory[] {
  const groups = Array.from(new Set(entries.map((e) => e.group)));
  return groups.map((g) => ({ id: g, name: g })).sort(byName);
}

function toMovie(e: M3uVodEntry): Movie {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(urlPath(e.url))?.[1] ?? "";
  return {
    id: e.url,
    name: e.name,
    poster: e.logo || undefined,
    year: /\b(19|20)\d{2}\b/.exec(e.name)?.[0],
    extension: ext,
    directUrl: e.url,
    headers: e.headers,
  };
}

/** Stable id for a show inside one group. */
export function seriesId(group: string, show: string): string {
  return `${group}\u0000${show.toLowerCase()}`;
}

function seriesList(episodes: M3uEpisodeEntry[]): SeriesItem[] {
  const shows = new Map<string, SeriesItem>();
  for (const e of episodes) {
    const id = seriesId(e.group, e.show);
    if (!shows.has(id)) {
      shows.set(id, {
        id,
        name: e.show,
        cover: e.logo || undefined,
        year: /\b(19|20)\d{2}\b/.exec(e.show)?.[0],
      });
    }
  }
  return Array.from(shows.values()).sort(byName);
}

export function createM3uVodView(vod: M3uVod) {
  return {
    movieCategories: (): VodCategory[] => categoriesOf(vod.movies),
    movies: (categoryId: string): Movie[] =>
      vod.movies.filter((m) => m.group === categoryId).map(toMovie),
    seriesCategories: (): VodCategory[] => categoriesOf(vod.episodes),
    series: (categoryId: string): SeriesItem[] =>
      seriesList(vod.episodes.filter((e) => e.group === categoryId)),
    seriesInfo: (id: string, fallbackName = ""): SeriesDetail => {
      const eps = vod.episodes.filter((e) => seriesId(e.group, e.show) === id);
      const seasons = new Map<number, Episode[]>();
      for (const e of eps) {
        const list = seasons.get(e.season) ?? [];
        list.push({
          id: e.url,
          season: e.season,
          episode: e.episode,
          title: e.title || `Episode ${e.episode}`,
          image: e.logo || undefined,
          extension: /\.([a-z0-9]{2,5})$/i.exec(urlPath(e.url))?.[1] ?? "",
          directUrl: e.url,
          headers: e.headers,
        });
        seasons.set(e.season, list);
      }
      return {
        name: eps[0]?.show ?? fallbackName,
        cover: eps.find((e) => e.logo)?.logo,
        seasons: Array.from(seasons.entries())
          .sort(([a], [b]) => a - b)
          .map(([season, episodes]) => ({
            season,
            episodes: episodes.sort((a, b) => a.episode - b.episode),
          })),
      };
    },
    searchMovies: (query: string, limit: number): Movie[] => {
      const q = query.toLowerCase();
      return vod.movies
        .filter((m) => m.name.toLowerCase().includes(q))
        .slice(0, limit)
        .map(toMovie);
    },
    searchSeries: (query: string, limit: number): SeriesItem[] => {
      const q = query.toLowerCase();
      return seriesList(
        vod.episodes.filter((e) => e.show.toLowerCase().includes(q)),
      ).slice(0, limit);
    },
  };
}
