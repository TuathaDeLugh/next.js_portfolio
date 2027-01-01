import { createSprout, type Sprout, type Word } from './sprout';

// Runs beside the page, in a worker, and draws the opening picture there.
const scope = self as unknown as { onmessage: ((e: MessageEvent<Word>) => void) | null; postMessage(word: 'opens' | 'gone'): void; requestAnimationFrame(next: (now: number) => void): number };
let canvas: OffscreenCanvas | null = null;
let sprout: Sprout | null = null;
let before = 0;
let told = false;

function frame(now: number) {
  const gone = sprout!.step(before ? Math.min(0.05, (now - before) / 1000) : 1 / 60);
  before = now;
  if (sprout!.opens && !told) {
    told = true;
    scope.postMessage('opens');
  }
  if (gone) scope.postMessage('gone');
  else scope.requestAnimationFrame(frame);
}
scope.onmessage = ({ data }) => {
  const first = 'canvas' in data;
  if (first) {
    canvas = data.canvas;
    sprout = createSprout(canvas.getContext('2d')!, data.still);
  }
  if ('sheet' in data) {
    canvas!.width = Math.round(data.sheet.width * data.sheet.density);
    canvas!.height = Math.round(data.sheet.height * data.sheet.density);
    sprout!.size(data.sheet);
  }
  if ('share' in data) sprout!.share(data.share);
  if ('leave' in data) sprout!.leave();
  if (first) scope.requestAnimationFrame(frame);
};
