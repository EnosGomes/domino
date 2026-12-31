import { Bot } from "./bots.ts";
import { CAST } from "./elenco.ts";
import { Partida, type State } from "./partida.ts";
import { skinOk } from "./pecas.ts";
import type { GameView, RoomConfig, RoomView, ServerMsg, Sitter } from "./protocolo.ts";
import { TARGETS, type Arm } from "./regras.ts";

export interface Conn { send(msg: ServerMsg): void }
export interface Member { id: string; token: string; name: string; who: number; skin: string; ready: boolean; conn: Conn | null; joined: number }

/** A mesa inteira em dados simples, para a tela principal poder recarregar. */
export interface FotoSala {
  code: string; tvToken: string; cfg: RoomConfig; wins: Record<string, number>; order: number; paused: boolean; counted: boolean; gid: string;
  sitters: Sitter[]; seats: (Omit<Member, "conn"> | null)[]; game: State | null;
}

export const LIMITS = { /** Quanto a mesa espera a TV voltar. */ tv: 120_000, /** Quanto espera quando todos os celulares caem. */ alone: 90_000, /** Na sala de espera, quem cai perde o lugar depois disto. */ lobby: 45_000 };
export const TURN_LIMITS = { min: 10, max: 60 };

/** Uma mesa: a tela principal, até quatro celulares e a partida. */
export class Sala {
  readonly code: string;
  readonly tvToken: string;
  /** Muda a cada aviso da sala. */
  rev = 0;
  closed = false;
  game: Partida | null = null;
  seats: (Member | null)[] = [null, null, null, null];
  sitters: Sitter[] = [];
  cfg: RoomConfig = { mode: "normal", teams: false, target: 5, turnSec: 20, places: 4, botLevel: "medio" };
  wins: Record<string, number> = {};

  private tv: Conn | null = null;
  private tvLost = 0;
  private lostAt = new Map<string, number>();
  private allGone = 0;
  private bots: Bot[] = [];
  private sent = -1;
  private uid: () => string;
  private order = 0;
  private paused = false;
  private counted = false;
  private gid = "";

  constructor(code: string, uid: () => string, tvToken = uid()) { this.code = code; this.uid = uid; this.tvToken = tvToken; }

  foto(now: number): FotoSala {
    const { code, tvToken, cfg, wins, order, paused, counted, gid, sitters } = this;
    return {
      code, tvToken, cfg, wins, order, paused, counted, gid, sitters, seats: this.seats.map((m) => m && { ...m, conn: undefined }),
      // O relógio recomeça quando a página recarrega: guarda a partida como se estivesse em pausa agora.
      game: this.game && { ...this.game.s, pausedAt: this.game.s.pausedAt ?? now },
    };
  }
  static volta(f: FotoSala, uid: () => string, now: number): Sala {
    const r = new Sala(f.code, uid, f.tvToken);
    Object.assign(r, { cfg: f.cfg, wins: f.wins, order: f.order, paused: f.paused, counted: f.counted, gid: f.gid, sitters: f.sitters, tvLost: now });
    r.seats = f.seats.map((m) => m && { ...m, conn: null });
    if (f.game) {
      const s = f.game;
      if (s.deadline !== null) s.deadline += now - s.pausedAt!;
      s.pausedAt = now;
      r.game = new Partida(s.cfg, s.seats, now);
      r.game.s = s;
      r.bots = r.sitters.map((_, i) => new Bot(i, r.cfg.botLevel));
    }
    for (const m of r.members) { r.lostAt.set(m.id, now); r.setAway(m.id, true); }
    return r;
  }

  get members(): Member[] { return this.seats.filter((m): m is Member => !!m); }
  get leader(): Member | undefined { return this.members.reduce<Member | undefined>((a, m) => (!a || m.joined < a.joined ? m : a), undefined); }

  // ---------- entrada e saída ----------

  open(conn: Conn): void {
    this.tv = conn;
    conn.send({ t: "joined", code: this.code, token: this.tvToken, you: "tv" });
    this.sync(conn, null);
  }

  join(conn: Conn, nick: string, who: unknown, skin: unknown): Member | string {
    if (this.game) return "A partida dessa mesa já começou. Espere acabar e tente de novo.";
    const at = [0, 1, 2, 3].find((i) => i < this.cfg.places && !this.seats[i]);
    if (at === undefined) return this.cfg.places < 4 ? "Essa mesa está cheia. O líder pode aumentar os lugares." : "Essa mesa está cheia.";
    let name = nick;
    for (let n = 2; this.members.some((m) => m.name.toLowerCase() === name.toLowerCase()); n++) name = `${[...nick].slice(0, 13).join("")} ${n}`;
    const m: Member = { id: this.uid().slice(0, 8), token: this.uid(), name, who: castOk(who), skin: skinOk(skin) ? skin : "branco", ready: false, conn, joined: ++this.order };
    this.seats[at] = m;
    conn.send({ t: "joined", code: this.code, token: m.token, you: m.id });
    this.sendRoom();
    return m;
  }

