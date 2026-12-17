import type { BridgeEndpoint } from "../shared/bridge-types.js";
import type { BridgeEventMap, BridgeMethodMap, BridgeResetReason } from "../types/bridge.js";
import type { HostBridgeOptions } from "../internal/bridge/host.js";

export type WebViewRefLike = {
  injectJavaScript(script: string): void;
};

export type WebViewMessageEventLike = {
  readonly nativeEvent: {
    readonly data: string;
    readonly url?: string | undefined;
  };
};

export type WebViewNavigationRequestLike = {
  readonly url: string;
  readonly isTopFrame?: boolean | undefined;
  readonly mainDocumentURL?: string | undefined;
};

export type WebViewLoadStartEventLike = {
  readonly nativeEvent?:
    | {
        readonly url?: string | undefined;
        readonly mainDocumentURL?: string | undefined;
      }
    | undefined;
};

export type WebViewBridgeOptions = HostBridgeOptions;

export type WebViewBridgeProps = {
  readonly onMessage: (event: WebViewMessageEventLike) => void;
  readonly onLoadStart: (event?: WebViewLoadStartEventLike | undefined) => void;
  readonly onLoadEnd: () => void;
  readonly onError: () => void;
  readonly onContentProcessDidTerminate: () => void;
  readonly onRenderProcessGone: () => void;
  readonly onShouldStartLoadWithRequest?:
    | ((request: WebViewNavigationRequestLike) => boolean)
    | undefined;
};

export type ComposableWebViewProps = {
  readonly onMessage?: ((...args: readonly never[]) => void) | undefined;
  readonly onLoadStart?: ((...args: readonly never[]) => void) | undefined;
  readonly onLoadEnd?: ((...args: readonly never[]) => void) | undefined;
  readonly onError?: ((...args: readonly never[]) => void) | undefined;
  readonly onContentProcessDidTerminate?: ((...args: readonly never[]) => void) | undefined;
  readonly onRenderProcessGone?: ((...args: readonly never[]) => void) | undefined;
  readonly onShouldStartLoadWithRequest?: ((...args: readonly never[]) => boolean) | undefined;
};

export type WebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BridgeEndpoint<TInbound, TOutbound, TInboundEvents, TOutboundEvents> & {
  probe(): void;
  reset(reason?: BridgeResetReason | undefined): void;
  readonly webViewProps: WebViewBridgeProps;
  composeWebViewProps<TExtra extends ComposableWebViewProps>(
    extra?: TExtra | undefined,
  ): WebViewBridgeProps;
};
