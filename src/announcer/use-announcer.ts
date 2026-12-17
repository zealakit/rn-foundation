import { useEffect, useRef } from "react";
import { createAnnouncer, getAnnouncerLifecycle } from "./create-announcer.js";
import type { AnnounceOptions, AnnouncerHandle } from "./types.js";

export function useAnnouncer(): {
  readonly announce: (message: string, options?: AnnounceOptions | undefined) => void;
  readonly cancelPending: () => void;
} {
  const handleRef = useRef<AnnouncerHandle | null>(null);
  const facadeRef = useRef<{
    readonly announce: (message: string, options?: AnnounceOptions | undefined) => void;
    readonly cancelPending: () => void;
  } | null>(null);

  if (handleRef.current === null) {
    handleRef.current = createAnnouncer();
  }
  const handle = handleRef.current;

  if (facadeRef.current === null) {
    facadeRef.current = {
      announce: handle.announce,
      cancelPending: handle.cancelPending,
    };
  }

  useEffect(() => {
    const lifecycle = getAnnouncerLifecycle(handle);
    lifecycle?.resume();
    return () => {
      lifecycle?.suspend();
    };
  }, [handle]);

  return facadeRef.current;
}
