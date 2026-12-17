declare module "react-native" {
  export const Platform: {
    readonly OS: "ios" | "android" | "windows" | "macos" | "web";
  };

  export const BackHandler: {
    addEventListener(
      eventName: "hardwareBackPress",
      handler: () => boolean | null | undefined,
    ): { remove(): void };
  };

  export const Keyboard: {
    isVisible?: (() => boolean) | undefined;
    metrics?:
      | (() =>
          | {
              readonly height: number;
              readonly width: number;
              readonly screenX: number;
              readonly screenY: number;
            }
          | undefined)
      | undefined;
    addListener(eventName: string, listener: (event: unknown) => void): { remove(): void };
  };

  export const Dimensions: {
    get(dim: "window" | "screen"): {
      readonly width: number;
      readonly height: number;
      readonly scale: number;
      readonly fontScale: number;
    };
    addEventListener(
      type: "change",
      handler: (dims: {
        readonly window: { readonly width: number; readonly height: number };
        readonly screen: { readonly width: number; readonly height: number };
      }) => void,
    ): { remove(): void };
  };

  export const AppState: {
    readonly currentState: "active" | "background" | "inactive" | "unknown" | "extension";
    addEventListener(
      type: "change",
      listener: (
        nextAppState: "active" | "background" | "inactive" | "unknown" | "extension",
      ) => void,
    ): { remove(): void };
  };

  export const AccessibilityInfo: {
    announceForAccessibility(announcement: string): void;
    announceForAccessibilityWithOptions?:
      | ((announcement: string, options: { readonly queue?: boolean | undefined }) => void)
      | undefined;
    isScreenReaderEnabled(): Promise<boolean>;
    addEventListener(
      eventName: "screenReaderChanged",
      handler: (isEnabled: boolean) => void,
    ): { remove(): void };
  };
}
