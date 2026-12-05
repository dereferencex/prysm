import AsyncStorage from "@react-native-async-storage/async-storage";

import { appendLog, clearLogs, flushLogs } from "../logStore";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
  },
}));

describe("log persistence", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test("clear waits for earlier writes and remains ahead of later writes", async () => {
    const operations: string[] = [];
    let finishFirstWrite: (() => void) | undefined;
    (AsyncStorage.setItem as jest.Mock)
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishFirstWrite = resolve;
            operations.push("set-before-clear");
          }),
      )
      .mockImplementationOnce(async () => {
        operations.push("set-after-clear");
      });
    (AsyncStorage.removeItem as jest.Mock).mockImplementationOnce(async () => {
      operations.push("remove");
    });

    appendLog({
      ts: 1,
      level: "info",
      source: "js",
      message: "before clear",
    });
    flushLogs();
    await Promise.resolve();

    clearLogs();
    appendLog({
      ts: 2,
      level: "info",
      source: "js",
      message: "after clear",
    });
    flushLogs();

    expect(operations).toEqual(["set-before-clear"]);
    finishFirstWrite?.();
    for (let i = 0; i < 20; i += 1) await Promise.resolve();

    expect(operations).toEqual([
      "set-before-clear",
      "remove",
      "set-after-clear",
    ]);
  });
});
