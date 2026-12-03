import { Stamp } from "./Stamp";

/** The brand mark: a small perforated stamp holding a gold star. */
export function LogoMark({ holeColor, size = 30 }: { holeColor: string; size?: number }) {
  return (
    <Stamp width={size} height={Math.round(size * 1.18)} holeColor={holeColor} paper="#f3efe4">
      <rect width="100%" height="100%" fill="#a3162f" />
      <path
        d="M12 5 L13.6 10.4 L19 12 L13.6 13.6 L12 19 L10.4 13.6 L5 12 L10.4 10.4 Z"
        fill="#e7cf95"
        transform="translate(-0.5 2.6) scale(0.9)"
      />
    </Stamp>
  );
}
