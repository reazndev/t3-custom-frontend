import type { PointerEvent } from "react";

/** Follows a drag that starts on a handle, reporting each pointer x until it is released. */
export function trackPointerDrag(
  event: PointerEvent<HTMLElement>,
  onMove: (clientX: number) => void,
) {
  event.preventDefault();
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  const move = (moveEvent: globalThis.PointerEvent) => onMove(moveEvent.clientX);
  const stop = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", stop);
    handle.removeEventListener("pointercancel", stop);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
}
