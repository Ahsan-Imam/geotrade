import { useRef, useCallback } from 'react';

/**
 * Hook to detect swipe gestures (touch + mouse drag).
 * Returns { onMouseDown, onMouseMove, onMouseUp, onTouchStart, onTouchMove, onTouchEnd }
 * Call handlers on the swipe target element.
 *
 * @param {Function} onSwipeRight - called on right swipe
 * @param {Function} onSwipeLeft  - called on left swipe
 * @param {number}   threshold    - min px to trigger (default 80)
 */
export function useSwipe(onSwipeRight, onSwipeLeft, threshold = 80) {
  const startX = useRef(null);
  const isDragging = useRef(false);
  const currentX = useRef(0);

  const getX = (e) => {
    if (e.touches) return e.touches[0].clientX;
    return e.clientX;
  };

  const handleStart = useCallback((e) => {
    startX.current = getX(e);
    isDragging.current = true;
    currentX.current = 0;
  }, []);

  const handleMove = useCallback((e) => {
    if (!isDragging.current) return;
    currentX.current = getX(e) - startX.current;
  }, []);

  const handleEnd = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const delta = currentX.current;
    if (delta > threshold) onSwipeRight?.();
    else if (delta < -threshold) onSwipeLeft?.();
    currentX.current = 0;
    startX.current = null;
  }, [onSwipeRight, onSwipeLeft, threshold]);

  return {
    onMouseDown: handleStart,
    onMouseMove: handleMove,
    onMouseUp: handleEnd,
    onMouseLeave: handleEnd,
    onTouchStart: handleStart,
    onTouchMove: handleMove,
    onTouchEnd: handleEnd,
  };
}
