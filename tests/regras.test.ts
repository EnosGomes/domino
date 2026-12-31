import test from "node:test";
import assert from "node:assert/strict";
import { chooseMove, seenBy } from "../shared/bots.ts";
import { layout, overlaps } from "../shared/mesa.ts";
import { Partida } from "../shared/partida.ts";
import { choicesFor, endsOf, handPips, isDouble, makePlay, pips, tableSum, TARGETS, tileId as t, TILES, type Arm, type BotLevel, type Config, type Mode, type Play } from "../shared/regras.ts";
import { seeded } from "./ajuda.ts";

const cfg = (mode: Mode = "normal", more: Partial<Config> = {}): Config => ({ mode, teams: false, target: TARGETS[mode].standard, turnSec: 20, ...more });
const chain = (mode: Mode, ...list: [number, number, Arm][]): Play[] => list.reduce<Play[]>((ps, [a, b, arm], i) => [...ps, makePlay(ps, mode, { tile: t(a, b), arm }, i % 2)], []);

test("são 28 peças diferentes, com 7 camburões", () => {
  assert.equal(TILES.length, 28);
  assert.equal(new Set(TILES.map(String)).size, 28);
  assert.equal(TILES.filter((_, i) => isDouble(i)).length, 7);
});

test("pontos de 5: soma das pontas e camburão contando os dois lados", () => {
  assert.equal(tableSum(chain("cinco", [5, 5, "raiz"])), 10);
  assert.equal(chain("cinco", [5, 5, "raiz"])[0].pts, 10);
  assert.equal(tableSum(chain("cinco", [6, 4, "raiz"])), 10);
  assert.equal(tableSum(chain("cinco", [5, 5, "raiz"], [5, 0, "d"])), 10); // o 5-5 ainda está livre do outro lado
  assert.equal(tableSum(chain("cinco", [5, 5, "raiz"], [5, 0, "d"], [5, 4, "e"])), 4);
  assert.equal(tableSum(chain("cinco", [6, 6, "raiz"], [6, 4, "d"], [6, 3, "e"], [4, 4, "d"])), 11);
  assert.equal(tableSum(chain("cinco", [6, 6, "raiz"], [6, 4, "d"], [6, 3, "e"], [6, 3, "c"])), 10);
});

test("no modo de 5, o primeiro camburão abre 4 pontas depois dos dois lados; no normal, só 2", () => {
  const list: [number, number, Arm][] = [[6, 6, "raiz"], [6, 4, "d"], [6, 3, "e"]];
  assert.deepEqual(endsOf(chain("cinco", ...list), "cinco").map((e) => e.arm), ["d", "e", "c", "b"]);
  assert.deepEqual(endsOf(chain("cinco", ...list.slice(0, 2)), "cinco").map((e) => e.arm), ["d", "e"]);
  assert.deepEqual(endsOf(chain("normal", ...list), "normal").map((e) => e.arm), ["d", "e"]);
});

test("quem joga escolhe o lugar sempre que a peça cabe em mais de um", () => {
  // Camburão de 6 em uma ponta e um 6 solto na outra: mesmo número, dois lugares.
  const same = chain("normal", [4, 6, "raiz"], [6, 6, "d"], [4, 2, "e"], [2, 6, "e"]), hand = [t(6, 1), t(3, 3)];
  assert.deepEqual(choicesFor(t(6, 1), hand, same, "normal", null).map((c) => [c.arm, c.value]), [["d", 6], ["e", 6]]);
  assert.equal(choicesFor(t(3, 3), hand, same, "normal", null).length, 0);
  assert.deepEqual(choicesFor(t(6, 1), hand, chain("normal", [6, 3, "raiz"]), "normal", null).map((c) => c.value), [6]);
  for (const arm of ["d", "e"] as const) assert.equal(makePlay(same, "normal", { tile: t(6, 1), arm }, 0).arm, arm);
  const four = chain("cinco", [6, 6, "raiz"], [6, 1, "d"], [6, 2, "e"]);
  assert.deepEqual(choicesFor(t(6, 5), [t(6, 5)], four, "cinco", null).map((c) => c.arm), ["c", "b"]);
});

