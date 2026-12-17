type Listener = (...args: unknown[]) => unknown;

const backListeners: Listener[] = [];
const keyboardListeners = new Map<string, Set<Listener>>();
const dimensionListeners = new Set<Listener>();
const appStateListeners = new Set<Listener>();
const screenReaderListeners = new Set<Listener>();

let platformOs: "ios" | "android" = "ios";
let keyboardVisible = false;
let keyboardMetricsValue:
  | { height: number; width: number; screenX: number; screenY: number }
  | undefined = undefined;
let windowDims = { width: 390, height: 844, scale: 3, fontScale: 1 };
let currentAppState = "active";
let screenReaderEnabled = false;
let screenReaderRejectError: unknown = null;
let screenReaderCustomLoader: (() => Promise<boolean>) | null = null;
let hasIosAnnounceWithOptions = true;
const announcements: Array<{ message: string; queue?: boolean }> = [];

export const __mockRn = {
  reset() {
    backListeners.length = 0;
    keyboardListeners.clear();
    dimensionListeners.clear();
    appStateListeners.clear();
    screenReaderListeners.clear();
    platformOs = "ios";
    keyboardVisible = false;
    keyboardMetricsValue = undefined;
    windowDims = { width: 390, height: 844, scale: 3, fontScale: 1 };
    currentAppState = "active";
    screenReaderEnabled = false;
    screenReaderRejectError = null;
    screenReaderCustomLoader = null;
    hasIosAnnounceWithOptions = true;
    announcements.length = 0;
  },
  setPlatformOS(os: "ios" | "android") {
    platformOs = os;
  },
  getBackListenerCount() {
    return backListeners.length;
  },
  addExternalBackListener(fn: () => boolean) {
    backListeners.push(fn);
    return {
      remove() {
        const idx = backListeners.indexOf(fn);
        if (idx !== -1) backListeners.splice(idx, 1);
      },
    };
  },
  triggerHardwareBack(): boolean {
    for (let i = backListeners.length - 1; i >= 0; i -= 1) {
      const fn = backListeners[i];
      if (fn && fn() === true) {
        return true;
      }
    }
    return false;
  },
  setKeyboardState(
    visible: boolean,
    metrics?: { height: number; width: number; screenX: number; screenY: number },
  ) {
    keyboardVisible = visible;
    keyboardMetricsValue = metrics;
  },
  emitKeyboard(eventName: string, payload: unknown) {
    const set = keyboardListeners.get(eventName);
    if (!set) return;
    for (const cb of Array.from(set)) {
      cb(payload);
    }
  },
  getKeyboardListenerCount() {
    let count = 0;
    for (const set of keyboardListeners.values()) count += set.size;
    return count;
  },
  setWindowDimensions(width: number, height: number) {
    windowDims = { width, height, scale: 3, fontScale: 1 };
    for (const cb of Array.from(dimensionListeners)) {
      cb({ window: windowDims, screen: windowDims });
    }
  },
  getDimensionListenerCount() {
    return dimensionListeners.size;
  },
  setAppState(nextState: string) {
    currentAppState = nextState;
    for (const cb of Array.from(appStateListeners)) {
      cb(nextState);
    }
  },
  setCurrentAppStateSilent(nextState: string) {
    currentAppState = nextState;
  },
  getAppStateListenerCount() {
    return appStateListeners.size;
  },
  setScreenReaderEnabled(enabled: boolean) {
    screenReaderEnabled = enabled;
  },
  setScreenReaderReject(err: unknown) {
    screenReaderRejectError = err;
  },
  setScreenReaderAsync(loader: (() => Promise<boolean>) | null) {
    screenReaderCustomLoader = loader;
  },
  emitScreenReaderChanged(enabled: boolean) {
    screenReaderEnabled = enabled;
    for (const cb of Array.from(screenReaderListeners)) {
      cb(enabled);
    }
  },
  setIosAnnounceWithOptions(enabled: boolean) {
    hasIosAnnounceWithOptions = enabled;
  },
  getAnnouncements() {
    return [...announcements];
  },
  clearAnnouncements() {
    announcements.length = 0;
  },
};

export const Platform = {
  get OS() {
    return platformOs;
  },
};

export const BackHandler = {
  addEventListener(_event: string, handler: Listener) {
    backListeners.push(handler);
    return {
      remove() {
        const idx = backListeners.indexOf(handler);
        if (idx !== -1) backListeners.splice(idx, 1);
      },
    };
  },
};

export const Keyboard = {
  isVisible() {
    return keyboardVisible;
  },
  metrics() {
    return keyboardMetricsValue;
  },
  addListener(eventName: string, cb: Listener) {
    let set = keyboardListeners.get(eventName);
    if (!set) {
      set = new Set();
      keyboardListeners.set(eventName, set);
    }
    set.add(cb);
    return {
      remove() {
        set?.delete(cb);
      },
    };
  },
};

export const Dimensions = {
  get(_dim: string) {
    return windowDims;
  },
  addEventListener(_event: string, cb: Listener) {
    dimensionListeners.add(cb);
    return {
      remove() {
        dimensionListeners.delete(cb);
      },
    };
  },
};

export const AppState = {
  get currentState() {
    return currentAppState;
  },
  addEventListener(_event: string, cb: Listener) {
    appStateListeners.add(cb);
    return {
      remove() {
        appStateListeners.delete(cb);
      },
    };
  },
};

export const AccessibilityInfo = {
  announceForAccessibility(message: string) {
    announcements.push({ message });
  },
  get announceForAccessibilityWithOptions() {
    if (!hasIosAnnounceWithOptions) return undefined;
    return (message: string, opts?: { queue?: boolean }) => {
      announcements.push(opts?.queue !== undefined ? { message, queue: opts.queue } : { message });
    };
  },
  isScreenReaderEnabled() {
    if (screenReaderCustomLoader !== null) {
      return screenReaderCustomLoader();
    }
    if (screenReaderRejectError !== null) {
      return Promise.reject(screenReaderRejectError);
    }
    return Promise.resolve(screenReaderEnabled);
  },
  addEventListener(_event: string, cb: Listener) {
    screenReaderListeners.add(cb);
    return {
      remove() {
        screenReaderListeners.delete(cb);
      },
    };
  },
};
