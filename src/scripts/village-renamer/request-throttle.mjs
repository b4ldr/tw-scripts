export function createRequestThrottle({ intervalMs = 200, wait, now = () => performance.now() }) {
  if (!Number.isFinite(intervalMs) || intervalMs < 0) throw new Error('Request interval must be a non-negative number.');
  if (typeof wait !== 'function' || typeof now !== 'function') throw new Error('Request throttle requires wait and clock functions.');

  let lastStartedAt = null;
  return async function waitForRequestSlot() {
    if (lastStartedAt !== null) {
      const remaining = intervalMs - (now() - lastStartedAt);
      if (remaining > 0) await wait(remaining);
    }
    lastStartedAt = now();
  };
}