/** Joga até o fim conferindo as regras em cada passo. */
function match(c: Config, levels: BotLevel[], seed: number): Partida {
  const rng = seeded(seed), g = new Partida(c, levels.length, 0, rng);
  let now = 0;
  for (let i = 0; !g.over; i++) {
    assert.ok(i < 5000, "a partida não termina");
    const s = g.s, all = [...s.hands.flat(), ...s.pile, ...s.plays.map((p) => p.tile)];
    assert.equal(new Set(all).size, 28); // nenhuma peça some nem repete
    if (s.phase === "turn") {
      if (g.mustDraw) { assert.equal(g.movesOf(s.turn).length, 0); g.draw(s.turn, now); continue; }
      if (!s.plays.length) { // abre quem tirou o maior camburão
        const best = Math.max(-1, ...s.hands.flat().filter(isDouble).map(pips));
        if (best >= 0) assert.equal(pips(s.must!), best);
        assert.ok(s.hands[s.turn].includes(s.must!));
      }
      const m = chooseMove(seenBy(g, s.turn), levels[s.turn], rng)!;
      assert.ok(g.play(s.turn, m.tile, m.arm, now));
      continue;
    }
    if (s.phase === "pass") assert.equal(s.pile.length + g.movesOf(s.turn).length, 0); // só passa quem não tem nada
    if (s.phase === "round") {
      assert.equal(overlaps(layout(s.plays)), 0);
      const e = s.end!;
      if (e.kind === "fechado") { assert.ok(s.hands.every((_, k) => !g.movesOf(k).length)); if (e.side === null) assert.equal(e.pts, 0); }
      if (e.kind === "batida") assert.equal(s.hands[e.seat!].length, 0);
      if (c.mode === "cinco") assert.ok(s.scores.every((n) => n % 5 === 0));
    }
    g.tick((now = s.deadline!));
  }
  assert.ok(Math.max(...g.s.scores) >= c.target);
  return g;
}

for (const mode of ["normal", "cinco"] as Mode[]) for (const n of [2, 3, 4]) for (const teams of n === 4 ? [false, true] : [false]) for (const target of TARGETS[mode].list) {
  test(`${mode}, ${n} jogadores${teams ? " em duplas" : ""}, até ${target}: partidas completas`, () => {
    for (let k = 0; k < 25; k++) {
      const g = match(cfg(mode, { teams, target }), Array(n).fill("medio"), k * 100 + n + target);
      assert.equal(g.s.scores.length, teams ? 2 : n);
      if (n === 4) assert.ok(g.s.stats.every((s) => s.draws === 0)); // com 4 não há monte
    }
  });
}

test("cada tela só recebe o que pode ver", () => {
  const g = new Partida(cfg(), 4, 0, seeded(3));
  g.tick(1e6);
  const tv = g.view(null, 1e6), me = g.view(1, 1e6);
  assert.deepEqual(tv.hand, []);
  assert.deepEqual(me.hand, g.s.hands[1]);
  for (const v of [tv, me]) assert.ok(v.players.every((p) => p.left === null) && v.pile === 0);
  assert.ok(!("hands" in tv) && !("voids" in tv));
});

test("não dá para jogar fora da vez, peça que não encaixa nem comprar podendo jogar", () => {
  const g = new Partida(cfg(), 2, 0, seeded(1), { hands: [[t(1, 2), t(4, 4)], [t(2, 3)]], pile: [t(0, 0)], plays: chain("normal", [6, 1, "raiz"]), turn: 0 });
  assert.equal(g.play(1, t(2, 3), "d", 0), false);
  assert.equal(g.play(0, t(4, 4), "d", 0), false);
  assert.equal(g.draw(0, 0), null);
  // A raiz guarda 1 na esquerda e 6 na direita.
  assert.equal(g.play(0, t(1, 2), "e", 0), true);
});

