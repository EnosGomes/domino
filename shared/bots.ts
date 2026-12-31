import type { Partida } from "./partida.ts";
import { endsOf, handPips, isDouble, makePlay, movesFor, pips, shuffle, TILES, type BotLevel, type Config, type Move, type Play, type Rng } from "./regras.ts";

/**
 * O que um bot enxerga: a própria mão, a mesa, quantas peças cada um tem e os
 * números que alguém já mostrou que não tem. Nunca as mãos dos outros nem o monte.
 */
export interface Seen { cfg: Config; seat: number; hand: number[]; plays: Play[]; counts: number[]; voids: number[][]; must: number | null; pile: number; scores: number[] }
export function seenBy(game: Partida, seat: number): Seen {
  const s = game.s;
  return { cfg: s.cfg, seat, hand: [...s.hands[seat]], plays: s.plays, counts: s.hands.map((h) => h.length), voids: s.voids, must: s.must, pile: s.pile.length, scores: s.scores };
}

const REACTION: Record<BotLevel, [number, number]> = { facil: [2200, 4200], medio: [1700, 3400], dificil: [1400, 2900] };
/** Ritmo dos bots. Os testes diminuem para não esperar. */
export const PACE = { scale: 1 };
const NOISE: Record<BotLevel, number> = { facil: 0, medio: 2, dificil: 0.2 };

/** Nota de uma jogada: livra peso, guarda variedade, atrapalha rival e ajuda parceiro. */
function grade(v: Seen, m: Move, eye: number): number {
  const rest = v.hand.filter((t) => t !== m.tile);
  if (!rest.length) return 1000;
  const p = makePlay(v.plays, v.cfg.mode, m, v.seat), plays = [...v.plays, p], ends = endsOf(plays, v.cfg.mode), n = v.counts.length;
  let g = pips(m.tile) * 0.12 + (isDouble(m.tile) ? 1.3 : 0) + p.pts * eye;
  const values = [...new Set(ends.map((e) => e.value))];
  for (const x of values) g += rest.filter((t) => TILES[t].includes(x)).length * 0.55;
  if (!rest.some((t) => values.some((x) => TILES[t].includes(x)))) g -= 1.5;
  for (let k = 1; k < n; k++) {
    const other = (v.seat + k) % n, mate = v.cfg.teams && other % 2 === v.seat % 2, near = k === 1 ? 1 : 0.5;
    const shut = values.every((x) => v.voids[other].includes(x)), some = values.filter((x) => v.voids[other].includes(x)).length;
    g += (mate ? -1 : 1) * near * ((shut ? 2.2 : 0) + some * 0.7);
  }
  return g;
}

/** Sorteia mãos que combinam com o que já se sabe. */
function guess(v: Seen, rng: Rng): number[][] {
  const known = new Set([...v.hand, ...v.plays.map((p) => p.tile)]);
  const free = shuffle(TILES.map((_, i) => i).filter((t) => !known.has(t)), rng), hands: number[][] = v.counts.map(() => []);
  hands[v.seat] = [...v.hand];
  const order = v.counts.map((_, i) => i).filter((i) => i !== v.seat).sort((a, b) => v.voids[b].length - v.voids[a].length);
  for (const i of order) for (let k = 0; k < v.counts[i]; k++) {
    let at = free.findIndex((t) => !TILES[t].some((x) => v.voids[i].includes(x)));
    if (at < 0) at = 0;
    hands[i].push(free.splice(at, 1)[0]);
  }
  hands.push(free);
  return hands;
}

