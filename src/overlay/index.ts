export { createOverlayStack } from "./stack.js";
export { OverlayProvider } from "./provider.js";
export { useOverlayStack, useOverlaySnapshot, useOverlayLayer } from "./hooks.js";
export { getBackgroundA11yProps } from "./a11y.js";

export type {
  BackPolicy,
  OverlayEntryHandle,
  OverlayEntryOptions,
  OverlayProviderProps,
  OverlaySnapshotEntry,
  OverlayStack,
  OverlayStackOptions,
  OverlayStackSnapshot,
} from "./types.js";
