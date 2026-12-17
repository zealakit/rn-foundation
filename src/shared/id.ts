let instanceSeq = 0;
let overlayEntrySeq = 0;

export function nextInstanceId(): string {
  instanceSeq += 1;
  return String(instanceSeq);
}

export function createSessionId(instanceId: string, epoch: number): string {
  return `zealakit-session-${instanceId}-${epoch}`;
}

export function createCorrelationId(instanceId: string, seq: number): string {
  return `zealakit-req-${instanceId}-${seq}`;
}

export function createOverlayEntryId(): string {
  overlayEntrySeq += 1;
  return `zealakit-overlay-${overlayEntrySeq}`;
}
