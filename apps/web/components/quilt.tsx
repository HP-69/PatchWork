import { quilt } from "@/lib/quilt";

/** Decorative pattern generated from `seed`. Each document gets its own. */
export function Quilt({
  seed,
  columns = 3,
  rows = 3,
  className = "",
}: {
  seed: string;
  columns?: number;
  rows?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${columns * 10} ${rows * 10}`}
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
    >
      {quilt(seed, columns, rows).map(({ paths, colors }, i) => (
        <g key={i}>
          <path d={paths[0]} fill={colors[0]} />
          <path d={paths[1]} fill={colors[1]} />
        </g>
      ))}
    </svg>
  );
}
