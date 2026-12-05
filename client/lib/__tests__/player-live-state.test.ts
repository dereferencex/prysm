import { getEffectiveLiveState } from "../player-live-state";

describe("getEffectiveLiveState", () => {
  test("playlist metadata keeps finite-duration live channels marked LIVE", () => {
    expect(
      getEffectiveLiveState({
        channelId: "channel-1",
        isLive: true,
        durationMs: 60 * 60 * 1000,
      }),
    ).toBe(true);
  });

  test("playlist metadata identifies VOD channels", () => {
    expect(
      getEffectiveLiveState({
        channelId: "channel-1",
        isLive: false,
        durationMs: 60 * 60 * 1000,
      }),
    ).toBe(false);
  });

  test("finite duration identifies direct streams as VOD", () => {
    expect(
      getEffectiveLiveState({
        isLive: true,
        durationMs: 60 * 60 * 1000,
      }),
    ).toBe(false);
  });

  test("unknown duration preserves the supplied live state", () => {
    expect(
      getEffectiveLiveState({
        isLive: true,
        durationMs: 0,
      }),
    ).toBe(true);
  });
});
