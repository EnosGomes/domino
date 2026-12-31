import { memo } from "react";
import { HAIR_COLORS, OUTFIT_COLORS, SKINS, type Avatar as Look } from "../../shared/elenco.ts";

export type Mood = "idle" | "think" | "panic" | "win" | "sad";

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return `rgb(${part(16)},${part(8)},${part(0)})`;
}
const INK = "#231815";

/** Personagem desenhado por partes. O humor muda o rosto e a animação. */
export const Avatar = memo(function Avatar({ look, mood = "idle", label }: { look: Look; mood?: Mood; label?: string }) {
  const skin = SKINS[look.skin], hair = HAIR_COLORS[look.hairColor], cloth = OUTFIT_COLORS[look.outfitColor];
  const skinDark = shade(skin, 0.8), hairDark = shade(hair, look.hairColor === 0 ? 1.9 : 0.78), clothDark = shade(cloth, 0.75);
  return (
    <svg className={`avatar mood-${mood}`} viewBox="0 0 120 124" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {mood === "win" && <g className="av-arms" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none">
        <path d="M24 112 L11 76" /><path d="M96 112 L109 76" />
        <circle cx="10" cy="68" r="7.5" fill={skin} stroke="none" /><circle cx="110" cy="68" r="7.5" fill={skin} stroke="none" />
      </g>}
      <Outfit kind={look.outfit} cloth={cloth} dark={clothDark} skin={skin} />
      <g className="av-head">
        <HairBack kind={look.hair} hair={hair} dark={hairDark} />
        <path d="M50 74 h20 v16 q-10 9 -20 0z" fill={skinDark} />
        <circle cx="33" cy="57" r="6.5" fill={skinDark} /><circle cx="87" cy="57" r="6.5" fill={skinDark} />
        <path d="M34 50 C34 30 46 24 60 24 C74 24 86 30 86 50 C86 72 76 84 60 84 C44 84 34 72 34 50Z" fill={skin} />
        {look.face === "barba" && <path d="M35 56 C36 76 46 88 60 88 C74 88 84 76 85 56 C80 66 74 69 60 68 C46 69 40 66 35 56Z" fill={hair} />}
        <Face mood={mood} brow={hair === SKINS[look.skin] ? INK : shade(hair, 0.7)} beard={look.face === "barba"} />
        {look.face === "bigode" && <path d="M60 66 C54 61 45 63 41 71 C48 73 55 73 60 70 C65 73 72 73 79 71 C75 63 66 61 60 66Z" fill={hair} stroke={shade(hair, 0.8)} strokeWidth="1" />}
        <HairFront kind={look.hair} hair={hair} dark={hairDark} cap={look.accessory === "boina"} />
        {look.accessory === "oculos" && <g fill="rgba(255,255,255,.18)" stroke={INK} strokeWidth="2.6">
          <circle cx="48" cy="55" r="9.5" /><circle cx="72" cy="55" r="9.5" /><path d="M57.5 54 q2.5 -2 5 0 M38.5 53 L33 51 M81.5 53 L87 51" fill="none" />
        </g>}
        {look.accessory === "boina" && <g>
          <path d="M29 37 C24 22 44 11 64 12 C86 13 98 25 91 36 C80 31 46 31 29 37Z" fill="#4b5a4a" />
          <path d="M31 38 C48 31 74 31 90 37 L88 42 C74 36 48 36 33 43Z" fill="#364336" /><circle cx="63" cy="11.5" r="3" fill="#364336" />
        </g>}
        {look.accessory === "brincos" && <g fill="none" stroke="#e8b923" strokeWidth="2.4"><circle cx="32" cy="68" r="4" /><circle cx="88" cy="68" r="4" /></g>}
      </g>
      {look.accessory === "fones" && <g>
        <path d="M37 97 C40 111 80 111 83 97" fill="none" stroke="#20242c" strokeWidth="5" strokeLinecap="round" />
        <rect x="28" y="86" width="13" height="19" rx="6" fill="#3a414d" stroke="#20242c" strokeWidth="2.5" /><rect x="79" y="86" width="13" height="19" rx="6" fill="#3a414d" stroke="#20242c" strokeWidth="2.5" />
      </g>}
      {mood === "panic" && <path className="av-sweat" d="M93 34 q7 9 0 13 q-7 -4 0 -13Z" fill="#6cc4ef" />}
      {mood === "sad" && <path className="av-sweat" d="M46 64 q4 6 0 8 q-4 -2 0 -8Z" fill="#6cc4ef" />}
      {mood === "think" && <g className="av-dots" fill="currentColor"><circle cx="96" cy="26" r="2.5" /><circle cx="104" cy="18" r="3.5" /><circle cx="113" cy="8" r="4.5" /></g>}
    </svg>
  );
});

