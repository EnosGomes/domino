import {
  endsOf, handPips, isDouble, makePlay, movesFor, pips, round5, shuffle, TILES,
  type Arm, type Config, type Move, type Play, type Rng,
} from "./regras.ts";

export const TIMES = { deal: 3400, settle: 1000, pass: 1900, round: 9000 };

/** embaralhando, vez, peça assentando, passou, fim da rodada, fim da partida */
export type Phase = "deal" | "turn" | "settle" | "pass" | "round" | "over";
export interface Stats { rounds: number; passes: number; draws: number; pts: number }
export interface RoundEnd {
  kind: "batida" | "fechado" | "alvo";
  /** Lado que ganhou, ou null no empate do jogo fechado. */
  side: number | null;
  seat: number | null;
  pts: number;
  left: number[];
}
export type Happened =
  | { type: "play"; seat: number; tile: number; pts: number }
  | { type: "draw"; seat: number }
  | { type: "pass"; seat: number }
  | null;

/** Só dados simples: dá para copiar com structuredClone e voltar uma jogada no treino. */
export interface State {
  cfg: Config;
  seats: number;
  phase: Phase;
  round: number;
  turn: number;
  turnNo: number;
  starter: number;
  /** Peça que abre a rodada. */
  must: number | null;
  hands: number[][];
  pile: number[];
  plays: Play[];
  scores: number[];
  stats: Stats[];
  /** Números que cada um já mostrou que não tem, ao passar ou comprar. */
  voids: number[][];
  last: Happened;
  lastNo: number;
  end: RoundEnd | null;
  deadline: number | null;
  /** Tempo congelado na pausa. */
  pausedAt: number | null;
}

export interface PlayerView { count: number; score: number; stats: Stats; left: number[] | null }
export interface View {
  cfg: Config;
  phase: Phase;
  round: number;
  turn: number;
  turnNo: number;
  starter: number;
  must: number | null;
  pile: number;
  plays: Play[];
  scores: number[];
  players: PlayerView[];
  last: Happened;
  lastNo: number;
  end: RoundEnd | null;
  remainingMs: number | null;
  paused: boolean;
  /** Sua mão. Na TV vem vazia. */
  hand: number[];
  seat: number | null;
}

export class Partida {
  s: State;
  version = 1;
  private rng: Rng;

  constructor(cfg: Config, seats: number, now: number, rng: Rng = Math.random, fixed?: { hands: number[][]; pile?: number[]; plays?: Play[]; turn?: number }) {
    this.rng = rng;
    const teams = cfg.teams && seats === 4;
    this.s = {
      cfg: { ...cfg, teams }, seats, phase: "deal", round: 0, turn: 0, turnNo: 0, starter: 0, must: null, hands: [], pile: [], plays: [],
      scores: Array(teams ? 2 : seats).fill(0), stats: Array.from({ length: seats }, () => ({ rounds: 0, passes: 0, draws: 0, pts: 0 })),
      voids: [], last: null, lastNo: 0, end: null, deadline: null, pausedAt: null,
    };
    if (fixed) {
      Object.assign(this.s, { hands: fixed.hands.map((h) => [...h]), pile: [...(fixed.pile ?? [])], plays: [...(fixed.plays ?? [])], voids: fixed.hands.map(() => []), round: 1 });
      if (!this.s.plays.length) this.pickStarter(); else this.s.turn = fixed.turn ?? 0;
      this.beginTurn(this.s.turn, now);
    } else this.deal(now);
  }

  side(seat: number): number { return this.s.cfg.teams ? seat % 2 : seat; }
  get over(): boolean { return this.s.phase === "over"; }
  get moves(): Move[] { return this.s.phase === "turn" ? this.movesOf(this.s.turn) : []; }
  /** Quem está na vez não tem jogada, mas ainda há peças no monte. */
  get mustDraw(): boolean { return this.s.phase === "turn" && !this.moves.length && this.s.pile.length > 0; }
  private get closed(): boolean { return !this.s.pile.length && this.s.hands.every((_, i) => !this.movesOf(i).length); }
  movesOf(seat: number): Move[] { return movesFor(this.s.hands[seat], this.s.plays, this.s.cfg.mode, this.s.must); }

