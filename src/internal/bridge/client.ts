import type { BridgeEndpoint } from "../../shared/bridge-types.js";
import { cancelTimeout, scheduleTimeout, type TimerHandle } from "../../shared/timers.js";
import { VERSION } from "../../shared/version.js";
import type {
  BridgeDiagnosticEvent,
  BridgeEventMap,
  BridgeMethodMap,
  BridgeState,
} from "../../types/bridge.js";
import type { ErrorHandler } from "../../types/common.js";
import { BRIDGE_PROTOCOL_ID, serializeWireFrame } from "./codec.js";
import { createBridgeCore } from "./protocol.js";
import {
  validateChannel,
  validateMaxPayloadBytes,
  validateMaxPendingRequests,
  validateRetryIntervals,
  validateTimeoutMs,
} from "./validation.js";

export type BrowserTransportLike = {
  postMessage(data: string): void;
};

export type BrowserBridgeClientOptions = {
  readonly channel?: string | undefined;
  readonly transport?: BrowserTransportLike | undefined;
  readonly autoReady?: boolean | undefined;
  readonly readyRetryIntervalsMs?: readonly number[] | undefined;
  readonly timeoutMs?: number | undefined;
  readonly maxPayloadBytes?: number | undefined;
  readonly maxPendingRequests?: number | undefined;
  readonly onDiagnostic?: ((event: BridgeDiagnosticEvent) => void) | undefined;
  readonly onError?: ErrorHandler | undefined;
};

export type BrowserBridgeClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BridgeEndpoint<TInbound, TOutbound, TInboundEvents, TOutboundEvents> & {
  connect(): void;
};

type GlobalReceiversHost = {
  __zealakitRnBridgeReceivers?: Record<string, ((raw: string) => void) | undefined> | undefined;
  readonly ReactNativeWebView?: BrowserTransportLike | undefined;
};

export function createBrowserBridgeClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options?: BrowserBridgeClientOptions | undefined,
): BrowserBridgeClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  const channel = validateChannel(options?.channel);
  const defaultTimeoutMs = validateTimeoutMs(options?.timeoutMs, 10000);
  const maxPayloadBytes = validateMaxPayloadBytes(options?.maxPayloadBytes);
  const maxPendingRequests = validateMaxPendingRequests(options?.maxPendingRequests);
  const retryIntervals = validateRetryIntervals(options?.readyRetryIntervalsMs);
  const autoReady = options?.autoReady ?? true;

  const getTransport = (): BrowserTransportLike | undefined => {
    if (options?.transport) return options.transport;
    const candidate = (globalThis as GlobalReceiversHost).ReactNativeWebView;
    return candidate && typeof candidate.postMessage === "function" ? candidate : undefined;
  };

  let state: BridgeState = "idle";
  let sessionId: string | null = null;
  let retryTimer: TimerHandle | null = null;

  function clearRetryTimer(): void {
    if (retryTimer !== null) {
      cancelTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function postSerialized(serializedJson: string): void {
    const transport = getTransport();
    if (!transport) return;
    transport.postMessage(serializedJson);
  }

  function sendReady(): void {
    if (state === "disposed" || !getTransport()) {
      return;
    }
    try {
      postSerialized(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel,
          v: 1,
          kind: "ready",
          clientVersion: VERSION,
        }),
      );
    } catch {
      core.emitOutboundFailed("BRIDGE_NOT_READY");
    }
  }

  function startHandshake(): void {
    if (state === "disposed" || state === "ready") {
      return;
    }
    clearRetryTimer();
    state = "connecting";
    sendReady();

    let attempt = 0;
    const scheduleNext = () => {
      if (state !== "connecting" || attempt >= retryIntervals.length) {
        return;
      }
      const delay = retryIntervals[attempt] ?? 0;
      attempt += 1;
      retryTimer = scheduleTimeout(() => {
        retryTimer = null;
        if (state !== "connecting") return;
        sendReady();
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  const core = createBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>({
    moduleName: "webview-client",
    channel,
    maxPayloadBytes,
    maxPendingRequests,
    defaultTimeoutMs,
    getState: () => state,
    isSuspended: () => false,
    getSessionId: () => sessionId,
    canSendRaw: () => getTransport() !== undefined,
    dispatchRaw: postSerialized,
    onLifecycleFrame: (frame, byteLength) => {
      if (state === "disposed") return;

      if (frame.kind === "ack") {
        if (state === "idle" || state === "connecting") {
          core.emitInboundDiagnostic("bridge:receive", { byteLength });
          sessionId = frame.sessionId;
          clearRetryTimer();
          state = "ready";
          core.emitLifecycleDiagnostic("bridge:ready");
          return;
        }
        if (state === "ready") {
          if (frame.sessionId === sessionId) {
            core.emitInboundDiagnostic("bridge:receive", { byteLength });
            return;
          }
          core.emitInboundDiagnostic("bridge:session-mismatch", { byteLength });
          return;
        }
        return;
      }

      if (frame.kind === "probe") {
        core.emitInboundDiagnostic("bridge:receive", { byteLength });
        if (state === "idle" || state === "connecting") {
          startHandshake();
          return;
        }
        if (state === "ready") {
          if (frame.sessionId === sessionId) {
            return;
          }
          core.rejectAllPending(
            "BRIDGE_RELOADED",
            "Host session changed on probe; re-handshaking.",
          );
          sessionId = null;
          state = "connecting";
          core.emitLifecycleDiagnostic("bridge:teardown", "reloaded");
          startHandshake();
        }
      }
    },
    getDiagnostic: () => options?.onDiagnostic,
    getErrorHandler: () => options?.onError,
  });

  const ownReceiver = (raw: string): void => {
    core.receiveRaw(raw);
  };

  const host = globalThis as GlobalReceiversHost;
  if (!host.__zealakitRnBridgeReceivers) {
    host.__zealakitRnBridgeReceivers = Object.create(null) as Record<
      string,
      ((raw: string) => void) | undefined
    >;
  }
  host.__zealakitRnBridgeReceivers[channel] = ownReceiver;

  if (autoReady) {
    startHandshake();
  }

  function connect(): void {
    if (state === "disposed" || state === "ready") {
      return;
    }
    startHandshake();
  }

  function dispose(): void {
    if (state === "disposed") {
      return;
    }
    clearRetryTimer();
    state = "disposed";
    sessionId = null;
    core.rejectAllPending("BRIDGE_DISPOSED", "WebView client disposed.");
    core.clearHandlersAndListeners();
    if (
      host.__zealakitRnBridgeReceivers &&
      Object.prototype.hasOwnProperty.call(host.__zealakitRnBridgeReceivers, channel) &&
      host.__zealakitRnBridgeReceivers[channel] === ownReceiver
    ) {
      delete host.__zealakitRnBridgeReceivers[channel];
    }
    core.emitLifecycleDiagnostic("bridge:teardown");
  }

  return {
    channel,
    getState: () => state,
    getSessionId: () => sessionId,
    request: core.request,
    emit: core.emit,
    handle: core.handle,
    on: core.on,
    connect,
    dispose,
  };
}
