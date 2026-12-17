import { useEffect, useRef } from "react";
import { createHostBridgeCore, type HostBridgeCore } from "../internal/bridge/host.js";
import type { BridgeEventMap, BridgeMethodMap, BridgeTrustPolicy } from "../types/bridge.js";
import { buildWebViewBridgeFromCore } from "./create-webview-bridge.js";
import type { WebViewBridge, WebViewBridgeOptions } from "./types.js";

function cloneTrustSnapshot(trust: BridgeTrustPolicy): BridgeTrustPolicy {
  if (trust.mode === "https") {
    return {
      mode: "https",
      allowedOrigins: [...trust.allowedOrigins],
      ...(trust.allowHttpInDev !== undefined ? { allowHttpInDev: trust.allowHttpInDev } : {}),
      ...(trust.isDev !== undefined ? { isDev: trust.isDev } : {}),
    };
  }
  return "baseUrl" in trust
    ? { mode: "localHtml", baseUrl: trust.baseUrl }
    : { mode: "localHtml", lockNavigation: true };
}

function areTrustPoliciesEqual(a: BridgeTrustPolicy, b: BridgeTrustPolicy): boolean {
  if (a.mode !== b.mode) return false;
  if (a.mode === "https" && b.mode === "https") {
    if (
      (a.allowHttpInDev ?? false) !== (b.allowHttpInDev ?? false) ||
      a.isDev !== b.isDev ||
      a.allowedOrigins.length !== b.allowedOrigins.length
    ) {
      return false;
    }
    for (let i = 0; i < a.allowedOrigins.length; i += 1) {
      if (a.allowedOrigins[i] !== b.allowedOrigins[i]) return false;
    }
    return true;
  }
  if (a.mode === "localHtml" && b.mode === "localHtml") {
    if ("baseUrl" in a && "baseUrl" in b) {
      return a.baseUrl === b.baseUrl;
    }
    if ("lockNavigation" in a && "lockNavigation" in b) {
      return a.lockNavigation === b.lockNavigation;
    }
  }
  return false;
}

type BridgeHolder<
  TInbound extends BridgeMethodMap,
  TOutbound extends BridgeMethodMap,
  TInboundEvents extends BridgeEventMap,
  TOutboundEvents extends BridgeEventMap,
> = {
  readonly channel: string;
  readonly trust: BridgeTrustPolicy;
  readonly timeoutMs: number | undefined;
  readonly maxPayloadBytes: number | undefined;
  readonly maxPendingRequests: number | undefined;
  readonly core: HostBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;
  readonly facade: WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;
};

export function useWebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options: WebViewBridgeOptions,
): WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  const webViewRefRef = useRef(options.webViewRef);
  const diagnosticRef = useRef(options.onDiagnostic);
  const errorRef = useRef(options.onError);

  webViewRefRef.current = options.webViewRef;
  diagnosticRef.current = options.onDiagnostic;
  errorRef.current = options.onError;

  const resolvedChannel = options.channel ?? "default";
  const holderRef = useRef<BridgeHolder<
    TInbound,
    TOutbound,
    TInboundEvents,
    TOutboundEvents
  > | null>(null);
  const committedCoreRef = useRef<HostBridgeCore<
    TInbound,
    TOutbound,
    TInboundEvents,
    TOutboundEvents
  > | null>(null);

  if (
    holderRef.current === null ||
    holderRef.current.channel !== resolvedChannel ||
    holderRef.current.timeoutMs !== options.timeoutMs ||
    holderRef.current.maxPayloadBytes !== options.maxPayloadBytes ||
    holderRef.current.maxPendingRequests !== options.maxPendingRequests ||
    !areTrustPoliciesEqual(holderRef.current.trust, options.trust)
  ) {
    const trustSnapshot = cloneTrustSnapshot(options.trust);
    const core = createHostBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>(
      {
        ...options,
        trust: trustSnapshot,
      },
      {
        getWebViewRef: () => webViewRefRef.current,
        getDiagnostic: () => diagnosticRef.current,
        getErrorHandler: () => errorRef.current,
      },
    );
    const facade = buildWebViewBridgeFromCore(core, trustSnapshot, () => errorRef.current);

    holderRef.current = {
      channel: resolvedChannel,
      trust: trustSnapshot,
      timeoutMs: options.timeoutMs,
      maxPayloadBytes: options.maxPayloadBytes,
      maxPendingRequests: options.maxPendingRequests,
      core,
      facade,
    };
  }

  const holder = holderRef.current;

  useEffect(() => {
    const prevCommitted = committedCoreRef.current;
    if (prevCommitted !== null && prevCommitted !== holder.core) {
      prevCommitted.dispose();
    }
    committedCoreRef.current = holder.core;
    holder.core.resume();
    return () => {
      holder.core.suspend();
    };
  }, [holder]);

  return holder.facade;
}
