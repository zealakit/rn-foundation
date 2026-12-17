import type { BridgeEndpoint } from "../../shared/bridge-types.js";
import { createSessionId, nextInstanceId } from "../../shared/id.js";
import { VERSION } from "../../shared/version.js";
import type {
  BridgeDiagnosticEvent,
  BridgeEventMap,
  BridgeMethodMap,
  BridgeResetReason,
  BridgeState,
  BridgeTrustPolicy,
} from "../../types/bridge.js";
import type { ErrorHandler, RefObjectLike } from "../../types/common.js";
import { BRIDGE_PROTOCOL_ID, buildInjectScript, serializeWireFrame } from "./codec.js";
import { createOriginMatcher } from "./origin.js";
import { createBridgeCore } from "./protocol.js";
import {
  validateChannel,
  validateMaxPayloadBytes,
  validateMaxPendingRequests,
  validateTimeoutMs,
  validateTrustPolicy,
} from "./validation.js";

export type HostBridgeRefLike = {
  injectJavaScript(script: string): void;
};

export type HostBridgeOptions = {
  readonly channel?: string | undefined;
  readonly trust: BridgeTrustPolicy;
  readonly webViewRef: RefObjectLike<HostBridgeRefLike>;
  readonly timeoutMs?: number | undefined;
  readonly maxPayloadBytes?: number | undefined;
  readonly maxPendingRequests?: number | undefined;
  readonly onDiagnostic?: ((event: BridgeDiagnosticEvent) => void) | undefined;
  readonly onError?: ErrorHandler | undefined;
};

export type HostBridgeCore<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BridgeEndpoint<TInbound, TOutbound, TInboundEvents, TOutboundEvents> & {
  probe(): void;
  reset(reason?: BridgeResetReason | undefined): void;
  handleMessage(data: string, url?: string | undefined): void;
  handleLoadStart(url?: string | undefined): void;
  handleLoadEnd(): void;
  suspend(): void;
  resume(): void;
  getPendingCount(): number;
  emitNavigationBlocked(): void;
};

