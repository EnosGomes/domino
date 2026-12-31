import { useSyncExternalStore } from "react";
import type { ClientMsg, GameView, RoomView, ServerMsg } from "../../shared/protocolo.ts";
import { getSession, setSession } from "./prefs.ts";

export interface NetState {
  /** "waking": tentando conectar; o servidor gratuito pode estar acordando. */
  status: "off" | "waking" | "on";
  since: number;
  you: string | null;
  room: RoomView | null;
  game: GameView | null;
  /** Quando `game` chegou, para contar o tempo sem depender do relógio do servidor. */
  at: number;
  notice: string;
}
const START: NetState = { status: "off", since: 0, you: null, room: null, game: null, at: 0, notice: "" };
interface Socket { onopen: (() => void) | null; onmessage: ((e: { data: any }) => void) | null; onclose: (() => void) | null; send(s: string): void; close(): void }

/** Na demonstração sem servidor, a página de fora faz o papel dele. */
class Vizinho implements Socket {
  onopen: (() => void) | null = null; onmessage: ((e: { data: any }) => void) | null = null; onclose: (() => void) | null = null;
  private hear = (e: MessageEvent) => {
    if (e.source !== parent || !e.data?.domino) return;
    if (e.data.domino === "aberto") this.onopen?.(); else if (e.data.domino === "msg") this.onmessage?.({ data: e.data.texto });
  };
  constructor() { addEventListener("message", this.hear); setTimeout(() => parent.postMessage({ domino: "entra" }, "*"), 0); }
  send(texto: string): void { parent.postMessage({ domino: "msg", texto }, "*"); }
  close(): void { removeEventListener("message", this.hear); parent.postMessage({ domino: "sai" }, "*"); this.onclose?.(); }
}
function openSocket(): Socket {
  if (__PREVIEW__) return new Vizinho();
  const base = __SERVER__ || location.origin;
  return new WebSocket(`${base.replace(/^http/, "ws").replace(/\/$/, "")}/ws`) as unknown as Socket;
}

class Net {
  state: NetState = START;
  private ws: Socket | null = null;
  private wanted = false;
  private retry = 0;
  private queue: ClientMsg[] = [];
  private subs = new Set<() => void>();

  constructor() { setInterval(() => { if (this.state.status === "on") this.raw({ t: "ping" }); }, 25_000); }
  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  get = () => this.state;
  private set(c: Partial<NetState>): void { this.state = { ...this.state, ...c }; this.subs.forEach((fn) => fn()); }

  connect(): void {
    this.wanted = true;
    if (this.ws || this.state.status === "on") return;
    if (this.state.status === "off") this.set({ status: "waking", since: Date.now() });
    const ws = openSocket(), late = setTimeout(() => ws.close(), 20_000);
    this.ws = ws;
    ws.onopen = () => {
      clearTimeout(late);
      this.set({ status: "on" });
      const s = getSession();
      if (s) this.raw({ t: "resume", ...s });
      this.queue.splice(0).forEach((m) => this.raw(m));
    };
    ws.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMsg);
    ws.onclose = () => {
      clearTimeout(late);
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.wanted) return this.set({ status: "off" });
      if (this.state.status === "on") this.set({ status: "waking", since: Date.now() });
      clearTimeout(this.retry);
      this.retry = window.setTimeout(() => this.connect(), 2000);
    };
  }
  disconnect(): void {
    this.wanted = false;
    clearTimeout(this.retry);
    this.queue = [];
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.set({ ...START, notice: this.state.notice });
  }
  send(m: ClientMsg): void {
    if (this.state.status === "on") this.raw(m);
    else if (m.t === "open" || m.t === "join") this.queue = [m]; // só entrar espera a conexão
  }
  leave(): void { this.send({ t: "leave" }); setSession(null); this.set({ you: null, room: null, game: null }); }
  notice(text: string): void { this.set({ notice: text }); }
  private raw(m: ClientMsg): void { try { this.ws?.send(JSON.stringify(m)); } catch { /* caiu agora: o onclose resolve */ } }
  private receive(m: ServerMsg): void {
    if (m.t === "joined") { setSession({ code: m.code, token: m.token }); this.set({ you: m.you, notice: "" }); }
    if (m.t === "room" && this.state.you) this.set({ room: m.room });
    if (m.t === "game") this.set({ game: m.view, at: performance.now() });
    if (m.t === "error") this.set({ notice: m.msg });
    if (m.t === "left") { setSession(null); this.set({ you: null, room: null, game: null, notice: m.msg }); }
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
