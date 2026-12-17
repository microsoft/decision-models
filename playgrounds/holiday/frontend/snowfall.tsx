// Deterministic pseudo-random values so the server and client render the same flakes.
const random = (index: number, seed: number) => (Math.sin(index * 127.1 + seed * 311.7) * 43758.5453) % 1;
const r = (index: number, seed: number) => Math.abs(random(index, seed));

type Layer = "far" | "mid" | "near";
const LAYERS: { layer: Layer; count: number; size: [number, number]; fall: [number, number]; sway: [number, number] }[] = [
  { layer: "far", count: 28, size: [2, 3], fall: [22, 34], sway: [8, 16] },
  { layer: "mid", count: 18, size: [3, 5], fall: [14, 22], sway: [14, 28] },
  { layer: "near", count: 10, size: [11, 17], fall: [10, 16], sway: [24, 44] },
];

const FLAKES = LAYERS.flatMap(({ layer, count, size, fall, sway }, offset) => Array.from({ length: count }, (_, i) => {
  const index = i + offset * 100;
  const between = ([min, max]: [number, number], seed: number) => min + r(index, seed) * (max - min);
  const duration = between(fall, 3);
  return {
    layer, key: `${layer}-${i}`,
    left: `${(r(index, 1) * 100).toFixed(2)}%`,
    size: Math.round(between(size, 2)),
    fall: `${duration.toFixed(1)}s`,
    delay: `${(-r(index, 4) * duration).toFixed(1)}s`,
    sway: `${between([3, 6], 5).toFixed(1)}s`,
    drift: `${Math.round(between(sway, 6))}px`,
  };
}));

/** Three depth layers of falling, swaying snow behind the page content. */
export function Snowfall() {
  return (
    <div className="holiday-snow" aria-hidden="true">
      {FLAKES.map(flake => (
        <span key={flake.key} className="holiday-flake" data-layer={flake.layer}
          style={{ left: flake.left, animationDuration: flake.fall, animationDelay: flake.delay }}>
          <i style={{ width: flake.size, height: flake.size, fontSize: flake.size, animationDuration: flake.sway, ["--drift" as string]: flake.drift }}>
            {flake.layer === "near" ? "❄" : null}
          </i>
        </span>
      ))}
    </div>
  );
}
