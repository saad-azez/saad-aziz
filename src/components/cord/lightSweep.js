import { reducedMotion } from '../../brand/motion.js';
import { toggleScheme } from '../../brand/scheme.js';

/**
 * The switch thrown: the whole page cross-fades to the other scheme, nothing wiped, nothing covered. The lamp's own
 * cone of light (PullCord) brightens or dims with it. Uses the View Transitions API where there is one (it fades
 * the canvases too); elsewhere the scheme simply changes.
 */
export function throwSwitch() {
  if (reducedMotion || !document.startViewTransition) { toggleScheme(); return; }
  document.startViewTransition(() => { toggleScheme(); });
}
