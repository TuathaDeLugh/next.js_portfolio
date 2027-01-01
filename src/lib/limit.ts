/** Allows each key so many goes in a stretch of time. */
export function createLimit(most: number, within: number, now = () => Date.now()) {
  const goes = new Map<string, number[]>();
  return (key: string) => {
    const since = now() - within;
    // Forget everyone who has gone quiet, so this never grows without end.
    if (goes.size > 5000) for (const [k, times] of goes) if (times[times.length - 1] <= since) goes.delete(k);
    const recent = (goes.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= most) return false;
    recent.push(now());
    goes.set(key, recent);
    return true;
  };
}
