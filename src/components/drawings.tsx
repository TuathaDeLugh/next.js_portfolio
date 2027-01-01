/** Plain drawings that hold the places of the rings, the pods and the flowers wherever the forest doesn't run. */

/** One ring for each year, wider on one side as real ones are, with its year beside it. */
export function Rings({ from, to }: { from: number; to: number }) {
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const step = 400 / (years.length + 0.6);
  /** Nearly round, and no two alike. */
  const ring = (size: number, seed: number) => {
    const points = Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      const r = size * (1 + 0.022 * Math.sin(a * 2 + seed) + 0.011 * Math.sin(a * 5 + seed * 2.3) + 0.05 * Math.cos(a - 0.5));
      return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    });
    return `M${points.join('L')}Z`;
  };
  return (
    <svg className="drawing rings" viewBox="-450 -450 900 900" aria-hidden="true">
      <path className="bark" d={ring(425, 1.2)} />
      {years.map((year, i) => {
        const size = step * (i + 0.8);
        return <path key={year} d={ring(size, 1 + i * 0.22)} />;
      })}
      <path className="late" d={ring(step * 0.28, 0.6)} />
      {years.map((year, i) => (
        <text key={year} x="0" y={(-step * (i + 0.8) * 0.985 + 7).toFixed(1)}>
          {year}
        </text>
      ))}
    </svg>
  );
}

/** A long seed pod on its stalk. Each seed shows as a swelling, and it bends a little the way it hangs. */
export function Pod({ which }: { which: number }) {
  const seeds = 5 + (which % 2);
  const bend = [7, -6, 5, -8][which % 4];
  const beads = Array.from({ length: seeds }, (_, i) => {
    const k = (i + 0.5) / seeds;
    return { x: 65 + bend * Math.sin(k * Math.PI), y: 46 + k * 126, size: 11.5 + 4 * Math.sin(k * Math.PI), high: 72 / seeds };
  });
  return (
    <svg className="drawing" viewBox="0 0 130 190" aria-hidden="true">
      <path d={`M65 0C${65 - bend / 2} 14 ${65 + bend / 2} 30 65 46`} fill="none" stroke="#6b6238" strokeWidth="2.5" strokeLinecap="round" />
      <path d={`M65 38C${73 + bend * 1.5} 78 ${73 + bend * 1.5} 138 65 184C${57 + bend * 1.3} 138 ${57 + bend * 1.3} 78 65 38Z`} fill="#77803f" />
      {beads.map(({ x, y, size, high }) => (
        <ellipse key={y} cx={x} cy={y} rx={size} ry={high * 1.05} fill="#77803f" />
      ))}
      {beads.map(({ x, y, size, high }) => (
        <ellipse key={y} cx={x - size * 0.16} cy={y - high * 0.12} rx={size * 0.56} ry={high * 0.6} fill="#99a058" />
      ))}
    </svg>
  );
}

/** A flower that opens at night, seen from the front. */
export function Flower() {
  const turns = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => `rotate(${(i * 360) / n + offset})`);
  return (
    <svg className="drawing" viewBox="-50 -50 100 100" aria-hidden="true">
      {turns(11).map((turn) => (
        <path key={turn} transform={turn} d="M0 -8C-4 -20 -3.4 -36 0 -47C3.4 -36 4 -20 0 -8Z" fill="#b9a97c" />
      ))}
      {turns(9, 12).map((turn) => (
        <path key={turn} transform={turn} d="M0 0C-11 -12 -8.5 -28 0 -38C8.5 -28 11 -12 0 0Z" fill="#f3ead4" stroke="#cfc6ab" strokeWidth="0.7" />
      ))}
      {turns(12, 6).map((turn) => (
        <circle key={turn} transform={turn} cx="0" cy="-8.5" r="1.5" fill="#d9a648" />
      ))}
      <circle r="3.4" fill="#e9d9a2" />
    </svg>
  );
}
