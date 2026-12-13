import { useLayoutEffect, useRef, useState } from "react";

// Retain an exiting overlay only while its CSS exit animation is running.
export function useMotionPresence(value) {
  const [last, setLast] = useState(value);
  const ref = useRef(null);
  if (value && value !== last) setLast(value);
  useLayoutEffect(() => {
    if (value || !last) return;
    const animations = ref.current?.getAnimations?.() || [];
    if (!animations.length) { setLast(null); return; }
    let current = true;
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (current) setLast(null);
    });
    return () => { current = false; };
  }, [value, last]);
  return { content: value || last, ref, exiting: !value && Boolean(last) };
}
