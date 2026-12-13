/**
 * The size of the screen, read only when it changes. Asking the document for it
 * inside the frame loop, after styles were written, forces a layout each time.
 */
export const viewport = { w: 0, h: 0 }

export function readViewport() {
  viewport.w = document.documentElement.clientWidth
  viewport.h = window.innerHeight
}

readViewport()
window.addEventListener('resize', readViewport)
// a scrollbar arriving changes the width without a window resize
new ResizeObserver(readViewport).observe(document.documentElement)
