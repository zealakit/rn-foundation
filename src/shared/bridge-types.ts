import type {
  BridgeEventMap,
  BridgeMethodMap,
  BridgeRequestOptions,
  BridgeState,
} from "../types/bridge.js";
import type { Cleanup } from "../types/common.js";
import type { RnFoundationError } from "./error.js";

export type BridgeEmitResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: RnFoundationError };

export type BridgeEndpoint<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = {
  readonly channel: string;
  getState(): BridgeState;
  getSessionId(): string | null;
  request<K extends keyof TOutbound & string>(
    method: K,
    params: TOutbound[K]["params"],
    options?: BridgeRequestOptions | undefined,
  ): Promise<TOutbound[K]["result"]>;
  emit<K extends keyof TOutboundEvents & string>(
    event: K,
    payload: TOutboundEvents[K],
  ): BridgeEmitResult;
  handle<K extends keyof TInbound & string>(
    method: K,
    handler: (
      params: TInbound[K]["params"],
      context: { readonly correlationId: string },
    ) => TInbound[K]["result"] | Promise<TInbound[K]["result"]>,
  ): Cleanup;
  on<K extends keyof TInboundEvents & string>(
    event: K,
    listener: (payload: TInboundEvents[K]) => void,
  ): Cleanup;
  dispose(): void;
};
