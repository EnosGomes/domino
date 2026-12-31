import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CAST } from "../../shared/elenco.ts";
import type { GameView, Sitter } from "../../shared/protocolo.ts";
import { Avatar, type Mood } from "./avatar.tsx";
import { onCommand } from "./nav.ts";
import { net, useNet } from "./net.ts";
import { musica, play, sons, unlockAudio } from "./som.ts";

export const PORTAL = "https://enosgomes.github.io/tito-games/";
type Kids = { children?: ReactNode };
export function Botao({ children, tipo = "", ...rest }: Kids & { tipo?: "" | "forte" | "leve" | "perigo"; [p: string]: any }) {
  return <button type="button" className={`btn ${tipo}`} {...rest}>{children}</button>;
}
export function Escolha<T extends string | number | boolean>({ nome, valor, opcoes, muda, trava }: { nome: string; valor: T; opcoes: readonly (readonly [T, string])[]; muda: (v: T) => void; trava?: boolean }) {
  return <div className="campo" role="radiogroup" aria-label={nome}><span className="rotulo">{nome}</span>
    <div className="opcoes">{opcoes.map(([v, t]) => <button key={String(v)} type="button" role="radio" aria-checked={v === valor} disabled={trava} onClick={() => muda(v)}>{t}</button>)}</div></div>;
}
export function Janela({ titulo, fecha, children, larga }: Kids & { titulo: string; fecha?: () => void; larga?: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ((box.current?.querySelector("[data-foco]") ?? box.current?.querySelector("button,input")) as HTMLElement | null)?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => onCommand((c) => { if (c !== "cancel" && c !== "menu") return false; fecha?.(); return true; }), [fecha]);
  return <div className="veu" data-layer><div className={`janela${larga ? " larga" : ""}`} role="dialog" aria-modal="true" aria-label={titulo} ref={box}><h2>{titulo}</h2>{children}</div></div>;
}
export function Confirma({ children, pergunta, sim }: Kids & { pergunta: string; sim: () => void }) {
  const [on, set] = useState(false);
  if (!on) return <Botao onClick={() => set(true)}>{children}</Botao>;
  return <div className="confirma"><span>{pergunta}</span><Botao tipo="perigo" onClick={() => { set(false); sim(); }}>Sim</Botao><Botao onClick={() => set(false)}>Não</Botao></div>;
}
export const Boneco = ({ who, mood = "idle" as Mood }: { who: number; mood?: Mood }) => <Avatar look={CAST[who].avatar} mood={mood} />;
export function Pagina({ titulo, volta, children, extra }: Kids & { titulo: string; volta: () => void; extra?: ReactNode }) {
  useEffect(() => onCommand((c) => { if (c !== "cancel") return false; volta(); return true; }), [volta]);
  return <main className="pagina"><header className="topo"><Botao tipo="leve" onClick={volta}>Voltar</Botao><h1>{titulo}</h1>{extra}</header>{children}</main>;
}

// ---------- som ----------
export function PainelSom({ fecha }: { fecha: () => void }) {
  const s = sons.use(), off = !s.comEfeitos && !s.comMusica;
  useEffect(() => { unlockAudio(); musica(true); return () => musica(tocaAqui); }, []);
  const linha = (nome: string, q: "efeitos" | "musica", liga: "comEfeitos" | "comMusica") => <div className="linha-som">
    <label htmlFor={`som-${q}`}>{nome}</label>
    <input id={`som-${q}`} type="range" min="0" max="100" step="5" value={s[q]} onChange={(e: any) => sons.set({ [q]: Number(e.target.value), [liga]: true })} onPointerUp={() => q === "efeitos" && play("joga")} onKeyUp={() => q === "efeitos" && play("joga")} />
    <output>{s[q]}%</output>
    <Botao aria-pressed={s[liga]} onClick={() => sons.set({ [liga]: !s[liga] })}>{s[liga] ? "Ligado" : "Desligado"}</Botao></div>;
  return <Janela titulo="Som" fecha={fecha}>{linha("Efeitos", "efeitos", "comEfeitos")}{linha("Música", "musica", "comMusica")}
    <div className="fila"><Botao onClick={() => sons.set({ comEfeitos: off, comMusica: off })}>{off ? "Ligar os dois" : "Desligar os dois"}</Botao><Botao tipo="forte" data-foco onClick={fecha}>Pronto</Botao></div></Janela>;
}
let tocaAqui = false;
/** Diz se esta tela tem música. O painel de som devolve ao estado certo quando fecha. */
export function useMusica(on: boolean): void { useEffect(() => { tocaAqui = on; musica(on); }, [on]); }

