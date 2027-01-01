import Image from 'next/image';
import type { CSSProperties } from 'react';
import type { Project } from '../content/projects';

/** A project's picture. Where the forest runs, the same picture hangs in this spot on a leaf, and this one only keeps its description. */
export function Leaf({ project, slot, sizes, eager }: { project: Project; slot: string; sizes: string; eager?: boolean }) {
  const { shot, alt } = project;
  return (
    <div className="leaf" data-slot={slot} style={{ '--ratio': shot.width / shot.height } as CSSProperties}>
      <Image src={shot} alt={alt} sizes={sizes} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
    </div>
  );
}
