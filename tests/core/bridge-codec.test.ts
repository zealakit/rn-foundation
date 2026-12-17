import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRIDGE_PROTOCOL_ID,
  buildInjectScript,
  hasCanonicalPrefix,
  serializeWireFrame,
} from "../../src/internal/bridge/codec.js";
import { checkPayloadSize, utf8ByteLength } from "../../src/internal/bridge/utf8.js";

describe("bridge UTF-8 sizing & canonical codec", () => {
  it("[B3] computes exact UTF-8 byte lengths including surrogate pairs with O(1) bounds", () => {
    const sample = "Aé€🚀";
    assert.equal(utf8ByteLength(sample), new TextEncoder().encode(sample).byteLength);
    assert.equal(utf8ByteLength(sample), 1 + 2 + 3 + 4);

    assert.deepEqual(checkPayloadSize("a".repeat(2000), 1024, false), { ok: false });
    assert.deepEqual(checkPayloadSize("a".repeat(100), 1024, false), { ok: true });
    assert.deepEqual(checkPayloadSize("€".repeat(400), 1024, false), {
      ok: false,
      byteLength: 1200,
    });
  });

  it("[B4] [B11] [S3] serializes protocol 1st and channel 2nd, checks 512 UTF-16 prefix, and escapes injectJavaScript", () => {
    const json = serializeWireFrame({
      protocol: BRIDGE_PROTOCOL_ID,
      channel: "editor",
      v: 1,
      kind: "event",
      sessionId: "s-1",
      event: "save",
      payload: { html: "</script>\u2028\u2029" },
    });

    assert.equal(json.startsWith('{"protocol":"zealakit-rn-bridge","channel":"editor"'), true);
    assert.equal(hasCanonicalPrefix(json, "editor"), true);
    assert.equal(hasCanonicalPrefix(json, "editor-2"), false);
    assert.equal(hasCanonicalPrefix('{"other":1}', "editor"), false);
    assert.equal(
      hasCanonicalPrefix(
        'text prefix {"protocol":"zealakit-rn-bridge","channel":"editor"}',
        "editor",
      ),
      false,
    );

    const script = buildInjectScript("editor", json);
    assert.equal(script.endsWith("; } true;"), true);
    assert.equal(
      script.includes(
        'Object.prototype.hasOwnProperty.call(globalThis.__zealakitRnBridgeReceivers, "editor")',
      ),
      true,
    );
    assert.equal(
      script.includes('typeof globalThis.__zealakitRnBridgeReceivers["editor"] === "function"'),
      true,
    );
    assert.equal(script.includes("</"), false);
    assert.equal(script.includes("\u2028"), false);
    assert.equal(script.includes("\u2029"), false);

    assert.throws(
      () =>
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: "editor",
          v: 1,
          kind: "event",
          sessionId: "s-1",
          event: "bad",
          payload: BigInt(42),
        }),
      (err: unknown) => (err as { code?: string }).code === "BRIDGE_SERIALIZATION_ERROR",
    );
  });
});