  resume(conn: Conn, token: string, now: number): Member | "tv" | null {
    if (token === this.tvToken) {
      this.tv = conn;
      conn.send({ t: "joined", code: this.code, token, you: "tv" });
      if (!this.paused) this.game?.resume(now);
      this.sync(conn, null, now);
      return "tv";
    }
    const m = this.members.find((x) => x.token === token);
    if (!m) return null;
    m.conn = conn;
    this.lostAt.delete(m.id);
    this.setAway(m.id, false);
    conn.send({ t: "joined", code: this.code, token, you: m.id });
    this.sendRoom();
    this.sync(conn, m.id, now);
    return m;
  }

  /** Conexão caiu: o lugar fica guardado e um bot joga enquanto a pessoa não volta. */
  drop(conn: Conn, now: number): void {
    if (this.tv === conn) { this.tv = null; this.tvLost = now; this.game?.pause(now); return; }
    const m = this.members.find((x) => x.conn === conn);
    if (!m) return;
    m.conn = null;
    m.ready = false;
    this.lostAt.set(m.id, now);
    this.setAway(m.id, true);
    this.sendRoom();
  }

  leave(m: Member | "tv"): void {
    if (m === "tv") return this.close("A mesa foi encerrada na tela principal.");
    const i = this.seats.indexOf(m);
    if (i < 0) return;
    this.seats[i] = null;
    m.conn = null;
    this.lostAt.delete(m.id);
    const sit = this.sitters.find((s) => s.id === m.id);
    if (sit) { sit.bot = this.cfg.botLevel; sit.away = false; if (this.game) this.game.version++; }
    if (!this.members.length && this.game) this.backToLobby(); else this.sendRoom();
  }

  kick(id: string): void {
    const m = this.members.find((x) => x.id === id);
    if (!m || m === this.leader || this.game) return;
    m.conn?.send({ t: "left", msg: "O líder tirou você da mesa." });
    this.leave(m);
  }

  // ---------- sala de espera ----------

  get blocked(): string {
    if (!this.members.length) return "Esperando o primeiro celular.";
    if (this.members.some((m) => !m.conn)) return "Esperando alguém voltar.";
    if (this.members.some((m) => !m.ready)) return "Esperando todos tocarem em Pronto.";
    return "";
  }

  configure(raw: unknown): void {
    if (this.game || !raw || typeof raw !== "object") return;
    const r = raw as Record<string, unknown>, n = { ...this.cfg };
    if (r.places === 2 || r.places === 3 || r.places === 4) if (r.places >= this.members.length) n.places = r.places;
    if (r.mode === "normal" || r.mode === "cinco") { n.mode = r.mode; if (!TARGETS[n.mode].list.includes(n.target)) n.target = TARGETS[n.mode].standard; }
    if (typeof r.target === "number" && TARGETS[n.mode].list.includes(r.target)) n.target = r.target;
    if (typeof r.teams === "boolean") n.teams = r.teams;
    if (n.places !== 4) n.teams = false;
    if (typeof r.turnSec === "number" && Number.isInteger(r.turnSec) && (r.turnSec === 0 || (r.turnSec >= TURN_LIMITS.min && r.turnSec <= TURN_LIMITS.max))) n.turnSec = r.turnSec;
    if (r.botLevel === "facil" || r.botLevel === "medio" || r.botLevel === "dificil") n.botLevel = r.botLevel;
    this.cfg = n;
    // Com menos lugares, quem estava no lugar que sumiu passa para uma vaga.
    for (let i = n.places; i < 4; i++) if (this.seats[i]) { const free = this.seats.indexOf(null); this.seats[free] = this.seats[i]; this.seats[i] = null; }
    this.sendRoom();
  }

  swap(a: unknown, b: unknown): void {
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < this.cfg.places;
    if (this.game || !ok(a) || !ok(b)) return;
    [this.seats[a], this.seats[b]] = [this.seats[b], this.seats[a]];
    this.sendRoom();
  }

  profile(m: Member, who: unknown, skin: unknown): void {
    m.who = castOk(who);
    if (skinOk(skin)) m.skin = skin;
    const sit = this.sitters.find((s) => s.id === m.id);
    if (sit && this.game) { sit.skin = m.skin; this.game.version++; }
    this.sendRoom();
  }

  start(now: number): void {
    const spare = CAST.map((_, i) => i).sort((a, b) => Number(this.members.some((m) => m.who === a)) - Number(this.members.some((m) => m.who === b)));
    this.sitters = this.seats.slice(0, this.cfg.places).map((m, i) => {
      if (m) return { id: m.id, name: m.name, who: m.who, skin: m.skin, bot: null, away: !m.conn };
      const who = spare.shift() ?? 0;
      return { id: `bot${i}`, name: CAST[who].name, who, skin: "branco", bot: this.cfg.botLevel, away: false };
    });
    this.bots = this.sitters.map((_, i) => new Bot(i, this.cfg.botLevel));
    this.paused = this.counted = false;
    this.gid = this.uid().slice(0, 12);
    this.game = new Partida(this.cfg, this.cfg.places, now);
    if (!this.tv) this.game.pause(now);
    this.sendRoom();
    this.flush(now, true);
  }

