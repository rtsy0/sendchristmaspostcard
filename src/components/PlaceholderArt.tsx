import type { PlaceholderMotif } from "@/content/designs";

/**
 * Lightweight vector stand-ins for the card fronts, drawn on a 296×210 (A6) canvas.
 * Swapped for /designs/{id}.png once the real thumbnails are merged.
 */

export type MotifStyle = { greetingColor: string; greetingPos: "top" | "center" | "bottom" };

export const MOTIF_STYLE: Record<PlaceholderMotif, MotifStyle> = {
  "gold-on-green": { greetingColor: "#e7cf95", greetingPos: "center" },
  "village-dusk": { greetingColor: "#f6efe0", greetingPos: "top" },
  robin: { greetingColor: "#123b2f", greetingPos: "top" },
  "nordic-star": { greetingColor: "#123b2f", greetingPos: "bottom" },
  airmail: { greetingColor: "#123b2f", greetingPos: "center" },
  ornaments: { greetingColor: "#fbf6ea", greetingPos: "bottom" },
  "winter-forest": { greetingColor: "#123b2f", greetingPos: "top" },
  "starry-night": { greetingColor: "#f6efe0", greetingPos: "center" },
  papercut: { greetingColor: "#fbf6ea", greetingPos: "top" },
  "midcentury-trees": { greetingColor: "#123b2f", greetingPos: "top" },
  "cosy-window": { greetingColor: "#f6dfa8", greetingPos: "bottom" },
  "modern-abstract": { greetingColor: "#123b2f", greetingPos: "top" },
};

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const r = rng(7);
  return Array.from({ length: 70 }, () => ({ x: r() * 296, y: r() * 150, s: 0.35 + r() * 0.9, o: 0.35 + r() * 0.65 }));
})();

const SNOW = (() => {
  const r = rng(21);
  return Array.from({ length: 46 }, () => ({ x: r() * 296, y: r() * 210, s: 0.6 + r() * 1.4 }));
})();