  tick(now: number): void {
    const s = this.s;
    if (s.pausedAt !== null || s.deadline === null || now < s.deadline) return;
    switch (s.phase) {
      case "deal": this.beginTurn(s.starter, now); break;
      case "settle": case "pass": this.beginTurn((s.turn + 1) % s.seats, now); break;
      case "round":
        if (Math.max(...s.scores) >= s.cfg.target) this.enter("over", null, now);
        else this.deal(now);
        break;
      case "turn": // acabou o tempo: compra se precisar e joga a peça mais pesada
        if (this.mustDraw) { this.draw(s.turn, now); s.deadline = now + 700; }
        else {
          const best = [...this.moves].sort((a, b) => pips(b.tile) - pips(a.tile))[0];
          if (best) this.play(s.turn, best.tile, best.arm, now);
        }
        break;
    }
  }

  play(seat: number, tile: number, arm: Arm, now: number): boolean {
    const s = this.s;
    if (s.pausedAt !== null || s.phase !== "turn" || seat !== s.turn) return false;
    if (!this.moves.some((m) => m.tile === tile && m.arm === arm)) return false;
    const p = makePlay(s.plays, s.cfg.mode, { tile, arm }, seat);
    s.plays = [...s.plays, p]; // sempre uma lista nova, para a tela perceber a mudança
    s.hands[seat] = s.hands[seat].filter((t) => t !== tile);
    s.must = null;
    s.scores[this.side(seat)] += p.pts;
    s.stats[seat].pts += p.pts;
    this.happened({ type: "play", seat, tile, pts: p.pts });
    if (p.pts && s.scores[this.side(seat)] >= s.cfg.target) this.finish("alvo", this.side(seat), seat, 0, now);
    else if (!s.hands[seat].length) this.finish("batida", this.side(seat), seat, this.prize(this.side(seat), false), now);
    else if (this.closed) this.blocked(now);
    else this.enter("settle", TIMES.settle, now);
    return true;
  }

  draw(seat: number, now: number): number | null {
    const s = this.s;
    if (s.pausedAt !== null || seat !== s.turn || !this.mustDraw) return null;
    const tile = s.pile.pop()!;
    this.learnVoid(seat);
    s.hands[seat] = [...s.hands[seat], tile];
    s.stats[seat].draws++;
    this.happened({ type: "draw", seat });
    if (this.moves.length) { if (s.cfg.turnSec) s.deadline = now + s.cfg.turnSec * 1000; }
    else if (!s.pile.length) this.pass(now);
    this.version++;
    return tile;
  }

  pause(now: number): void {
    if (this.s.pausedAt !== null || this.over) return;
    this.s.pausedAt = now;
    this.version++;
  }
  resume(now: number): void {
    const s = this.s;
    if (s.pausedAt === null) return;
    if (s.deadline !== null) s.deadline += now - s.pausedAt;
    s.pausedAt = null;
    this.version++;
  }

  /** O que cada tela pode saber. As mãos dos outros só aparecem no fim da rodada. */
  view(seat: number | null, now: number): View {
    const s = this.s, open = s.phase === "round" || s.phase === "over", at = s.pausedAt ?? now;
    return {
      cfg: s.cfg, phase: s.phase, round: s.round, turn: s.turn, turnNo: s.turnNo, starter: s.starter, must: s.must, pile: s.pile.length, plays: s.plays,
      scores: s.scores, last: s.last, lastNo: s.lastNo, end: s.end,
      players: s.hands.map((h, i) => ({ count: h.length, score: s.scores[this.side(i)], stats: s.stats[i], left: open ? h : null })),
      remainingMs: s.deadline === null ? null : Math.max(0, s.deadline - at),
      paused: s.pausedAt !== null, hand: seat === null ? [] : s.hands[seat], seat,
    };
  }

