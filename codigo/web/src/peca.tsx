import { memo } from "react";
import { TILES } from "../../shared/regras.ts";

interface Art { face: string; line: string; pip: string; side: string; back: string; backInk: string; glyph?: "bola" | "flor" | "estrela" | "bandeira" | "futebol" | "fruta" | "planeta"; deco?: "madeira" | "praia" | "gramado" | "azulejo" | "ceu" | "neon" }
const ART: Record<string, Art> = {
  branco: { face: "url(#pBranco)", line: "#b9ae98", pip: "#1c1917", side: "#cfc6b2", back: "#1e5b78", backInk: "#8fc3d6" },
  preto: { face: "url(#pPreto)", line: "#6b6660", pip: "#f7f2e6", side: "#12100f", back: "#2a2624", backInk: "#8d857c" },
  azul: { face: "#1f62c9", line: "#8db6f5", pip: "#fff", side: "#123f86", back: "#123f86", backInk: "#6fa1ee" },
  vermelho: { face: "#cf2a2a", line: "#f5a29a", pip: "#fff", side: "#871616", back: "#871616", backInk: "#ee8178" },
  verde: { face: "#1c8650", line: "#8fdcb1", pip: "#fff", side: "#0f5531", back: "#0f5531", backInk: "#62bd8c" },
  rosa: { face: "#f58fb8", line: "#fff", pip: "#6b1238", side: "#c4588a", back: "#c4588a", backInk: "#ffd3e4" },
  dourado: { face: "url(#pOuro)", line: "#8a5b06", pip: "#4a2c02", side: "#a8740c", back: "url(#pOuro)", backInk: "#8a5b06" },
  neon: { face: "#10101f", line: "#29e6ff", pip: "#ff3fb4", side: "#05050d", back: "#10101f", backInk: "#29e6ff", deco: "neon" },
  madeira: { face: "#b97a3f", line: "#6d4019", pip: "#3b1f0b", side: "#7d4c22", back: "#8d5727", backInk: "#c98f57", deco: "madeira" },
  praia: { face: "#f7dfa8", line: "#2a9bb5", pip: "#e4572e", side: "#d5b06a", back: "#2a9bb5", backInk: "#a7e1ec", glyph: "estrela", deco: "praia" },
  saojoao: { face: "#1d2a63", line: "#ffcf40", pip: "#ffcf40", side: "#10183f", back: "#c2321f", backInk: "#ffcf40", glyph: "bandeira", deco: "ceu" },
  futebol: { face: "#2f9447", line: "#fff", pip: "#fff", side: "#1c6430", back: "#1c6430", backInk: "#a6dcb2", glyph: "futebol", deco: "gramado" },
  frutas: { face: "#fff8e6", line: "#7bb661", pip: "#d6341f", side: "#d8cba6", back: "#7bb661", backInk: "#dff2d3", glyph: "fruta" },
  azulejo: { face: "#fdfefe", line: "#1d4fa0", pip: "#1d4fa0", side: "#b8c7dc", back: "#1d4fa0", backInk: "#dfe9f7", glyph: "flor", deco: "azulejo" },
  espaco: { face: "#1b1240", line: "#8a78e0", pip: "#ffd166", side: "#0c0722", back: "#0c0722", backInk: "#8a78e0", glyph: "planeta", deco: "ceu" },
};
const art = (id: string): Art => ART[id] ?? ART.branco;
export const sideColor = (id: string): string => art(id).side;
/** A linha fina entre duas peças encostadas. */
export const edgeColor = (id: string): string => `#${art(id).side.slice(1).match(/../g)!.map((h) => Math.round(parseInt(h, 16) * 0.62).toString(16).padStart(2, "0")).join("")}`;

/** Degradês usados pelas peças. Entra uma vez só na página. */
export function PecaDefs() {
  return <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><defs>
    <linearGradient id="pBranco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fffdf6" /><stop offset="1" stopColor="#ece4d2" /></linearGradient>
    <linearGradient id="pPreto" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3a3532" /><stop offset="1" stopColor="#1b1816" /></linearGradient>
    <linearGradient id="pOuro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe58a" /><stop offset=".45" stopColor="#f0b526" /><stop offset=".6" stopColor="#ffe99b" /><stop offset="1" stopColor="#c98a12" /></linearGradient>
  </defs></svg>;
}

