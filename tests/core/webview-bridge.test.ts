import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWebViewBridge } from "../../src/webview/index.js";
import type { BridgeDiagnosticEvent } from "../../src/index.js";

describe("./webview host adapter", () => {
  it("[W1] [W2] [W3] [W4] [W5] [W6] [W8] enforces navigation lock, composeWebViewProps, dual channels, and null-ref safety", async () => {
    const diag: BridgeDiagnosticEvent[] = [];
    const scriptsA: string[] = [];
    const scriptsB: string[] = [];

    const bridgeA = createWebViewBridge({
      channel: "pane-a",
      trust: { mode: "localHtml", lockNavigation: true },
      webViewRef: {
        current: {
          injectJavaScript(s) {
            scriptsA.push(s);
          },
        },
      },
      onDiagnostic: (e) => diag.push(e),
    });

    const bridgeB = createWebViewBridge({
      channel: "pane-b",
      trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] },
      webViewRef: {
        current: {
          injectJavaScript(s) {
            scriptsB.push(s);
          },
        },
      },
    });

    // W5 lockNavigation: allows initial/reload about:blank top-frame; blocks subframe, mainDocumentURL mismatch, & external URLs
    const reqHandler = bridgeA.webViewProps.onShouldStartLoadWithRequest;
    assert.ok(reqHandler);
    assert.equal(reqHandler({ url: "about:blank", isTopFrame: true }), true);
    assert.equal(reqHandler({ url: "", isTopFrame: undefined }), true);
    assert.equal(
      reqHandler({ url: "about:blank", mainDocumentURL: "https://evil.com", isTopFrame: true }),
      false,
    );
    assert.equal(reqHandler({ url: "about:blank", isTopFrame: false }), false);
    assert.equal(reqHandler({ url: "https://evil.com", isTopFrame: true }), false);
    assert.equal(diag.filter((d) => d.kind === "bridge:navigation-blocked").length, 3);

    // W4 composeWebViewProps preserves extra handler, isolates throwing extra.onShouldStartLoadWithRequest, & combines in lockNavigation
    const errorsA: unknown[] = [];
    const bridgeErr = createWebViewBridge({
      channel: "pane-err",
      trust: { mode: "localHtml", lockNavigation: true },
      webViewRef: { current: { injectJavaScript() {} } },
      onError: (e) => errorsA.push(e),
    });
    const safeComposed = bridgeErr.composeWebViewProps({
      onShouldStartLoadWithRequest: () => {
        throw new Error("extra nav threw");
      },
    });
    assert.equal(safeComposed.onShouldStartLoadWithRequest?.({ url: "about:blank" }), false);
    assert.equal(errorsA.length, 1);
    bridgeErr.dispose();

    // Defensive onMessage when nativeEvent is malformed
    bridgeA.webViewProps.onMessage({ nativeEvent: null as never });

    // W3 lifecycle resets on onError, onContentProcessDidTerminate, onRenderProcessGone
    bridgeA.webViewProps.onMessage({
      nativeEvent: {
        data: '{"protocol":"zealakit-rn-bridge","channel":"pane-a","v":1,"kind":"ready"}',
        url: "about:blank",
      },
    });
    assert.equal(bridgeA.getState(), "ready");
    bridgeA.webViewProps.onError();
    assert.equal(bridgeA.getState(), "torn_down");
    assert.equal(diag.at(-1)?.reason, "error");
    bridgeA.webViewProps.onContentProcessDidTerminate();
    assert.equal(diag.at(-1)?.reason, "process-terminated");
    bridgeA.webViewProps.onRenderProcessGone();
    assert.equal(diag.at(-1)?.reason, "process-terminated");

    // W8 cross-channel message isolation
    bridgeB.webViewProps.onMessage({
      nativeEvent: {
        data: '{"protocol":"zealakit-rn-bridge","channel":"pane-a","v":1,"kind":"ready"}',
        url: "https://editor.example.com",
      },
    });
    assert.equal(bridgeB.getState(), "idle");

    // W4 composeWebViewProps preserves extra handler in https mode & combines in lockNavigation mode
    let extraCalled = 0;
    const composedHttps = bridgeB.composeWebViewProps({
      onShouldStartLoadWithRequest: (req: { url: string }) => {
        extraCalled += 1;
        return req.url.startsWith("https://");
      },
      onLoadEnd: () => {
        extraCalled += 1;
      },
    });
    assert.equal(
      composedHttps.onShouldStartLoadWithRequest?.({ url: "https://editor.example.com" }),
      true,
    );
    composedHttps.onLoadEnd();
    assert.equal(extraCalled, 2);
    assert.equal(scriptsB.length, 1);

    // W6 null ref probe is safe no-op & request rejects BRIDGE_NOT_READY
    const nullBridge = createWebViewBridge({
      trust: { mode: "localHtml", lockNavigation: true },
      webViewRef: { current: null },
    });
    nullBridge.probe();
    assert.equal(nullBridge.getState(), "idle");
    await assert.rejects(
      () => nullBridge.request("ping", {}),
      (err: unknown) => (err as { code?: string }).code === "BRIDGE_NOT_READY",
    );

    // W8 channel isolation
    assert.equal(bridgeA.channel, "pane-a");
    assert.equal(bridgeB.channel, "pane-b");

    bridgeA.dispose();
    bridgeB.dispose();
    nullBridge.dispose();
  });
});
