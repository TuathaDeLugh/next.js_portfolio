/** Calls back with the typical (median) frame rate each time a window of frames fills up. */
export function createFrameMeter(onReading: (fps: number) => void, windowSize = 60) {
  let last = 0;
  let gaps: number[] = [];

  return {
    tick(now: number) {
      const gap = now - last;
      last = now;
      // The first frame, or the first one back from a hidden tab.
      if (gap <= 0 || gap > 500) return;
      gaps.push(gap);
      if (gaps.length < windowSize) return;
      gaps.sort((a, b) => a - b);
      onReading(1000 / gaps[gaps.length >> 1]);
      gaps = [];
    },
    reset() {
      last = 0;
      gaps = [];
    },
  };
}
