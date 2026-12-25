"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import WavingFlag from "@/components/flags/WavingFlag";
import { FLAGS } from "@/lib/flags";
import styles from "./NameWall.module.css";

// The photo takes the twelfth square, so the name breaks cleanly into
// UMA NG□ SAI LOR on phones and UMANG□ SAILOR on wider screens.
const CELLS = [..."UMANG", null, ..."SAILOR"];

const describe = (letter: string) => {
  const { name, meaning } = FLAGS[letter];
  return meaning
    ? `${letter} is called ${name}. Flown alone it says “${meaning}”`
    : `${letter} is called ${name}. Flown alone it has no meaning.`;
};

export default function NameWall() {
  const [active, setActive] = useState<number | null>(null);
  const letter = active === null ? null : CELLS[active];

  return (
    <div
      // Lifting a finger also counts as leaving, so only a mouse clears it
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
    >
      <div className="mx-auto grid max-w-[120rem] grid-cols-3 overflow-x-clip sm:grid-cols-6">
        {CELLS.map((cell, i) => (
          <div
            key={i}
            className={styles.cell}
            style={{ "--n": i } as CSSProperties}
            onPointerEnter={() => setActive(cell ? i : null)}
          >
            <div className={styles.hoist}>
              {cell ? (
                <WavingFlag
                  letter={cell}
                  wind={active === i ? "always" : "gust"}
                />
              ) : (
                <div className={styles.frame}>
                  <Image
                    src="/photo.jpg"
                    alt="Umang Sailor"
                    fill
                    preload
                    sizes="(min-width: 640px) 28vw, 56vw"
                    className={styles.photo}
                  />
                </div>
              )}
            </div>
            {cell && (
              <button
                type="button"
                aria-label={`${cell}, ${FLAGS[cell].name}`}
                className={styles.read}
                onClick={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            )}
          </div>
        ))}
      </div>
      <p
        aria-live="polite"
        className="wrap min-h-[4.5rem] pt-4 text-small text-soft sm:min-h-[3.25rem]">
        {letter
          ? describe(letter)
          : "That's my name in signal flags, the ones ships use to spell words. Pick one to read it."}
      </p>
    </div>
  );
}