// ---------- ligando os aparelhos ----------
export function Acordando() {
  const { status, since, you } = useNet(), [, tick] = useState(0), sala = you === "tv" || !you && !location.hash.startsWith("#/mesa/");
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  if (status !== "waking") return null;
  const s = Math.floor((Date.now() - since) / 1000);
  return <div className="acordando" role="status"><strong>{you ? "Procurando a tela principal" : "Conectando"}</strong>
    <p>{s < 10 ? "Só um instante." : sala ? "Está demorando. Confira a internet. Continuo tentando." : "Está demorando. Confira se a tela principal continua aberta e se o celular está no mesmo Wi-Fi que ela."}</p></div>;
}

// ---------- ranking ----------
export const lado = (v: GameView, i: number): number => (v.cfg.teams ? i % 2 : i);
export const COR = ["var(--j0)", "var(--j1)", "var(--j2)", "var(--j3)"];
interface Linha { i: number; s: Sitter; pontos: number; batidas: number; feitos: number; passou: number }
const frente = (a: Linha, b: Linha) => b.pontos - a.pontos || b.batidas - a.batidas || b.feitos - a.feitos || a.passou - b.passou;
export function linhas(v: GameView): (Linha & { lugar: number })[] {
  const all = v.sitters.map((s, i) => ({ i, s, pontos: v.players[i].score, batidas: v.players[i].stats.rounds, feitos: v.players[i].stats.pts, passou: v.players[i].stats.passes }));
  return [...all].sort(frente).map((l) => ({ ...l, lugar: 1 + all.filter((o) => frente(o, l) < 0).length }));
}
export const nomeDupla = (v: GameView, k: number): string => `${v.sitters[k].name} e ${v.sitters[k + 2].name}`;
/** Nome de quem ganhou: pessoa ou dupla. */
export const vencedor = (v: GameView): string => {
  const best = v.scores.indexOf(Math.max(...v.scores));
  return v.cfg.teams ? nomeDupla(v, best) : v.sitters[best].name;
};
export function Tabela({ v, eu }: { v: GameView; eu: number | null }) {
  const all = linhas(v), cinco = v.cfg.mode === "cinco";
  const bloco = (titulo: string, rows: typeof all, key: string, cor?: string) => <table className="ranking" key={key} style={{ "--cor": cor }}>
    <thead><tr><th scope="col"><span className="so-leitor">Lugar</span></th><th scope="col">{titulo}</th>{!v.cfg.teams && <th scope="col">Pontos</th>}<th scope="col">Batidas</th>{cinco && <th scope="col">Fez</th>}<th scope="col">Passou</th></tr></thead>
    <tbody>{rows.map((l) => <tr key={l.i} className={`${l.i === eu ? "eu" : ""}${l.s.away ? " fora" : ""}`}>
      <td>{v.cfg.teams ? "" : `${l.lugar}º`}</td><th scope="row"><b className="selo" style={{ background: COR[l.i] }} />{l.s.name}{l.i === eu && " (você)"}{l.s.bot && <small> bot</small>}{l.s.away && <small> caiu</small>}</th>
      {!v.cfg.teams && <td>{l.pontos}</td>}<td>{l.batidas}</td>{cinco && <td>{l.feitos}</td>}<td>{l.passou}</td></tr>)}</tbody></table>;
  if (!v.cfg.teams) return bloco("Jogador", all, "todos");
  const ordem = v.scores[1] > v.scores[0] ? [1, 0] : [0, 1];
  return <div className="duas-tabelas">{ordem.map((k) => bloco(`Dupla: ${v.scores[k]} ${v.scores[k] === 1 ? "ponto" : "pontos"}`, all.filter((l) => l.i % 2 === k), String(k), COR[k]))}</div>;
}
/** O craque: quem mais bateu; no empate, quem fez mais pontos com as próprias peças. */
export const craque = (v: GameView): Sitter => [...linhas(v)].sort((a, b) => b.batidas - a.batidas || b.feitos - a.feitos || a.passou - b.passou)[0].s;

export function useResta(): number | null {
  const [r, set] = useState<number | null>(net.remaining());
  useEffect(() => { const id = setInterval(() => set(net.remaining()), 100); return () => clearInterval(id); }, []);
  return r;
}
/** Frase do fim da rodada. */
export function fraseFim(v: GameView): { titulo: string; texto: string } {
  const e = v.end!, nome = e.seat === null ? "" : v.sitters[e.seat].name, p = (n: number) => `${n} ${n === 1 ? "ponto" : "pontos"}`;
  if (e.kind === "batida") return { titulo: `${nome} bateu!`, texto: e.pts ? `Ganhou ${p(e.pts)}.` : "Os outros não tinham pontos na mão." };
  if (e.kind === "alvo") return { titulo: `${nome} chegou lá!`, texto: `Fez ${p(v.scores[e.side!])} na mesa.` };
  if (e.side === null) return { titulo: "O jogo fechou", texto: "Empate na contagem. Ninguém pontua." };
  return { titulo: "O jogo fechou", texto: `${v.cfg.teams ? nomeDupla(v, e.side) : nome} ${v.cfg.teams ? "tinham" : "tinha"} menos na mão. Ganhou ${p(e.pts)}.` };
}
