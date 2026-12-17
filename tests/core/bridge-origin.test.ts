import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createHostBridgeCore } from "../../src/internal/bridge/host.js";
import {
  createOriginMatcher,
  isOriginAllowed,
  parseOrigin,
} from "../../src/internal/bridge/origin.js";
import { validateTrustPolicy } from "../../src/internal/bridge/validation.js";
import { isDev } from "../../src/shared/env.js";

describe("bridge origin parser & trust policy", () => {
  it("[B1] parses RFC 3986 origins, lowercases scheme/host, strips default ports, and rejects opaque/malformed schemes", () => {
    assert.equal(
      parseOrigin("HTTPS://Editor.Example.COM:443/path?a=1#b"),
      "https://editor.example.com",
    );
    assert.equal(parseOrigin("http://LOCALHOST:80/test"), "http://localhost");
    assert.equal(parseOrigin("https://[::1]:8443/app"), "https://[::1]:8443");
    assert.equal(parseOrigin("https://example.com:8443"), "https://example.com:8443");

    for (const bad of [
      "",
      " https://example.com",
      "about:blank",
      "data:text/html,<script>",
      ["java", "script:alert(1)"].join(""),
      "blob:https://example.com/123",
      "file:///tmp/index.html",
      "null",
      "https://user:pass@example.com",
      "https://example.com:99999",
      "https://example.com:0",
      "https://*.example.com",
      "https://example.com\\path",
      "https://example\u0000.com",
      "https://bad_host.example.com",
      "https://.example.com",
      "https://[not-ipv6]/path",
    ]) {
      assert.equal(parseOrigin(bad), null, `expected null for ${bad}`);
    }
  });

  it("[B2] [S1] enforces https exact origins, allowHttpInDev + isDev, localHtml baseUrl, lockNavigation, and immutable snapshots", () => {
    const allowedOrigins = ["https://cms.example.com:443"];
    const httpsTrust = {
      mode: "https" as const,
      allowedOrigins,
    };
    const matcher = createOriginMatcher(httpsTrust);
    allowedOrigins.push("https://attacker.example.com");
    assert.equal(matcher("https://cms.example.com/doc"), true);
    assert.equal(matcher("https://attacker.example.com/doc"), false);

    assert.equal(isOriginAllowed("https://evil.cms.example.com/doc", httpsTrust), false);
    assert.equal(isOriginAllowed("http://cms.example.com/doc", httpsTrust), false);
    assert.equal(isOriginAllowed("about:blank", httpsTrust), false);
    assert.equal(isOriginAllowed(undefined, httpsTrust), false);

    assert.equal(
      isOriginAllowed("http://localhost:5173/app", {
        mode: "https",
        allowedOrigins: ["http://localhost:5173"],
        allowHttpInDev: true,
        isDev: true,
      }),
      true,
    );
    assert.equal(
      isOriginAllowed("http://localhost:5173/app", {
        mode: "https",
        allowedOrigins: ["http://localhost:5173"],
        allowHttpInDev: true,
        isDev: false,
      }),
      false,
    );

    // Fail-closed validateTrustPolicy rejects paths in allowedOrigins, http without allowHttpInDev, and dual localHtml
    assert.throws(() =>
      validateTrustPolicy({ mode: "https", allowedOrigins: ["https://cms.example.com/path"] }),
    );
    assert.throws(() =>
      validateTrustPolicy({ mode: "https", allowedOrigins: ["http://localhost:5173"] }),
    );
    assert.throws(() =>
      validateTrustPolicy({
        mode: "localHtml",
        baseUrl: "https://editor.local",
        lockNavigation: true,
      } as never),
    );

    // Host trust snapshot resists post-construction array mutation
    const mutableOrigins = ["https://cms.example.com"];
    const host = createHostBridgeCore({
      trust: { mode: "https", allowedOrigins: mutableOrigins },
      webViewRef: { current: { injectJavaScript() {} } },
    });
    mutableOrigins[0] = "https://attacker.example.com";
    host.handleLoadStart("https://cms.example.com");
    const errors: unknown[] = [];
    const strictHost = createHostBridgeCore({
      trust: { mode: "https", allowedOrigins: mutableOrigins },
      webViewRef: { current: { injectJavaScript() {} } },
      onError: (e) => errors.push(e),
    });
    strictHost.handleMessage(
      '{"protocol":"zealakit-rn-bridge","channel":"default","v":1,"kind":"ready"}',
      "https://cms.example.com",
    );
    assert.equal(errors.length, 1);
    host.dispose();
    strictHost.dispose();

    // Fail-closed isDev() in Node test environment when NODE_ENV === "production"
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    assert.equal(isDev(), false);
    process.env.NODE_ENV = prevNodeEnv;

    const baseTrust = { mode: "localHtml" as const, baseUrl: "https://editor.local" };
    assert.equal(isOriginAllowed("https://editor.local/index.html", baseTrust), true);
    assert.equal(isOriginAllowed("about:blank", baseTrust), false);
    assert.equal(isOriginAllowed("https://other.local", baseTrust), false);

    const lockTrust = { mode: "localHtml" as const, lockNavigation: true as const };
    assert.equal(isOriginAllowed("", lockTrust), true);
    assert.equal(isOriginAllowed("about:blank", lockTrust), true);
    assert.equal(isOriginAllowed(undefined, lockTrust), true);
    assert.equal(isOriginAllowed("https://example.com", lockTrust), false);
  });
});
