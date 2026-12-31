import type { ClientMsg, ServerMsg } from "../../shared/protocolo.ts";
import { LETTERS, Recepcao, type Guest } from "../../shared/recepcao.ts";
import type { FotoSala } from "../../shared/sala.ts";
import type { Session } from "./prefs.ts";

/*
 * Não há servidor do jogo. A tela principal comanda a mesa, e cada celular se
 * liga direto nela (WebRTC, pela biblioteca PeerJS, em lib/). O servidor público
 * do PeerJS só apresenta os dois aparelhos: as peças não passam por ele.
 */

/** O que o jogo espera de uma conexão, seja ela qual for. */
export interface Linha { onopen: (() => void) | null; onmessage: ((m: ServerMsg) => void) | null; onclose: ((motivo?: "sem-mesa") => void) | null; send(m: ClientMsg): void; close(): void }

interface Cano { open: boolean; send(m: unknown): void; close(): void; on(ev: string, fn: (x: any) => void): void }
interface Aparelho { destroyed: boolean; on(ev: string, fn: (x: any) => void): void; connect(id: string, o: object): Cano; reconnect(): void; destroy(): void }

const PREFIXO = "domino26-", FOTO = "domino-foto", VIVO = "~";
const LIMITE = { /** Sem ouvir nada por este tempo, caiu. */ silencio: 12_000, mensagens: 40 };
const now = () => performance.now();
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

let lib: Promise<void> | null = null;
function biblioteca(): Promise<void> {
  return lib ??= new Promise<void>((ok, nao) => {
    const s = document.createElement("script");
    s.src = "lib/peerjs.min.js";
    s.onload = () => ok();
    s.onerror = () => { lib = null; s.remove(); nao(new Error("biblioteca")); };
    document.head.append(s);
  });
}
const novoAparelho = (id: string): Aparelho => new (window as any).Peer(id);

/** Os dois lados dão sinal de vida a cada 2 segundos. Descobre celular sem sinal ou com a tela apagada. */
function vigia(c: Cano, caiu: () => void): { ouviu(): void; confere(): void; para(): void } {
  let visto = now(), antes = visto;
  const id = setInterval(() => {
    const t = now();
    if (t - antes > 5000) visto = t; // este aparelho é que ficou parado
    antes = t;
    if (t - visto > LIMITE.silencio) { clearInterval(id); return caiu(); }
    if (c.open) c.send(VIVO);
  }, 2000);
  return {
    ouviu() { visto = now(); },
    /** A tela acendeu de novo: se o outro lado não falar logo, melhor religar já. */
    confere() { const t = now(); setTimeout(() => { if (visto < t) caiu(); }, 4500); },
    para() { clearInterval(id); },
  };
}

/** A tela principal: guarda a mesa, atende os celulares e também é um cliente dela mesma. */
export class Anfitriao implements Linha {
  onopen: Linha["onopen"] = null; onmessage: Linha["onmessage"] = null; onclose: Linha["onclose"] = null;
  private code = "";
  private desk = new Recepcao(uid, rnd, 1, () => this.code);
  private eu: Guest;
  private peer: Aparelho | null = null;
  private fim = false;
  private salvo = "";
  private relogios: number[] = [];

  constructor(volta: Session | null) {
    // Uma cópia de cada mensagem, para a tela nunca dividir dados com as regras.
    this.eu = this.desk.enter((m) => { const texto = JSON.stringify(m); this.onmessage?.(JSON.parse(texto)); });
    if (volta) this.code = volta.code;
    const foto = volta && le();
    if (foto && foto.code === volta.code) this.desk.restaura(foto, now());
    this.relogios.push(window.setInterval(() => { this.desk.tick(now()); this.guarda(); }, 60));
    addEventListener("pagehide", this.sai);
    if (volta) setTimeout(() => this.onopen?.(), 0); // a mesa está aqui mesmo; os celulares chegam depois
    void this.registra(!!volta, 0);
  }

  /** Reserva o endereço da mesa. Mesa nova troca de código se ele estiver ocupado; mesa antiga insiste no dela. */
  private async registra(volta: boolean, vez: number): Promise<void> {
    if (this.fim) return;
    const outra = (ms: number) => { setTimeout(() => void this.registra(volta, vez + 1), ms); };
    try { await biblioteca(); } catch { return volta ? outra(3000) : this.caiu(); }
    if (this.fim) return;
    if (!volta) this.code = Array.from({ length: 4 }, () => LETTERS[rnd(LETTERS.length)]).join("");
    const peer = novoAparelho(PREFIXO + this.code);
    let pronto = false;
    this.peer = peer;
    const falha = (ocupado: boolean) => {
      if (pronto || this.fim) return;
      pronto = true;
      clearTimeout(tarde);
      peer.destroy();
      if (volta) outra(2500); else if (ocupado && vez < 5) outra(0); else this.caiu();
    };
    const tarde = setTimeout(() => falha(false), 14_000);
    peer.on("open", () => { if (pronto) return; pronto = true; clearTimeout(tarde); if (!volta) this.onopen?.(); });
    peer.on("error", (e) => falha(e?.type === "unavailable-id"));
    peer.on("connection", (c: Cano) => this.atende(c));
    // Perdeu só o apresentador: quem já está na mesa continua jogando.
    peer.on("disconnected", () => { if (pronto && !this.fim) setTimeout(() => { if (!peer.destroyed) try { peer.reconnect(); } catch { /* tenta na próxima */ } }, 2000); });
  }

