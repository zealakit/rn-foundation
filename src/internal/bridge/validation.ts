import { RnFoundationError } from "../../shared/error.js";
import type { BridgeTrustPolicy } from "../../types/bridge.js";
import { parseExactOrigin, parseOrigin } from "./origin.js";

const CHANNEL_RE = /^[A-Za-z0-9._-]{1,64}$/;
const RESERVED_CHANNELS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
]);

export function validateChannel(channel: string | undefined): string {
  const resolved = channel ?? "default";
  if (
    typeof resolved !== "string" ||
    !CHANNEL_RE.test(resolved) ||
    RESERVED_CHANNELS.has(resolved)
  ) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `Bridge channel must be a safe identifier matching /^[A-Za-z0-9._-]{1,64}$/; received ${String(channel)}.`,
    );
  }
  return resolved;
}

export function validateTimeoutMs(timeoutMs: number | undefined, defaultValue = 10000): number {
  const resolved = timeoutMs ?? defaultValue;
  if (typeof resolved !== "number" || !Number.isFinite(resolved) || resolved <= 0) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `timeoutMs must be a finite number > 0; received ${String(timeoutMs)}.`,
    );
  }
  return resolved;
}

export function validateMaxPayloadBytes(maxPayloadBytes: number | undefined): number {
  const resolved = maxPayloadBytes ?? 262144;
  if (
    typeof resolved !== "number" ||
    !Number.isFinite(resolved) ||
    !Number.isInteger(resolved) ||
    resolved < 1024
  ) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `maxPayloadBytes must be a finite integer >= 1024; received ${String(maxPayloadBytes)}.`,
    );
  }
  return resolved;
}

export function validateMaxPendingRequests(maxPendingRequests: number | undefined): number {
  const resolved = maxPendingRequests ?? 64;
  if (
    typeof resolved !== "number" ||
    !Number.isFinite(resolved) ||
    !Number.isInteger(resolved) ||
    resolved < 1
  ) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `maxPendingRequests must be a finite integer >= 1; received ${String(maxPendingRequests)}.`,
    );
  }
  return resolved;
}

export function validateRetryIntervals(
  intervals: readonly number[] | undefined,
): readonly number[] {
  const resolved = intervals ?? [100, 200, 400, 800, 1600];
  if (!Array.isArray(resolved)) {
    throw new RnFoundationError("INVALID_ARGUMENT", "readyRetryIntervalsMs must be an array.");
  }
  const cloned: number[] = [];
  for (const ms of resolved) {
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) {
      throw new RnFoundationError(
        "INVALID_ARGUMENT",
        `readyRetryIntervalsMs entries must be finite numbers >= 0; received ${String(ms)}.`,
      );
    }
    cloned.push(ms);
  }
  return cloned;
}

export function validateTrustPolicy(trust: BridgeTrustPolicy): void {
  if (!trust || typeof trust !== "object") {
    throw new RnFoundationError("INVALID_ARGUMENT", "Bridge trust policy is required.");
  }

  if (trust.mode === "https") {
    if (!Array.isArray(trust.allowedOrigins) || trust.allowedOrigins.length === 0) {
      throw new RnFoundationError(
        "INVALID_ARGUMENT",
        "https trust mode requires a non-empty allowedOrigins array.",
      );
    }
    for (const origin of trust.allowedOrigins) {
      const normalized = typeof origin === "string" ? parseExactOrigin(origin) : null;
      if (normalized === null) {
        throw new RnFoundationError(
          "INVALID_ARGUMENT",
          `Invalid allowedOrigins entry: ${String(origin)}.`,
        );
      }
      if (normalized.startsWith("http://") && trust.allowHttpInDev !== true) {
        throw new RnFoundationError(
          "INVALID_ARGUMENT",
          `Cleartext http:// origin "${origin}" requires allowHttpInDev: true.`,
        );
      }
    }
    return;
  }

  if (trust.mode === "localHtml") {
    const raw = trust as Record<string, unknown>;
    const hasBaseUrl = "baseUrl" in raw && raw.baseUrl !== undefined;
    const hasLockNav = "lockNavigation" in raw && raw.lockNavigation !== undefined;
    if (hasBaseUrl && hasLockNav) {
      throw new RnFoundationError(
        "INVALID_ARGUMENT",
        "localHtml trust mode cannot specify both baseUrl and lockNavigation.",
      );
    }
    if (hasBaseUrl) {
      if (typeof raw.baseUrl !== "string" || parseOrigin(raw.baseUrl) === null) {
        throw new RnFoundationError(
          "INVALID_ARGUMENT",
          `Invalid localHtml baseUrl: ${String(raw.baseUrl)}.`,
        );
      }
      return;
    }
    if (hasLockNav && raw.lockNavigation === true) {
      return;
    }
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      "localHtml trust mode requires either baseUrl or lockNavigation: true.",
    );
  }

  throw new RnFoundationError("INVALID_ARGUMENT", "Unsupported bridge trust mode.");
}
