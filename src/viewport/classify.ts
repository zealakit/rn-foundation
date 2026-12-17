import { RnFoundationError } from "../shared/error.js";
import type {
  ViewportAspect,
  ViewportBreakpointOverrides,
  ViewportBreakpoints,
  ViewportSnapshot,
  ViewportWidthClass,
} from "./types.js";

export const DEFAULT_VIEWPORT_BREAKPOINTS: ViewportBreakpoints = {
  medium: 600,
  expanded: 840,
};

function createFrozenSnapshot(
  widthClass: ViewportWidthClass,
  aspect: ViewportAspect,
): ViewportSnapshot {
  return Object.freeze({
    widthClass,
    aspect,
    isCompact: widthClass === "compact",
    isMedium: widthClass === "medium",
    isExpanded: widthClass === "expanded",
  });
}

const SNAPSHOT_TABLE: Readonly<
  Record<ViewportWidthClass, Readonly<Record<ViewportAspect, ViewportSnapshot>>>
> = Object.freeze({
  compact: Object.freeze({
    portrait: createFrozenSnapshot("compact", "portrait"),
    landscape: createFrozenSnapshot("compact", "landscape"),
    square: createFrozenSnapshot("compact", "square"),
  }),
  medium: Object.freeze({
    portrait: createFrozenSnapshot("medium", "portrait"),
    landscape: createFrozenSnapshot("medium", "landscape"),
    square: createFrozenSnapshot("medium", "square"),
  }),
  expanded: Object.freeze({
    portrait: createFrozenSnapshot("expanded", "portrait"),
    landscape: createFrozenSnapshot("expanded", "landscape"),
    square: createFrozenSnapshot("expanded", "square"),
  }),
});

export function validateBreakpoints(
  breakpoints?: ViewportBreakpointOverrides | undefined,
): ViewportBreakpoints {
  const medium = breakpoints?.medium ?? DEFAULT_VIEWPORT_BREAKPOINTS.medium;
  const expanded = breakpoints?.expanded ?? DEFAULT_VIEWPORT_BREAKPOINTS.expanded;
  if (!Number.isFinite(medium) || !Number.isFinite(expanded) || medium <= 0 || medium >= expanded) {
    throw new RnFoundationError(
      "INVALID_ARGUMENT",
      `Viewport breakpoints must satisfy finite 0 < medium < expanded; received medium=${String(medium)}, expanded=${String(expanded)}.`,
    );
  }
  return { medium, expanded };
}

export function classifyViewport(
  dimensions: { readonly width: number; readonly height: number },
  breakpoints?: ViewportBreakpointOverrides | undefined,
): ViewportSnapshot {
  const { medium, expanded } = validateBreakpoints(breakpoints);
  const width = dimensions.width;
  const height = dimensions.height;

  const widthClass: ViewportWidthClass =
    width < medium ? "compact" : width < expanded ? "medium" : "expanded";

  const aspect: ViewportAspect =
    width > height ? "landscape" : height > width ? "portrait" : "square";

  return SNAPSHOT_TABLE[widthClass][aspect];
}
