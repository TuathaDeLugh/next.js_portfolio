import type { ReactNode } from 'react';
import { type PlaceId, placeOf } from '../forest/places';

interface Props {
  place: PlaceId;
  id: string;
  /** Where going up from the top of the page leads. Only for the first stop. */
  back?: string;
  className?: string;
  children: ReactNode;
}

/** A screenful where the camera holds still. Its heading needs the id `[id]-title`. The side its words are on comes from the map of the forest. */
export function Stop({ place, id, back, className = '', children }: Props) {
  const side = placeOf(place).stops.find((stop) => stop.id === id)?.words;
  return (
    <section id={id} className={`stop ${className}`} data-stop data-side={side} data-back={back} aria-labelledby={`${id}-title`}>
      {children}
    </section>
  );
}
