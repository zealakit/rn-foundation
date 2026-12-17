import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useScreenReaderEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;

    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (value) => {
      if (!active) return;
      receivedEvent = true;
      setEnabled(Boolean(value));
    });

    AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (active && !receivedEvent) {
          setEnabled(Boolean(value));
        }
      })
      .catch(() => {
        // Caught without throwing or logging per N5.
      });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return enabled;
}
