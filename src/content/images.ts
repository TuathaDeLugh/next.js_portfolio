import blogForge from './images/blog-forge.webp';
import ejsViewer from './images/ejs-viewer.webp';
import keyboardTester from './images/keyboard-tester.webp';
import relayflow from './images/relayflow.webp';
import photo from './images/umang-sailor.webp';
import vibeMessage from './images/vibe-message.webp';

export interface Picture {
  src: string;
  width: number;
  height: number;
}

/** The pictures that come with the code. Saved content names them, because their addresses change with every build. */
export const PICTURES: Record<string, Picture> = {
  'umang-sailor': photo,
  'vibe-message': vibeMessage,
  relayflow,
  'ejs-viewer': ejsViewer,
  'keyboard-tester': keyboardTester,
  'blog-forge': blogForge,
};
