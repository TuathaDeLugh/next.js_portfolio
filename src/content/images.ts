export interface Picture {
  src: string;
  width: number;
  height: number;
}

/**
 * The pictures the site starts with. They're in the bucket, and an address is made from what's in the file.
 * The originals are in `images`. After changing one, run `npm run pictures`, which sends it and says what to write here.
 * Saved content goes by these names.
 */
export const PICTURES: Record<string, Picture> = {
  'umang-sailor': { src: '/files/d40fc254dce368f679abb6d528b878d3', width: 720, height: 900 },
  'vibe-message': { src: '/files/1f0a835b349c941bc0495fb32c96f2d0', width: 1640, height: 1025 },
  relayflow: { src: '/files/b96583892c035b8ea4d37286c4276631', width: 1640, height: 803 },
  'ejs-viewer': { src: '/files/a7ca1fed79ec7aa702e750810efffbc9', width: 1640, height: 1025 },
  'keyboard-tester': { src: '/files/5378272a5cc9853533b1dfa93060a71d', width: 1522, height: 932 },
  'blog-forge': { src: '/files/395455aef2623e47743b7ed6865cfe64', width: 1600, height: 1135 },
};
