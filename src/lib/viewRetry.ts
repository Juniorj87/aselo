// Retry helper for view calls that may hit stale finalized state.
//
// Asentum blocks finalize GRANDPA-style. A transaction receipt can appear in a
// block that finalized views (POST /view) haven't seen yet. The launcher reads
// state immediately after each step, so it needs to retry until the expected
// state is visible rather than failing on a stale read.

export async function viewWithRetry<T>(
  fn: () => Promise<T>,
  attempts = 20,
  intervalMs = 500,
  delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  let lastError: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const value = await fn();
      return value;
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) await delay(intervalMs);
    }
  }
  throw lastError;
}

/** Retry until predicate returns true. If it never does, return the last
 * value seen (rather than throwing) so callers can report what the chain
 * actually returned; only rethrow when every attempt failed to read. */
export async function viewUntil<T>(
  fn: () => Promise<T>,
  predicate: (value: T) => boolean,
  attempts = 90,
  intervalMs = 1000,
  delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  let lastValue: T | undefined;
  let lastError: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const value = await fn();
      lastValue = value;
      if (predicate(value)) return value;
    } catch (err) {
      // transient error, retry
      lastError = err;
    }
    if (i < attempts - 1) await delay(intervalMs);
  }
  if (lastValue !== undefined) return lastValue;
  throw lastError instanceof Error ? lastError : new Error('view did not return a value');
}
