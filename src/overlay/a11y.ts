const MODAL_BACKGROUND_A11Y_PROPS = Object.freeze({
  accessible: false as const,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants" as const,
});

const DEFAULT_BACKGROUND_A11Y_PROPS = Object.freeze({
  accessibilityElementsHidden: false,
  importantForAccessibility: "auto" as const,
});

export function getBackgroundA11yProps(hasModalOverlay: boolean): {
  readonly accessible?: false | undefined;
  readonly accessibilityElementsHidden: boolean;
  readonly importantForAccessibility: "auto" | "no-hide-descendants";
} {
  return hasModalOverlay ? MODAL_BACKGROUND_A11Y_PROPS : DEFAULT_BACKGROUND_A11Y_PROPS;
}