function Sparkle({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const k = r * 0.22;
  return (
    <path
      d={`M${x} ${y - r} L${x + k} ${y - k} L${x + r} ${y} L${x + k} ${y + k} L${x} ${y + r} L${x - k} ${y + k} L${x - r} ${y} L${x - k} ${y - k} Z`}
      fill={fill}
    />
  );
}

function Tree({ x, base, h, w, fill }: { x: number; base: number; h: number; w: number; fill: string }) {
  return <path d={`M${x} ${base - h} L${x + w / 2} ${base} L${x - w / 2} ${base} Z`} fill={fill} />;
}

function art(motif: PlaceholderMotif) {
  switch (motif) {
    case "gold-on-green":
      return (
        <>
          <rect width="296" height="210" fill="#123b2f" />
          <rect x="11" y="11" width="274" height="188" fill="none" stroke="#c59a3e" strokeWidth="1.2" />
          <rect x="16" y="16" width="264" height="178" fill="none" stroke="#c59a3e" strokeWidth="0.5" />
          <Sparkle x={148} y={44} r={9} fill="#e7cf95" />
          <Sparkle x={128} y={50} r={3.5} fill="#c59a3e" />
          <Sparkle x={168} y={50} r={3.5} fill="#c59a3e" />
          <path d="M108 160 H188" stroke="#c59a3e" strokeWidth="0.8" />
          <circle cx="148" cy="160" r="2.4" fill="#e7cf95" />
        </>
      );
    case "village-dusk":
      return (
        <>
          <defs>
            <linearGradient id="vd-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#17263f" />
              <stop offset="1" stopColor="#3f5d6e" />
            </linearGradient>
          </defs>
          <rect width="296" height="210" fill="url(#vd-sky)" />
          <circle cx="236" cy="70" r="13" fill="#f3e6c4" />
          {SNOW.slice(0, 26).map((f, i) => (
            <circle key={i} cx={f.x} cy={f.y * 0.7} r={f.s * 0.7} fill="#fff" opacity="0.7" />
          ))}
          <path d="M0 160 Q148 140 296 162 V210 H0 Z" fill="#e9eef0" />
          {[
            [30, 52, 40],
            [82, 44, 52],
            [140, 58, 44],
            [196, 46, 56],
            [250, 40, 42],
          ].map(([x, w, h], i) => (
            <g key={i}>
              <rect x={x} y={168 - h} width={w} height={h} fill={i % 2 ? "#5b3a2e" : "#2a3e48"} />
              <path d={`M${x - 5} ${168 - h} L${x + w / 2} ${168 - h - 22} L${x + w + 5} ${168 - h} Z`} fill="#f4f6f7" />
              <rect x={x + w / 2 - 6} y={168 - h + 12} width="12" height="12" fill="#f2c66a" />
            </g>
          ))}
          <path d="M0 172 Q148 158 296 174 V210 H0 Z" fill="#f4f6f7" />
        </>
      );
    case "robin":
      return (
        <>
          <rect width="296" height="210" fill="#f6f1e5" />
          {SNOW.map((f, i) => (
            <circle key={i} cx={f.x} cy={f.y} r={f.s * 0.8} fill="#c9d6d0" />
          ))}
          <path d="M10 186 Q120 168 290 150" stroke="#5a3f2c" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M210 160 Q226 140 248 136" stroke="#5a3f2c" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="240" cy="134" rx="9" ry="4" fill="#1f5a43" transform="rotate(-25 240 134)" />
          <ellipse cx="226" cy="146" rx="8" ry="3.5" fill="#123b2f" transform="rotate(20 226 146)" />
          <circle cx="232" cy="141" r="3" fill="#a3162f" />
          <path d="M112 150 L82 160 L96 140 Z" fill="#5d4433" />
          <ellipse cx="140" cy="140" rx="34" ry="30" fill="#7a5a41" />
          <circle cx="160" cy="112" r="19" fill="#7a5a41" />
          <path d="M136 146 Q140 112 168 118 Q176 140 160 160 Q146 166 136 146 Z" fill="#c9502f" />
          <circle cx="166" cy="108" r="2.4" fill="#1c2b25" />
          <path d="M177 112 L188 115 L177 118 Z" fill="#3a2a20" />
          <path d="M132 168 L130 178 M146 169 L148 179" stroke="#3a2a20" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "nordic-star":
      return (
        <>
          <rect width="296" height="210" fill="#efe9dc" />
          <g stroke="#a3162f" strokeWidth="1.6" fill="none" transform="translate(148 82)">
            {[0, 45, 90, 135].map((a) => (
              <path key={a} d="M0 -46 L10 -10 L0 0 L-10 -10 Z M0 46 L10 10 L0 0 L-10 10 Z" transform={`rotate(${a})`} />
            ))}
            <circle r="58" strokeWidth="0.6" strokeDasharray="1 5" strokeLinecap="round" />
          </g>
          <circle cx="148" cy="82" r="3" fill="#a3162f" />
        </>
      );
    case "airmail":
      return (
        <>
          <defs>
            <pattern id="am-stripe" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="20" fill="#a3162f" />
              <rect x="10" width="5" height="20" fill="#1f4f8a" />
            </pattern>
          </defs>
          <rect width="296" height="210" fill="url(#am-stripe)" />
          <rect x="9" y="9" width="278" height="192" fill="#f7f2e6" />
          <g transform="translate(214 24)">
            <rect width="54" height="66" fill="#fff" />
            <rect x="5" y="5" width="44" height="56" fill="#123b2f" />
            <Tree x={27} base={52} h={36} w={26} fill="#f3efe4" />
            <Sparkle x={27} y={14} r={4} fill="#e7cf95" />
          </g>
          <g stroke="#1c2b25" strokeWidth="1" fill="none" opacity="0.55">
            <circle cx="210" cy="80" r="22" />
            <circle cx="210" cy="80" r="17" />
            <path d="M236 74 q8 -5 16 0 t16 0 t16 0 M236 82 q8 -5 16 0 t16 0 t16 0 M236 90 q8 -5 16 0 t16 0 t16 0" />
          </g>
          <path d="M30 168 H120 M30 178 H96" stroke="#1f4f8a" strokeWidth="1.2" />
        </>
      );
    case "ornaments":
      return (
        <>
          <rect width="296" height="210" fill="#a3162f" />
          {[
            [70, 64, 26, "#e7cf95"],
            [150, 92, 32, "#f3efe4"],
            [230, 58, 22, "#123b2f"],
          ].map(([x, len, r, c], i) => (
            <g key={i}>
              <path d={`M${x} 0 V${len}`} stroke="#e7cf95" strokeWidth="0.8" />
              <rect x={(x as number) - 5} y={(len as number) - 1} width="10" height="7" fill="#c59a3e" rx="1" />
              <circle cx={x} cy={(len as number) + 6 + (r as number)} r={r} fill={c as string} />
              <path
                d={`M${(x as number) - (r as number)} ${(len as number) + 6 + (r as number)} Q${x} ${(len as number) + 14 + (r as number)} ${(x as number) + (r as number)} ${(len as number) + 6 + (r as number)}`}
                stroke={i === 2 ? "#c59a3e" : "#a3162f"}
                strokeWidth="1.4"
                fill="none"
                opacity="0.7"
              />
            </g>
          ))}
        </>
      );
    case "winter-forest":
      return (
        <>
          <rect width="296" height="210" fill="#f1f4f1" />
          {[
            [18, 70, 30, "#2e6a55"],
            [48, 110, 40, "#123b2f"],
            [84, 84, 32, "#3f7d63"],
            [118, 126, 44, "#1b4d3c"],
            [156, 96, 36, "#2e6a55"],
            [190, 134, 46, "#123b2f"],
            [228, 92, 34, "#3f7d63"],
            [262, 118, 42, "#1b4d3c"],
            [292, 80, 30, "#2e6a55"],
          ].map(([x, h, w, c], i) => (
            <Tree key={i} x={x as number} base={196} h={h as number} w={w as number} fill={c as string} />
          ))}
          <rect y="192" width="296" height="18" fill="#fff" />
          {SNOW.slice(0, 30).map((f, i) => (
            <circle key={i} cx={f.x} cy={f.y * 0.9} r={f.s * 0.7} fill="#fff" />
          ))}
        </>
      );
    case "starry-night":
      return (
        <>
          <rect width="296" height="210" fill="#0f1d33" />
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#f6efe0" opacity={s.o} />
          ))}
          <Sparkle x={234} y={42} r={16} fill="#e7cf95" />
          <circle cx="234" cy="42" r="26" fill="#e7cf95" opacity="0.08" />
          <path d="M0 176 Q70 150 150 172 T296 160 V210 H0 Z" fill="#17304a" />
          <path d="M0 190 Q90 172 180 190 T296 184 V210 H0 Z" fill="#0b1626" />
        </>
      );
    case "papercut":
      return (
        <>
          <defs>
            <filter id="pc-shadow" x="-10%" y="-20%" width="120%" height="140%">
              <feDropShadow dx="0" dy="-2" stdDeviation="2.2" floodColor="#2b0710" floodOpacity="0.35" />
            </filter>
          </defs>
          <rect width="296" height="210" fill="#7c0f22" />
          <circle cx="70" cy="70" r="16" fill="#f3e6c4" />
          <g filter="url(#pc-shadow)">
            <path d="M0 132 Q60 104 130 126 T296 112 V210 H0 Z" fill="#dfe8e2" />
            <Tree x={214} base={122} h={34} w={20} fill="#dfe8e2" />
            <Tree x={236} base={120} h={26} w={16} fill="#dfe8e2" />
            <path d="M0 156 Q90 130 180 152 T296 142 V210 H0 Z" fill="#eef2ef" />
            <Tree x={60} base={146} h={30} w={18} fill="#eef2ef" />
            <path d="M0 180 Q110 160 210 180 T296 172 V210 H0 Z" fill="#fbf9f4" />
          </g>
        </>
      );
    case "midcentury-trees":
      return (
        <>
          <rect width="296" height="210" fill="#e9dcc0" />
          {[
            [44, 110, 54, "#2f6f6a"],
            [98, 140, 64, "#123b2f"],
            [152, 96, 50, "#d29b2f"],
            [204, 130, 60, "#a3162f"],
            [256, 104, 52, "#2f6f6a"],
          ].map(([x, h, w, c], i) => (
            <g key={i} style={{ mixBlendMode: "multiply" }}>
              <rect x={(x as number) - 3} y={186} width="6" height="12" fill="#5a3f2c" />
              <Tree x={x as number} base={188} h={h as number} w={w as number} fill={c as string} />
              <Tree x={(x as number) + 6} base={188 - (h as number) * 0.35} h={(h as number) * 0.5} w={(w as number) * 0.55} fill="#f6efe0" />
            </g>
          ))}
          <path d="M18 198 H278" stroke="#1c2b25" strokeWidth="1.2" />
        </>
      );
    case "cosy-window":
      return (
        <>
          <defs>
            <radialGradient id="cw-glow" cx="0.5" cy="0.62" r="0.6">
              <stop offset="0" stopColor="#ffe3a0" />
              <stop offset="1" stopColor="#d9893a" />
            </radialGradient>
          </defs>
          <rect width="296" height="210" fill="#3b2822" />
          <rect x="78" y="22" width="140" height="124" fill="#f3efe4" />
          <rect x="86" y="30" width="124" height="108" fill="url(#cw-glow)" />
          <path d="M148 30 V138 M86 84 H210" stroke="#f3efe4" strokeWidth="6" />
          <path d="M86 30 q14 6 22 0 q-10 12 -22 12 Z M210 30 q-14 6 -22 0 q10 12 22 12 Z" fill="#fff" opacity="0.75" />
          <rect x="70" y="146" width="156" height="8" fill="#e9dfcc" />
          <rect x="140" y="112" width="10" height="26" fill="#fbf6ea" />
          <path d="M145 98 q-6 8 0 14 q6 -6 0 -14 Z" fill="#fff2c4" />
          <path d="M100 138 q12 -12 24 0 Z" fill="#123b2f" />
        </>
      );
    case "modern-abstract":
      return (
        <>
          <rect width="296" height="210" fill="#f7f2e6" />
          <circle cx="86" cy="140" r="58" fill="#a3162f" />
          <path d="M296 210 H176 A120 120 0 0 1 296 90 Z" fill="#123b2f" />
          <path d="M150 210 A70 70 0 0 1 290 210" stroke="#c59a3e" strokeWidth="6" fill="none" />
          <circle cx="226" cy="62" r="10" fill="#c59a3e" />
          <circle cx="86" cy="140" r="24" fill="#f7f2e6" opacity="0.18" />
        </>
      );
  }
}

export function PlaceholderArt({ motif }: { motif: PlaceholderMotif }) {
  return (
    <svg viewBox="0 0 296 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {art(motif)}
    </svg>
  );
}