  private atende(c: Cano): void {
    let g: Guest | null = null, sinal: ReturnType<typeof vigia> | null = null, saldo = LIMITE.mensagens, segundo = 0;
    const fecha = () => { sinal?.para(); if (g) { this.desk.exit(g, now()); g = null; } };
    c.on("open", () => {
      g = this.desk.enter((m) => { if (c.open) c.send(m); });
      sinal = vigia(c, () => { c.close(); fecha(); });
    });
    c.on("data", (m) => {
      sinal?.ouviu();
      const s = Math.floor(now() / 1000);
      if (s !== segundo) { segundo = s; saldo = LIMITE.mensagens; }
      if (!g || !m || typeof m !== "object" || saldo-- <= 0 || m.t === "open") return;
      try { this.desk.handle(g, m as ClientMsg, now()); } catch (e) { console.error(e); }
    });
    c.on("close", fecha);
    c.on("error", fecha);
    c.on("iceStateChanged", (s) => { if (s === "failed" || s === "closed") fecha(); });
  }

  send(m: ClientMsg): void { this.desk.handle(this.eu, m, now()); this.guarda(); }
  close(): void { this.desfaz(true); this.onclose?.(); }
  private caiu(): void { this.desfaz(true); this.onclose?.(); }
  private sai = () => { this.guarda(true); this.desfaz(false); };
  private desfaz(apaga: boolean): void {
    if (this.fim) return;
    this.fim = true;
    this.relogios.forEach((id) => clearInterval(id));
    removeEventListener("pagehide", this.sai);
    this.peer?.destroy();
    if (apaga) try { sessionStorage.removeItem(FOTO); } catch { /* sem armazenamento */ }
  }
  /** Guarda a mesa nesta aba, para a partida continuar se a tela principal recarregar. */
  private guarda(ja = false): void {
    if (this.fim) return;
    const sala = this.desk.rooms.get(this.code), marca = sala ? `${sala.rev}:${sala.game?.version ?? ""}` : "";
    if (!ja && marca === this.salvo) return;
    this.salvo = marca;
    try { if (sala) sessionStorage.setItem(FOTO, JSON.stringify(sala.foto(now()))); else sessionStorage.removeItem(FOTO); } catch { /* sem armazenamento: só não continua */ }
  }
}
function le(): FotoSala | null { try { return JSON.parse(sessionStorage.getItem(FOTO) ?? "null"); } catch { return null; } }

/** O celular: uma ligação direta com a tela principal. */
export class Visita implements Linha {
  onopen: Linha["onopen"] = null; onmessage: Linha["onmessage"] = null; onclose: Linha["onclose"] = null;
  private peer: Aparelho | null = null;
  private cano: Cano | null = null;
  private sinal: ReturnType<typeof vigia> | null = null;
  private fim = false;

  constructor(code: string) {
    addEventListener("pagehide", this.sai);
    document.addEventListener("visibilitychange", this.acendeu);
    biblioteca().then(() => {
      if (this.fim) return;
      const peer = this.peer = novoAparelho(`${PREFIXO}c-${uid()}`);
      peer.on("error", (e) => this.acaba(e?.type === "peer-unavailable" ? "sem-mesa" : undefined));
      peer.on("open", () => {
        if (this.cano || this.fim) return;
        const c = this.cano = peer.connect(PREFIXO + code, { reliable: true, serialization: "json" });
        c.on("open", () => { this.sinal = vigia(c, () => this.acaba()); this.onopen?.(); });
        c.on("data", (m) => { this.sinal?.ouviu(); if (m !== VIVO) this.onmessage?.(m); });
        c.on("close", () => this.acaba());
        c.on("error", () => this.acaba());
        c.on("iceStateChanged", (s) => { if (s === "failed" || s === "closed") this.acaba(); });
      });
    }, () => this.acaba());
  }
  private acendeu = () => { if (!document.hidden) this.sinal?.confere(); };
  private sai = () => { this.peer?.destroy(); };
  send(m: ClientMsg): void { if (this.cano?.open) this.cano.send(m); }
  close(): void { this.acaba(); }
  private acaba(motivo?: "sem-mesa"): void {
    if (this.fim) return;
    this.fim = true;
    this.sinal?.para();
    removeEventListener("pagehide", this.sai);
    document.removeEventListener("visibilitychange", this.acendeu);
    this.peer?.destroy();
    this.onclose?.(motivo);
  }
}

/** Na demonstração, a página de fora comanda a mesa. */
export class Vizinho implements Linha {
  onopen: Linha["onopen"] = null; onmessage: Linha["onmessage"] = null; onclose: Linha["onclose"] = null;
  private hear = (e: MessageEvent) => {
    if (e.source !== parent || !e.data?.domino) return;
    if (e.data.domino === "aberto") this.onopen?.(); else if (e.data.domino === "msg") this.onmessage?.(JSON.parse(e.data.texto));
  };
  constructor() { addEventListener("message", this.hear); setTimeout(() => parent.postMessage({ domino: "entra" }, "*"), 0); }
  send(m: ClientMsg): void { parent.postMessage({ domino: "msg", texto: JSON.stringify(m) }, "*"); }
  close(): void { removeEventListener("message", this.hear); parent.postMessage({ domino: "sai" }, "*"); this.onclose?.(); }
}
