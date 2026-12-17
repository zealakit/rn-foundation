import type { BridgeEmitResult } from "../../shared/bridge-types.js";
import { RnFoundationError, isRnFoundationError } from "../../shared/error.js";
import { createCorrelationId, nextInstanceId } from "../../shared/id.js";
import { invokeSafe } from "../../shared/safe-call.js";
import { cancelTimeout, scheduleTimeout, type TimerHandle } from "../../shared/timers.js";
import type {
  BridgeDiagnosticEvent,
  BridgeErrorCode,
  BridgeEventMap,
  BridgeMethodMap,
  BridgeRequestOptions,
  BridgeResetReason,
  BridgeState,
  BridgeWireError,
} from "../../types/bridge.js";
import type { Cleanup, ErrorHandler } from "../../types/common.js";
import {
  BRIDGE_PROTOCOL_ID,
  hasCanonicalPrefix,
  makeCanonicalPrefix,
  serializeWireFrame,
  type WireFrame,
} from "./codec.js";
import { sanitizeUrlForError } from "./origin.js";
import { checkPayloadSize } from "./utf8.js";
import { validateTimeoutMs } from "./validation.js";

type PendingRequest = {
  readonly id: string;
  readonly method: string;
  readonly sessionId: string;
  readonly startedAt: number;
  readonly timer: TimerHandle;
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: unknown) => void;
};

type RequestHandler = (
  params: unknown,
  context: { readonly correlationId: string },
) => unknown | Promise<unknown>;

type EventListener = (payload: unknown) => void;

export type BridgeCoreConfig = {
  readonly moduleName: "webview" | "webview-client";
  readonly channel: string;
  readonly maxPayloadBytes: number;
  readonly maxPendingRequests: number;
  readonly defaultTimeoutMs: number;
  readonly getState: () => BridgeState;
  readonly isSuspended: () => boolean;
  readonly getSessionId: () => string | null;
  readonly canSendRaw: () => boolean;
  readonly dispatchRaw: (serializedJson: string) => void;
  readonly checkOrigin?: ((sourceUrl: string | undefined) => boolean) | undefined;
  readonly onOriginRejected?: (() => void) | undefined;
  readonly onLifecycleFrame: (
    frame: Extract<WireFrame, { kind: "ready" | "ack" | "probe" }>,
    byteLength: number | undefined,
  ) => void;
  readonly getDiagnostic?: (() => ((event: BridgeDiagnosticEvent) => void) | undefined) | undefined;
  readonly getErrorHandler?: (() => ErrorHandler | undefined) | undefined;
};

