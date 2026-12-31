import { useLayoutEffect, useRef, useState } from 'react';
import { stage } from '../../webgl/stage/DotStage.js';
import { inTurns } from '../../lib/turns.js';
import './Stage.css';

/**
 * The stage's canvas: fixed over the whole page, transparent, never in the
 * way of the pointer. What it draws (the coin on its way into the work, and
 * the rope as the scrollbar) is in webgl/stage/DotStage.js. `html.has-stage`
 * tells the stylesheet the stage is up. Put up in a turn of its own, behind the
 * loader (lib/turns): what the page has measured for it by then, it takes up as
 * it mounts.
 */
export default function Stage() {
  const ref = useRef(null);
  const [, setFailure] = useState(null);
  useLayoutEffect(() => {
    const mounting = inTurns(function* mount() {
      const up = yield* stage.mounting(ref.current);
      document.documentElement.classList.toggle('has-stage', up);
    });
    // (Not to be started at all: said by the site itself, as when it threw while rendering: App, SiteBoundary.)
    mounting.done.catch(error => setFailure(() => { throw error; }));
    return () => {
      mounting.cancel();
      stage.unmount();
      document.documentElement.classList.remove('has-stage');
    };
  }, []);
  return <canvas className="stage" ref={ref} aria-hidden="true" />;
}
