import { RnFoundationError } from "../shared/error.js";
import { cancelTimeout, scheduleTimeout } from "../shared/timers.js";
import type { RefObjectLike } from "../types/common.js";
import type {
  MeasurableNodeLike,
  MeasureOptions,
  Offset2D,
  RelativeRect,
  WindowRect,
} from "./types.js";

export type MeasureCancelRegistrar = (cancel: () => void) => () => void;

function validateTimeoutMs(timeoutMs: number | undefined): number {
  const resolved = timeoutMs ?? 250;
  if (typeof resolved !== "number" || !Number.isFinite(resolved) || resolved <= 0) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `timeoutMs must be a finite number > 0; received ${String(timeoutMs)}.`,
    );
  }
  return resolved;
}

function normalizeRect(
  x: number,
  y: number,
  width: number,
  height: number,
  offset?: Offset2D | undefined,
): WindowRect | null {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  ) {
    return null;
  }
  const ox = typeof offset?.x === "number" && Number.isFinite(offset.x) ? offset.x : 0;
  const oy = typeof offset?.y === "number" && Number.isFinite(offset.y) ? offset.y : 0;
  return {
    x: x + ox,
    y: y + oy,
    width,
    height,
  };
}

function readBoundingClientRect(
  node: MeasurableNodeLike,
  offset?: Offset2D | undefined,
): WindowRect | null {
  if (typeof node.getBoundingClientRect !== "function") {
    return null;
  }
  try {
    const rect = node.getBoundingClientRect();
    return normalizeRect(rect.x, rect.y, rect.width, rect.height, offset);
  } catch {
    return null;
  }
}

function measureWithCallback(
  ref: RefObjectLike<MeasurableNodeLike>,
  node: MeasurableNodeLike,
  timeoutMs: number,
  offset?: Offset2D | undefined,
  isCancelled?: () => boolean,
  registerCancel?: MeasureCancelRegistrar,
): Promise<WindowRect | null> {
  if (typeof node.measureInWindow !== "function") {
    return Promise.resolve(null);
  }
  return new Promise<WindowRect | null>((resolve) => {
    let settled = false;
    let unregister: (() => void) | undefined;

    const finish = (rect: WindowRect | null): void => {
      if (settled) return;
      settled = true;
      cancelTimeout(timer);
      unregister?.();
      resolve(rect);
    };

    const timer = scheduleTimeout(() => {
      finish(null);
    }, timeoutMs);

    unregister = registerCancel?.(() => {
      finish(null);
    });

    if (settled) {
      return;
    }

    try {
      node.measureInWindow?.((x, y, width, height) => {
        if (settled) return;
        if (ref.current !== node || isCancelled?.()) {
          finish(null);
          return;
        }
        finish(normalizeRect(x, y, width, height, offset));
      });
    } catch {
      finish(null);
    }
  });
}

export function measureInWindowSync(
  ref: RefObjectLike<MeasurableNodeLike>,
  options?: { readonly offset?: Offset2D | undefined } | undefined,
): WindowRect | null {
  const node = ref.current;
  if (node === null) {
    return null;
  }
  return readBoundingClientRect(node, options?.offset);
}

export function measureRelativeToSync(
  targetRef: RefObjectLike<MeasurableNodeLike>,
  containerRef: RefObjectLike<MeasurableNodeLike>,
  options?: { readonly offset?: Offset2D | undefined } | undefined,
): RelativeRect | null {
  const target = targetRef.current;
  const container = containerRef.current;
  if (target === null || container === null) {
    return null;
  }
  const windowRect = readBoundingClientRect(target);
  const containerRect = readBoundingClientRect(container);
  if (windowRect === null || containerRect === null) {
    return null;
  }
  const rel = normalizeRect(
    windowRect.x - containerRect.x,
    windowRect.y - containerRect.y,
    windowRect.width,
    windowRect.height,
    options?.offset,
  );
  if (rel === null) {
    return null;
  }
  return {
    ...rel,
    windowRect,
    containerRect,
  };
}

export function measureInWindowInternal(
  ref: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
  isCancelled?: () => boolean,
  registerCancel?: MeasureCancelRegistrar,
): Promise<WindowRect | null> {
  const timeoutMs = validateTimeoutMs(options?.timeoutMs);
  const node = ref.current;
  if (node === null || isCancelled?.()) {
    return Promise.resolve(null);
  }
  if (options?.preferSyncFabric !== false && typeof node.getBoundingClientRect === "function") {
    return Promise.resolve(readBoundingClientRect(node, options?.offset));
  }
  return measureWithCallback(ref, node, timeoutMs, options?.offset, isCancelled, registerCancel);
}

export function measureInWindow(
  ref: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
): Promise<WindowRect | null> {
  return measureInWindowInternal(ref, options);
}

export function measureRelativeToInternal(
  targetRef: RefObjectLike<MeasurableNodeLike>,
  containerRef: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
  isCancelled?: () => boolean,
  registerCancel?: MeasureCancelRegistrar,
): Promise<RelativeRect | null> {
  const timeoutMs = validateTimeoutMs(options?.timeoutMs);
  const target = targetRef.current;
  const container = containerRef.current;
  if (target === null || container === null || isCancelled?.()) {
    return Promise.resolve(null);
  }

  if (
    options?.preferSyncFabric !== false &&
    typeof target.getBoundingClientRect === "function" &&
    typeof container.getBoundingClientRect === "function"
  ) {
    return Promise.resolve(measureRelativeToSync(targetRef, containerRef, options));
  }

  if (
    typeof target.measureInWindow !== "function" ||
    typeof container.measureInWindow !== "function"
  ) {
    return Promise.resolve(null);
  }

  return Promise.all([
    measureWithCallback(targetRef, target, timeoutMs, undefined, isCancelled, registerCancel),
    measureWithCallback(containerRef, container, timeoutMs, undefined, isCancelled, registerCancel),
  ]).then(([windowRect, containerRect]) => {
    if (isCancelled?.() || windowRect === null || containerRect === null) {
      return null;
    }
    const rel = normalizeRect(
      windowRect.x - containerRect.x,
      windowRect.y - containerRect.y,
      windowRect.width,
      windowRect.height,
      options?.offset,
    );
    if (rel === null) {
      return null;
    }
    return {
      ...rel,
      windowRect,
      containerRect,
    };
  });
}

export function measureRelativeTo(
  targetRef: RefObjectLike<MeasurableNodeLike>,
  containerRef: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
): Promise<RelativeRect | null> {
  return measureRelativeToInternal(targetRef, containerRef, options);
}
