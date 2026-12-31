import { useCallback, useEffect, useRef, useState } from "react";

export interface ToastState {
  message: string;
  canUndo?: boolean;
}

export function useToast() {
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearToastTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showToast = useCallback(
    (message: string, canUndo = false) => {
      clearToastTimer();
      setToastState({ message, canUndo });
      timerRef.current = window.setTimeout(
        () => {
          setToastState(null);
          timerRef.current = null;
        },
        canUndo ? 4500 : 3200,
      );
    },
    [clearToastTimer],
  );

  useEffect(() => clearToastTimer, [clearToastTimer]);

  return { toastState, showToast };
}
