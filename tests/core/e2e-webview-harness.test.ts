import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "../../src/webview-bootstrap/index.js";
import { createWebViewBridge } from "../../src/webview/index.js";

describe("end-to-end mock WebView + bootstrap client harness", () => {
  it("completes handshake, bidirectional RPC, events, and reload recovery", async () => {
    type HostToWeb = {
      renderDoc: { params: { html: string }; result: { chars: number } };
    };
    type WebToHost = {
      getToken: { params: { scope: string }; result: { token: string } };
    };

    const originUrl = "https://cms.example.com/editor";

    let hostBridge!: ReturnType<typeof createWebViewBridge<WebToHost, HostToWeb>>;
    const sandbox = vm.createContext({
      globalThis: {} as Record<string, unknown>,
      ReactNativeWebView: {
        postMessage(data: string) {
          hostBridge.webViewProps.onMessage({ nativeEvent: { data, url: originUrl } });
        },
      },
      setTimeout,
      clearTimeout,
    });
    sandbox.globalThis = sandbox;

    hostBridge = createWebViewBridge<WebToHost, HostToWeb>({
      channel: "cms-doc",
      trust: { mode: "https", allowedOrigins: ["https://cms.example.com"] },
      webViewRef: {
        current: {
          injectJavaScript(script: string) {
            const res = vm.runInContext(script, sandbox);
            assert.equal(res, true);
          },
        },
      },
    });

    hostBridge.handle("getToken", ({ scope }) => ({ token: `tok:${scope}` }));

    // Load page and inject bootstrap
    hostBridge.webViewProps.onLoadStart({ nativeEvent: { url: originUrl } });
    assert.equal(vm.runInContext(WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT, sandbox), true);

    const bootstrap = (
      sandbox as {
        __zealakitRnBridge?: {
          createClient: (opts: { channel: string }) => {
            request: (m: string, p: unknown) => Promise<{ token: string }>;
            handle: (m: string, fn: (p: { html: string }) => { chars: number }) => () => void;
            getState: () => string;
            dispose: () => void;
          };
        };
      }
    ).__zealakitRnBridge;
    assert.ok(bootstrap);

    const client = bootstrap.createClient({ channel: "cms-doc" });
    client.handle("renderDoc", ({ html }) => ({ chars: html.length }));
    hostBridge.webViewProps.onLoadEnd();

    assert.equal(hostBridge.getState(), "ready");
    assert.equal(client.getState(), "ready");

    const tok = await client.request("getToken", { scope: "write" });
    assert.equal(tok.token, "tok:write");

    const rendered = await hostBridge.request("renderDoc", { html: "<p>hello</p>" });
    assert.equal(rendered.chars, 12);

    // Simulate reload -> in-flight fails with BRIDGE_RELOADED, new probe re-handshakes
    const pendingBeforeReload = hostBridge.request("renderDoc", { html: "x" });
    hostBridge.webViewProps.onLoadStart({ nativeEvent: { url: originUrl } });
    await assert.rejects(
      () => pendingBeforeReload,
      (e: unknown) => (e as { code?: string }).code === "BRIDGE_RELOADED",
    );
    hostBridge.webViewProps.onLoadEnd();
    assert.equal(hostBridge.getState(), "ready");
    assert.equal(client.getState(), "ready");

    client.dispose();
    hostBridge.dispose();
  });
});
