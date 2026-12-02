import { useEffect, useRef, useState } from 'react';

/**
 * A button press that fires onLongPress after holdMs and onClick for shorter taps.
 * `holding` is true while a press is under way, for showing hold progress.
 */
export function useLongPress(holdMs: number, onLongPress: () => void, onClick: () => void) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef(0);
  const firedRef = useRef(false);
  const callbacksRef = useRef({ onLongPress, onClick });
  callbacksRef.current = { onLongPress, onClick };

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const cancel = () => {
    window.clearTimeout(timerRef.current);
    setHolding(false);
  };

  return {
    holding,
    handlers: {
      onPointerDown: () => {
        firedRef.current = false;
        setHolding(true);
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          firedRef.current = true;
          setHolding(false);
          callbacksRef.current.onLongPress();
        }, holdMs);
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
      onClick: () => {
        // The release that ends a long press also clicks; it must not trigger the tap action.
        if (firedRef.current) {
          firedRef.current = false;
          return;
        }
        callbacksRef.current.onClick();
      },
    },
  };
}
