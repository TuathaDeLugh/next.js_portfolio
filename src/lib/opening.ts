import { createSprout, type Sheet, type Word } from './sprout';

/** Puts the opening picture into `box`, in a worker where there can be one and in the page where there can't. `onOpens` is called when the paper starts to open, and `onGone` when it's gone. */
export function playOpening(box: HTMLElement, still: boolean, onOpens: () => void, onGone: () => void) {
  const canvas = document.createElement('canvas');
  const sheet = (): Sheet => ({ width: window.innerWidth, height: window.innerHeight, density: Math.min(2, window.devicePixelRatio || 1) });
  box.prepend(canvas);
  let tell: (word: Word) => void;
  let stop: () => void;
  if (typeof Worker !== 'undefined' && 'transferControlToOffscreen' in canvas) {
    const worker = new Worker(new URL('./sprouter.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<'opens' | 'gone'>) => (data === 'opens' ? onOpens() : onGone());
    // A picture that can't be drawn must never stand in front of the words.
    worker.onerror = onGone;
    const given = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: given, sheet: sheet(), still } satisfies Word, [given]);
    tell = (word) => worker.postMessage(word);
    stop = () => worker.terminate();
  } else {
    const sprout = createSprout(canvas.getContext('2d')!, still);
    const fit = (to: Sheet) => {
      canvas.width = Math.round(to.width * to.density);
      canvas.height = Math.round(to.height * to.density);
      sprout.size(to);
    };
    fit(sheet());
    let before = 0;
    let id = requestAnimationFrame(function frame(now) {
      const gone = sprout.step(before ? Math.min(0.05, (now - before) / 1000) : 1 / 60);
      before = now;
      if (sprout.opens) onOpens();
      if (gone) onGone();
      else id = requestAnimationFrame(frame);
    });
    tell = (word) => {
      if ('sheet' in word) fit(word.sheet);
      if ('share' in word) sprout.share(word.share);
      if ('leave' in word) sprout.leave();
    };
    stop = () => cancelAnimationFrame(id);
  }
  const onResize = () => tell({ sheet: sheet() });
  window.addEventListener('resize', onResize);
  return {
    share: (share: number) => tell({ share }),
    leave: () => tell({ leave: true }),
    dispose() {
      window.removeEventListener('resize', onResize);
      stop();
      canvas.remove();
    },
  };
}
