import { useSyncExternalStore } from "react";
import { CAST } from "../../shared/elenco.ts";
import { skinOk, SKINS_SET } from "../../shared/pecas.ts";

export type Visao = "2d" | "25d" | "3d";
export interface Prefs {
  nick: string;
  who: number;
  skin: string;
  /** Destaca as peças que encaixam. Começa desligada. */
  ajuda: boolean;
  ordenar: boolean;
  visao: Visao;
  viuIntro: boolean;
  viuTreino: boolean;
  derrotas: number;
}
export function read<T extends object>(key: string, base: T, clean: (v: any) => T = (v) => v): T {
  try { return clean({ ...base, ...JSON.parse(localStorage.getItem(key) ?? "{}") }); } catch { return base; }
}
export function write(key: string, v: unknown): void { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* sem armazenamento: só não lembra */ } }

/** Valor guardado no aparelho que as telas acompanham. */
export function store<T extends object>(key: string, base: T, clean?: (v: any) => T) {
  let now = read(key, base, clean);
  const subs = new Set<() => void>();
  const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  const get = () => now;
  return { get, sub, set(change: Partial<T>) { now = { ...now, ...change }; write(key, now); subs.forEach((fn) => fn()); }, use: () => useSyncExternalStore(sub, get) };
}
export const touch = (): boolean => matchMedia("(pointer: coarse)").matches;
export const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const prefs = store<Prefs>("domino-ajustes", { nick: "", who: 0, skin: "branco", ajuda: false, ordenar: false, visao: "2d", viuIntro: false, viuTreino: false, derrotas: 0 }, (v) => ({
  ...v, nick: String(v.nick ?? "").slice(0, 16), who: CAST[v.who] ? v.who : 0, skin: skinOk(v.skin) ? v.skin : "branco", visao: ["2d", "25d", "3d"].includes(v.visao) ? v.visao : "2d",
  derrotas: Number.isFinite(v.derrotas) ? v.derrotas : 0,
}));

// ---------- cofre: moedas só do jogo, guardadas neste aparelho ----------
export interface Cofre { ganho: number; tem: string[]; pagos: string[] }
const PRESENTE = 100;
export const preco = (id: string): number => (skinOk(id) ? SKINS_SET[id].preco ?? 0 : 0);
export const cofre = store<Cofre>("domino-cofre", { ganho: PRESENTE, tem: [], pagos: [] }, (c) => ({
  ganho: Number.isFinite(c.ganho) ? Math.max(PRESENTE, Math.floor(c.ganho)) : PRESENTE,
  tem: Array.isArray(c.tem) ? [...new Set<string>(c.tem.filter((i: string) => preco(i) > 0))] : [],
  pagos: Array.isArray(c.pagos) ? c.pagos.filter((x: unknown) => typeof x === "string").slice(-20) : [],
}));
export const saldo = (c = cofre.get()): number => Math.max(0, c.ganho - c.tem.reduce((n, i) => n + preco(i), 0));
export const tem = (id: string, c = cofre.get()): boolean => skinOk(id) && (!preco(id) || c.tem.includes(id));
export function compra(id: string): boolean {
  if (!skinOk(id) || tem(id) || saldo() < preco(id)) return false;
  cofre.set({ tem: [...cofre.get().tem, id] });
  return true;
}
/** Paga uma vez só por partida, mesmo que a tela recarregue. */
export function ganha(n: number, recibo: string): boolean {
  const c = cofre.get();
  if (c.pagos.includes(recibo)) return false;
  cofre.set({ ganho: c.ganho + Math.max(0, Math.round(n) || 0), pagos: [...c.pagos, recibo].slice(-20) });
  return true;
}
if (!tem(prefs.get().skin)) prefs.set({ skin: "branco" });

// ---------- lugar na mesa, por aba, para voltar depois de recarregar ----------
export interface Session { code: string; token: string; /** Esta aba é a tela principal. */ tv: boolean }
let session: Session | null = null;
export function getSession(): Session | null {
  if (session || __PREVIEW__) return session;
  try { return JSON.parse(sessionStorage.getItem("domino-mesa") ?? "null"); } catch { return null; }
}
export function setSession(s: Session | null): void {
  session = s;
  if (__PREVIEW__) return; // na demonstração, a TV e os celulares dividem a mesma aba
  try { if (s) sessionStorage.setItem("domino-mesa", JSON.stringify(s)); else sessionStorage.removeItem("domino-mesa"); } catch { /* idem */ }
}
