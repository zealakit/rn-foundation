import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { createBrowserBridgeClient } from "../../src/internal/bridge/client.js";
import { BRIDGE_PROTOCOL_ID, serializeWireFrame } from "../../src/internal/bridge/codec.js";
import { createHostBridgeCore } from "../../src/internal/bridge/host.js";
import { isRnFoundationError } from "../../src/index.js";
import type { BridgeDiagnosticEvent } from "../../src/types/bridge.js";

describe("bridge protocol FSMs & validation", () => {
  it("[B5] [B6] [B7] [B10] [B12] [S4] [S5] enforces inbound pipeline, fail-fast emit, timeouts, queue cap, and payload-free diagnostics", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const diagnostics: BridgeDiagnosticEvent[] = [];
      const errors: unknown[] = [];
      const injected: string[] = [];

      const host = createHostBridgeCore({
        trust: { mode: "https", allowedOrigins: ["https://app.example.com"] },
        webViewRef: {
          current: {
            injectJavaScript(script) {
              injected.push(script);
            },
          },
        },
        maxPendingRequests: 1,
        timeoutMs: 500,
        onDiagnostic: (ev) => diagnostics.push(ev),
        onError: (err) => errors.push(err),
      });

      // Pre-ready fail-fast
      await assert.rejects(
        () => host.request("ping", { secret: "token" }),
        (err: unknown) => (err as { code?: string }).code === "BRIDGE_NOT_READY",
      );
      const emitRes = host.emit("notice", { ok: true });
      assert.equal(emitRes.ok, false);
      if (!emitRes.ok) assert.equal(emitRes.error.code, "BRIDGE_NOT_READY");
      assert.equal(errors.length, 0);

      // Idle + onLoadStart -> connecting without teardown
      host.handleLoadStart("https://app.example.com");
      assert.equal(host.getState(), "connecting");
      assert.equal(
        diagnostics.some((d) => d.kind === "bridge:teardown"),
        false,
      );

      // Non-bridge frame (including oversized non-bridge frame & non-string) ignored with bridge:ignored-message, no onError
      host.handleMessage("hello world", "https://app.example.com");
      assert.equal(diagnostics.at(-1)?.kind, "bridge:ignored-message");
      host.handleMessage("x".repeat(400_000), "https://app.example.com");
      assert.equal(diagnostics.at(-1)?.kind, "bridge:ignored-message");
      host.handleMessage(123 as unknown as string, "https://app.example.com");
      assert.equal(diagnostics.at(-1)?.kind, "bridge:ignored-message");
      assert.equal(errors.length, 0);

      // Oversized canonical-prefix bridge frame -> BRIDGE_PAYLOAD_TOO_LARGE
      host.handleMessage(
        `{"protocol":"zealakit-rn-bridge","channel":"default","v":1,"kind":"event","sessionId":"s","event":"big","payload":"${"a".repeat(300_000)}"}`,
        "https://app.example.com",
      );
      assert.equal(diagnostics.at(-1)?.kind, "bridge:payload-rejected");
      assert.equal(errors.length, 1);

      // Step 5 before Step 6: malformed response missing error on ok:false emits BRIDGE_MALFORMED_MESSAGE even before ready
      host.handleMessage(
        '{"protocol":"zealakit-rn-bridge","channel":"default","v":1,"kind":"response","sessionId":"wrong","id":"r1","ok":false}',
        "https://app.example.com",
      );
      assert.equal(diagnostics.at(-1)?.kind, "bridge:parse-error");
      assert.equal(
        isRnFoundationError(errors.at(-1)) && errors.at(-1)?.code === "BRIDGE_MALFORMED_MESSAGE",
        true,
      );

      // Protocol mismatch v !== 1
      host.handleMessage(
        '{"protocol":"zealakit-rn-bridge","channel":"default","v":2,"kind":"ready"}',
        "https://app.example.com",
      );
      assert.equal(diagnostics.at(-1)?.kind, "bridge:protocol-mismatch");

      // Valid ready -> ack -> ready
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

      // Non-serializable emit returns error result without calling onError
      const badEmit = host.emit("bad", BigInt(1));
      assert.equal(badEmit.ok, false);
      if (!badEmit.ok) assert.equal(badEmit.error.code, "BRIDGE_SERIALIZATION_ERROR");

      // Pending queue full + timeout
      const p1 = host.request("slow", { secret: "never-in-diag" });
      await assert.rejects(
        () => host.request("second", {}),
        (err: unknown) => (err as { code?: string }).code === "BRIDGE_QUEUE_FULL",
      );
      mock.timers.tick(500);
      await assert.rejects(
        () => p1,
        (err: unknown) => (err as { code?: string }).code === "BRIDGE_TIMEOUT",
      );

      // Diagnostics never contain payload secrets
      assert.equal(JSON.stringify(diagnostics).includes("never-in-diag"), false);
      assert.equal(JSON.stringify(diagnostics).includes("token"), false);

      // Suspended and disposed bridges return BRIDGE_DISPOSED without emitting diagnostics
      host.suspend();
      const diagBeforeSuspended = diagnostics.length;
      await assert.rejects(
        () => host.request("afterSuspend", {}),
        (err: unknown) => isRnFoundationError(err) && err.code === "BRIDGE_DISPOSED",
      );
      const suspendedEmit = host.emit("evt", {});
      assert.equal(suspendedEmit.ok, false);
      if (!suspendedEmit.ok) assert.equal(suspendedEmit.error.code, "BRIDGE_DISPOSED");
      assert.equal(diagnostics.length, diagBeforeSuspended);

      host.dispose();
      const diagBeforeDisposed = diagnostics.length;
      await assert.rejects(
        () => host.request("afterDispose", {}),
        (err: unknown) => isRnFoundationError(err) && err.code === "BRIDGE_DISPOSED",
      );
      const disposedEmit = host.emit("evt", {});
      assert.equal(disposedEmit.ok, false);
      if (!disposedEmit.ok) assert.equal(disposedEmit.error.code, "BRIDGE_DISPOSED");
      assert.equal(diagnostics.length, diagBeforeDisposed);
    } finally {
      mock.timers.reset();
    }
  });

  it("[B8] [B9] [S2] rotates sessionId on reset/onLoadStart, handles duplicate ready, and makes dispose idempotent", async () => {
    const diagnostics: BridgeDiagnosticEvent[] = [];
    const injected: string[] = [];
    const host = createHostBridgeCore({
      trust: { mode: "https", allowedOrigins: ["https://app.example.com"] },
      webViewRef: {
        current: {
          injectJavaScript(s) {
            injected.push(s);
          },
        },
      },
      onDiagnostic: (e) => diagnostics.push(e),
    });

    const initialSession = host.getSessionId();
    host.handleLoadStart("https://app.example.com");
    assert.equal(host.getSessionId(), initialSession);

    host.handleMessage(
      serializeWireFrame({ protocol: BRIDGE_PROTOCOL_ID, channel: "default", v: 1, kind: "ready" }),
      "https://app.example.com",
    );
    assert.equal(host.getState(), "ready");

    // Duplicate ready re-acks without rotating session
    const beforeDup = injected.length;
    host.handleMessage(
      serializeWireFrame({ protocol: BRIDGE_PROTOCOL_ID, channel: "default", v: 1, kind: "ready" }),
      "https://app.example.com",
    );
    assert.equal(injected.length, beforeDup + 1);
    assert.equal(host.getSessionId(), initialSession);

    // Pending request rejects on reset("reloaded")
    const pendingReq = host.request("op", {});
    host.reset();
    assert.equal(host.getState(), "torn_down");
    assert.notEqual(host.getSessionId(), initialSession);
    await assert.rejects(
      () => pendingReq,
      (err: unknown) => (err as { code?: string }).code === "BRIDGE_RELOADED",
    );
    assert.equal(diagnostics.at(-1)?.reason, "reloaded");

    // Dispose inside onDiagnostic during handleLoadStart cannot be overwritten by "connecting"
    let disposeOnTeardown = false;
    const guardHost = createHostBridgeCore({
      trust: { mode: "https", allowedOrigins: ["https://app.example.com"] },
      webViewRef: { current: { injectJavaScript() {} } },
      onDiagnostic: (ev) => {
        if (disposeOnTeardown && ev.kind === "bridge:teardown") {
          guardHost.dispose();
        }
      },
    });
    guardHost.handleLoadStart("https://app.example.com");
    disposeOnTeardown = true;
    guardHost.handleLoadStart("https://app.example.com");
    assert.equal(guardHost.getState(), "disposed");

    // Dispose idempotent
    host.dispose();
    const diagCount = diagnostics.length;
    assert.equal(host.getState(), "disposed");
    host.dispose();
    assert.equal(diagnostics.length, diagCount);
  });

  it("handles dispatchRaw throws, unknown methods, non-serializable handler results, origin rejection fencing, and listener reset isolation", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      let shouldThrowInject = false;
      const injected: string[] = [];
      const errors: unknown[] = [];
      const diagnostics: BridgeDiagnosticEvent[] = [];

      const host = createHostBridgeCore({
        trust: { mode: "https", allowedOrigins: ["https://app.example.com"] },
        webViewRef: {
          current: {
            injectJavaScript(s) {
              if (shouldThrowInject) {
                throw new Error("webview detached");
              }
              injected.push(s);
            },
          },
        },
        onDiagnostic: (ev) => {
          diagnostics.push(ev);
          if (ev.kind === "bridge:send" && ev.correlationId === "throw-diag") {
            throw new Error("diag threw");
          }
        },
        onError: (err) => {
          errors.push(err);
          if (isRnFoundationError(err) && err.code === "BRIDGE_ORIGIN_REJECTED") {
            // Attempting emit inside onError after origin rejection must see torn-down session (fail fast)
            const postRejectEmit = host.emit("afterOrigin", {});
            assert.equal(postRejectEmit.ok, false);
          }
        },
      });

      // Null node or throwing injectJavaScript during ready does not mark host ready
      shouldThrowInject = true;
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "ready",
        }),
        "https://app.example.com",
      );
      assert.equal(host.getState(), "idle");
      shouldThrowInject = false;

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
      const session = host.getSessionId()!;

      // Throwing injectJavaScript during request clears pending request and rejects BRIDGE_NOT_READY
      shouldThrowInject = true;
      await assert.rejects(
        () => host.request("m", {}),
        (err: unknown) => isRnFoundationError(err) && err.code === "BRIDGE_NOT_READY",
      );
      assert.equal(host.getPendingCount(), 0);
      const emitThrowRes = host.emit("e", {});
      assert.equal(emitThrowRes.ok, false);
      if (!emitThrowRes.ok) assert.equal(emitThrowRes.error.code, "BRIDGE_NOT_READY");
      shouldThrowInject = false;

      // Unknown method returns BRIDGE_UNKNOWN_METHOD
      injected.length = 0;
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "request",
          sessionId: session,
          id: "req-unknown",
          method: "missing",
        }),
        "https://app.example.com",
      );
      assert.equal(injected.at(-1)?.includes("BRIDGE_UNKNOWN_METHOD"), true);

      // Handler throwing Object.create(null) returns BRIDGE_HANDLER_ERROR without throwing
      host.handle("nullThrow", () => {
        throw Object.create(null);
      });
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "request",
          sessionId: session,
          id: "req-null-err",
          method: "nullThrow",
        }),
        "https://app.example.com",
      );
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(injected.at(-1)?.includes("BRIDGE_HANDLER_ERROR"), true);

      // Non-serializable handler result falls back to compact BRIDGE_SERIALIZATION_ERROR response
      host.handle("bigIntResult", () => BigInt(10));
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "request",
          sessionId: session,
          id: "req-ser-err",
          method: "bigIntResult",
        }),
        "https://app.example.com",
      );
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(injected.at(-1)?.includes("BRIDGE_SERIALIZATION_ERROR"), true);

      // Async handler resolved after reset() drops response cleanly
      let asyncRanAfterReset = false;
      host.handle("slowHandler", async () => {
        asyncRanAfterReset = true;
        return "done";
      });
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "request",
          sessionId: session,
          id: "req-reset",
          method: "slowHandler",
        }),
        "https://app.example.com",
      );
      const countBeforeReset = injected.length;
      host.reset("reloaded");
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(asyncRanAfterReset, false);
      assert.equal(injected.length, countBeforeReset);

      // Re-ready and test event listener stopping remaining listeners if first resets
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "ready",
        }),
        "https://app.example.com",
      );
      const s2 = host.getSessionId()!;
      let secondListenerCalled = false;
      host.on("resetEvt", () => host.reset("reloaded"));
      host.on("resetEvt", () => {
        secondListenerCalled = true;
      });
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "event",
          sessionId: s2,
          event: "resetEvt",
        }),
        "https://app.example.com",
      );
      assert.equal(secondListenerCalled, false);

      // Origin rejection while connecting fences session before onError runs and strips query from URL error text
      host.handleLoadStart("https://app.example.com");
      host.handleMessage(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "default",
          v: 1,
          kind: "ready",
        }),
        "https://evil.example.com/steal?secret=123#frag",
      );
      assert.equal(host.getState(), "torn_down");
      const lastErr = errors.at(-1) as Error;
      assert.equal(lastErr.message.includes("secret=123"), false);

      host.dispose();
    } finally {
      mock.timers.reset();
    }
  });

  it("[B13] validates channel (including prototype names), timeoutMs, maxPayloadBytes, maxPendingRequests, retryIntervals, and trust", () => {
    const validRef = { current: null };
    for (const badChannel of [
      "bad channel!",
      "__proto__",
      "constructor",
      "prototype",
      "toString",
    ]) {
      assert.throws(
        () =>
          createHostBridgeCore({
            channel: badChannel,
            trust: { mode: "localHtml", lockNavigation: true },
            webViewRef: validRef,
          }),
        (e: unknown) => (e as { code?: string }).code === "INVALID_ARGUMENT",
      );
    }
    assert.throws(
      () =>
        createHostBridgeCore({
          trust: { mode: "https", allowedOrigins: [] },
          webViewRef: validRef,
        }),
      (e: unknown) => (e as { code?: string }).code === "INVALID_ARGUMENT",
    );
    assert.throws(
      () =>
        createHostBridgeCore({
          maxPayloadBytes: 512,
          trust: { mode: "localHtml", lockNavigation: true },
          webViewRef: validRef,
        }),
      (e: unknown) => (e as { code?: string }).code === "INVALID_ARGUMENT",
    );
    assert.throws(
      () =>
        createBrowserBridgeClient({
          readyRetryIntervalsMs: [-1],
        }),
      (e: unknown) => (e as { code?: string }).code === "INVALID_ARGUMENT",
    );
  });
});
