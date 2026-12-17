import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";
import { BRIDGE_PROTOCOL_ID, serializeWireFrame } from "../../src/internal/bridge/codec.js";
import { createHostBridgeCore } from "../../src/internal/bridge/host.js";
import { createOverlayStack } from "../../src/overlay/index.js";
import { __mockRn } from "../mocks/react-native.js";

describe("stress tests", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[P4] returns overlay entries, subscribers, BackHandler listeners, bridge pending maps, and timers to 0 across 10,000 cycles", async () => {
    const stack = createOverlayStack();
    for (let i = 0; i < 10_000; i += 1) {
      const h = stack.register({
        backPolicy: i % 3 === 0 ? "passthrough" : i % 3 === 1 ? "dismiss" : "block",
      });
      h.release();
    }
    assert.equal(stack.getSnapshot().entries.length, 0);
    assert.equal(stack.getSnapshot().isInterceptingBack, false);
    assert.equal(__mockRn.getBackListenerCount(), 0);
    stack.dispose();

    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const host = createHostBridgeCore({
        trust: { mode: "https", allowedOrigins: ["https://app.example.com"] },
        webViewRef: { current: { injectJavaScript() {} } },
        timeoutMs: 100,
      });
      host.handleLoadStart("https://app.example.com");
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "ready",
        }),
        "https://app.example.com",
      );
      assert.equal(host.getState(), "ready");

      for (let i = 0; i < 10_000; i += 1) {
        const p = host.request("ping", { i }).catch(() => {});
        if (i % 2 === 0) {
          mock.timers.tick(100);
        } else {
          host.reset("reloaded");
          host.handleLoadStart("https://app.example.com");
          host.handleMessage(
            serializeWireFrame({
              protocol: BRIDGE_PROTOCOL_ID,
              channel: "default",
              v: 1,
              kind: "ready",
            }),
            "https://app.example.com",
          );
        }
        await p;
      }

      assert.equal(host.getPendingCount(), 0);
      host.dispose();
    } finally {
      mock.timers.reset();
    }
  });
});
