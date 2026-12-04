/**
 * Circular postmark with ring text and wavy cancellation lines. Decorative: the same
 * information must also appear as real text nearby.
 */
export function Postmark({
  ring,
  lines,
  color = "currentColor",
  size = 168,
  waves = true,
  className,
}: {
  ring: string;
  lines: [string, string?, string?];
  color?: string;
  size?: number;
  waves?: boolean;
  className?: string;
}) {
  const id = `pm-${ring.replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase()}`;
  return (
    <svg
      className={className}
      viewBox={waves ? "0 0 300 168" : "0 0 168 168"}
      width={waves ? (size * 300) / 168 : size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke={color} strokeWidth="2.2">
        <circle cx="84" cy="84" r="78" />
        <circle cx="84" cy="84" r="54" strokeWidth="1.4" />
        {waves && (
          <path
            d="M168 56 q11 -8 22 0 t22 0 t22 0 t22 0 t22 0 t22 0 M168 84 q11 -8 22 0 t22 0 t22 0 t22 0 t22 0 t22 0 M168 112 q11 -8 22 0 t22 0 t22 0 t22 0 t22 0 t22 0"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        )}
      </g>
      <defs>
        <path id={id} d="M84 84 m-66 0 a66 66 0 1 1 132 0 a66 66 0 1 1 -132 0" />
      </defs>
      <text fill={color} fontSize="12.5" letterSpacing="2.4" fontFamily="var(--font-body)" fontWeight="600">
        <textPath href={`#${id}`} startOffset="0">
          {ring}
        </textPath>
      </text>
      <g fill={color} textAnchor="middle" fontFamily="var(--font-display)">
        {lines[1] ? (
          <>
            <text x="84" y="70" fontSize="13" fontFamily="var(--font-body)" fontWeight="600">
              {lines[0]}
            </text>
            <text x="84" y="99" fontSize="30">
              {lines[1]}
            </text>
            {lines[2] && (
              <text x="84" y="117" fontSize="11.5" fontFamily="var(--font-body)" fontWeight="600">
                {lines[2]}
              </text>
            )}
          </>
        ) : (
          <text x="84" y="94" fontSize="28">
            {lines[0]}
          </text>
        )}
      </g>
    </svg>
  );
}
