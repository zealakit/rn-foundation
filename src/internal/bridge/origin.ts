import { isDev } from "../../shared/env.js";
import type { BridgeTrustPolicy } from "../../types/bridge.js";

const INVALID_CHAR_RE = /[\s\\*]/;
const DNS_OR_IPV4_HOST_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const IPV6_BRACKET_RE = /^\[[0-9a-f:.]+\]$/;

function hasControlOrInvalidChar(value: string): boolean {
  if (INVALID_CHAR_RE.test(value)) {
    return true;
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function splitAuthority(
  rawUrl: string,
  requireExactOrigin: boolean,
): { readonly scheme: "http" | "https"; readonly authority: string } | null {
  if (rawUrl.length === 0 || rawUrl.trim() !== rawUrl || hasControlOrInvalidChar(rawUrl)) {
    return null;
  }

  const schemeSep = rawUrl.indexOf("://");
  if (schemeSep <= 0) {
    return null;
  }

  const scheme = rawUrl.slice(0, schemeSep).toLowerCase();
  if (scheme !== "http" && scheme !== "https") {
    return null;
  }

  const rest = rawUrl.slice(schemeSep + 3);
  if (rest.length === 0) {
    return null;
  }

  let authEnd = rest.length;
  for (const sep of ["/", "?", "#"]) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < authEnd) {
      authEnd = idx;
    }
  }

  if (requireExactOrigin && authEnd !== rest.length) {
    return null;
  }

  const authority = rest.slice(0, authEnd);
  if (authority.length === 0 || authority.includes("@")) {
    return null;
  }

  return { scheme, authority };
}

function normalizeParsedAuthority(scheme: "http" | "https", authority: string): string | null {
  let host = "";
  let portPart = "";

  if (authority.startsWith("[")) {
    const closeIdx = authority.indexOf("]");
    if (closeIdx <= 1) {
      return null;
    }
    host = authority.slice(0, closeIdx + 1).toLowerCase();
    if (!IPV6_BRACKET_RE.test(host) || !host.includes(":")) {
      return null;
    }
    const afterBracket = authority.slice(closeIdx + 1);
    if (afterBracket.length > 0) {
      if (!afterBracket.startsWith(":")) {
        return null;
      }
      portPart = afterBracket.slice(1);
    }
  } else {
    if (authority.includes("]")) {
      return null;
    }
    const colonIdx = authority.indexOf(":");
    if (colonIdx !== -1) {
      if (authority.indexOf(":", colonIdx + 1) !== -1) {
        return null;
      }
      host = authority.slice(0, colonIdx).toLowerCase();
      portPart = authority.slice(colonIdx + 1);
    } else {
      host = authority.toLowerCase();
    }
    if (host.length === 0 || host.length > 253 || !DNS_OR_IPV4_HOST_RE.test(host)) {
      return null;
    }
  }

  let normalizedPort = "";
  if (portPart.length > 0) {
    if (!/^\d+$/.test(portPart)) {
      return null;
    }
    const portNum = Number.parseInt(portPart, 10);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
    if (!(scheme === "https" && portNum === 443) && !(scheme === "http" && portNum === 80)) {
      normalizedPort = `:${portNum}`;
    }
  }

  return `${scheme}://${host}${normalizedPort}`;
}

export function parseOrigin(rawUrl: string): string | null {
  const split = splitAuthority(rawUrl, false);
  if (!split) {
    return null;
  }
  return normalizeParsedAuthority(split.scheme, split.authority);
}

export function parseExactOrigin(rawOrigin: string): string | null {
  const split = splitAuthority(rawOrigin, true);
  if (!split) {
    return null;
  }
  return normalizeParsedAuthority(split.scheme, split.authority);
}

export function sanitizeUrlForError(url: string | undefined): string {
  if (typeof url !== "string" || url.length === 0) {
    return String(url);
  }
  let cut = url.length;
  const q = url.indexOf("?");
  if (q !== -1 && q < cut) cut = q;
  const h = url.indexOf("#");
  if (h !== -1 && h < cut) cut = h;
  const stripped = url.slice(0, cut);
  return stripped.length > 128 ? `${stripped.slice(0, 125)}...` : stripped;
}

export function createOriginMatcher(
  trust: BridgeTrustPolicy,
): (url: string | undefined) => boolean {
  if (trust.mode === "https") {
    const normalizedAllowed = new Set<string>();
    for (const candidate of trust.allowedOrigins) {
      const normalized = parseExactOrigin(candidate) ?? parseOrigin(candidate);
      if (normalized !== null) {
        normalizedAllowed.add(normalized);
      }
    }
    const allowHttpInDev = trust.allowHttpInDev === true;
    const explicitDev = trust.isDev;

    return (url: string | undefined): boolean => {
      if (typeof url !== "string") {
        return false;
      }
      const parsed = parseOrigin(url);
      if (parsed === null) {
        return false;
      }
      const devAllowed = allowHttpInDev && (explicitDev ?? isDev()) === true;
      if (parsed.startsWith("http://") && !devAllowed) {
        return false;
      }
      return normalizedAllowed.has(parsed);
    };
  }

  if ("baseUrl" in trust) {
    const normalizedBase = parseOrigin(trust.baseUrl);
    return (url: string | undefined): boolean => {
      if (typeof url !== "string" || normalizedBase === null) {
        return false;
      }
      const parsedUrl = parseOrigin(url);
      return parsedUrl !== null && parsedUrl === normalizedBase;
    };
  }

  return (url: string | undefined): boolean => {
    return url === undefined || url === "" || url === "about:blank";
  };
}

export function isOriginAllowed(url: string | undefined, trust: BridgeTrustPolicy): boolean {
  return createOriginMatcher(trust)(url);
}
