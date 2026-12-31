import type { Arm, Play } from "./regras.ts";

/** Uma peça na mesa. Medidas em larguras de peça (a peça tem 1 por 2). */
export interface Spot { x: number; y: number; /** Direção da corrente: 0 direita, 90 baixo, 180 esquerda, 270 cima. */ dir: number; cross: boolean }
interface Tip { x: number; y: number; dir: number; double: boolean; /** Peças seguidas nesta direção. */ run: number }
interface Rect { x0: number; y0: number; x1: number; y1: number }

const STEP: Record<number, [number, number]> = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] };
const START: Record<Exclude<Arm, "raiz">, number> = { d: 0, e: 180, c: 270, b: 90 };
/** Limites da mesa, folga entre peças e se vale dobrar em um camburão. Do mais bonito ao mais apertado. */
const TRIES: [number, number, number, boolean][] = [
  [10, 5.6, 0.45, false], [11, 6.6, 0.45, false], [11, 6.6, 0.45, true], [12.5, 7.5, 0.45, true], [12.5, 7.5, 0, true],
  [15, 9, 0.45, true], [15, 9, 0, true], [19, 12, 0, true], [40, 40, 0, true],
];

function rectOf(s: Spot): Rect {
  const along = s.cross ? 0.5 : 1, across = s.cross ? 1 : 0.5, flat = s.dir % 180 === 0;
  const w = flat ? along : across, h = flat ? across : along;
  return { x0: s.x - w, x1: s.x + w, y0: s.y - h, y1: s.y + h };
}
const hits = (a: Rect, b: Rect, gap: number) => a.x0 < b.x1 + gap - 1e-6 && b.x0 < a.x1 + gap - 1e-6 && a.y0 < b.y1 + gap - 1e-6 && b.y0 < a.y1 + gap - 1e-6;

/**
 * Monta a corrente dobrando antes da borda, sem encostar nela mesma. Só depende
 * da ordem das jogadas, então as peças que já estão na mesa nunca mudam de lugar.
 */
export function layout(plays: readonly Play[]): Spot[] {
  const spots: Spot[] = [], rects: Rect[] = [];
  const tips = new Map<Arm, Tip>(), lastIndex = new Map<Arm, number>();
  const put = (s: Spot) => { spots.push(s); rects.push(rectOf(s)); };

  for (const p of plays) {
    const double = p.inner === p.outer;
    if (p.arm === "raiz") {
      put({ x: 0, y: 0, dir: 0, cross: double });
      for (const arm of ["d", "e", "c", "b"] as const) {
        const dir = START[arm], [dx, dy] = STEP[dir], reach = dx ? (double ? 0.5 : 1) : double ? 1 : 0.5;
        tips.set(arm, { x: dx * reach, y: dy * reach, dir, double, run: 2 });
        lastIndex.set(arm, 0);
      }
      continue;
    }
    const tip = tips.get(p.arm)!, before = lastIndex.get(p.arm)!;
    // Guarda um espaço na frente das outras pontas, para nenhuma ficar presa.
    let reserved: Rect[] = [];
    const spinner = plays[0].inner === plays[0].outer;
    const free = (s: Spot, gap: number, w: number, h: number): boolean => {
      const r = rectOf(s);
      return Math.abs(r.x0) <= w && Math.abs(r.x1) <= w && Math.abs(r.y0) <= h && Math.abs(r.y1) <= h &&
        rects.every((o, i) => !hits(r, o, i === before ? 0 : gap)) && !reserved.some((o) => hits(r, o, 0));
    };
    const straight = (t: Tip, dbl: boolean): Spot => {
      const [dx, dy] = STEP[t.dir], k = dbl ? 0.5 : 1;
      return { x: t.x + dx * k, y: t.y + dy * k, dir: t.dir, cross: dbl };
    };
    const turned = (t: Tip, dir: number): Spot => {
      const [dx, dy] = STEP[t.dir], [ex, ey] = STEP[dir];
      return { x: t.x + dx * 0.5 + ex * 0.5, y: t.y + dy * 0.5 + ey * 0.5, dir, cross: false };
    };
    const tipOf = (s: Spot): Tip => {
      const [dx, dy] = STEP[s.dir], k = s.cross ? 0.5 : 1;
      return { x: s.x + dx * k, y: s.y + dy * k, dir: s.dir, double: s.cross, run: s.dir === tip.dir ? tip.run + 1 : 1 };
    };
    /** Quantas peças retas ainda cabem depois desta. */
    const room = (s: Spot, gap: number, w: number, h: number): number => {
      let t = tipOf(s), n = 0;
      while (n < 8) {
        const next = straight(t, false), r = rectOf(next);
        if (Math.abs(r.x0) > w || Math.abs(r.x1) > w || Math.abs(r.y0) > h || Math.abs(r.y1) > h) break;
        if (rects.some((o, i) => i !== before && hits(r, o, gap)) || reserved.some((o) => hits(r, o, 0))) break;
        t = tipOf(next);
        n++;
      }
      return n;
    };
    const others: Rect[] = [...tips].filter(([arm]) => arm !== p.arm && (spinner || arm === "d" || arm === "e")).flatMap(([, t]) => {
      const one = straight(t, false), two = straight(tipOf(one), false);
      return [rectOf(one), rectOf(two)];
    });
    let chosen: Spot | null = null;
    // Primeiro procura um caminho com espaço para continuar; só depois aceita um aperto.
    search: for (const need of [3, 1, 0]) for (const [w, h, gap, loose] of TRIES) {
      reserved = need ? others : [];
      const ahead = straight(tip, double), aheadOk = free(ahead, gap, w, h);
      // Dobrar logo depois de um camburão, ou com um camburão, fica torto: segue reto se der.
      // Subindo ou descendo, anda duas peças antes de dobrar: a fileira de volta não encosta na de cima.
      const short = tip.dir % 180 !== 0 && tip.run < 2;
      const canTurn = loose || (!double && !tip.double && !short);
      if (aheadOk && room(ahead, gap, w, h) >= (canTurn ? need : short ? 0 : Math.min(need, 1))) { chosen = ahead; break search; }
      if (canTurn) {
        const options = [90, 270].map((q) => turned(tip, (tip.dir + q) % 360)).filter((s) => free(s, gap, w, h))
          .map((s) => ({ s, n: room(s, gap, w, h) })).sort((a, b) => b.n - a.n);
        if (options[0] && options[0].n >= need) { chosen = options[0].s; break search; }
      }
    }
    const s = chosen ?? straight(tip, double);
    put(s);
    tips.set(p.arm, tipOf(s));
    lastIndex.set(p.arm, spots.length - 1);
  }
  return spots;
}

export function boundsOf(spots: readonly Spot[]): Rect {
  const all = spots.map(rectOf);
  return all.reduce((a, r) => ({ x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1) }), { x0: 0, y0: 0, x1: 0, y1: 0 });
}
export const overlaps = (spots: readonly Spot[]): number => {
  const r = spots.map(rectOf);
  let n = 0;
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (hits(r[i], r[j], -0.02)) n++;
  return n;
};