  backToLobby(): void {
    this.game = null;
    this.sitters = [];
    for (const m of this.members) m.ready = false;
    this.all(() => ({ t: "game", view: null }));
    this.sendRoom();
  }

  // ---------- partida ----------

  setPause(on: boolean, now: number): void {
    if (!this.game) return;
    this.paused = on;
    if (on) this.game.pause(now); else if (this.tv) this.game.resume(now);
  }
  seatOf(m: Member): number { return this.sitters.findIndex((s) => s.id === m.id); }
  play(m: Member, tile: unknown, arm: unknown, now: number): void {
    if (Number.isInteger(tile) && typeof arm === "string") this.game?.play(this.seatOf(m), tile as number, arm as Arm, now);
  }
  draw(m: Member, now: number): void { this.game?.draw(this.seatOf(m), now); }

  tick(now: number): void {
    if (!this.tv && now - this.tvLost >= LIMITS.tv) return this.close("A tela principal ficou muito tempo desconectada.");
    if (!this.game) {
      for (const m of this.members) if (!m.conn && now - (this.lostAt.get(m.id) ?? now) >= LIMITS.lobby) this.leave(m);
      return;
    }
    // Bot não joga sozinho: sem ninguém, a mesa para e depois volta para o QR code.
    if (this.members.every((m) => !m.conn)) {
      this.allGone ||= now;
      this.game.pause(now);
      if (now - this.allGone >= LIMITS.alone) { for (const m of this.members) this.leave(m); return; }
    } else if (this.allGone) { this.allGone = 0; if (this.tv && !this.paused) this.game.resume(now); }
    const people = (side: number) => this.sitters.some((s, i) => !s.bot && this.game!.side(i) === side);
    this.sitters.forEach((s, i) => {
      if (!s.bot && !s.away) return;
      // O parceiro de gente contra uma dupla só de bots joga sempre no Médio.
      const mate = this.game!.s.cfg.teams && people(i % 2) && !people(1 - (i % 2));
      this.bots[i].level = mate || !s.bot ? "medio" : s.bot;
      this.bots[i].tick(this.game!, now);
    });
    this.game.tick(now);
    if (this.game.over && !this.counted) {
      this.counted = true;
      const best = Math.max(...this.game.s.scores);
      this.sitters.forEach((s, i) => { if (this.game!.s.scores[this.game!.side(i)] === best) this.wins[s.name] = (this.wins[s.name] ?? 0) + 1; });
      this.sendRoom();
    }
    this.flush(now);
  }

  // ---------- mensagens ----------

  private setAway(id: string, away: boolean): void {
    const s = this.sitters.find((x) => x.id === id);
    if (s && s.away !== away) { s.away = away; if (this.game) this.game.version++; }
  }
  private roomView(): RoomView {
    const lead = this.leader;
    return {
      code: this.code, phase: this.game ? "game" : "lobby", cfg: this.cfg, blocked: this.blocked, wins: this.wins,
      seats: this.seats.map((m) => m && { id: m.id, name: m.name, who: m.who, skin: m.skin, leader: m === lead, ready: m.ready, online: !!m.conn }),
    };
  }
  /** Cada celular recebe só a própria mão. A TV não recebe nenhuma. */
  gameView(id: string | null, now: number): GameView | null {
    if (!this.game) return null;
    const seat = id === null ? -1 : this.sitters.findIndex((s) => s.id === id);
    return { ...this.game.view(seat < 0 ? null : seat, now), sitters: this.sitters, skin: this.leader?.skin ?? "branco", gid: this.gid, botLevel: this.sitters.some((s) => s.bot) ? this.cfg.botLevel : null };
  }
  sendRoom(): void { this.rev++; const room = this.roomView(); this.all(() => ({ t: "room", room })); }
  private sync(conn: Conn, id: string | null, now = 0): void {
    conn.send({ t: "room", room: this.roomView() });
    conn.send({ t: "game", view: this.gameView(id, now) });
  }
  private flush(now: number, force = false): void {
    if (!this.game || (!force && this.game.version === this.sent)) return;
    this.sent = this.game.version;
    this.all((id) => ({ t: "game", view: this.gameView(id, now) }));
  }
  private all(make: (id: string | null) => ServerMsg): void {
    this.tv?.send(make(null));
    for (const m of this.members) m.conn?.send(make(m.id));
  }
  private close(msg: string): void {
    this.closed = true;
    this.all(() => ({ t: "left", msg }));
  }
}
const castOk = (who: unknown): number => (Number.isInteger(who) && (who as number) >= 0 && (who as number) < CAST.length ? (who as number) : 0);
