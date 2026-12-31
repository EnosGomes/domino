import { useSyncExternalStore } from "react";
import type { ClientMsg, GameView, RoomView, ServerMsg } from "../../shared/protocolo.ts";
import { getSession, setSession } from "./prefs.ts";
import { Anfitriao, Visita, Vizinho, type Linha } from "./rede.ts";

export interface NetState {
  /** "waking": tentando conectar. */
  status: "off" | "waking" | "on";
  since: number;
  you: string | null;
  room: RoomView | null;
  game: GameView | null;
  /** Quando `game` chegou, para contar o tempo sem depender do relógio da tela principal. */
  at: number;
  notice: string;
}
const START: NetState = { status: "off", since: 0, you: null, room: null, game: null, at: 0, notice: "" };
/** Com quem falar: comandar a mesa nesta tela, ou entrar na mesa de um código. */
export type Alvo = { tv: true } | { code: string };
/** Quanto o celular procura a tela principal antes de desistir. */
const DESISTE = 120_000;

class Net {
  state: NetState = START;
  private ws: Linha | null = null;
  private alvo: Alvo | null = null;
  private wanted = false;
  private retry = 0;
  private queue: ClientMsg[] = [];
  private subs = new Set<() => void>();

  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  get = () => this.state;
  private set(c: Partial<NetState>): void { this.state = { ...this.state, ...c }; this.subs.forEach((fn) => fn()); }

  /** Sem alvo, volta para a mesa em que este aparelho estava. */
  connect(alvo?: Alvo): void {
    const s = getSession();
    if (alvo && JSON.stringify(alvo) !== JSON.stringify(this.alvo)) { this.solta(); this.alvo = alvo; }
    this.alvo ??= s && (s.tv ? { tv: true } : { code: s.code });
    if (!this.alvo) return;
    this.wanted = true;
    if (this.ws || this.state.status === "on") return;
    clearTimeout(this.retry);
    if (this.state.status === "off") this.set({ status: "waking", since: Date.now() });
    const ws: Linha = __PREVIEW__ ? new Vizinho() : "tv" in this.alvo ? new Anfitriao(s?.tv ? s : null) : new Visita(this.alvo.code);
    const late = setTimeout(() => { if (this.state.status !== "on") ws.close(); }, 25_000);
    this.ws = ws;
    ws.onopen = () => {
      clearTimeout(late);
      this.set({ status: "on" });
      const now = getSession();
      if (now) this.raw({ t: "resume", code: now.code, token: now.token });
      this.queue.splice(0).forEach((m) => this.raw(m));
    };
    ws.onmessage = (m) => { if (this.ws === ws) this.receive(m); };
    ws.onclose = (motivo) => {
      clearTimeout(late);
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.wanted) return this.set({ status: "off" });
      const volta = !!getSession();
      if (motivo === "sem-mesa" && !volta) { this.disconnect(); return this.set({ notice: "Não achei essa mesa. Confira o código na tela principal." }); }
      if (this.state.status === "on") this.set({ status: "waking", since: Date.now() });
      if (volta && Date.now() - this.state.since > DESISTE) return this.receive({ t: "left", msg: "A tela principal saiu da mesa." });
      this.retry = window.setTimeout(() => this.connect(), 2000);
    };
  }
  /** Larga a conexão atual, dando tempo de a última mensagem sair. */
  private solta(): void {
    const ws = this.ws;
    this.ws = null;
    this.alvo = null;
    this.wanted = false;
    this.queue = [];
    clearTimeout(this.retry);
    if (ws) setTimeout(() => ws.close(), 500);
    this.set({ ...START, notice: this.state.notice });
  }
  disconnect(): void { this.solta(); }
  send(m: ClientMsg): void {
    if (this.state.status === "on") this.raw(m);
    else if (m.t === "open" || m.t === "join") this.queue = [m]; // só entrar espera a conexão
  }
  leave(): void { if (this.state.status === "on") this.raw({ t: "leave" }); setSession(null); this.solta(); }
  notice(text: string): void { this.set({ notice: text }); }
  private raw(m: ClientMsg): void { try { this.ws?.send(m); } catch { /* caiu agora: o onclose resolve */ } }
  private receive(m: ServerMsg): void {
    if (m.t === "joined") { setSession({ code: m.code, token: m.token, tv: m.you === "tv" }); this.set({ you: m.you, notice: "" }); }
    if (m.t === "room" && this.state.you) this.set({ room: m.room });
    if (m.t === "game") this.set({ game: m.view, at: performance.now() });
    if (m.t === "error") this.set({ notice: m.msg });
    if (m.t === "left") { setSession(null); this.solta(); this.set({ notice: m.msg }); }
  }
  /** Milissegundos que faltam na fase atual. */
  remaining(): number | null {
    const g = this.state.game;
    if (!g || g.remainingMs === null) return null;
    return g.paused ? g.remainingMs : Math.max(0, g.remainingMs - (performance.now() - this.state.at));
  }
}
export const net = new Net();
export const useNet = (): NetState => useSyncExternalStore(net.subscribe, net.get);
