interface SnowflakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  opacity: number;
  driftPx: number;
}

// Deterministic specs to ensure identical SSR and client hydration
const SNOWFLAKES: ReadonlyArray<SnowflakeSpec> = Array.from(
  { length: 34 },
  (_, index) => {
    const seed = (index * 37 + 13) % 100;
    const seed2 = (index * 53 + 29) % 100;
    return {
      id: index,
      leftPct: (index * 2.9 + (seed % 7)) % 98 + 1,
      sizePx: 2.5 + (seed % 4) * 0.85,
      durationSec: 9 + (seed2 % 10),
      delaySec: -((index * 1.37) % 16),
      opacity: 0.48 + (seed % 5) * 0.1,
      driftPx: ((seed2 % 2 === 0 ? 1 : -1) * (12 + (seed % 18))),
    };
  }
);

export function Snowfall() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {SNOWFLAKES.map((flake) => (
        <span
          key={flake.id}
          className="snowflake-piece absolute -top-3 rounded-full bg-white ring-1 ring-sky-200/45 shadow-[0_0_5px_rgba(148,163,184,0.4)]"
          style={
            {
              left: `${flake.leftPct}%`,
              width: `${flake.sizePx}px`,
              height: `${flake.sizePx}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.durationSec}s`,
              animationDelay: `${flake.delaySec}s`,
              "--snow-drift": `${flake.driftPx}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
