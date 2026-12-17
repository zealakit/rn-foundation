import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "../../src/webview-bootstrap/index.js";

describe("./webview-bootstrap", () => {
  it("[C5] executes ES2019 IIFE ending with '; true;' idempotently in a vm context", () => {
    assert.equal(WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT.endsWith("; true;"), true);

    const posted: string[] = [];
    const context = vm.createContext({
      globalThis: {} as Record<string, unknown>,
      ReactNativeWebView: {
        postMessage(data: string) {
          posted.push(data);
        },
      },
      setTimeout,
      clearTimeout,
    });
    context.globalThis = context;

    const firstResult = vm.runInContext(WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT, context);
    assert.equal(firstResult, true);
    const bootstrap = (
      context as {
        __zealakitRnBridge?: { protocolVersion: number; createClient: (o?: unknown) => unknown };
      }
    ).__zealakitRnBridge;
    assert.equal(bootstrap?.protocolVersion, 1);

    // Idempotent second injection preserves global object reference
    const secondResult = vm.runInContext(WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT, context);
    assert.equal(secondResult, true);
    assert.equal((context as { __zealakitRnBridge?: unknown }).__zealakitRnBridge, bootstrap);
  });
});
