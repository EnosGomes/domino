import type { Happened, View } from "./partida.ts";
import type { Arm, BotLevel, Config } from "./regras.ts";

export interface RoomConfig extends Config {
  /** Lugares da mesa, contando os bots. */
  places: 2 | 3 | 4;
  botLevel: BotLevel;
}
export interface SeatView { id: string; name: string; who: number; skin: string; leader: boolean; ready: boolean; online: boolean }
export interface RoomView {
  code: string;
  phase: "lobby" | "game";
  cfg: RoomConfig;
  /** Quatro lugares em volta da mesa. null é vaga (ou bot, ao começar). */
  seats: (SeatView | null)[];
  blocked: string;
  /** Vitórias da turma desde que a sala abriu, por id. */
  wins: Record<string, number>;
}
/** Quem está sentado em cada lugar da partida. */
export interface Sitter { id: string; name: string; who: number; skin: string; bot: BotLevel | null; away: boolean }
export interface GameView extends View { sitters: Sitter[]; skin: string; /** Número da partida, para pagar as moedas uma vez só. */ gid: string; botLevel: BotLevel | null }

export type ClientMsg =
  | { t: "ping" }
  | { t: "open" }
  | { t: "join"; code: string; nick: string; who: number; skin: string }
  | { t: "resume"; code: string; token: string }
  | { t: "leave" }
  | { t: "profile"; who: number; skin: string }
  | { t: "ready"; on: boolean }
  | { t: "config"; cfg: Partial<RoomConfig> }
  | { t: "swap"; a: number; b: number }
  | { t: "kick"; id: string }
  | { t: "start" } | { t: "restart" } | { t: "lobby" }
  | { t: "pause"; on: boolean }
  | { t: "play"; tile: number; arm: Arm }
  | { t: "draw" };
export type ServerMsg =
  | { t: "pong" }
  /** `you` é o seu id na sala, ou "tv" para a tela principal. */
  | { t: "joined"; code: string; token: string; you: string }
  | { t: "room"; room: RoomView }
  | { t: "game"; view: GameView | null }
  | { t: "error"; msg: string }
  | { t: "left"; msg: string };
export type { Happened };
