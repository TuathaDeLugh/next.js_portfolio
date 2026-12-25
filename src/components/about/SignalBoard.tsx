"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Flag from "@/components/flags/Flag";
import WavingFlag from "@/components/flags/WavingFlag";
import { TextField } from "@/components/ui/Field";
import { FLAGS, isFlagLetter } from "@/lib/flags";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const EXAMPLE = "Sailor";
const MAX = 14;

/** Letters that do not split into a base letter plus an accent. */
const PLAIN: Record<string, string> = { Ø: "O", Ł: "L", Đ: "D", Æ: "A", Œ: "O" };

interface Cell {
  id: number;
  /** A to Z, " " between words, or "" for a character without a flag. */
  letter: string;
}

const toLetters = (text: string): string[] =>
  [...text.normalize("NFC")].map((char) => {
    if (/\s/.test(char)) return " ";
    const base = char.normalize("NFD")[0].toUpperCase()[0];
    const letter = PLAIN[base] ?? base;
    return isFlagLetter(letter) ? letter : "";
  });

const toCells = (letters: string[], firstId: number): Cell[] =>
  letters.map((letter, i) => ({ id: firstId + i, letter }));

/** Flags on either side of the edit keep their id, so only new ones move. */
function updateCells(old: Cell[], letters: string[], firstId: number): Cell[] {
  const shortest = Math.min(old.length, letters.length);
  let start = 0;
  while (start < shortest && old[start].letter === letters[start]) start++;
  let end = 0;
  while (
    end < shortest - start &&
    old[old.length - 1 - end].letter === letters[letters.length - 1 - end]
  )
    end++;
  return [
    ...old.slice(0, start),
    ...toCells(letters.slice(start, letters.length - end), firstId),
    ...old.slice(old.length - end),
  ];
}

function toWords(cells: Cell[]): Cell[][] {
  const words: Cell[][] = [[]];
  for (const cell of cells) {
    if (cell.letter === " ") words.push([]);
    else words[words.length - 1].push(cell);
  }
  return words.filter((word) => word.length > 0);
}

/**
 * Pulls flags up to the line. The loose edge trails, then snaps level. The flag
 * is cut into strips only while data-moving is set; at rest it is one drawing.
 */
function hoist(flags: HTMLElement[]) {
  flags.forEach((flag, i) => {
    const delay = i * 0.06;
    flag.dataset.moving = "";
    gsap.fromTo(
      flag,
      { yPercent: 115 },
      { yPercent: 0, duration: 0.45, ease: "power3.out", delay }
    );
    gsap.fromTo(
      flag.querySelectorAll(".flag-strip"),
      { yPercent: (strip: number) => strip * 2.4 },
      {
        yPercent: 0,
        duration: 0.9,
        ease: "elastic.out(1, 0.45)",
        delay,
        onComplete: () => delete flag.dataset.moving,
      }
    );
  });
}

const motionAllowed = () =>
  matchMedia("(prefers-reduced-motion: no-preference)").matches;

/** Type a word and see it spelled in signal flags, with what each one means. */
export default function SignalBoard() {
  const [text, setText] = useState(EXAMPLE);
  const [cells, setCells] = useState(() => toCells(toLetters(EXAMPLE), 0));
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(EXAMPLE.length);
  const hoisted = useRef(EXAMPLE.length);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const board = useRef<HTMLDivElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  // The example goes up when the board scrolls into view
  useGSAP(
    () => {
      const top = board.current!.getBoundingClientRect().top;
      if (!motionAllowed() || top < innerHeight * 0.8) return;
      const flags = gsap.utils.toArray<HTMLElement>(
        "[data-flag]",
        board.current
      );
      gsap.set(flags, { yPercent: 115 });
      ScrollTrigger.create({
        trigger: board.current,
        start: "top 80%",
        once: true,
        onEnter: () => hoist(flags),
      });
    },
    { scope: board }
  );

  useGSAP(
    () => {
      const fresh = gsap.utils
        .toArray<HTMLElement>("[data-flag]", board.current)
        .filter((flag) => Number(flag.dataset.flag) >= hoisted.current);
      hoisted.current = nextId.current;
      if (motionAllowed()) hoist(fresh);
    },
    { scope: board, dependencies: [cells] }
  );

  const change = (value: string) => {
    const letters = toLetters(value.slice(0, MAX));
    setText(value.slice(0, MAX));
    setCells(updateCells(cells, letters, nextId.current));
    nextId.current += letters.length;

    // Wait for a pause in typing before telling screen readers
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const names = letters.filter(isFlagLetter).map((l) => FLAGS[l].name);
      setAnnouncement(
        names.length ? `Flags flying: ${names.join(", ")}.` : "No flags flying."
      );
    }, 1000);
  };

  const words = toWords(cells);
  const flown = [
    ...new Set(cells.map((cell) => cell.letter).filter(isFlagLetter)),
  ];

  return (
    <>
      <div className="mt-10 max-w-md">
        <TextField
          id="signal-text"
          label="Type your name"
          hint="Up to 14 letters. Digits and punctuation leave a gap."
          value={text}
          maxLength={MAX}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(event) => change(event.target.value)}
          onFocus={(event) => {
            if (text === EXAMPLE) event.target.select();
          }}
          className="border-flag-yellow bg-white text-lead font-semibold text-flag-navy hover:border-flag-yellow"
        />
      </div>

      {/* Seven flags to a line at every width, sized from the board itself */}
      <div className="mt-12 [container-type:inline-size]">
        <div
          ref={board}
          role="img"
          aria-label={
            flown.length ? `${text.trim()} in signal flags` : "An empty flag line"
          }
          className="relative min-h-[calc(var(--row)*2)] md:min-h-[--row] [--cell:calc((100cqw-1px)/7)] [--row:calc(var(--cell)*1.1)]"
        >
          <div className="absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 bg-[repeating-linear-gradient(rgb(255_255_255/0.55)_0_2px,transparent_2px_var(--row))]" />
          <div className="relative flex flex-wrap gap-x-[calc(var(--cell)/2)]">
            {words.map((word, i) => (
              <div key={i} className="flex flex-wrap">
                {word.map(({ id, letter }) => (
                  <div
                    key={id}
                    className="h-[--row] w-[--cell] [clip-path:inset(-30%_0_0_0)]"
                  >
                    {letter && (
                      <div
                        data-flag={id}
                        className="group relative size-[calc(var(--cell)*0.93)]"
                      >
                        <WavingFlag
                          letter={letter}
                          className="invisible size-full group-data-[moving]:visible"
                        />
                        <Flag
                          letter={letter}
                          className="absolute inset-0 size-full group-data-[moving]:invisible"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <div className="mt-10 min-h-[24rem] sm:min-h-[12rem]">
        {flown.length ? (
          <>
            <p className="max-w-text">
              Flown alone, a flag can be a whole message:
            </p>
            <ul className="mt-6 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {flown.map((letter) => (
                <li key={letter} className="flex gap-4">
                  <Flag letter={letter} className="mt-1 size-9" />
                  <div>
                    <p className="font-semibold">{FLAGS[letter].name}</p>
                    <p className="text-small text-soft">
                      {FLAGS[letter].meaning ?? "No meaning on its own."}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="max-w-text">
            {text.trim()
              ? "Nothing to fly yet. The letter flags cover A to Z only."
              : "The line is empty. Type a letter to raise its flag."}
          </p>
        )}
      </div>
    </>
  );
}