  // ---------- por dentro ----------

  private enter(phase: Phase, ms: number | null, now: number): void {
    this.s.phase = phase;
    this.s.deadline = ms === null ? null : now + ms;
    this.version++;
  }
  private happened(h: Happened): void { this.s.last = h; this.s.lastNo++; }

  private deal(now: number): void {
    const s = this.s, deck = shuffle(TILES.map((_, i) => i), this.rng);
    s.round++;
    s.hands = Array.from({ length: s.seats }, () => deck.splice(0, 7));
    s.pile = deck;
    s.plays = [];
    s.voids = s.hands.map(() => []);
    s.last = null;
    s.end = null;
    this.pickStarter();
    this.enter("deal", TIMES.deal, now);
  }

  /** Começa quem tirou o maior camburão. Se ninguém tirou, a peça de mais pontos. */
  private pickStarter(): void {
    const s = this.s, weight = (t: number) => (isDouble(t) ? 1000 : 0) + pips(t) * 10 + TILES[t][1];
    const best = Math.max(...s.hands.flat().map(weight));
    s.starter = s.turn = s.hands.findIndex((h) => h.some((t) => weight(t) === best));
    s.must = s.hands[s.starter].find((t) => weight(t) === best)!;
  }

  private beginTurn(seat: number, now: number): void {
    const s = this.s;
    if (this.closed) return this.blocked(now); // o monte acabou e ninguém tem jogada
    s.turn = seat;
    s.turnNo++;
    this.enter("turn", s.cfg.turnSec ? s.cfg.turnSec * 1000 : null, now);
    if (!this.moves.length && !s.pile.length) this.pass(now);
  }

  private pass(now: number): void {
    this.learnVoid(this.s.turn);
    this.s.stats[this.s.turn].passes++;
    this.happened({ type: "pass", seat: this.s.turn });
    this.enter("pass", TIMES.pass, now);
  }
  private learnVoid(seat: number): void {
    const s = this.s;
    for (const e of endsOf(s.plays, s.cfg.mode)) if (!s.voids[seat].includes(e.value)) s.voids[seat].push(e.value);
  }

  /** Vale 1 no modo normal; no de 5, o que sobrou na mão dos adversários, arredondado. */
  private prize(side: number, minusOwn: boolean): number {
    if (this.s.cfg.mode === "normal") return 1;
    let n = 0;
    this.s.hands.forEach((h, i) => { if (this.side(i) !== side) n += handPips(h); else if (minusOwn) n -= handPips(h); });
    return Math.max(0, round5(n));
  }

  private blocked(now: number): void {
    const s = this.s, sums = s.scores.map((_, side) => s.hands.reduce((n, h, i) => n + (this.side(i) === side ? handPips(h) : 0), 0));
    const low = Math.min(...sums), who = sums.flatMap((n, i) => (n === low ? [i] : []));
    if (who.length > 1) return this.finish("fechado", null, null, 0, now);
    const seats = s.hands.map((_, i) => i).filter((i) => this.side(i) === who[0]);
    const seat = seats.reduce((a, b) => (handPips(s.hands[b]) < handPips(s.hands[a]) ? b : a));
    this.finish("fechado", who[0], seat, this.prize(who[0], true), now);
  }

  private finish(kind: RoundEnd["kind"], side: number | null, seat: number | null, pts: number, now: number): void {
    const s = this.s;
    s.end = { kind, side, seat, pts, left: s.hands.map(handPips) };
    if (side !== null) {
      s.scores[side] += pts;
      if (seat !== null) { s.stats[seat].pts += pts; if (kind !== "alvo") s.stats[seat].rounds++; }
    }
    this.enter("round", TIMES.round, now);
  }
}
