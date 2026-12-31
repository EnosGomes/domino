// Regras do dominó. Sem relógio, rede ou tela: quem chama informa o horário.

export type Mode = "normal" | "cinco";
export type BotLevel = "facil" | "medio" | "dificil";
export type Arm = "raiz" | "d" | "e" | "c" | "b"; // direita, esquerda, cima, baixo
export type Rng = () => number;

/** As 28 peças. O número da peça é a posição nesta lista. */
export const TILES: readonly (readonly [number, number])[] = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, k) => [a, a + k] as const)).flat();
export const tileId = (a: number, b: number): number => TILES.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b));
export const isDouble = (t: number): boolean => TILES[t][0] === TILES[t][1];
export const pips = (t: number): number => TILES[t][0] + TILES[t][1];
export const handPips = (hand: readonly number[]): number => hand.reduce((n, t) => n + pips(t), 0);
export const round5 = (n: number): number => Math.round(n / 5) * 5;

export interface Config {
  mode: Mode;
  /** Duplas: lugares 0 e 2 contra 1 e 3. Só com 4 jogadores. */
  teams: boolean;
  target: number;
  /** Segundos por jogada. 0 desliga o tempo. */
  turnSec: number;
}
export const TARGETS: Record<Mode, { list: number[]; standard: number }> = {
  normal: { list: [3, 5, 7], standard: 5 },
  cinco: { list: [50, 100, 125, 150], standard: 100 },
};

/** `inner` encosta na corrente e `outer` fica livre. Na raiz, `inner` é a ponta esquerda. */
export interface Play { tile: number; seat: number; arm: Arm; inner: number; outer: number; pts: number }
export interface End { arm: Arm; value: number; double: boolean }
export interface Move { tile: number; arm: Arm }

const lastOf = (plays: readonly Play[], arm: Arm): Play | undefined => {
  for (let i = plays.length - 1; i >= 0; i--) if (plays[i].arm === arm) return plays[i];
  return undefined;
};

/** Pontas livres da mesa. No modo de 5, a primeira peça dobrada abre também para cima e para baixo. */
export function endsOf(plays: readonly Play[], mode: Mode): End[] {
  const root = plays[0];
  if (!root) return [];
  const end = (arm: Arm, free: number): End => {
    const p = lastOf(plays, arm);
    return { arm, value: p ? p.outer : free, double: p ? p.inner === p.outer : root.inner === root.outer };
  };
  const list = [end("d", root.outer), end("e", root.inner)];
  if (mode === "cinco" && root.inner === root.outer && lastOf(plays, "d") && lastOf(plays, "e")) {
    list.push(end("c", root.outer), end("b", root.outer));
  }
  return list;
}

/** Soma das pontas, usada no modo de 5. Peça dobrada na ponta conta os dois lados. */
export function tableSum(plays: readonly Play[]): number {
  const root = plays[0];
  if (!root) return 0;
  const dbl = root.inner === root.outer;
  let sum = 0;
  const arms: Arm[] = ["d", "e", "c", "b"];
  for (const arm of arms) {
    const p = lastOf(plays, arm);
    if (p) sum += p.inner === p.outer ? p.outer * 2 : p.outer;
    else if (!dbl && arm === "d") sum += root.outer;
    else if (!dbl && arm === "e") sum += root.inner;
  }
  if (dbl && !(lastOf(plays, "d") && lastOf(plays, "e"))) sum += root.outer * 2;
  return sum;
}

export function movesFor(hand: readonly number[], plays: readonly Play[], mode: Mode, must: number | null): Move[] {
  if (!plays.length) return hand.filter((t) => must === null || t === must).map((tile) => ({ tile, arm: "raiz" as const }));
  const ends = endsOf(plays, mode);
  return hand.flatMap((tile) => ends.filter((e) => TILES[tile].includes(e.value)).map((e) => ({ tile, arm: e.arm })));
}

export function makePlay(plays: readonly Play[], mode: Mode, move: Move, seat: number): Play {
  const [a, b] = TILES[move.tile];
  const end = endsOf(plays, mode).find((e) => e.arm === move.arm);
  const p: Play = !end ? { tile: move.tile, seat, arm: "raiz", inner: a, outer: b, pts: 0 }
    : { tile: move.tile, seat, arm: move.arm, inner: end.value, outer: a === end.value ? b : a, pts: 0 };
  if (mode === "cinco") {
    const sum = tableSum([...plays, p]);
    if (sum > 0 && sum % 5 === 0) p.pts = sum;
  }
  return p;
}

/** Todos os lugares onde esta peça cabe. Quem escolhe entre eles é sempre o jogador, mesmo com números iguais. */
export function choicesFor(tile: number, hand: readonly number[], plays: readonly Play[], mode: Mode, must: number | null): (Move & { value: number })[] {
  const ends = endsOf(plays, mode);
  return movesFor(hand, plays, mode, must).filter((m) => m.tile === tile).map((m) => ({ ...m, value: ends.find((e) => e.arm === m.arm)?.value ?? -1 }));
}

export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
