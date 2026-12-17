import type { RefObjectLike } from "../types/common.js";

export type WindowRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type RelativeRect = WindowRect & {
  readonly windowRect: WindowRect;
  readonly containerRect: WindowRect;
};

export type Offset2D = {
  readonly x?: number | undefined;
  readonly y?: number | undefined;
};

export type MeasurableNodeLike = {
  getBoundingClientRect?:
    | (() => {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
      })
    | undefined;
  measureInWindow?:
    | ((callback: (x: number, y: number, width: number, height: number) => void) => void)
    | undefined;
};

export type MeasurableRef<T extends MeasurableNodeLike = MeasurableNodeLike> = ((
  node: T | null,
) => void) &
  RefObjectLike<T>;

export type MeasureOptions = {
  readonly offset?: Offset2D | undefined;
  readonly timeoutMs?: number | undefined;
  readonly preferSyncFabric?: boolean | undefined;
};