function Face({ mood, brow, beard }: { mood: Mood; brow: string; beard: boolean }) {
  const line = { fill: "none", stroke: INK, strokeWidth: 2.8, strokeLinecap: "round" };
  const brows = { think: "M42 43 q6 -5 12 -1 M66 40 q6 -4 12 1", panic: "M42 41 q6 -5 11 -3 M67 38 q6 -2 11 3", sad: "M42 46 q5 -5 11 -5 M67 41 q6 0 11 5" } as Record<string, string>;
  return <g>
    <path d={brows[mood] ?? "M42 45 q6 -4 12 -1 M66 44 q6 -3 12 1"} {...line} stroke={brow} strokeWidth="3.2" />
    {mood === "win"
      ? <path d="M43 56 q5 -7 10 0 M67 56 q5 -7 10 0" {...line} strokeWidth="3.2" />
      : mood === "panic"
        ? <g><circle cx="48" cy="55" r="6.5" fill="#fff" /><circle cx="72" cy="55" r="6.5" fill="#fff" /><circle cx="48" cy="55" r="2.3" fill={INK} /><circle cx="72" cy="55" r="2.3" fill={INK} /></g>
        : <g className="av-eyes" fill={INK}>
          <ellipse cx={mood === "think" ? 50 : 48} cy={mood === "think" ? 53 : 55} rx="3.3" ry="4.3" /><ellipse cx={mood === "think" ? 74 : 72} cy={mood === "think" ? 53 : 55} rx="3.3" ry="4.3" />
        </g>}
    <path d="M59 58 q4 6 -1 7" {...line} strokeWidth="2" opacity=".5" />
    {mood === "win" ? <path d="M48 69 q12 3 24 0 q-2 11 -12 11 q-10 0 -12 -11Z" fill="#7c1f2b" stroke={INK} strokeWidth="1.5" />
      : mood === "panic" ? <path d="M50 75 q3 -5 6.5 -1 q3.5 4 7 0 q3.5 -4 6.5 1" {...line} />
        : mood === "sad" ? <path d="M52 77 q8 -7 16 0" {...line} />
          : mood === "think" ? <path d="M54 75 q7 -2 12 -1" {...line} />
            : <path d={beard ? "M53 74 q7 4 14 0" : "M51 73 q9 6 18 0"} {...line} stroke={beard ? "#f3d9cc" : INK} />}
  </g>;
}

