import { createHostBridgeCore, type HostBridgeCore } from "../internal/bridge/host.js";
import { invokeSafe } from "../shared/safe-call.js";
import type { BridgeEventMap, BridgeMethodMap, BridgeTrustPolicy } from "../types/bridge.js";
import type { ErrorHandler } from "../types/common.js";
import type {
  ComposableWebViewProps,
  WebViewBridge,
  WebViewBridgeOptions,
  WebViewBridgeProps,
  WebViewLoadStartEventLike,
  WebViewMessageEventLike,
  WebViewNavigationRequestLike,
} from "./types.js";

function isLockNavigationMode(trust: BridgeTrustPolicy): boolean {
  return trust.mode === "localHtml" && "lockNavigation" in trust && trust.lockNavigation === true;
}

function isEmptyOrAboutBlank(value: string | undefined): boolean {
  return value === undefined || value === "" || value === "about:blank";
}

export function buildWebViewBridgeFromCore<
  TInbound extends BridgeMethodMap,
  TOutbound extends BridgeMethodMap,
  TInboundEvents extends BridgeEventMap,
  TOutboundEvents extends BridgeEventMap,
>(
  core: HostBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>,
  trust: BridgeTrustPolicy,
  getErrorHandler?: () => ErrorHandler | undefined,
): WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  const lockNavigation = isLockNavigationMode(trust);

  const shouldStartLoadWithRequest = lockNavigation
    ? (request: WebViewNavigationRequestLike): boolean => {
        if (request.isTopFrame === false) {
          core.emitNavigationBlocked();
          return false;
        }
        if (
          (request.url === "" || request.url === "about:blank") &&
          isEmptyOrAboutBlank(request.mainDocumentURL)
        ) {
          return true;
        }
        core.emitNavigationBlocked();
        return false;
      }
    : undefined;

  const baseProps: WebViewBridgeProps = {
    onMessage: (event: WebViewMessageEventLike) => {
      const nativeEvent = event?.nativeEvent;
      if (!nativeEvent || typeof nativeEvent.data !== "string") {
        return;
      }
      core.handleMessage(nativeEvent.data, nativeEvent.url);
    },
    onLoadStart: (event?: WebViewLoadStartEventLike | undefined) => {
      const url = event?.nativeEvent?.url ?? event?.nativeEvent?.mainDocumentURL;
      core.handleLoadStart(url);
    },
    onLoadEnd: () => {
      core.handleLoadEnd();
    },
    onError: () => {
      core.reset("error");
    },
    onContentProcessDidTerminate: () => {
      core.reset("process-terminated");
    },
    onRenderProcessGone: () => {
      core.reset("process-terminated");
    },
    ...(shouldStartLoadWithRequest !== undefined
      ? { onShouldStartLoadWithRequest: shouldStartLoadWithRequest }
      : {}),
  };

  function composeWebViewProps<TExtra extends ComposableWebViewProps>(
    extra?: TExtra | undefined,
  ): WebViewBridgeProps {
    if (!extra) {
      return baseProps;
    }

    const forwardVoid = <TArgs extends readonly unknown[]>(
      bridgeHandler: (...args: TArgs) => void,
      extraHandler: ((...args: readonly never[]) => void) | undefined,
    ): ((...args: TArgs) => void) => {
      if (typeof extraHandler !== "function") {
        return bridgeHandler;
      }
      return (...args: TArgs) => {
        bridgeHandler(...args);
        (extraHandler as (...params: readonly unknown[]) => void)(...args);
      };
    };

    const extraShouldStart = extra.onShouldStartLoadWithRequest;
    const composedShouldStart = shouldStartLoadWithRequest
      ? typeof extraShouldStart === "function"
        ? (request: WebViewNavigationRequestLike, ...rest: readonly unknown[]): boolean => {
            const bridgeAllowed = shouldStartLoadWithRequest(request);
            let extraAllowed = false;
            invokeSafe(
              () => {
                extraAllowed = Boolean(
                  (extraShouldStart as (...params: readonly unknown[]) => boolean)(
                    request,
                    ...rest,
                  ),
                );
              },
              { module: "webview", operation: "onShouldStartLoadWithRequest" },
              getErrorHandler?.(),
            );
            return bridgeAllowed && extraAllowed;
          }
        : shouldStartLoadWithRequest
      : (extraShouldStart as ((request: WebViewNavigationRequestLike) => boolean) | undefined);

    return {
      onMessage: forwardVoid(baseProps.onMessage, extra.onMessage),
      onLoadStart: forwardVoid(baseProps.onLoadStart, extra.onLoadStart),
      onLoadEnd: forwardVoid(baseProps.onLoadEnd, extra.onLoadEnd),
      onError: forwardVoid(baseProps.onError, extra.onError),
      onContentProcessDidTerminate: forwardVoid(
        baseProps.onContentProcessDidTerminate,
        extra.onContentProcessDidTerminate,
      ),
      onRenderProcessGone: forwardVoid(baseProps.onRenderProcessGone, extra.onRenderProcessGone),
      ...(composedShouldStart !== undefined
        ? { onShouldStartLoadWithRequest: composedShouldStart }
        : {}),
    };
  }

  return {
    channel: core.channel,
    getState: core.getState,
    getSessionId: core.getSessionId,
    request: core.request,
    emit: core.emit,
    handle: core.handle,
    on: core.on,
    probe: core.probe,
    reset: core.reset,
    dispose: core.dispose,
    webViewProps: baseProps,
    composeWebViewProps,
  };
}

export function createWebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options: WebViewBridgeOptions,
): WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents> {
  const core = createHostBridgeCore<TInbound, TOutbound, TInboundEvents, TOutboundEvents>(options);
  return buildWebViewBridgeFromCore(core, options.trust, () => options.onError);
}
