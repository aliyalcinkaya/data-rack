
import { type RefObject, useLayoutEffect, useState } from 'react';

/**
 * Height that takes an element from where it starts down to the bottom of its
 * scroll container's content box, so the container never needs to scroll.
 * Measured rather than guessed with `calc(100vh - Nrem)`: the chrome above the
 * canvas (top nav, billing banner, section header) varies, so any fixed offset
 * leaves a dead band or overflows. A definite pixel height is also what React
 * Flow needs to measure against.
 *
 * The app scrolls inside an `overflow-y-auto` container (the section nav's
 * <main>), not the window, so that container's bottom padding is the gap under
 * the element. Sizing to `window.innerHeight` instead overflowed <main> by its
 * padding, which left the page permanently scrollable by a few pixels.
 */
export function useFillViewportHeight(
  ref: RefObject<HTMLElement | null>,
  { minHeight = 480 } = {},
): number | undefined {
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const scroller = findScrollContainer(el);

    const measure = () => {
      const top = el.getBoundingClientRect().top;
      let bottom: number;
      let scrolled: number;

      if (scroller) {
        const style = getComputedStyle(scroller);
        bottom =
          scroller.getBoundingClientRect().top +
          scroller.clientTop +
          scroller.clientHeight -
          parseFloat(style.paddingBottom);
        scrolled = scroller.scrollTop;
      } else {
        bottom = window.innerHeight;
        scrolled = window.scrollY;
      }

      // Measure in unscrolled coordinates: if the container is scrolled,
      // `top` is smaller by that amount and the element would grow into it.
      setHeight(Math.max(minHeight, Math.floor(bottom - (top + scrolled))));
    };

    measure();
    // Banners above the canvas can appear after first paint and push it down,
    // and the container itself changes height with the window.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    if (scroller) observer.observe(scroller);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [ref, minHeight]);

  return height;
}

/** Nearest ancestor that scrolls vertically; null when the window does. */
function findScrollContainer(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) break;
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}