function HairBack({ kind, hair, dark }: { kind: Look["hair"]; hair: string; dark: string }) {
  if (kind === "crespo") return <g fill={hair}><circle cx="60" cy="40" r="35" /><circle cx="32" cy="48" r="13" /><circle cx="88" cy="48" r="13" /></g>;
  if (kind === "cachos") return <g fill={hair}>
    {[[34, 34, 14], [60, 24, 17], [86, 34, 14], [27, 52, 12], [93, 52, 12], [28, 70, 12], [92, 70, 12], [34, 85, 10], [86, 85, 10]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
  </g>;
  if (kind === "trancas") return <g>{[26, 33, 87, 94].map((x, i) => <g key={x}>
    {[0, 1, 2, 3, 4, 5].map((n) => <ellipse key={n} cx={x + (i < 2 ? -n * 0.5 : n * 0.5)} cy={42 + n * 8.5} rx="4.6" ry="5.4" fill={n % 2 ? dark : hair} stroke={hair} strokeWidth="1.4" />)}
    <circle cx={x + (i < 2 ? -3 : 3)} cy="93" r="3.2" fill="#e8b923" />
  </g>)}</g>;
  return null;
}

function HairFront({ kind, hair, dark, cap }: { kind: Look["hair"]; hair: string; dark: string; cap: boolean }) {
  if (kind === "careca") return <path d="M46 32 q8 -5 16 -4" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".45" />;
  if (kind === "trancas") return <g>
    <path d="M32 50 C29 28 44 17 60 17 C76 17 91 28 88 50 C84 40 78 35 60 34 C42 35 36 40 32 50Z" fill={hair} />
    <path d="M42 37 C42 28 46 22 50 19 M51 35 C51 27 54 21 56 18 M60 34 V17 M69 35 C69 27 66 21 64 18 M78 37 C78 28 74 22 70 19" fill="none" stroke={dark} strokeWidth="1.8" strokeLinecap="round" />
  </g>;
  // Tranças nagô: curtas, rentes à cabeça, com as laterais raspadas.
  if (kind === "nago") return <g>
    <path d="M34 53 C32 38 35 29 41 25 L79 25 C85 29 88 38 86 53 L83 53 C83 44 81 39 78 36 L42 36 C39 39 37 44 37 53Z" fill={hair} opacity=".55" />
    <path d="M37 40 C36 26 46 18 60 18 C74 18 84 26 83 40 C78 35 70 33 60 33 C50 33 42 35 37 40Z" fill={hair} />
    <path d="M44 34 C44 28 47 24 51 21 M52 32 C52 27 54 23 56 20 M60 32 V19 M68 32 C68 27 66 23 64 20 M76 34 C76 28 73 24 69 21" fill="none" stroke={dark} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.6 2" />
  </g>;
  if (cap) return <path d="M32 54 C31 44 33 40 36 36 L40 40 C38 46 37 50 36 56Z M88 54 C89 44 87 40 84 36 L80 40 C82 46 83 50 84 56Z" fill={hair} />;
  if (kind === "cachos") return <g fill={hair}>{[[42, 32, 9], [54, 27, 9], [67, 27, 9], [79, 33, 9], [35, 42, 7], [85, 42, 7]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
    <path d="M40 31 q5 -6 9 0 M62 25 q6 -5 9 1" fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round" /></g>;
  if (kind === "crespo") return <path d="M34 48 C34 34 42 29 60 29 C78 29 86 34 86 48 C92 26 78 14 60 14 C42 14 28 26 34 48Z" fill={hair} />;
  return <g><path d="M32 53 C28 26 44 16 63 17 C82 18 92 32 88 53 C86 43 80 37 74 34 C62 41 46 41 40 38 C36 42 34 47 32 53Z" fill={hair} />
    <path d="M44 30 C54 31 66 29 74 24" fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round" /></g>;
}

function Outfit({ kind, cloth, dark, skin }: { kind: Look["outfit"]; cloth: string; dark: string; skin: string }) {
  const body = "M12 126 C12 100 32 90 60 90 C88 90 108 100 108 126Z";
  if (kind === "moletom") return <g><path d={body} fill={cloth} /><path d="M36 96 C40 84 80 84 84 96 C80 110 70 114 60 114 C50 114 40 110 36 96Z" fill={dark} />
    <path d="M47 90 q13 12 26 0 v6 q-13 12 -26 0Z" fill={skin} /><path d="M52 110 v11 M68 110 v11" stroke="#f4efe4" strokeWidth="2.4" strokeLinecap="round" /></g>;
  if (kind === "jaqueta") return <g><path d={body} fill={cloth} /><path d="M46 91 L60 126 L74 91Z" fill="#f4efe4" /><path d="M46 91 L38 99 L55 121Z M74 91 L82 99 L65 121Z" fill={dark} /><path d="M52 91 q8 7 16 0Z" fill={skin} /></g>;
  if (kind === "suspensorio") return <g><path d={body} fill="#f4efe4" /><path d="M34 95 L40 126 M86 95 L80 126" stroke={cloth} strokeWidth="8" /><path d="M46 91 L60 101 L74 91 L78 98 L62 108 H58 L42 98Z" fill="#ddd5c4" /><path d="M60 106 v20" stroke="#cfc6b2" strokeWidth="2" /></g>;
  return <g><path d={body} fill={cloth} /><path d="M45 91 q15 17 30 0" fill={skin} stroke={dark} strokeWidth="4" /></g>;
}
