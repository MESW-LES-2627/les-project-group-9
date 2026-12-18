import {fireEvent} from '@testing-library/react';

/**
 * Finishes loading the model as <model-viewer> does: `loaded` first, then the
 * event. The component checks `loaded` when it attaches its listener, so tests
 * pass whether or not that effect has run yet (on a busy machine the event
 * alone could arrive before the listener and be lost).
 */
export function finishLoading(viewer: HTMLElement): void {
  Object.assign(viewer, {loaded: true});
  fireEvent(viewer, new Event('load'));
}