test("compra até achar peça ou acabar o monte, e aí passa", () => {
  const g = new Partida(cfg(), 2, 0, seeded(1), { hands: [[t(4, 4)], [t(6, 3), t(5, 5)]], pile: [t(2, 3), t(2, 2)], plays: chain("normal", [6, 1, "raiz"]), turn: 0 });
  assert.equal(g.mustDraw, true);
  assert.equal(g.draw(0, 0), t(2, 2));
  assert.equal(g.s.phase, "turn");
  assert.equal(g.draw(0, 0), t(2, 3));
  assert.equal(g.s.phase, "pass");
  g.tick(g.s.deadline!);
  assert.equal(g.s.turn, 1);
});

test("jogo fechado: ganha quem tem menos na mão; empate não pontua", () => {
  const plays = chain("normal", [6, 6, "raiz"]);
  const make = (a: number[], b: number[]) => {
    const g = new Partida(cfg(), 2, 0, seeded(1), { hands: [[t(6, 5), ...a], b], pile: [], plays, turn: 0 });
    // 6-5 deixa pontas 6 e 5, que ninguém mais tem.
    g.play(0, t(6, 5), "d", 0);
    return g.s;
  };
  const win = make([t(1, 1)], [t(3, 4)]);
  assert.deepEqual([win.end!.kind, win.end!.side, win.scores], ["fechado", 0, [1, 0]]);
  const tie = make([t(1, 2)], [t(0, 3)]);
  assert.deepEqual([tie.end!.side, tie.scores], [null, [0, 0]]);
});

test("batida no modo de 5 soma o que sobrou, arredondado", () => {
  const g = new Partida(cfg("cinco"), 2, 0, seeded(1), { hands: [[t(1, 2)], [t(6, 6), t(0, 1)]], pile: [], plays: chain("cinco", [6, 1, "raiz"]), turn: 0 });
  g.play(0, t(1, 2), "e", 0); // pontas 6 e 2 = 8, sem pontos; sobram 13 na mão do outro
  assert.equal(g.s.end!.kind, "batida");
  assert.equal(handPips(g.s.hands[1]), 13);
  assert.deepEqual(g.s.scores, [15, 0]);
});

test("acabou o tempo: joga sozinho a peça mais pesada; sem tempo, espera", () => {
  const setup = { hands: [[t(1, 2), t(1, 5)], [t(3, 3)]], pile: [], plays: chain("normal", [6, 1, "raiz"]), turn: 0 };
  const g = new Partida(cfg(), 2, 0, seeded(1), setup);
  g.tick(19999);
  assert.equal(g.s.plays.length, 1);
  g.tick(20000);
  assert.equal(g.s.plays.at(-1)!.tile, t(1, 5));
  const calm = new Partida(cfg("normal", { turnSec: 0 }), 2, 0, seeded(1), setup);
  calm.tick(1e9);
  assert.equal(calm.s.plays.length, 1);
});

test("pausar congela o tempo da vez", () => {
  const g = new Partida(cfg(), 4, 0, seeded(2));
  g.tick(1e5);
  const left = g.view(null, 1e5 + 4000).remainingMs;
  g.pause(1e5 + 4000);
  g.tick(9e9);
  assert.equal(g.view(null, 9e9).remainingMs, left);
  g.resume(9e9);
  assert.equal(g.view(null, 9e9).remainingMs, left);
});

test("níveis dos bots: cada um ganha do de baixo, e níveis iguais empatam", () => {
  const rate = (a: BotLevel, b: BotLevel, mode: Mode, n: number) => {
    let w = 0;
    for (let k = 0; k < n; k++) {
      const f = k % 2, g = match(cfg(mode, { teams: true }), [0, 1, 2, 3].map((i) => (i % 2 === f ? a : b)), k + 7);
      if (g.s.scores[f] > g.s.scores[1 - f]) w++;
    }
    return w / n;
  };
  for (const mode of ["normal", "cinco"] as Mode[]) {
    assert.ok(rate("medio", "facil", mode, 200) > 0.66);
    assert.ok(rate("dificil", "medio", mode, 200) > 0.6);
    const even = rate("medio", "medio", mode, 300);
    assert.ok(even > 0.4 && even < 0.6, String(even));
  }
});
