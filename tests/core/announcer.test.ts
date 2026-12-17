import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";
import { createAnnouncer } from "../../src/announcer/index.js";
import { __mockRn } from "../mocks/react-native.js";

describe("./announcer createAnnouncer", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[N1] [N2] [N3] [N4] [P1] ignores whitespace, coalesces latest-wins, drops non-active calls, and attaches AppState lazily", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const announcer = createAnnouncer();

      // N1 whitespace no-op
      announcer.announce("   ");
      assert.equal(__mockRn.getAnnouncements().length, 0);

      // N2 iOS options vs fallback
      __mockRn.setPlatformOS("ios");
      announcer.announce("Saved", { queue: false });
      assert.deepEqual(__mockRn.getAnnouncements(), [{ message: "Saved", queue: false }]);

      __mockRn.clearAnnouncements();
      __mockRn.setIosAnnounceWithOptions(false);
      announcer.announce("Fallback");
      assert.deepEqual(__mockRn.getAnnouncements(), [{ message: "Fallback" }]);

      // N3 validation & coalescing + P1 lazy AppState
      assert.throws(
        () => announcer.announce("bad", { delayMs: -1 }),
        (err: unknown) => (err as { code?: string }).code === "INVALID_ARGUMENT",
      );
      assert.equal(__mockRn.getAppStateListenerCount(), 0);

      __mockRn.clearAnnouncements();
      announcer.announce("First", { delayMs: 200 });
      assert.equal(__mockRn.getAppStateListenerCount(), 1);
      announcer.announce("Second", { delayMs: 200 });
      mock.timers.tick(200);
      assert.deepEqual(__mockRn.getAnnouncements(), [{ message: "Second" }]);
      assert.equal(__mockRn.getAppStateListenerCount(), 0);

      // N4 drop while backgrounded/inactive and cancel pending on transition out of active
      __mockRn.clearAnnouncements();
      announcer.announce("Pending", { delayMs: 300 });
      __mockRn.setAppState("background");
      mock.timers.tick(300);
      assert.equal(__mockRn.getAnnouncements().length, 0);
      assert.equal(__mockRn.getAppStateListenerCount(), 0);

      announcer.announce("WhileBg", { delayMs: 0 });
      assert.equal(__mockRn.getAnnouncements().length, 0);

      announcer.dispose();
    } finally {
      mock.timers.reset();
    }
  });
});