/** Joga a rodada até o fim com as mãos sorteadas e devolve o resultado para o meu lado. */
function rollout(v: Seen, first: Move, rng: Rng): number {
  const hands = guess(v, rng), pile = hands.pop()!, n = hands.length, { mode, teams } = v.cfg, side = (i: number) => (teams ? i % 2 : i), mine = side(v.seat);
  let plays = [...v.plays], seat = v.seat, gain = 0, stuck = 0, move: Move | undefined = first;
  for (let step = 0; step < 90; step++) {
    if (!move) {
      let opts = movesFor(hands[seat], plays, mode, null);
      while (!opts.length && pile.length) { hands[seat].push(pile.pop()!); opts = movesFor(hands[seat], plays, mode, null); }
      if (opts.length) {
        let best = -1;
        for (const o of opts) {
          const score = pips(o.tile) + (isDouble(o.tile) ? 5 : 0) + rng() * 6 + (mode === "cinco" ? makePlay(plays, mode, o, seat).pts * 1.2 : 0);
          if (score > best) { best = score; move = o; }
        }
      }
    }
    if (move) {
      const m: Move = move, p = makePlay(plays, mode, m, seat);
      plays = [...plays, p];
      hands[seat] = hands[seat].filter((t) => t !== m.tile);
      gain += side(seat) === mine ? p.pts : -p.pts;
      stuck = 0;
      if (!hands[seat].length) {
        const others = hands.reduce((s, h, i) => s + (side(i) !== side(seat) ? handPips(h) : 0), 0);
        const prize = mode === "cinco" ? others : 25;
        return gain + (side(seat) === mine ? prize : -prize);
      }
    } else if (++stuck >= n) break;
    move = undefined;
    seat = (seat + 1) % n;
  }
  const sums = Array.from({ length: teams ? 2 : n }, (_, k) => hands.reduce((s, h, i) => s + (side(i) === k ? handPips(h) : 0), 0));
  const low = Math.min(...sums), prize = mode === "cinco" ? sums.reduce((a, b) => a + b, 0) - 2 * low : 25;
  return sums.filter((x) => x === low).length > 1 ? gain : gain + (sums[mine] === low ? prize : -prize);
}

export function chooseMove(v: Seen, level: BotLevel, rng: Rng = Math.random): Move | null {
  const moves = movesFor(v.hand, v.plays, v.cfg.mode, v.must);
  if (moves.length < 2) return moves[0] ?? null;
  // Fácil: joga a primeira que servir, como quem está aprendendo.
  if (level === "facil") return moves[Math.floor(rng() * moves.length)];
  const graded = moves.map((m) => ({ m, g: grade(v, m, level === "medio" ? 0.12 : 0.45) + rng() * NOISE[level] })).sort((a, b) => b.g - a.g);
  if (level === "medio" || graded[0].g >= 1000) return graded[0].m;
  // Difícil: imagina várias mãos possíveis e joga cada opção até o fim.
  const few = graded.slice(0, 5).map((x) => ({ ...x, sum: x.g * 8 }));
  for (let k = 0; k < 36; k++) for (const x of few) x.sum += rollout(v, x.m, rng);
  return few.sort((a, b) => b.sum - a.sum)[0].m;
}

/** Joga por um lugar da mesa, com tempo de gente para pensar. */
export class Bot {
  readonly seat: number;
  level: BotLevel;
  private rng: Rng;
  private stamp = "";
  private at = 0;
  constructor(seat: number, level: BotLevel, rng: Rng = Math.random) { this.seat = seat; this.level = level; this.rng = rng; }

  tick(game: Partida, now: number): void {
    const s = game.s;
    if (s.pausedAt !== null || s.phase !== "turn" || s.turn !== this.seat) return;
    const stamp = `${s.turnNo}:${s.hands[this.seat].length}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp;
      const [min, max] = REACTION[this.level];
      const easy = game.mustDraw || game.moves.length === 1;
      this.at = now + PACE.scale * (easy ? 900 + this.rng() * 700 : min + this.rng() * (max - min));
      if (s.deadline !== null) this.at = Math.min(this.at, s.deadline - 400);
      return;
    }
    if (now < this.at) return;
    if (game.mustDraw) { game.draw(this.seat, now); return; }
    const m = chooseMove(seenBy(game, this.seat), this.level, this.rng);
    if (m) game.play(this.seat, m.tile, m.arm, now);
  }
}
