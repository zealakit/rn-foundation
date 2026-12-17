import {
  createBrowserBridgeClient,
  type BrowserBridgeClient,
  type BrowserBridgeClientOptions,
  type BrowserTransportLike,
} from "../internal/bridge/client.js";
import type { BridgeEventMap, BridgeMethodMap } from "../types/bridge.js";

export type WebViewClientTransport = BrowserTransportLike;
export type WebViewClientOptions = BrowserBridgeClientOptions;
export type WebViewClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BrowserBridgeClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;

export function createWebViewClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options?: WebViewClientOptions | undefined,
): WebViewClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  return createBrowserBridgeClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents>(options);
}

export type { BridgeEmitResult, BridgeEndpoint } from "../shared/bridge-types.js";

export type {
  BridgeDiagnosticEvent,
  BridgeDiagnosticKind,
  BridgeErrorCode,
  BridgeEventMap,
  BridgeHttpsTrust,
  BridgeLocalHtmlTrust,
  BridgeMethodMap,
  BridgeRequestOptions,
  BridgeResetReason,
  BridgeState,
  BridgeTrustPolicy,
  BridgeWireError,
} from "../types/bridge.js";
