import {useEffect} from 'react';

let lockCount = 0;
let previousOverflow: string | null = null;

/**
 * Locks page scrolling while `locked` is true. Locks are reference-counted so
 * nested or overlapping dialogs restore the previous overflow only once, when
 * the last lock is released.
 */
export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;

    if (lockCount === 0) {
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.documentElement.style.overflow = previousOverflow ?? '';
        previousOverflow = null;
      }
    };
  }, [locked]);
}
