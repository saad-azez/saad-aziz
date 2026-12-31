/**
 * The site's starting work, a turn at a time.
 *
 * Mounting the stage and building the hero's scene all at once held the main thread for most of a second on a phone:
 * nothing else (a touch, the loader where it runs on the page itself) was heard until it was over. Here each job is a
 * function, or a generator which yields between its parts, and the browser has a moment to itself after each part.
 * One job at a time, in the order asked.
 */
const queue = [];
let running = false;

// (A message, not a timeout: timeouts are held back four milliseconds each once they follow one another.)
const channel = new MessageChannel();
channel.port1.onmessage = () => {
  const entry = queue[0];
  let done = true;
  try {
    if (!entry.cancelled) {
      entry.steps ??= entry.job();
      done = typeof entry.steps?.next === 'function' ? entry.steps.next().done : true;
    }
  } catch (error) {
    entry.fail(error);
  }
  if (done) { queue.shift(); entry.finish(); }
  if (queue.length) channel.port2.postMessage(0);
  else running = false;
};

/**
 * Run `job` in turns. Returns `{ done, cancel }`: `done` resolves once it is over (or cancelled) and rejects if it throws;
 * `cancel()` leaves what is left of it undone.
 */
export function inTurns(job) {
  const entry = { job, cancelled: false };
  const done = new Promise((resolve, reject) => { entry.finish = resolve; entry.fail = reject; });
  queue.push(entry);
  if (!running) { running = true; channel.port2.postMessage(0); }
  return { done, cancel: () => { entry.cancelled = true; } };
}

/** All of a generator's parts, now. */
export const atOnce = steps => { while (!steps.next().done); };
