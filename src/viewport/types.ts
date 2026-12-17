export type ViewportWidthClass = "compact" | "medium" | "expanded";
export type ViewportAspect = "portrait" | "landscape" | "square";

export type ViewportBreakpoints = {
  readonly medium: number;
  readonly expanded: number;
};

export type ViewportBreakpointOverrides = {
  readonly medium?: number | undefined;
  readonly expanded?: number | undefined;
};

export type ViewportSnapshot = {
  readonly widthClass: ViewportWidthClass;
  readonly aspect: ViewportAspect;
  readonly isCompact: boolean;
  readonly isMedium: boolean;
  readonly isExpanded: boolean;
};

export type UseViewportClassOptions = {
  readonly breakpoints?: ViewportBreakpointOverrides | undefined;
};
