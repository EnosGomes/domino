import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { createApp } from "../server/app.ts";
import { PACE } from "../shared/bots.ts";
import { TIMES } from "../shared/partida.ts";
import type { ClientMsg, GameView, RoomView, ServerMsg } from "../shared/protocolo.ts";
import { movesFor } from "../shared/regras.ts";

const app = createApp("/pasta-que-nao-existe");
let base = "";
before(async () => {
  await new Promise<void>((ok) => app.http.listen(0, "127.0.0.1", ok));
  base = `127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  PACE.scale = 0.004;
  Object.assign(TIMES, { deal: 40, settle: 5, pass: 5, round: 30 });
});
after(() => app.stop());

class Tela {
  ws!: WebSocket; you = ""; token = ""; code = ""; room: RoomView | null = null; game: GameView | null = null; errors: string[] = []; left = ""; raw: string[] = []; auto = false;
  async open(): Promise<this> {
    this.ws = new WebSocket(`ws://${base}/ws`);
    this.ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      if (m.t === "joined") Object.assign(this, { you: m.you, token: m.token, code: m.code });
      if (m.t === "room") this.room = m.room;
      if (m.t === "error") this.errors.push(m.msg);
      if (m.t === "left") this.left = m.msg;
      if (m.t === "game") { this.game = m.view; if (m.view) this.raw.push(String(d)); if (this.auto) this.act(); }
    });
    await new Promise((ok) => this.ws.on("open", ok));
    return this;
  }
  send(m: ClientMsg): void { this.ws.send(JSON.stringify(m)); }
  act(): void {
    const v = this.game;
    if (!v || v.phase !== "turn" || v.turn !== v.seat || v.paused) return;
    const m = movesFor(v.hand, v.plays, v.cfg.mode, v.must)[0];
    if (m) this.send({ t: "play", ...m }); else this.send({ t: "draw" });
  }
}
const until = async (ok: () => unknown, what: string, ms = 15000) => {
  const end = Date.now() + ms;
  while (!ok()) { if (Date.now() > end) throw new Error(`Demorou demais: ${what}`); await new Promise((r) => setTimeout(r, 5)); }
};
async function mesa(n: number): Promise<{ tv: Tela; cel: Tela[] }> {
  const tv = await new Tela().open();
  tv.send({ t: "open" });
  await until(() => tv.room, "abrir a mesa");
  const cel: Tela[] = [];
  for (let i = 0; i < n; i++) {
    const c = await new Tela().open();
    c.send({ t: "join", code: tv.code.toLowerCase(), nick: "Ana", who: i, skin: "preto" });
    await until(() => c.room, "entrar");
    cel.push(c);
  }
  await until(() => tv.room!.seats.filter(Boolean).length === n, "todos na mesa");
  return { tv, cel };
}
const pronto = async (tv: Tela, cel: Tela[]) => {
  cel.forEach((c) => c.send({ t: "ready", on: true }));
  await until(() => !tv.room!.blocked, "prontos");
  cel[0].send({ t: "start" });
  await until(() => tv.game, "começar");
};

test("quatro celulares jogam uma partida inteira, e nenhuma mão vaza", async () => {
  const { tv, cel } = await mesa(4);
  assert.deepEqual(tv.room!.seats.map((s) => s!.name), ["Ana", "Ana 2", "Ana 3", "Ana 4"]);
  const extra = await new Tela().open();
  extra.send({ t: "join", code: tv.code, nick: "Beto", who: 0, skin: "branco" });
  await until(() => extra.errors.length, "mesa cheia");
  cel[1].send({ t: "config", cfg: { target: 7 } }); // só o líder configura
  cel[0].send({ t: "config", cfg: { mode: "cinco", target: 50, teams: true } });
  await until(() => tv.room!.cfg.teams, "configurar");
  assert.equal(tv.room!.cfg.target, 50);
  cel[0].send({ t: "swap", a: 1, b: 2 });
  await until(() => tv.room!.seats[1]!.name === "Ana 3", "trocar de dupla");
  cel.forEach((c) => { c.auto = true; });
  await pronto(tv, cel);
  await until(() => tv.game!.phase === "over", "fim da partida");
  for (const c of cel) assert.deepEqual(c.game!.scores, tv.game!.scores);
  for (const raw of tv.raw) assert.deepEqual(JSON.parse(raw).view.hand, []);
  for (const c of cel) for (const raw of c.raw) {
    const v = JSON.parse(raw).view as GameView;
    if (v.phase !== "round" && v.phase !== "over") assert.ok(v.players.every((p) => p.left === null));
    assert.equal(v.hand.length, v.players[v.seat!].count);
  }
  await until(() => Object.keys(tv.room!.wins).length === 2, "vitórias da turma");
  cel[0].send({ t: "lobby" });
  await until(() => tv.room!.phase === "lobby" && tv.game === null, "voltar à sala");
  tv.send({ t: "leave" });
  await until(() => cel.every((c) => c.left), "avisar os celulares");
});