export function createHostBridgeCore<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options: HostBridgeOptions,
  dynamicGetters?: {
    readonly getWebViewRef?: () => RefObjectLike<HostBridgeRefLike>;
    readonly getDiagnostic?: () => ((event: BridgeDiagnosticEvent) => void) | undefined;
    readonly getErrorHandler?: () => ErrorHandler | undefined;
  },
): HostBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  const channel = validateChannel(options.channel);
  validateTrustPolicy(options.trust);
  const checkOrigin = createOriginMatcher(options.trust);
  const defaultTimeoutMs = validateTimeoutMs(options.timeoutMs, 10000);
  const maxPayloadBytes = validateMaxPayloadBytes(options.maxPayloadBytes);
  const maxPendingRequests = validateMaxPendingRequests(options.maxPendingRequests);

  const instanceId = nextInstanceId();
  let sessionEpoch = 0;
  let sessionId = createSessionId(instanceId, sessionEpoch);
  let state: BridgeState = "idle";
  let suspended = false;

  const getWebViewNode = () =>
    (dynamicGetters?.getWebViewRef ? dynamicGetters.getWebViewRef() : options.webViewRef).current;

  function rotateSession(): void {
    sessionEpoch += 1;
    sessionId = createSessionId(instanceId, sessionEpoch);
  }

  function injectJson(serializedJson: string): void {
    const node = getWebViewNode();
    if (!node) return;
    node.injectJavaScript(buildInjectScript(channel, serializedJson));
  }

  const core = createBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>({
    moduleName: "webview",
    channel,
    maxPayloadBytes,
    maxPendingRequests,
    defaultTimeoutMs,
    getState: () => state,
    isSuspended: () => suspended,
    getSessionId: () => sessionId,
    canSendRaw: () => getWebViewNode() !== null,
    dispatchRaw: injectJson,
    checkOrigin,
    onOriginRejected: () => {
      if (state === "connecting" || state === "ready") {
        reset("navigated");
      }
    },
    onLifecycleFrame: (frame, byteLength) => {
      core.emitInboundDiagnostic("bridge:receive", { byteLength });
      if (frame.kind !== "ready" || suspended || state === "disposed") {
        return;
      }
      if (getWebViewNode() === null) {
        core.emitOutboundFailed("BRIDGE_NOT_READY");
        return;
      }
      const wasReady = state === "ready";
      try {
        injectJson(
          serializeWireFrame({
            protocol: BRIDGE_PROTOCOL_ID,
            channel,
            v: 1,
            kind: "ack",
            sessionId,
            hostVersion: VERSION,
          }),
        );
      } catch {
        core.emitOutboundFailed("BRIDGE_NOT_READY");
        return;
      }
      if (!wasReady) {
        state = "ready";
        core.emitLifecycleDiagnostic("bridge:ready");
      }
    },
    getDiagnostic: dynamicGetters?.getDiagnostic ?? (() => options.onDiagnostic),
    getErrorHandler: dynamicGetters?.getErrorHandler ?? (() => options.onError),
  });

  function probe(): void {
    if (suspended || state === "disposed" || getWebViewNode() === null) {
      return;
    }
    if (state === "idle" || state === "torn_down") {
      state = "connecting";
    }
    try {
      injectJson(
        serializeWireFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel,
          v: 1,
          kind: "probe",
          sessionId,
        }),
      );
      core.emitLifecycleDiagnostic("bridge:probe");
    } catch {
      core.emitOutboundFailed("BRIDGE_NOT_READY");
    }
  }

  function reset(reason: BridgeResetReason = "reloaded"): void {
    if (suspended || state === "disposed") {
      return;
    }
    rotateSession();
    state = "torn_down";
    core.rejectAllPending("BRIDGE_RELOADED", `Bridge reset (${reason}).`);
    core.emitLifecycleDiagnostic("bridge:teardown", reason);
  }

  function handleLoadStart(url?: string | undefined): void {
    if (suspended || state === "disposed") {
      return;
    }
    if (state === "idle") {
      state = "connecting";
      return;
    }
    const reason: BridgeResetReason =
      url === undefined || checkOrigin(url) ? "reloaded" : "navigated";
    rotateSession();
    state = "torn_down";
    core.rejectAllPending("BRIDGE_RELOADED", `WebView load started (${reason}).`);
    core.emitLifecycleDiagnostic("bridge:teardown", reason);
    if (!suspended && state === "torn_down") {
      state = "connecting";
    }
  }

  function handleLoadEnd(): void {
    if (suspended || state === "disposed" || state === "ready") {
      return;
    }
    probe();
  }

  function suspend(): void {
    if (state === "disposed" || suspended) {
      return;
    }
    suspended = true;
    rotateSession();
    state = "torn_down";
    core.rejectAllPending("BRIDGE_DISPOSED", "Bridge suspended during component cleanup.");
    core.emitLifecycleDiagnostic("bridge:teardown");
  }

  function resume(): void {
    if (state === "disposed" || !suspended) {
      return;
    }
    suspended = false;
    state = "connecting";
    if (getWebViewNode() !== null) {
      probe();
    }
  }

  function dispose(): void {
    if (state === "disposed") {
      return;
    }
    suspended = false;
    state = "disposed";
    core.rejectAllPending("BRIDGE_DISPOSED", "Bridge disposed.");
    core.clearHandlersAndListeners();
    core.emitLifecycleDiagnostic("bridge:teardown");
  }

  function emitNavigationBlocked(): void {
    if (suspended || state === "disposed") {
      return;
    }
    core.emitLifecycleDiagnostic("bridge:navigation-blocked");
  }

  return {
    channel,
    getState: () => state,
    getSessionId: () => sessionId,
    request: core.request,
    emit: core.emit,
    handle: core.handle,
    on: core.on,
    probe,
    reset,
    handleMessage: (data, url) => core.receiveRaw(data, url),
    handleLoadStart,
    handleLoadEnd,
    suspend,
    resume,
    dispose,
    getPendingCount: core.getPendingCount,
    emitNavigationBlocked,
  };
}
