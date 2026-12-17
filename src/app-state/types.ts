import type { ErrorHandler } from "../types/common.js";

export type AppStateValue = "active" | "background" | "inactive" | "unknown" | "extension";
export type StableAppStateValue = "active" | "background" | "unknown";

export type AppStateTransition = {
  readonly previous: AppStateValue;
  readonly current: AppStateValue;
  readonly lastStableState: StableAppStateValue;
  readonly returnedFromBackground: boolean;
  readonly enteredBackground: boolean;
  readonly becameActive: boolean;
  readonly becameInactive: boolean;
};

export type UseAppStateTransitionOptions = {
  readonly onTransition?: ((transition: AppStateTransition) => void) | undefined;
  readonly onForeground?: (() => void) | undefined;
  readonly onBackground?: (() => void) | undefined;
  readonly onError?: ErrorHandler | undefined;
};
