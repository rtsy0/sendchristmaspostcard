import type { ReactNode } from "react";

/**
 * A postage stamp with a perforated edge, drawn in SVG. `holeColor` should match whatever the
 * stamp sits on, so the perforations read as cut-outs. Children are drawn inside a
 * 100×(100·h/w) inner frame.
 */
export function Stamp({
  width = 40,
  height = 48,
  paper = "#fbf9f4",
  holeColor,
  children,
  className,
}: {
  width?: number;
  height?: number;
  paper?: string;
  holeColor: string;
  children?: ReactNode;
  className?: string;
}) {
  const r = Math.max(1.1, width / 30);
  const step = r * 3;
  const holes: Array<[number, number]> = [];
  for (let x = step / 2; x < width; x += step) holes.push([x, 0], [x, height]);
  for (let y = step / 2; y < height; y += step) holes.push([0, y], [width, y]);
  const inset = r * 2.4;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <rect width={width} height={height} fill={paper} />
      {holes.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill={holeColor} />
      ))}
      <svg x={inset} y={inset} width={width - inset * 2} height={height - inset * 2}>
        {children}
      </svg>
    </svg>
  );
}
