export type KeyboardPhase = "hidden" | "showing" | "shown" | "hiding";

export type KeyboardCoordinates = {
  readonly height: number;
  readonly width: number;
  readonly screenX: number;
  readonly screenY: number;
};

export type KeyboardState = {
  readonly visible: boolean;
  readonly phase: KeyboardPhase;
  readonly height: number;
  readonly coordinates: KeyboardCoordinates | null;
  readonly duration: number | null;
  readonly easing: string | null;
};

export type UseKeyboardOptions = {
  readonly enabled?: boolean | undefined;
};
