import { useCallback, useRef, useState } from "react";

/**
 * Chooses which side of the trigger button a fixed-width dropdown menu
 * should anchor to, so it never overflows the viewport.
 *
 * Call `open()` when opening the menu; render the menu with
 * `align === "left" ? "left-0" : "right-0"`.
 */
export function useMenuAlign(menuWidth: number) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [align, setAlign] = useState<"left" | "right">("right");

  const open = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const fitsRight = r.right >= menuWidth;
    const fitsLeft = r.left + menuWidth <= window.innerWidth;
    if (fitsRight) setAlign("right");
    else if (fitsLeft) setAlign("left");
    else setAlign(r.right >= window.innerWidth - r.left ? "right" : "left");
  }, [menuWidth]);

  return { btnRef, align, open };
}
