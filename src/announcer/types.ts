export type AnnounceOptions = {
  readonly queue?: boolean | undefined;
  readonly delayMs?: number | undefined;
};

export type AnnouncerHandle = {
  announce(message: string, options?: AnnounceOptions | undefined): void;
  cancelPending(): void;
  dispose(): void;
};
