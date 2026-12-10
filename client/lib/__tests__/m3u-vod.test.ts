import {
  addVodEntry,
  classifyEntry,
  createM3uVodView,
  M3uVod,
  parseEpisodeName,
  seriesId,
} from "../m3u-vod";
import { parseM3U } from "../m3u-parser";

describe("classifyEntry", () => {
  it("uses Xtream /movie/ and /series/ paths", () => {
    expect(classifyEntry("http://h/movie/u/p/12.mkv", "Film")).toBe("movie");
    expect(classifyEntry("http://h/series/u/p/34.mp4", "Show")).toBe("episode");
  });
  it("treats video files as movies unless the title has an episode marker", () => {
    expect(classifyEntry("http://h/a/b.mp4?token=1", "Heat (1995)")).toBe("movie");
    expect(classifyEntry("http://h/a/b.mkv", "Show S02E05 Title")).toBe("episode");
  });
  it("leaves live streams alone", () => {
    expect(classifyEntry("http://h/live/u/p/1.ts", "BBC One")).toBeNull();
    expect(classifyEntry("http://h/stream.m3u8", "News S01E01")).toBeNull();
    expect(classifyEntry("http://h/1234", "Movies 24")).toBeNull();
  });
});

describe("parseEpisodeName", () => {
  it.each([
    ["Breaking Bad S01E03 - And the Bag's in the River", "Breaking Bad", 1, 3, "And the Bag's in the River"],
    ["Breaking Bad - S1 E3", "Breaking Bad", 1, 3, ""],
    ["The Office 2x05 Halloween", "The Office", 2, 5, "Halloween"],
    ["EN - Dark (2017) S03E08", "EN - Dark (2017)", 3, 8, ""],
  ])("%s", (name, show, season, episode, title) => {
    expect(parseEpisodeName(name)).toEqual({ show, season, episode, title });
  });
  it("returns null without a marker or a show name", () => {
    expect(parseEpisodeName("Heat (1995)")).toBeNull();
    expect(parseEpisodeName("S01E01")).toBeNull();
  });
});

describe("M3U VOD view", () => {
  const vod: M3uVod = { movies: [], episodes: [] };
  const add = (name: string, url: string, group: string, logo?: string) =>
    addVodEntry(vod, { name, url, group, logo });
  add("Heat (1995)", "http://h/heat.mp4", "Action", "http://h/heat.jpg");
  add("Alien", "http://h/movie/u/p/2.mkv", "Sci-Fi");
  add("Dark S01E02 Lies", "http://h/d102.mkv", "Drama");
  add("Dark S01E01 Secrets", "http://h/d101.mkv", "Drama", "http://h/dark.jpg");
  add("Dark S02E01", "http://h/d201.mkv", "Drama");
  const view = createM3uVodView(vod);

  it("lists categories from groups", () => {
    expect(view.movieCategories().map((c) => c.name)).toEqual(["Action", "Sci-Fi"]);
    expect(view.seriesCategories().map((c) => c.name)).toEqual(["Drama"]);
  });
  it("plays movies from their own URL", () => {
    const [heat] = view.movies("Action");
    expect(heat).toMatchObject({ name: "Heat (1995)", year: "1995", directUrl: "http://h/heat.mp4", poster: "http://h/heat.jpg" });
  });
  it("groups episodes into one show with sorted seasons", () => {
    const shows = view.series("Drama");
    expect(shows).toHaveLength(1);
    expect(shows[0].id).toBe(seriesId("Drama", "Dark"));
    const info = view.seriesInfo(shows[0].id);
    expect(info.seasons.map((s) => s.season)).toEqual([1, 2]);
    expect(info.seasons[0].episodes.map((e) => [e.episode, e.title])).toEqual([[1, "Secrets"], [2, "Lies"]]);
    expect(info.cover).toBe("http://h/dark.jpg");
  });
  it("searches by name", () => {
    expect(view.searchMovies("ali", 10).map((m) => m.name)).toEqual(["Alien"]);
    expect(view.searchSeries("dar", 10).map((s) => s.name)).toEqual(["Dark"]);
  });
});

describe("parseM3U with VOD entries", () => {
  const m3u = [
    "#EXTM3U",
    '#EXTINF:-1 group-title="News",BBC News',
    "http://h/live/u/p/1.ts",
    '#EXTINF:-1 group-title="Movies" tvg-logo="http://h/a.jpg",Heat (1995)',
    "http://h/movie/u/p/2.mp4",
    '#EXTINF:-1 group-title="Shows",Dark S01E01',
    "http://h/series/u/p/3.mkv",
  ].join("\n");

  it("keeps movies and episodes out of the channel list", () => {
    const p = parseM3U(m3u, "Test");
    expect(p.channels.map((c) => c.name)).toEqual(["BBC News"]);
    expect(p.categories).toEqual(["News"]);
    expect(p.vod?.movies.map((m) => m.name)).toEqual(["Heat (1995)"]);
    expect(p.vod?.episodes.map((e) => e.show)).toEqual(["Dark"]);
  });
  it("has no vod for a live-only playlist", () => {
    const p = parseM3U('#EXTM3U\n#EXTINF:-1,BBC\nhttp://h/1.ts', "Live");
    expect(p.vod).toBeUndefined();
  });
});

describe("TV fallback and headers", () => {
  const { withVodAsChannels } = require("../m3u-parser");
  const m3u = [
    "#EXTM3U",
    '#EXTINF:-1 group-title="News",BBC News',
    "http://h/live/1.ts",
    '#EXTINF:-1 group-title="Films" http-user-agent="TestUA",Heat (1995)',
    "http://h/heat.mp4",
    '#EXTINF:-1 group-title="Shows",Dark S01E01',
    "http://h/dark101.mkv",
  ].join("\n");

  it("keeps request headers on M3U movies", () => {
    const p = parseM3U(m3u, "T");
    const view = createM3uVodView(p.vod!);
    expect(view.movies("Films")[0].headers).toEqual({ "User-Agent": "TestUA" });
  });

  it("puts movies and episodes back as channels with the ids they had before", () => {
    const p = parseM3U(m3u, "T");
    const tv = withVodAsChannels(p);
    expect(tv.vod).toBeUndefined();
    expect(tv.channels.map((c: any) => c.name)).toEqual(["BBC News", "Heat (1995)", "Dark S01E01"]);
    expect(tv.categories).toEqual(["Films", "News", "Shows"]);
    // Same id the parser gave this URL before VOD detection existed.
    const liveOnly = parseM3U(
      '#EXTM3U\n#EXTINF:-1 group-title="Films",Heat (1995)\nhttp://h/heat.mp4?x=1',
      "Old",
    );
    expect(liveOnly.vod).toBeDefined();
    const restored = withVodAsChannels(liveOnly).channels[0];
    expect(restored.id).toMatch(/^ch_/);
    expect(tv.channels[1].headers).toEqual({ "User-Agent": "TestUA" });
  });

  it("returns live-only playlists unchanged", () => {
    const p = parseM3U('#EXTM3U\n#EXTINF:-1,BBC\nhttp://h/1.ts', "L");
    expect(withVodAsChannels(p)).toBe(p);
  });
});
