import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { createWebViewClient } from "../../src/webview-client/index.js";

describe("./webview-client", () => {
  it("[C1] [C2] [C3] [C4] [C6] handles absent transport, autoReady false/true, receiver disposal guard, and probe reset", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const noTransportClient = createWebViewClient({ channel: "preview" });
      assert.equal(noTransportClient.getSessionId(), null);
      await assert.rejects(
        () => noTransportClient.request("getDoc", {}),
        (err: unknown) => (err as { code?: string }).code === "BRIDGE_NOT_READY",
      );
      noTransportClient.dispose();

      // Receiver disposal guard + retry backoff + duplicate/mismatched ack + throwing sendReady
      const sent1: string[] = [];
      const sent2: string[] = [];
      const clientDiagnostics: Array<{ kind: string; direction: string }> = [];
      const c1 = createWebViewClient({
        channel: "shared-ch",
        autoReady: false,
        transport: { postMessage: (d) => sent1.push(d) },
      });
      const c2 = createWebViewClient({
        channel: "shared-ch",
        autoReady: false,
        readyRetryIntervalsMs: [50, 100],
        transport: { postMessage: (d) => sent2.push(d) },
        onDiagnostic: (e) => clientDiagnostics.push({ kind: e.kind, direction: e.direction }),
      });
      c1.dispose();
      const receivers = (globalThis as { __zealakitRnBridgeReceivers?: Record<string, unknown> })
        .__zealakitRnBridgeReceivers;
      assert.equal(Object.getPrototypeOf(receivers), null);
      assert.equal(typeof receivers?.["shared-ch"], "function");

      // connect() starts handshake + retry intervals fire until ack
      c2.connect();
      assert.equal(sent2.length, 1);
      mock.timers.tick(50);
      assert.equal(sent2.length, 2);

      const ackFrame = JSON.stringify({
        protocol: "zealakit-rn-bridge",
        channel: "shared-ch",
        v: 1,
        kind: "ack",
        sessionId: "sess-1",
      });
      const recv = receivers?.["shared-ch"] as ((raw: string) => void) | undefined;
      assert.ok(recv);
      recv(ackFrame);
      assert.equal(c2.getState(), "ready");
      assert.equal(c2.getSessionId(), "sess-1");

      // Duplicate ack while ready is idempotent; mismatched ack emits inbound bridge:session-mismatch
      recv(ackFrame);
      assert.equal(c2.getSessionId(), "sess-1");
      recv(
        JSON.stringify({
          protocol: "zealakit-rn-bridge",
          channel: "shared-ch",
          v: 1,
          kind: "ack",
          sessionId: "other-sess",
        }),
      );
      assert.deepEqual(clientDiagnostics.at(-1), {
        kind: "bridge:session-mismatch",
        direction: "inbound",
      });

      // Throwing transport during retry timer does not throw uncaught
      const failClient = createWebViewClient({
        channel: "throw-ch",
        readyRetryIntervalsMs: [25],
        transport: {
          postMessage() {
            throw new Error("postMessage failed");
          },
        },
      });
      mock.timers.tick(25);
      failClient.dispose();

      // Mismatched probe while ready rejects pending with BRIDGE_RELOADED and re-handshakes
      const reqPromise = c2.request("save", {});
      const probeFrame = JSON.stringify({
        protocol: "zealakit-rn-bridge",
        channel: "shared-ch",
        v: 1,
        kind: "probe",
        sessionId: "sess-2",
      });
      recv(probeFrame);
      await assert.rejects(
        () => reqPromise,
        (err: unknown) => (err as { code?: string }).code === "BRIDGE_RELOADED",
      );
      assert.equal(c2.getState(), "connecting");
      assert.equal(c2.getSessionId(), null);

      c2.dispose();
    } finally {
      mock.timers.reset();
    }
  });
});
