'use client';

import type { PointerEvent } from 'react';
import { ABOUT } from '../content/pages';
import { Pod } from './drawings';
import { useForest } from './forest';

/** Four groups of skills, and a seed pod for each. Pointing at a group, or at its pod, opens that pod. */
export function Skills() {
  const { open } = useForest();
  const over = (i: number) => ({
    onPointerEnter: () => open(i),
    // A finger leaves as soon as it's lifted, so a tapped pod stays open until something else is tapped.
    onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && open(null),
  });
  return (
    <div className="skills">
      <div className="pods" aria-hidden="true">
        {ABOUT.skills.groups.map(({ name }, i) => (
          <div key={name} className="pod" data-slot={`pod-${i}`} {...over(i)}>
            <Pod which={i} />
          </div>
        ))}
      </div>
      <div className="groups" data-words>
        {ABOUT.skills.groups.map(({ name, list }, i) => (
          <div key={name} className="group" role="group" tabIndex={0} aria-labelledby={`group-${i}`} onFocus={() => open(i)} onBlur={() => open(null)} {...over(i)}>
            <h3 id={`group-${i}`}>{name}</h3>
            <ul>
              {list.map((skill) => (
                <li key={skill}>{skill}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
