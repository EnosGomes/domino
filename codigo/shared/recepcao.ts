import { checkNick } from "./clean.ts";
import type { ClientMsg, ServerMsg } from "./protocolo.ts";
import { Sala, type Conn, type FotoSala, type Member } from "./sala.ts";

export interface Guest extends Conn { room: Sala | null; who: Member | "tv" | null }
export const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sem I e O, que se confundem com 1 e 0

/** Leva cada mensagem para a mesa certa. Roda na tela principal, e também na demonstração. */
export class Recepcao {
  readonly rooms = new Map<string, Sala>();
  readonly guests = new Set<Guest>();
  private uid: () => string;
  private rnd: (n: number) => number;
  private max: number;
  private pick?: () => string;
  constructor(uid: () => string, rnd: (n: number) => number, max = 200, pick?: () => string) { this.uid = uid; this.rnd = rnd; this.max = max; this.pick = pick; }
  /** Continua uma mesa guardada. Os celulares voltam com a senha de cada um. */
  restaura(foto: FotoSala, now: number): void { this.rooms.set(foto.code, Sala.volta(foto, this.uid, now)); }

  enter(send: (m: ServerMsg) => void): Guest { const g: Guest = { room: null, who: null, send }; this.guests.add(g); return g; }
  exit(g: Guest, now: number): void { this.guests.delete(g); g.room?.drop(g, now); }

  handle(c: Guest, msg: ClientMsg, now: number): void {
    const fail = (text: string) => c.send({ t: "error", msg: text });
    if (msg.t === "ping") return c.send({ t: "pong" });
    if (msg.t === "resume") {
      const room = this.rooms.get(String(msg.code)), who = room && !c.room ? room.resume(c, String(msg.token), now) : null;
      if (!room || !who) return c.send({ t: "left", msg: "Essa mesa não existe mais." });
      for (const o of this.guests) if (o !== c && o.who === who && o.room === room) { o.room = null; o.who = null; o.send({ t: "left", msg: "O jogo foi aberto em outra aba." }); }
      c.room = room;
      c.who = who;
      return;
    }
    if (msg.t === "open") {
      if (c.room) return;
      if (this.rooms.size >= this.max) return fail("Já existe uma mesa aberta nesta tela.");
      let code = this.pick?.() ?? "";
      if (!code) do code = Array.from({ length: 4 }, () => LETTERS[this.rnd(LETTERS.length)]).join(""); while (this.rooms.has(code));
      const room = new Sala(code, this.uid);
      this.rooms.set(code, room);
      c.room = room;
      c.who = "tv";
      return room.open(c);
    }
    if (msg.t === "join") {
      if (c.room) return;
      const nick = checkNick(msg.nick);
      if (!nick.ok) return fail(nick.error);
      const room = this.rooms.get(String(msg.code).toUpperCase());
      if (!room) return fail("Não achei essa mesa. Confira o código na tela principal.");
      const who = room.join(c, nick.nick, msg.who, msg.skin);
      if (typeof who === "string") return fail(who);
      c.room = room;
      c.who = who;
      return;
    }
    const { room, who } = c;
    if (!room || !who) return;
    if (msg.t === "leave") {
      c.room = null;
      c.who = null;
      room.leave(who);
      return this.sweep();
    }
    if (who === "tv") { if (msg.t === "pause") room.setPause(!!msg.on, now); return; }
    const leads = room.leader === who;
    switch (msg.t) {
      case "ready": if (!room.game) { who.ready = !!msg.on; room.sendRoom(); } return;
      case "profile": return room.profile(who, msg.who, msg.skin);
      case "play": return room.play(who, msg.tile, msg.arm, now);
      case "draw": return room.draw(who, now);
      case "config": if (leads) room.configure(msg.cfg); return;
      case "swap": if (leads) room.swap(msg.a, msg.b); return;
      case "kick": if (leads) room.kick(String(msg.id)); return;
      case "pause": if (leads) room.setPause(!!msg.on, now); return;
      case "start": if (leads && !room.game && !room.blocked) room.start(now); return;
      case "restart": if (leads && room.game) room.start(now); return;
      case "lobby": if (leads && room.game?.over) room.backToLobby(); return;
    }
  }

  tick(now: number): void { for (const r of this.rooms.values()) r.tick(now); this.sweep(); }
  private sweep(): void {
    for (const [code, r] of this.rooms) if (r.closed) this.rooms.delete(code);
    for (const g of this.guests) if (g.room && (g.room.closed || (g.who !== "tv" && !g.room.members.includes(g.who!)))) { g.room = null; g.who = null; }
  }
}
