/**
 * One interface for the Movies / Series screens, whatever the content comes
 * from: the Xtream player API, or movies and episodes found in an M3U.
 */
import { createM3uVodView, M3uVod } from "@/lib/m3u-vod";
import {
  Episode,
  episodeUrl,
  Movie,
  movieUrl,
  SeriesDetail,
  SeriesItem,
  VodCategory,
  VodClient,
} from "@/lib/xtream-vod";
import { searchAllMovies, searchAllSeries, SEARCH_LIMIT } from "@/lib/xtream-search";

export interface VodAvailability {
  movies: boolean;
  series: boolean;
}

export interface VodSource {
  kind: "xtream" | "m3u";
  movieCategories(): Promise<VodCategory[]>;
  movies(categoryId: string): Promise<Movie[]>;
  seriesCategories(): Promise<VodCategory[]>;
  series(categoryId: string): Promise<SeriesItem[]>;
  seriesInfo(seriesId: string, fallbackName?: string): Promise<SeriesDetail>;
  movieUrl(m: Movie): string;
  episodeUrl(e: Episode): string;
  searchMovies(query: string): Promise<Movie[]>;
  searchSeries(query: string): Promise<SeriesItem[]>;
  /** Whether there is anything to show in each tab. */
  availability(): Promise<VodAvailability>;
}

export function xtreamSource(client: VodClient): VodSource {
  let checked: Promise<VodAvailability> | null = null;
  return {
    kind: "xtream",
    movieCategories: client.movieCategories,
    movies: client.movies,
    seriesCategories: client.seriesCategories,
    series: client.series,
    seriesInfo: client.seriesInfo,
    movieUrl: (m) => movieUrl(client.account, m),
    episodeUrl: (e) => episodeUrl(client.account, e),
    searchMovies: (q) => searchAllMovies(client, q),
    searchSeries: (q) => searchAllSeries(client, q),
    availability: () => {
      // Category lists are small and cached by the client, so this costs
      // two light requests once per session. A failed check is retried
      // next time rather than hiding the tabs for good.
      if (!checked) {
        checked = (async () => ({
          movies: (await client.movieCategories()).length > 0,
          series: (await client.seriesCategories()).length > 0,
        }))();
        checked.catch(() => {
          checked = null;
        });
      }
      return checked;
    },
  };
}

export function m3uSource(vod: M3uVod): VodSource {
  const view = createM3uVodView(vod);
  return {
    kind: "m3u",
    movieCategories: async () => view.movieCategories(),
    movies: async (id) => view.movies(id),
    seriesCategories: async () => view.seriesCategories(),
    series: async (id) => view.series(id),
    seriesInfo: async (id, name) => view.seriesInfo(id, name),
    movieUrl: (m) => m.directUrl ?? m.id,
    episodeUrl: (e) => e.directUrl ?? e.id,
    searchMovies: async (q) => view.searchMovies(q, SEARCH_LIMIT),
    searchSeries: async (q) => view.searchSeries(q, SEARCH_LIMIT),
    availability: async () => ({
      movies: vod.movies.length > 0,
      series: vod.episodes.length > 0,
    }),
  };
}
