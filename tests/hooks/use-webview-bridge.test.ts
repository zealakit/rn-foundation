import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { useWebViewBridge } from "../../src/webview/index.js";
import { renderHook } from "../helpers/render-hook.js";

describe("useWebViewBridge StrictMode lifecycle", () => {
  it("[W7] preserves facade and handlers across StrictMode remount, probes with rotated sessionId, and disposes old core post-commit on config changes", async () => {
    const injected: string[] = [];
    const webViewRef = {
      current: {
        injectJavaScript(script: string) {
          injected.push(script);
        },
      },
    };

    const { result, rerender, unmount } = await renderHook(
      (props: { origins: string[]; channel?: string; timeoutMs?: number }) =>
        useWebViewBridge({
          ...(props.channel !== undefined ? { channel: props.channel } : {}),
          ...(props.timeoutMs !== undefined ? { timeoutMs: props.timeoutMs } : {}),
          trust: { mode: "https", allowedOrigins: props.origins },
          webViewRef,
        }),
      {
        initialProps: { origins: ["https://cms.example.com"] },
        strictMode: true,
      },
    );

    const facade1 = result.current;
    // StrictMode ran mount -> cleanup (suspend rotates sessionId) -> remount (resume probes)
    assert.equal(injected.length >= 1, true);
    assert.equal(injected.at(-1)?.includes('\\"kind\\":\\"probe\\"'), true);

    const cleanupHandler = facade1.handle("ping", () => "pong");

    // Re-render with a fresh inline trust object with identical values -> same facade & session
    const sessionBeforeRerender = facade1.getSessionId();
    await rerender({ origins: ["https://cms.example.com"] });
    assert.equal(result.current, facade1);
    assert.equal(result.current.getSessionId(), sessionBeforeRerender);

    // Changing channel replaces bridge and disposes prior committed bridge post-commit
    await rerender({ origins: ["https://cms.example.com"], channel: "pane-2" });
    const facade2 = result.current;
    assert.notEqual(facade2, facade1);
    assert.equal(facade2.channel, "pane-2");
    assert.equal(facade1.getState(), "disposed");

    // Changing timeoutMs also recreates bridge and disposes previous core post-commit
    await rerender({ origins: ["https://cms.example.com"], channel: "pane-2", timeoutMs: 2500 });
    assert.notEqual(result.current, facade2);
    assert.equal(facade2.getState(), "disposed");

    cleanupHandler();
    await unmount();
  });
});
