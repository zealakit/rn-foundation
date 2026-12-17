import type { ReactNode } from "react";
import type { Cleanup, ErrorHandler } from "../types/common.js";

export type BackPolicy = "dismiss" | "block" | "passthrough";

export type OverlayEntryOptions = {
  readonly label?: string | undefined;
  readonly modal?: boolean | undefined;
  readonly backPolicy?: BackPolicy | undefined;
  readonly onRequestDismiss?: (() => void) | undefined;
};

export type OverlayEntryHandle = {
  readonly id: string;
  update(options: Partial<OverlayEntryOptions>): void;
  release(): void;
};

export type OverlaySnapshotEntry = {
  readonly id: string;
  readonly label?: string | undefined;
  readonly modal: boolean;
  readonly backPolicy: BackPolicy;
  readonly depth: number;
};

export type OverlayStackSnapshot = {
  readonly entries: readonly OverlaySnapshotEntry[];
  readonly active: boolean;
  readonly hasActiveOverlay: boolean;
  readonly hasModalOverlay: boolean;
  readonly isInterceptingBack: boolean;
};

export type OverlayStackOptions = {
  readonly active?: boolean | undefined;
  readonly onError?: ErrorHandler | undefined;
};

export type OverlayStack = {
  register(options?: OverlayEntryOptions | undefined): OverlayEntryHandle;
  setActive(active: boolean): void;
  handleBackPress(): boolean;
  getSnapshot(): OverlayStackSnapshot;
  subscribe(listener: () => void): Cleanup;
  dispose(): void;
};

export type OverlayProviderProps = {
  readonly stack?: OverlayStack | undefined;
  readonly active?: boolean | undefined;
  readonly onError?: ErrorHandler | undefined;
  readonly children: ReactNode;
};