test("uma pessoa joga contra bots; caiu, o bot assume; voltou, a mão é a mesma", async () => {
  const { tv, cel: [a] } = await mesa(1);
  a.send({ t: "config", cfg: { places: 2, turnSec: 0 } });
  await until(() => tv.room!.cfg.places === 2, "configurar");
  await pronto(tv, [a]);
  assert.equal(tv.game!.sitters.filter((s) => s.bot).length, 1);
  // Um segundo celular entra na conta para a mesa não parar quando o primeiro cai.
  await until(() => a.game?.hand.length === 7, "receber a mão");
  const hand = [...a.game!.hand];
  a.ws.terminate();
  await until(() => tv.game!.sitters[0].away && tv.game!.paused, "pausar sem ninguém");
  const back = await new Tela().open();
  back.send({ t: "resume", code: a.code, token: a.token });
  await until(() => back.game && !tv.game!.paused, "voltar");
  assert.deepEqual([...back.game!.hand].sort(), hand.sort());
  back.auto = true;
  back.act();
  await until(() => tv.game!.phase === "over", "fim", 60000);
  back.send({ t: "leave" });
  await until(() => tv.room!.phase === "lobby", "mesa volta para o QR code");
  tv.send({ t: "leave" });
});

test("a TV caiu: a mesa pausa e continua quando ela volta; o líder também pausa", async () => {
  const { tv, cel } = await mesa(2);
  await pronto(tv, cel);
  cel[1].send({ t: "pause", on: true }); // só o líder pausa
  cel[0].send({ t: "pause", on: true });
  await until(() => tv.game!.paused, "pausar");
  cel[0].send({ t: "pause", on: false });
  await until(() => !tv.game!.paused, "continuar");
  tv.ws.terminate();
  await until(() => cel[0].game!.paused, "pausar sem TV");
  const tv2 = await new Tela().open();
  tv2.send({ t: "resume", code: tv.code, token: tv.token });
  await until(() => tv2.game && !cel[0].game!.paused, "continuar");
  tv2.send({ t: "leave" });
});

test("mensagens inválidas não derrubam o servidor, e o painel do portal funciona", async () => {
  const { tv, cel: [a] } = await mesa(1);
  for (const raw of ["", "{", "null", "[]", '{"t":"play"}', '{"t":"play","tile":-1,"arm":"__proto__"}', '{"t":"config","cfg":{"places":9,"mode":"x","turnSec":1e9}}', '{"t":"swap","a":0,"b":7}', '{"t":"profile","who":99,"skin":"constructor"}']) a.ws.send(raw);
  a.send({ t: "ready", on: true });
  await until(() => a.room!.seats[0]!.ready, "continuar respondendo");
  assert.deepEqual([a.room!.cfg.places, a.room!.cfg.turnSec, a.room!.seats[0]!.skin], [4, 20, "preto"]);
  const s = await (await fetch(`http://${base}/status`)).json() as any;
  assert.ok(s.salas.abertas >= 1 && s.pessoas.agora >= 1 && s.maquina.memoriaMB > 0);
  assert.ok((await (await fetch(`http://${base}/robots.txt`)).text()).startsWith("# jogo ligado"));
  tv.send({ t: "leave" });
});
