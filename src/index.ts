export { VERSION } from "./shared/version.js";
export { RnFoundationError, isRnFoundationError } from "./shared/error.js";
export type { BridgeEmitResult, BridgeEndpoint } from "./shared/bridge-types.js";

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
  Cleanup,
  ErrorContext,
  ErrorHandler,
  RefObjectLike,
  RnFoundationErrorCode,
} from "./types/index.js";
