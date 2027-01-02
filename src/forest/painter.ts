import { type Layer, LAYERS } from './timber/painting';

// Runs beside the page, in a worker. It paints the leaves or the bark that every tree is covered with, while the page grows the trees.

export interface PaintOrder {
  which: keyof typeof LAYERS;
  rich: boolean;
  /** Which of its jobs to do: from, to. */
  jobs?: readonly [number, number];
}

self.onmessage = ({ data: { which, rich, jobs: some } }: MessageEvent<PaintOrder>) => {
  const { layers, jobs } = LAYERS[which](rich);
  for (const job of some ? jobs.slice(...some) : jobs) job();
  self.postMessage(layers satisfies Layer[], { transfer: layers.map(({ data }) => data.buffer) });
};