const VALID_ERROR_CODES: ReadonlySet<string> = new Set<BridgeErrorCode>([
  "BRIDGE_TIMEOUT",
  "BRIDGE_DISPOSED",
  "BRIDGE_RELOADED",
  "BRIDGE_NOT_READY",
  "BRIDGE_QUEUE_FULL",
  "BRIDGE_ORIGIN_REJECTED",
  "BRIDGE_PAYLOAD_TOO_LARGE",
  "BRIDGE_MALFORMED_MESSAGE",
  "BRIDGE_PROTOCOL_MISMATCH",
  "BRIDGE_UNKNOWN_METHOD",
  "BRIDGE_HANDLER_ERROR",
  "BRIDGE_SERIALIZATION_ERROR",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeErrorText(value: unknown): string {
  try {
    return String(value);
  } catch {
    return "Unprintable error";
  }
}

function toWireError(error: unknown): BridgeWireError {
  if (isRnFoundationError(error)) {
    const code: BridgeErrorCode = VALID_ERROR_CODES.has(error.code)
      ? (error.code as BridgeErrorCode)
      : "BRIDGE_HANDLER_ERROR";
    return error.details !== undefined
      ? { code, message: error.message, details: error.details }
      : { code, message: error.message };
  }
  const message = error instanceof Error ? error.message : safeErrorText(error);
  return { code: "BRIDGE_HANDLER_ERROR", message };
}

export function createBridgeCore<
  TInbound extends BridgeMethodMap,
  TOutbound extends BridgeMethodMap,
  TInboundEvents extends BridgeEventMap,
  TOutboundEvents extends BridgeEventMap,
>(config: BridgeCoreConfig) {
  const instanceId = nextInstanceId();
  const canonicalPrefix = makeCanonicalPrefix(config.channel);
  let reqSeq = 0;

  const pending = new Map<string, PendingRequest>();
  const handlers = new Map<string, RequestHandler>();
  const listeners = new Map<string, Set<EventListener>>();

  function getOnError(): ErrorHandler | undefined {
    return config.getErrorHandler?.();
  }

  function getOnDiagnostic(): ((event: BridgeDiagnosticEvent) => void) | undefined {
    return config.getDiagnostic?.();
  }

  function emitDiagnostic(event: BridgeDiagnosticEvent): void {
    const diag = getOnDiagnostic();
    if (typeof diag !== "function") {
      return;
    }
    invokeSafe(
      () => {
        diag(event);
      },
      { module: config.moduleName, operation: "onDiagnostic" },
      getOnError(),
    );
  }

  function rejectInbound(
    code: BridgeErrorCode,
    kind: BridgeDiagnosticEvent["kind"],
    message: string,
    extra?: {
      readonly byteLength?: number | undefined;
      readonly method?: string | undefined;
      readonly correlationId?: string | undefined;
    },
  ): void {
    if (typeof getOnDiagnostic() === "function") {
      emitDiagnostic({
        kind,
        channel: config.channel,
        sessionId: config.getSessionId(),
        direction: "inbound",
        errorCode: code,
        ...(extra?.byteLength !== undefined ? { byteLength: extra.byteLength } : {}),
        ...(extra?.method !== undefined ? { method: extra.method } : {}),
        ...(extra?.correlationId !== undefined ? { correlationId: extra.correlationId } : {}),
      });
    }
    const onError = getOnError();
    if (typeof onError === "function") {
      invokeSafe(
        () => {
          onError(new RnFoundationError(code, message), {
            module: config.moduleName,
            operation: "receive",
          });
        },
        { module: config.moduleName, operation: "onError" },
      );
    }
  }

  function rejectAllPending(code: "BRIDGE_RELOADED" | "BRIDGE_DISPOSED", message: string): void {
    if (pending.size === 0) return;
    const entries = Array.from(pending.values());
    pending.clear();
    for (const entry of entries) {
      cancelTimeout(entry.timer);
      entry.reject(new RnFoundationError(code, message));
    }
  }

  function clearHandlersAndListeners(): void {
    handlers.clear();
    listeners.clear();
  }

  function serializeAndCheckSize(frame: WireFrame): {
    readonly json: string;
    readonly byteLength?: number | undefined;
  } {
    const json = serializeWireFrame(frame);
    const size = checkPayloadSize(
      json,
      config.maxPayloadBytes,
      typeof getOnDiagnostic() === "function",
    );
    if (!size.ok) {
      throw new RnFoundationError(
        "BRIDGE_PAYLOAD_TOO_LARGE",
        `Bridge payload exceeded maxPayloadBytes (${config.maxPayloadBytes}).`,
        size.byteLength !== undefined ? { details: { byteLength: size.byteLength } } : undefined,
      );
    }
    return { json, byteLength: size.byteLength };
  }

  function sendResponseFrame(frame: Extract<WireFrame, { kind: "response" }>): void {
    if (config.isSuspended() || config.getState() !== "ready" || !config.canSendRaw()) {
      return;
    }
    let encoded: { readonly json: string; readonly byteLength?: number | undefined };
    try {
      encoded = serializeAndCheckSize(frame);
    } catch (error) {
      const code = isRnFoundationError(error)
        ? (error.code as BridgeErrorCode)
        : "BRIDGE_SERIALIZATION_ERROR";
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind:
            code === "BRIDGE_PAYLOAD_TOO_LARGE" ? "bridge:payload-rejected" : "bridge:send-failed",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "outbound",
          correlationId: frame.id,
          errorCode: code,
        });
      }
      if (frame.ok) {
        const fallbackFrame: Extract<WireFrame, { kind: "response" }> = {
          protocol: BRIDGE_PROTOCOL_ID,
          channel: config.channel,
          v: 1,
          kind: "response",
          sessionId: frame.sessionId,
          id: frame.id,
          ok: false,
          error: {
            code:
              code === "BRIDGE_PAYLOAD_TOO_LARGE"
                ? "BRIDGE_PAYLOAD_TOO_LARGE"
                : "BRIDGE_SERIALIZATION_ERROR",
            message:
              code === "BRIDGE_PAYLOAD_TOO_LARGE"
                ? "Bridge response exceeded maxPayloadBytes."
                : "Bridge response could not be serialized to JSON.",
          },
        };
        sendResponseFrame(fallbackFrame);
      }
      return;
    }

    try {
      config.dispatchRaw(encoded.json);
    } catch {
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send-failed",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "outbound",
          correlationId: frame.id,
          errorCode: "BRIDGE_NOT_READY",
        });
      }
      return;
    }

    if (typeof getOnDiagnostic() === "function") {
      emitDiagnostic({
        kind: "bridge:send",
        channel: config.channel,
        sessionId: config.getSessionId(),
        direction: "outbound",
        correlationId: frame.id,
        ...(encoded.byteLength !== undefined ? { byteLength: encoded.byteLength } : {}),
      });
    }
  }

  function request<K extends keyof TOutbound & string>(
    method: K,
    params: TOutbound[K]["params"],
    options?: BridgeRequestOptions | undefined,
  ): Promise<TOutbound[K]["result"]> {
    const timeoutMs = validateTimeoutMs(options?.timeoutMs, config.defaultTimeoutMs);
    if (config.getState() === "disposed" || config.isSuspended()) {
      return Promise.reject(
        new RnFoundationError("BRIDGE_DISPOSED", `Bridge is disposed for request "${method}".`),
      );
    }

    const sessionId = config.getSessionId();
    if (config.getState() !== "ready" || sessionId === null || !config.canSendRaw()) {
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          method,
          errorCode: "BRIDGE_NOT_READY",
        });
      }
      return Promise.reject(
        new RnFoundationError("BRIDGE_NOT_READY", `Bridge is not ready for request "${method}".`),
      );
    }

    if (pending.size >= config.maxPendingRequests) {
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          method,
          errorCode: "BRIDGE_QUEUE_FULL",
        });
      }
      return Promise.reject(
        new RnFoundationError(
          "BRIDGE_QUEUE_FULL",
          `Pending request limit (${config.maxPendingRequests}) exceeded.`,
        ),
      );
    }

    reqSeq += 1;
    const id = createCorrelationId(instanceId, reqSeq);
    const frame: WireFrame = {
      protocol: BRIDGE_PROTOCOL_ID,
      channel: config.channel,
      v: 1,
      kind: "request",
      sessionId,
      id,
      method,
      ...(params !== undefined ? { payload: params } : {}),
    };

    let encoded: { readonly json: string; readonly byteLength?: number | undefined };
    try {
      encoded = serializeAndCheckSize(frame);
    } catch (error) {
      const code = isRnFoundationError(error)
        ? (error.code as BridgeErrorCode)
        : "BRIDGE_SERIALIZATION_ERROR";
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind:
            code === "BRIDGE_PAYLOAD_TOO_LARGE" ? "bridge:payload-rejected" : "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          correlationId: id,
          method,
          errorCode: code,
        });
      }
      return Promise.reject(error);
    }

    return new Promise<TOutbound[K]["result"]>((resolve, reject) => {
      const startedAt = Date.now();
      const timer = scheduleTimeout(() => {
        const entry = pending.get(id);
        if (!entry) return;
        pending.delete(id);
        if (typeof getOnDiagnostic() === "function") {
          emitDiagnostic({
            kind: "bridge:timeout",
            channel: config.channel,
            sessionId: entry.sessionId,
            direction: "outbound",
            correlationId: id,
            method,
            durationMs: Date.now() - entry.startedAt,
            errorCode: "BRIDGE_TIMEOUT",
          });
        }
        entry.reject(
          new RnFoundationError(
            "BRIDGE_TIMEOUT",
            `Bridge request "${method}" timed out after ${timeoutMs}ms.`,
          ),
        );
      }, timeoutMs);

      pending.set(id, {
        id,
        method,
        sessionId,
        startedAt,
        timer,
        resolve: resolve as (v: unknown) => void,
        reject,
      });

      try {
        config.dispatchRaw(encoded.json);
      } catch (dispatchError) {
        pending.delete(id);
        cancelTimeout(timer);
        if (typeof getOnDiagnostic() === "function") {
          emitDiagnostic({
            kind: "bridge:send-failed",
            channel: config.channel,
            sessionId,
            direction: "outbound",
            correlationId: id,
            method,
            errorCode: "BRIDGE_NOT_READY",
          });
        }
        reject(
          new RnFoundationError(
            "BRIDGE_NOT_READY",
            `Bridge transport failed to send request "${method}".`,
            { cause: dispatchError },
          ),
        );
        return;
      }

      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          correlationId: id,
          method,
          ...(encoded.byteLength !== undefined ? { byteLength: encoded.byteLength } : {}),
        });
      }
    });
  }

  function emit<K extends keyof TOutboundEvents & string>(
    event: K,
    payload: TOutboundEvents[K],
  ): BridgeEmitResult {
    if (config.getState() === "disposed" || config.isSuspended()) {
      return {
        ok: false,
        error: new RnFoundationError("BRIDGE_DISPOSED", `Bridge is disposed for event "${event}".`),
      };
    }

    const sessionId = config.getSessionId();
    if (config.getState() !== "ready" || sessionId === null || !config.canSendRaw()) {
      const error = new RnFoundationError(
        "BRIDGE_NOT_READY",
        `Bridge is not ready for event "${event}".`,
      );
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          method: event,
          errorCode: "BRIDGE_NOT_READY",
        });
      }
      return { ok: false, error };
    }

    const frame: WireFrame = {
      protocol: BRIDGE_PROTOCOL_ID,
      channel: config.channel,
      v: 1,
      kind: "event",
      sessionId,
      event,
      ...(payload !== undefined ? { payload } : {}),
    };

    let encoded: { readonly json: string; readonly byteLength?: number | undefined };
    try {
      encoded = serializeAndCheckSize(frame);
    } catch (err) {
      const rnErr = isRnFoundationError(err)
        ? err
        : new RnFoundationError("BRIDGE_SERIALIZATION_ERROR", safeErrorText(err));
      const code = rnErr.code as BridgeErrorCode;
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind:
            code === "BRIDGE_PAYLOAD_TOO_LARGE" ? "bridge:payload-rejected" : "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          method: event,
          errorCode: code,
        });
      }
      return { ok: false, error: rnErr };
    }

    try {
      config.dispatchRaw(encoded.json);
    } catch (dispatchError) {
      const error = new RnFoundationError(
        "BRIDGE_NOT_READY",
        `Bridge transport failed to send event "${event}".`,
        { cause: dispatchError },
      );
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:send-failed",
          channel: config.channel,
          sessionId,
          direction: "outbound",
          method: event,
          errorCode: "BRIDGE_NOT_READY",
        });
      }
      return { ok: false, error };
    }

    if (typeof getOnDiagnostic() === "function") {
      emitDiagnostic({
        kind: "bridge:send",
        channel: config.channel,
        sessionId,
        direction: "outbound",
        method: event,
        ...(encoded.byteLength !== undefined ? { byteLength: encoded.byteLength } : {}),
      });
    }
    return { ok: true };
  }

  function handle<K extends keyof TInbound & string>(
    method: K,
    handler: (
      params: TInbound[K]["params"],
      context: { readonly correlationId: string },
    ) => TInbound[K]["result"] | Promise<TInbound[K]["result"]>,
  ): Cleanup {
    if (config.getState() === "disposed") {
      return () => {};
    }
    const wrapped: RequestHandler = (params, ctx) => handler(params as TInbound[K]["params"], ctx);
    handlers.set(method, wrapped);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (handlers.get(method) === wrapped) {
        handlers.delete(method);
      }
    };
  }

  function on<K extends keyof TInboundEvents & string>(
    event: K,
    listener: (payload: TInboundEvents[K]) => void,
  ): Cleanup {
    if (config.getState() === "disposed") {
      return () => {};
    }
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    const wrapped: EventListener = (payload) => {
      listener(payload as TInboundEvents[K]);
    };
    set.add(wrapped);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      set?.delete(wrapped);
      if (set && set.size === 0) {
        listeners.delete(event);
      }
    };
  }

  function receiveRaw(raw: string, sourceUrl?: string | undefined): void {
    // Step 1: Suspension / disposal / non-string guard
    if (config.isSuspended() || config.getState() === "disposed") {
      return;
    }
    if (typeof raw !== "string") {
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:ignored-message",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "inbound",
        });
      }
      return;
    }

    // Step 2: Canonical prefix filter first, then payload size check before JSON.parse
    const prefixMatched = hasCanonicalPrefix(raw, canonicalPrefix, true);
    if (!prefixMatched) {
      if (typeof getOnDiagnostic() === "function") {
        emitDiagnostic({
          kind: "bridge:ignored-message",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "inbound",
        });
      }
      return;
    }

    const diagActive = typeof getOnDiagnostic() === "function";
    const size = checkPayloadSize(raw, config.maxPayloadBytes, diagActive);
    if (!size.ok) {
      rejectInbound(
        "BRIDGE_PAYLOAD_TOO_LARGE",
        "bridge:payload-rejected",
        `Inbound frame exceeded maxPayloadBytes (${config.maxPayloadBytes}).`,
        { byteLength: size.byteLength },
      );
      return;
    }

    // Step 3: Origin check (host only) - fence session before invoking user onError callback
    if (config.checkOrigin && !config.checkOrigin(sourceUrl)) {
      if (diagActive) {
        emitDiagnostic({
          kind: "bridge:origin-rejected",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "inbound",
          errorCode: "BRIDGE_ORIGIN_REJECTED",
        });
      }
      config.onOriginRejected?.();
      const onError = getOnError();
      if (typeof onError === "function") {
        const safeUrl = sanitizeUrlForError(sourceUrl);
        invokeSafe(
          () => {
            onError(
              new RnFoundationError(
                "BRIDGE_ORIGIN_REJECTED",
                `Rejected WebView message from disallowed origin: ${safeUrl}.`,
              ),
              { module: config.moduleName, operation: "receive" },
            );
          },
          { module: config.moduleName, operation: "onError" },
        );
      }
      return;
    }

    // Step 4: JSON parse
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      rejectInbound(
        "BRIDGE_MALFORMED_MESSAGE",
        "bridge:parse-error",
        "Bridge message is not valid JSON.",
      );
      return;
    }

    if (!isPlainObject(parsed)) {
      rejectInbound(
        "BRIDGE_MALFORMED_MESSAGE",
        "bridge:parse-error",
        "Bridge message must be a JSON object.",
      );
      return;
    }

    // Step 5: Envelope, protocol version, kind, and per-kind required fields validation
    if (parsed.protocol !== BRIDGE_PROTOCOL_ID || parsed.channel !== config.channel) {
      if (diagActive) {
        emitDiagnostic({
          kind: "bridge:ignored-message",
          channel: config.channel,
          sessionId: config.getSessionId(),
          direction: "inbound",
        });
      }
      return;
    }

    if (parsed.v !== 1) {
      rejectInbound(
        "BRIDGE_PROTOCOL_MISMATCH",
        "bridge:protocol-mismatch",
        `Unsupported bridge protocol version: ${safeErrorText(parsed.v).slice(0, 64)}.`,
      );
      return;
    }

    const kind = parsed.kind;
    if (
      kind !== "ready" &&
      kind !== "ack" &&
      kind !== "probe" &&
      kind !== "request" &&
      kind !== "response" &&
      kind !== "event"
    ) {
      rejectInbound(
        "BRIDGE_MALFORMED_MESSAGE",
        "bridge:parse-error",
        `Unknown bridge frame kind: ${safeErrorText(kind).slice(0, 64)}.`,
      );
      return;
    }

    if (
      kind !== "ready" &&
      (typeof parsed.sessionId !== "string" || parsed.sessionId.length === 0)
    ) {
      rejectInbound(
        "BRIDGE_MALFORMED_MESSAGE",
        "bridge:parse-error",
        `Bridge "${kind}" frame requires a non-empty sessionId.`,
      );
      return;
    }

    if (kind === "request") {
      if (
        typeof parsed.id !== "string" ||
        parsed.id.length === 0 ||
        typeof parsed.method !== "string" ||
        parsed.method.length === 0
      ) {
        rejectInbound("BRIDGE_MALFORMED_MESSAGE", "bridge:parse-error", "Invalid request frame.");
        return;
      }
    } else if (kind === "response") {
      if (
        typeof parsed.id !== "string" ||
        parsed.id.length === 0 ||
        typeof parsed.ok !== "boolean"
      ) {
        rejectInbound("BRIDGE_MALFORMED_MESSAGE", "bridge:parse-error", "Invalid response frame.");
        return;
      }
      if (!parsed.ok) {
        if (
          !isPlainObject(parsed.error) ||
          typeof parsed.error.code !== "string" ||
          parsed.error.code.length === 0 ||
          typeof parsed.error.message !== "string"
        ) {
          rejectInbound(
            "BRIDGE_MALFORMED_MESSAGE",
            "bridge:parse-error",
            "Invalid error object in response frame.",
          );
          return;
        }
      }
    } else if (kind === "event") {
      if (typeof parsed.event !== "string" || parsed.event.length === 0) {
        rejectInbound("BRIDGE_MALFORMED_MESSAGE", "bridge:parse-error", "Invalid event frame.");
        return;
      }
    }

    // Step 6: Session fencing & FSM dispatch
    if (kind === "ready" || kind === "ack" || kind === "probe") {
      config.onLifecycleFrame(
        parsed as Extract<WireFrame, { kind: "ready" | "ack" | "probe" }>,
        size.byteLength,
      );
      return;
    }

    const activeSessionId = config.getSessionId();
    if (
      config.getState() !== "ready" ||
      activeSessionId === null ||
      parsed.sessionId !== activeSessionId
    ) {
      if (diagActive) {
        emitDiagnostic({
          kind: "bridge:session-mismatch",
          channel: config.channel,
          sessionId: activeSessionId,
          direction: "inbound",
        });
      }
      return;
    }

    if (kind === "request") {
      const reqId = parsed.id as string;
      const method = parsed.method as string;
      if (diagActive) {
        emitDiagnostic({
          kind: "bridge:receive",
          channel: config.channel,
          sessionId: activeSessionId,
          direction: "inbound",
          correlationId: reqId,
          method,
          ...(size.byteLength !== undefined ? { byteLength: size.byteLength } : {}),
        });
      }

      const handler = handlers.get(method);
      if (!handler) {
        sendResponseFrame({
          protocol: BRIDGE_PROTOCOL_ID,
          channel: config.channel,
          v: 1,
          kind: "response",
          sessionId: activeSessionId,
          id: reqId,
          ok: false,
          error: {
            code: "BRIDGE_UNKNOWN_METHOD",
            message: `No handler registered for method "${method}".`,
          },
        });
        return;
      }

      const capturedSession = activeSessionId;
      const isCurrentSessionActive = () =>
        !config.isSuspended() &&
        config.getState() === "ready" &&
        config.getSessionId() === capturedSession;

      Promise.resolve()
        .then(() => {
          if (!isCurrentSessionActive()) {
            return undefined;
          }
          return handler(parsed.payload, { correlationId: reqId });
        })
        .then(
          (result) => {
            if (!isCurrentSessionActive()) {
              return;
            }
            sendResponseFrame({
              protocol: BRIDGE_PROTOCOL_ID,
              channel: config.channel,
              v: 1,
              kind: "response",
              sessionId: capturedSession,
              id: reqId,
              ok: true,
              ...(result !== undefined ? { result } : {}),
            });
          },
          (error) => {
            if (!isCurrentSessionActive()) {
              return;
            }
            sendResponseFrame({
              protocol: BRIDGE_PROTOCOL_ID,
              channel: config.channel,
              v: 1,
              kind: "response",
              sessionId: capturedSession,
              id: reqId,
              ok: false,
              error: toWireError(error),
            });
          },
        );
      return;
    }

    if (kind === "response") {
      const respId = parsed.id as string;
      const entry = pending.get(respId);
      if (!entry || entry.sessionId !== activeSessionId) {
        return;
      }
      pending.delete(respId);
      cancelTimeout(entry.timer);
      if (diagActive) {
        emitDiagnostic({
          kind: "bridge:receive",
          channel: config.channel,
          sessionId: activeSessionId,
          direction: "inbound",
          correlationId: entry.id,
          method: entry.method,
          durationMs: Date.now() - entry.startedAt,
          ...(size.byteLength !== undefined ? { byteLength: size.byteLength } : {}),
        });
      }
      if (parsed.ok) {
        entry.resolve(parsed.result);
      } else {
        const errObj = parsed.error as Record<string, unknown>;
        const rawCode =
          typeof errObj.code === "string" && VALID_ERROR_CODES.has(errObj.code)
            ? (errObj.code as BridgeErrorCode)
            : "BRIDGE_HANDLER_ERROR";
        const msg = typeof errObj.message === "string" ? errObj.message : "Bridge handler failed.";
        entry.reject(
          new RnFoundationError(
            rawCode,
            msg,
            errObj.details !== undefined ? { details: errObj.details } : undefined,
          ),
        );
      }
      return;
    }

    // kind === "event"
    const eventName = parsed.event as string;
    if (diagActive) {
      emitDiagnostic({
        kind: "bridge:receive",
        channel: config.channel,
        sessionId: activeSessionId,
        direction: "inbound",
        method: eventName,
        ...(size.byteLength !== undefined ? { byteLength: size.byteLength } : {}),
      });
    }
    const set = listeners.get(eventName);
    if (!set || set.size === 0) {
      return;
    }
    if (set.size === 1) {
      for (const fn of set) {
        invokeSafe(
          () => {
            fn(parsed.payload);
          },
          { module: config.moduleName, operation: "on" },
          getOnError(),
        );
      }
      return;
    }
    for (const fn of Array.from(set)) {
      if (
        config.isSuspended() ||
        config.getState() !== "ready" ||
        config.getSessionId() !== activeSessionId
      ) {
        break;
      }
      invokeSafe(
        () => {
          fn(parsed.payload);
        },
        { module: config.moduleName, operation: "on" },
        getOnError(),
      );
    }
  }

  function emitLifecycleDiagnostic(
    kind: BridgeDiagnosticEvent["kind"],
    reason?: BridgeResetReason | undefined,
  ): void {
    if (typeof getOnDiagnostic() !== "function") {
      return;
    }
    emitDiagnostic({
      kind,
      channel: config.channel,
      sessionId: config.getSessionId(),
      direction: "lifecycle",
      ...(reason !== undefined ? { reason } : {}),
    });
  }

  function emitInboundDiagnostic(
    kind: BridgeDiagnosticEvent["kind"],
    extra?: {
      readonly byteLength?: number | undefined;
      readonly errorCode?: BridgeErrorCode | undefined;
    },
  ): void {
    if (typeof getOnDiagnostic() !== "function") {
      return;
    }
    emitDiagnostic({
      kind,
      channel: config.channel,
      sessionId: config.getSessionId(),
      direction: "inbound",
      ...(extra?.byteLength !== undefined ? { byteLength: extra.byteLength } : {}),
      ...(extra?.errorCode !== undefined ? { errorCode: extra.errorCode } : {}),
    });
  }

  function emitOutboundFailed(errorCode: BridgeErrorCode, method?: string | undefined): void {
    if (typeof getOnDiagnostic() !== "function") {
      return;
    }
    emitDiagnostic({
      kind: "bridge:send-failed",
      channel: config.channel,
      sessionId: config.getSessionId(),
      direction: "outbound",
      ...(method !== undefined ? { method } : {}),
      errorCode,
    });
  }

  return {
    request,
    emit,
    handle,
    on,
    receiveRaw,
    rejectAllPending,
    clearHandlersAndListeners,
    emitLifecycleDiagnostic,
    emitInboundDiagnostic,
    emitOutboundFailed,
    getPendingCount: () => pending.size,
  };
}
