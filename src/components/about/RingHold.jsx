import { useEffect, useRef } from 'react';
import { stage } from '../../webgl/stage/DotStage.js';

/**
 * The ring in the hand (DotStage bandAt, bandGrab, bandDrag, bandLet), as the shut book is (Work's .work__hold): near it,
 * the pointer's companion says what it can do (ui/CursorHint, `label`); taken hold of anywhere there and dragged, it
 * turns; let go moving, it runs on. On a touch screen across turns it, and up and down stay the page's own scroll.
 * `show` (a ref) is given what puts it there, or takes it away.
 */
export default function RingHold({ show, label }) {
  const holdRef = useRef(null);
  useEffect(() => {
    const hold = holdRef.current;
    let held = null;
    show.current = on => { if (hold.dataset.on !== String(on)) hold.dataset.on = on; };
    const down = event => {
      if (held || event.button > 0) return;
      hold.setPointerCapture(event.pointerId);
      held = { id: event.pointerId, x: event.clientX, y: event.clientY };
      // (A mouse on the metal: it goes with the hand. Beside it, or a finger, which only goes across: turned by that.)
      const onMetal = event.pointerType !== 'touch' && stage.bandAt(event.clientX, event.clientY);
      stage.bandGrab(onMetal ? held : null);
      hold.dataset.held = 'true';
      if (event.pointerType === 'mouse') event.preventDefault();
    };
    const move = event => {
      if (!held || held.id !== event.pointerId) return;
      stage.bandDrag(event.clientX - held.x, event.clientY - held.y);
      held.x = event.clientX;
      held.y = event.clientY;
    };
    const up = event => {
      if (!held || held.id !== event.pointerId) return;
      held = null;
      delete hold.dataset.held;
      stage.bandLet(event.type === 'pointercancel');
    };
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
    Object.entries(on).forEach(([type, does]) => hold.addEventListener(type, does));
    return () => {
      show.current = null;
      Object.entries(on).forEach(([type, does]) => hold.removeEventListener(type, does));
    };
  }, [show]);
  return <div className="about-more__hold" ref={holdRef} data-on="false" data-cursor={label} data-cursor-icon="grab" aria-hidden="true" />;
}
