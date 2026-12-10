import {
  createVodClient,
  episodeUrl,
  movieUrl,
  shortEpisodeTitle,
  toCategories,
  toMovies,
  toSeriesDetail,
  toSeriesList,
} from "../xtream-vod";

const account = { base: "http://a.com", username: "u", password: "p w" };

describe("converters", () => {
  it("parses categories, dropping duplicates and blanks", () => {
    expect(
      toCategories([
        { category_id: "168", category_name: "NL - BIOSCOOP" },
        { category_id: "168", category_name: "dupe" },
        { category_id: "", category_name: "x" },
      ]),
    ).toEqual([{ id: "168", name: "NL - BIOSCOOP" }]);
    expect(toCategories(null)).toEqual([]);
  });

  it("parses movies in provider order", () => {
    const movies = toMovies([
      {
        num: 2,
        name: "B",
        stream_id: 2,
        container_extension: "mp4",
        rating: "7.25",
      },
      {
        num: 1,
        name: "NL - 418 (2026)",
        stream_id: 2244309,
        stream_icon: "",
        rating: "0",
        container_extension: "mkv",
        direct_source: "",
      },
    ]);
    expect(movies.map((m) => m.id)).toEqual(["2244309", "2"]);
    expect(movies[0]).toEqual({
      id: "2244309",
      name: "NL - 418 (2026)",
      poster: undefined,
      rating: undefined,
      year: "2026",
      extension: "mkv",
      directUrl: undefined,
    });
    expect(movies[1].rating).toBe("7.3");
  });

  it("parses series", () => {
    const [s] = toSeriesList([
      {
        num: 1,
        name: "Show",
        series_id: 49938,
        cover: "https://img/c.jpg",
        plot: "Plot",
        genre: "Drama",
        releaseDate: "2026-09-02",
      },
    ]);
    expect(s).toMatchObject({
      id: "49938",
      cover: "https://img/c.jpg",
      year: "2026",
      genre: "Drama",
    });
  });

  it("builds seasons from episode keys when seasons[] is empty", () => {
    const d = toSeriesDetail({
      seasons: [],
      info: { name: "Show", cover: "https://img/c.jpg" },
      episodes: {
        "2": [{ id: "21", episode_num: 1, container_extension: "mp4" }],
        "1": [
          {
            id: "12",
            episode_num: 2,
            title: "Show - S01E02 - Second",
            container_extension: "mkv",
            info: { duration: "00:53:07" },
          },
          { id: "11", episode_num: 1, title: "Show - S01E01 - First" },
        ],
      },
    });
    expect(d.name).toBe("Show");
    expect(d.seasons.map((s) => s.season)).toEqual([1, 2]);
    expect(d.seasons[0].episodes.map((e) => e.id)).toEqual(["11", "12"]);
    expect(d.seasons[0].episodes[1]).toMatchObject({
      season: 1,
      episode: 2,
      extension: "mkv",
      duration: "00:53:07",
    });
  });

  it("handles array-shaped and missing episodes", () => {
    expect(
      toSeriesDetail({ episodes: [[{ id: "1" }]] }, "X").seasons[0].season,
    ).toBe(1);
    expect(toSeriesDetail({}, "X")).toMatchObject({ name: "X", seasons: [] });
  });

  it("shortens provider episode titles", () => {
    expect(
      shortEpisodeTitle("4K-AR-DO - Show - S01E01 - Episode 1", "Show"),
    ).toBe("Episode 1");
    expect(shortEpisodeTitle("Show - Pilot", "Show")).toBe("Pilot");
    expect(shortEpisodeTitle("Pilot", "Show")).toBe("Pilot");
  });
});

describe("stream URLs", () => {
  it("builds movie and episode URLs with encoded credentials", () => {
    expect(movieUrl(account, { id: "5", name: "M", extension: "mkv" })).toBe(
      "http://a.com/movie/u/p%20w/5.mkv",
    );
    expect(
      episodeUrl(account, {
        id: "9",
        season: 1,
        episode: 1,
        title: "E",
        extension: "mp4",
      }),
    ).toBe("http://a.com/series/u/p%20w/9.mp4");
  });

  it("prefers a direct source when present", () => {
    expect(
      movieUrl(account, {
        id: "5",
        name: "M",
        extension: "mkv",
        directUrl: "https://cdn/x.mp4",
      }),
    ).toBe("https://cdn/x.mp4");
  });
});

describe("createVodClient", () => {
  const ok = (body: unknown) => ({
    ok: true,
    text: JSON.stringify(body),
    error: "",
  });

  it("caches identical requests", async () => {
    const fetchText = jest.fn(async () => ok([]));
    const client = createVodClient(account, fetchText);
    await Promise.all([client.movieCategories(), client.movieCategories()]);
    await client.movieCategories();
    expect(fetchText).toHaveBeenCalledTimes(1);
    expect((fetchText.mock.calls[0] as any[])[0]).toBe(
      "http://a.com/player_api.php?username=u&password=p%20w&action=get_vod_categories",
    );
  });

  it("runs requests one at a time", async () => {
    let active = 0;
    let maxActive = 0;
    const fetchText = jest.fn(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return ok([]);
    });
    const client = createVodClient(account, fetchText);
    await Promise.all([
      client.movies("1"),
      client.movies("2"),
      client.series("3"),
    ]);
    expect(fetchText).toHaveBeenCalledTimes(3);
    expect(maxActive).toBe(1);
  });

  it("retries once on HTTP 404, and forgets failures", async () => {
    jest.useFakeTimers();
    try {
      const fetchText = jest
        .fn()
        .mockResolvedValueOnce({ ok: false, text: "", error: "HTTP 404" })
        .mockResolvedValueOnce({ ok: false, text: "", error: "HTTP 404" })
        .mockResolvedValueOnce(ok([{ category_id: "1", category_name: "A" }]));
      const client = createVodClient(account, fetchText);

      const first = expect(client.seriesCategories()).rejects.toThrow(
        "HTTP 404",
      );
      await jest.runAllTimersAsync();
      await first;

      const second = expect(client.seriesCategories()).resolves.toEqual([
        { id: "1", name: "A" },
      ]);
      await jest.runAllTimersAsync();
      await second;
      expect(fetchText).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });
});
