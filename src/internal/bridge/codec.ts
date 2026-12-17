import { RnFoundationError } from "../../shared/error.js";
import type { BridgeWireError } from "../../types/bridge.js";

export const BRIDGE_PROTOCOL_ID = "zealakit-rn-bridge";

const INJECT_ESCAPE_RE = /[\u2028\u2029]|<\//g;

export type WireFrame =
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "ready";
      readonly clientVersion?: string | undefined;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "ack";
      readonly sessionId: string;
      readonly hostVersion?: string | undefined;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "probe";
      readonly sessionId: string;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "request";
      readonly sessionId: string;
      readonly id: string;
      readonly method: string;
      readonly payload?: unknown;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "response";
      readonly sessionId: string;
      readonly id: string;
      readonly ok: true;
      readonly result?: unknown;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "response";
      readonly sessionId: string;
      readonly id: string;
      readonly ok: false;
      readonly error: BridgeWireError;
    }
  | {
      readonly protocol: typeof BRIDGE_PROTOCOL_ID;
      readonly channel: string;
      readonly v: 1;
      readonly kind: "event";
      readonly sessionId: string;
      readonly event: string;
      readonly payload?: unknown;
    };

export function serializeWireFrame(frame: WireFrame): string {
  const ordered: Record<string, unknown> = {
    protocol: frame.protocol,
    channel: frame.channel,
    v: frame.v,
    kind: frame.kind,
  };

  if (frame.kind !== "ready") {
    ordered.sessionId = frame.sessionId;
  }

  switch (frame.kind) {
    case "ready":
      if (frame.clientVersion !== undefined) ordered.clientVersion = frame.clientVersion;
      break;
    case "ack":
      if (frame.hostVersion !== undefined) ordered.hostVersion = frame.hostVersion;
      break;
    case "probe":
      break;
    case "request":
      ordered.id = frame.id;
      ordered.method = frame.method;
      if (frame.payload !== undefined) ordered.payload = frame.payload;
      break;
    case "response":
      ordered.id = frame.id;
      ordered.ok = frame.ok;
      if (frame.ok) {
        if (frame.result !== undefined) ordered.result = frame.result;
      } else {
        ordered.error = frame.error;
      }
      break;
    case "event":
      ordered.event = frame.event;
      if (frame.payload !== undefined) ordered.payload = frame.payload;
      break;
  }

  try {
    return JSON.stringify(ordered);
  } catch (error) {
    throw new RnFoundationError(
      "BRIDGE_SERIALIZATION_ERROR",
      "Bridge payload could not be serialized to JSON.",
      { cause: error },
    );
  }
}

export function makeCanonicalPrefix(channel: string): string {
  return `{"protocol":"${BRIDGE_PROTOCOL_ID}","channel":${JSON.stringify(channel)}`;
}

export function hasCanonicalPrefix(
  raw: string,
  channelOrPrefix: string,
  isPrecomputedPrefix = false,
): boolean {
  const prefix = isPrecomputedPrefix ? channelOrPrefix : makeCanonicalPrefix(channelOrPrefix);
  if (raw.startsWith(prefix)) {
    const nextCh = raw.charCodeAt(prefix.length);
    return nextCh === 44 || nextCh === 125;
  }
  const head = raw.slice(0, 512);
  const trimmedHead = head.trimStart();
  if (!trimmedHead.startsWith("{")) {
    return false;
  }
  const channelPair = prefix.slice(prefix.indexOf('"channel":'));
  return (
    trimmedHead.includes(`"protocol":"${BRIDGE_PROTOCOL_ID}"`) && trimmedHead.includes(channelPair)
  );
}

export function buildInjectScript(channel: string, serializedJson: string): string {
  const encodedPayload = JSON.stringify(serializedJson).replace(INJECT_ESCAPE_RE, (match) =>
    match === "</" ? "<\\/" : match === "\u2028" ? "\\u2028" : "\\u2029",
  );
  const channelLiteral = JSON.stringify(channel);
  return `if (globalThis.__zealakitRnBridgeReceivers && Object.prototype.hasOwnProperty.call(globalThis.__zealakitRnBridgeReceivers, ${channelLiteral}) && typeof globalThis.__zealakitRnBridgeReceivers[${channelLiteral}] === "function") { globalThis.__zealakitRnBridgeReceivers[${channelLiteral}](${encodedPayload}); } true;`;
}