const G = [24, 50, 76];
const SPOTS: [number, number][][] = [
  [], [[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
];
const star = (x: number, y: number, R: number, r: number, n = 5): string => Array.from({ length: n * 2 }, (_, i) => {
  const a = (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r : R;
  return `${(x + Math.cos(a) * q).toFixed(1)},${(y + Math.sin(a) * q).toFixed(1)}`;
}).join(" ");
const FLAGS = ["#ffcf40", "#ff5a3c", "#5fd38a", "#6cc4ff", "#ff8fc0", "#fff"];
const PLANETS = ["#ffd166", "#ff7a5c", "#6cd0ff", "#9be564", "#f78fd0", "#ffb03b"];

function Pip({ a, x, y, value, i }: { a: Art; x: number; y: number; value: number; i: number }) {
  switch (a.glyph) {
    case "estrela": return <polygon points={star(x, y, 13, 6)} fill={a.pip} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />;
    case "flor": return <g fill={a.pip}>{[[0, -6], [6, 0], [0, 6], [-6, 0]].map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={x + dx} cy={y + dy} r="5.5" />)}<circle cx={x} cy={y} r="3" fill="#fff" /></g>;
    case "bandeira": return <path d={`M${x - 9} ${y - 11}h18v23l-9 -7l-9 7z`} fill={FLAGS[(value + i) % 6]} />;
    case "futebol": return <g><circle cx={x} cy={y} r="11.5" fill="#fff" /><polygon points={star(x, y, 5.4, 4.4)} fill="#17231a" />{[0, 1, 2, 3, 4].map((k) => { const t = (k * 72 - 90) * Math.PI / 180; return <circle key={k} cx={x + Math.cos(t) * 10} cy={y + Math.sin(t) * 10} r="2.1" fill="#17231a" />; })}</g>;
    case "planeta": return <g><circle cx={x} cy={y} r="9" fill={PLANETS[value - 1]} /><ellipse cx={x} cy={y} rx="14" ry="4" fill="none" stroke="#fff" strokeWidth="1.8" transform={`rotate(-22 ${x} ${y})`} opacity=".85" /></g>;
    case "fruta": return <Fruta kind={value} x={x} y={y} />;
    default: return <g><circle cx={x} cy={y} r="10" fill={a.pip} />{a.deco !== "neon" && <circle cx={x - 2.5} cy={y - 3} r="2.6" fill="#fff" opacity=".18" />}</g>;
  }
}
/** Cada número tem a sua fruta. */
function Fruta({ kind, x, y }: { kind: number; x: number; y: number }) {
  const leaf = <path d={`M${x} ${y - 8}q6 -7 10 -3q-4 5 -10 3z`} fill="#3f8f3a" />;
  switch (kind) {
    case 1: return <g><path d={`M${x - 14} ${y - 6}a14 14 0 0 0 28 0z`} fill="#2f8f46" /><path d={`M${x - 10.5} ${y - 6}a10.5 10.5 0 0 0 21 0z`} fill="#ef4136" /><circle cx={x - 4} cy={y - 2} r="1.2" /><circle cx={x + 4} cy={y - 2} r="1.2" /><circle cx={x} cy={y + 1} r="1.2" /></g>;
    case 2: return <g><circle cx={x} cy={y + 1} r="10.5" fill="#f58a1f" />{leaf}</g>;
    case 3: return <g fill="#7b3fa0">{[[-5, -4], [5, -4], [0, -4], [-3, 2], [3, 2], [0, 8]].map(([a, b]) => <circle key={`${a}${b}`} cx={x + a} cy={y + b} r="4.6" />)}{leaf}</g>;
    case 4: return <g><path d={`M${x} ${y + 12}q-14 -8 -10 -17q10 -5 20 0q4 9 -10 17z`} fill="#e23a48" /><path d={`M${x - 8} ${y - 7}l8 4l8 -4l-3 -4h-10z`} fill="#3f8f3a" /></g>;
    case 5: return <g><ellipse cx={x} cy={y + 1} rx="11" ry="9" fill="#ffd22e" stroke="#e0a800" strokeWidth="1.2" />{leaf}</g>;
    default: return <g><path d={`M${x} ${y - 5}q-11 -6 -11 5q1 11 11 10q10 1 11 -10q0 -11 -11 -5z`} fill="#c8202f" />{leaf}</g>;
  }
}
function Deco({ a }: { a: Art }) {
  switch (a.deco) {
    case "madeira": return <g fill="none" stroke="#8d5727" strokeWidth="2" opacity=".55"><path d="M12 4q8 60 -2 110t6 82M34 2q-8 70 4 120t-6 76M66 2q10 60 0 110t6 86M88 4q-8 70 2 110t-4 80" /></g>;
    case "praia": return <g fill="none" stroke="#2a9bb5" strokeWidth="4" opacity=".4"><path d="M4 188q12 -9 23 0t23 0t23 0t23 0" /><path d="M4 178q12 -9 23 0t23 0t23 0t23 0" opacity=".6" /></g>;
    case "gramado": return <g fill="#fff" opacity=".09"><rect x="3" y="3" width="94" height="32" /><rect x="3" y="67" width="94" height="33" /><rect x="3" y="133" width="94" height="33" /></g>;
    case "azulejo": return <g fill="none" stroke="#1d4fa0" strokeWidth="2"><rect x="7" y="7" width="86" height="186" rx="6" />{[[7, 7, 0], [93, 7, 90], [93, 193, 180], [7, 193, 270]].map(([x, y, r]) => <path key={r} d="M0 14q14 0 14 -14M0 8q8 0 8 -8" transform={`translate(${x} ${y}) rotate(${r})`} />)}</g>;
    case "ceu": return <g fill="#fff" opacity=".6">{[[12, 40], [88, 12], [38, 66], [90, 72], [10, 118], [62, 112], [88, 150], [36, 162], [14, 190], [66, 188]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" />)}</g>;
    case "neon": return <rect x="6" y="6" width="88" height="188" rx="10" fill="none" stroke="#29e6ff" strokeWidth="2" opacity=".6" />;
    default: return null;
  }
}

/** Uma peça em pé: `a` em cima e `b` embaixo. */
export const Peca = memo(function Peca({ a, b, skin, label = true }: { a: number; b: number; skin: string; label?: boolean }) {
  const t = art(skin);
  return <svg className="peca" viewBox="0 0 100 200" role={label ? "img" : undefined} aria-label={label ? `Peça ${a} e ${b}` : undefined} aria-hidden={label ? undefined : true}>
    <rect x="1.5" y="1.5" width="97" height="197" rx="13" fill={t.face} stroke={t.side} strokeWidth="3" />
    <Deco a={t} />
    <path d="M14 100H86" stroke={t.line} strokeWidth="4" strokeLinecap="round" />
    <circle cx="50" cy="100" r="5" fill={t.line} />
    {[a, b].map((v, h) => SPOTS[v].map(([c, r], i) => <Pip key={`${h}${i}`} a={t} x={G[c]} y={G[r] + h * 100} value={v} i={i} />))}
  </svg>;
});
export const PecaId = ({ id, skin }: { id: number; skin: string }) => <Peca a={TILES[id][0]} b={TILES[id][1]} skin={skin} />;
export const Costas = memo(function Costas({ skin }: { skin: string }) {
  const t = art(skin);
  return <svg className="peca" viewBox="0 0 100 200" aria-hidden="true"><rect x="1.5" y="1.5" width="97" height="197" rx="13" fill={t.back} stroke={t.side} strokeWidth="3" />
    <g fill="none" stroke={t.backInk} strokeWidth="3"><rect x="13" y="13" width="74" height="174" rx="7" /><path d="M50 62L76 100L50 138L24 100Z" /></g><circle cx="50" cy="100" r="8" fill={t.backInk} /></svg>;
});
