export type BridgeErrorCode =
  | "BRIDGE_TIMEOUT"
  | "BRIDGE_DISPOSED"
  | "BRIDGE_RELOADED"
  | "BRIDGE_NOT_READY"
  | "BRIDGE_QUEUE_FULL"
  | "BRIDGE_ORIGIN_REJECTED"
  | "BRIDGE_PAYLOAD_TOO_LARGE"
  | "BRIDGE_MALFORMED_MESSAGE"
  | "BRIDGE_PROTOCOL_MISMATCH"
  | "BRIDGE_UNKNOWN_METHOD"
  | "BRIDGE_HANDLER_ERROR"
  | "BRIDGE_SERIALIZATION_ERROR";

export type BridgeWireError = {
  readonly code: BridgeErrorCode;
  readonly message: string;
  readonly details?: unknown;
};

export type BridgeMethodMap = Record<string, { params: unknown; result: unknown }>;
export type BridgeEventMap = Record<string, unknown>;
export type BridgeResetReason = "reloaded" | "navigated" | "process-terminated" | "error";

export type BridgeHttpsTrust = {
  readonly mode: "https";
  readonly allowedOrigins: readonly string[];
  readonly allowHttpInDev?: boolean | undefined;
  readonly isDev?: boolean | undefined;
};

export type BridgeLocalHtmlTrust =
  | {
      readonly mode: "localHtml";
      readonly baseUrl: string;
    }
  | {
      readonly mode: "localHtml";
      readonly lockNavigation: true;
    };

export type BridgeTrustPolicy = BridgeHttpsTrust | BridgeLocalHtmlTrust;

export type BridgeState = "idle" | "connecting" | "ready" | "torn_down" | "disposed";

export type BridgeRequestOptions = {
  readonly timeoutMs?: number | undefined;
};

export type BridgeDiagnosticKind =
  | "bridge:ready"
  | "bridge:probe"
  | "bridge:send"
  | "bridge:send-failed"
  | "bridge:receive"
  | "bridge:timeout"
  | "bridge:origin-rejected"
  | "bridge:navigation-blocked"
  | "bridge:payload-rejected"
  | "bridge:parse-error"
  | "bridge:protocol-mismatch"
  | "bridge:session-mismatch"
  | "bridge:ignored-message"
  | "bridge:teardown";

export type BridgeDiagnosticEvent = {
  readonly kind: BridgeDiagnosticKind;
  readonly channel: string;
  readonly sessionId: string | null;
  readonly direction: "outbound" | "inbound" | "lifecycle";
  readonly correlationId?: string | undefined;
  readonly method?: string | undefined;
  readonly byteLength?: number | undefined;
  readonly durationMs?: number | undefined;
  readonly errorCode?: BridgeErrorCode | undefined;
  readonly reason?: BridgeResetReason | undefined;
};
