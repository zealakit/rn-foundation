export type PayloadSizeCheck =
  | { readonly ok: true; readonly byteLength?: number | undefined }
  | { readonly ok: false; readonly byteLength?: number | undefined };

export function utf8ByteLength(input: string): number {
  let bytes = 0;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function checkPayloadSize(
  raw: string,
  maxPayloadBytes: number,
  computeExactForOk: boolean,
): PayloadSizeCheck {
  if (raw.length > maxPayloadBytes) {
    return { ok: false };
  }
  if (raw.length * 3 <= maxPayloadBytes) {
    return computeExactForOk ? { ok: true, byteLength: utf8ByteLength(raw) } : { ok: true };
  }
  const byteLength = utf8ByteLength(raw);
  return byteLength <= maxPayloadBytes ? { ok: true, byteLength } : { ok: false, byteLength };
}
