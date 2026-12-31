import { useEffect, useRef, useState } from "react";
import { checkNick } from "../../shared/clean.ts";
import { CAST } from "../../shared/elenco.ts";
import { SKINS_SET } from "../../shared/pecas.ts";
import type { GameView, RoomConfig } from "../../shared/protocolo.ts";
import { movesFor, TARGETS, type BotLevel } from "../../shared/regras.ts";
import { Acordando, Boneco, Botao, Confirma, COR, Escolha, fraseFim, Janela, lado, Pagina, PainelSom, Tabela, useMusica, useResta } from "./comum.tsx";
import { Moeda } from "./loja.tsx";
import { Mao } from "./mao.tsx";
import { net, useNet } from "./net.ts";
import { Peca } from "./peca.tsx";
import { cofre, ganha, prefs, saldo, tem } from "./prefs.ts";
import { play } from "./som.ts";
import { Final, resumo } from "./tv.tsx";

export function EscolhePersonagem({ valor, muda }: { valor: number; muda: (n: number) => void }) {
  return <div className="elenco" role="radiogroup" aria-label="Personagem">{CAST.map((c, i) => <button key={c.name} type="button" role="radio" aria-checked={i === valor} onClick={() => muda(i)}><Boneco who={i} /><strong>{c.name}</strong><small>{c.bio}</small></button>)}</div>;
}
export function EscolheDomino({ valor, muda }: { valor: string; muda: (s: string) => void }) {
  const c = cofre.use();
  return <div className="campo"><span className="rotulo">Seu dominó</span><div className="dominos" role="radiogroup" aria-label="Seu dominó">{Object.keys(SKINS_SET).filter((id) => tem(id, c)).map((id) => <button key={id} type="button" role="radio" aria-checked={id === valor} onClick={() => muda(id)}><Peca a={6} b={3} skin={id} label={false} /><span>{SKINS_SET[id].nome}</span></button>)}</div></div>;
}

/** Entrar na mesa, pelo QR code ou pelo código. */
export function Entrar({ code, volta }: { code: string; volta: () => void }) {
  const p = prefs.use(), st = useNet(), [cod, setCod] = useState(code), [tentou, setTentou] = useState(false), [quer, setQuer] = useState(false), nick = checkNick(p.nick);
  useEffect(() => { if (code) net.connect({ code }); }, []); // pelo QR code, já vai ligando
  const vai = () => { setTentou(true); if (!nick.ok) return; setQuer(true); net.notice(""); net.connect({ code: cod.trim() }); net.send({ t: "join", code: cod.trim(), nick: nick.nick, who: p.who, skin: p.skin }); };
  return <Pagina titulo="Sentar à mesa" volta={volta}><form className="painel pilha" onSubmit={(e: any) => { e.preventDefault(); vai(); }}>
    {!code && <label className="campo"><span className="rotulo">Código que aparece na tela principal</span><input className="cod" type="text" maxLength={4} autoCapitalize="characters" autoComplete="off" value={cod} onChange={(e: any) => setCod(e.target.value.toUpperCase())} /></label>}
    <label className="campo"><span className="rotulo">Seu nome</span><input type="text" maxLength={16} autoComplete="off" value={p.nick} placeholder="De 2 a 16 letras" onChange={(e: any) => prefs.set({ nick: e.target.value })} />{tentou && !nick.ok && <span className="erro" role="alert">{nick.error}</span>}</label>
    <EscolhePersonagem valor={p.who} muda={(who) => prefs.set({ who })} />
    <EscolheDomino valor={p.skin} muda={(skin) => prefs.set({ skin })} />
    {quer && <Acordando />}{st.notice && <p className="erro" role="alert">{st.notice}</p>}
    <button type="submit" className="btn forte" disabled={cod.trim().length !== 4 || quer && st.status === "waking"}>{quer && st.status === "waking" ? "Entrando..." : "Entrar"}</button>
  </form></Pagina>;
}

export function CelSala() {
  const { room, you, status } = useNet(), p = prefs.use(), [som, setSom] = useState(false), [troca, setTroca] = useState<number | null>(null), [sai, setSai] = useState(false);
  useMusica(false);
  if (!room) return null;
  const c = room.cfg, eu = room.seats.find((s) => s?.id === you), lider = !!eu?.leader, muda = (cfg: Partial<RoomConfig>) => net.send({ t: "config", cfg });
  const perfil = (x: { who?: number; skin?: string }) => { prefs.set(x); const q = prefs.get(); net.send({ t: "profile", who: q.who, skin: q.skin }); };
  const lugar = (i: number) => { if (troca === null) setTroca(i); else { if (troca !== i) net.send({ t: "swap", a: troca, b: i }); setTroca(null); } };
  return <Pagina titulo={`Mesa ${room.code}`} volta={() => setSai(true)} extra={<Botao tipo="leve" onClick={() => setSom(true)}>Som</Botao>}>
    {status !== "on" && <Acordando />}
    <section className="painel pilha">
      <ul className="lugares">{room.seats.slice(0, c.places).map((s, i) => <li key={i} className={`${s ? "" : "vaga"}${troca === i ? " pega" : ""}`} style={{ "--cor": COR[c.teams ? i % 2 : i] }}>
        {s && <Boneco who={s.who} mood={s.ready ? "win" : "idle"} />}<strong>{s ? `${s.name}${s.id === you ? " (você)" : ""}` : "Bot"}</strong>
        <span>{c.teams ? `Dupla ${(i % 2) + 1}. ` : ""}{!s ? "Entra se ninguém sentar" : !s.online ? "Reconectando" : `${s.ready ? "Pronto" : "Escolhendo"}${s.leader ? ", líder" : ""}`}</span>
        {lider && <div className="fila">{c.teams && <Botao aria-pressed={troca === i} onClick={() => lugar(i)}>{troca === null ? "Trocar" : troca === i ? "Escolha outro" : "Com este"}</Botao>}{s && s.id !== you && !c.teams && <Botao onClick={() => net.send({ t: "kick", id: s.id })}>Tirar</Botao>}</div>}</li>)}</ul>
      <div className="fila"><Botao tipo={eu?.ready ? "" : "forte"} aria-pressed={!!eu?.ready} onClick={() => net.send({ t: "ready", on: !eu?.ready })}>{eu?.ready ? "Não estou pronto" : "Pronto"}</Botao>
        {lider && <Botao tipo="forte" disabled={!!room.blocked} onClick={() => net.send({ t: "start" })}>Começar</Botao>}</div>
      <p className="nota" role="status">{room.blocked || (lider ? "Tudo certo. Pode começar." : "Tudo certo. Esperando o líder começar.")}</p></section>
    <section className="painel pilha"><h2>Partida</h2>
      {!lider ? <p>{resumo(c)} Só o líder pode mudar.</p> : <>
        <Escolha nome="Modo" valor={c.mode} opcoes={[["normal", "Normal"], ["cinco", "Pontos de 5"]]} muda={(mode) => muda({ mode })} />
        <p className="nota">{c.mode === "cinco" ? "Quando as pontas da mesa somam 5, 10, 15, 20 e assim por diante, quem jogou ganha esse valor. Quem bate leva o que sobrou nas outras mãos." : "Cada batida vale 1 ponto."}</p>
        <Escolha nome="Joga até" valor={c.target} opcoes={TARGETS[c.mode].list.map((n) => [n, String(n)] as const)} muda={(target) => muda({ target })} />
        <Escolha nome="Lugares na mesa" valor={c.places} opcoes={[[2, "2"], [3, "3"], [4, "4"]]} muda={(places) => muda({ places })} />
        {c.places === 4 && <Escolha nome="Times" valor={c.teams} opcoes={[[false, "Cada um por si"], [true, "Duplas"]]} muda={(teams) => muda({ teams })} />}
        <Escolha nome="Tempo por jogada" valor={c.turnSec} opcoes={[[10, "10 s"], [15, "15 s"], [20, "20 s"], [30, "30 s"], [45, "45 s"], [60, "60 s"], [0, "Sem limite"]]} muda={(turnSec) => muda({ turnSec })} />
        <Escolha nome="Dificuldade dos bots" valor={c.botLevel} opcoes={NIVEIS} muda={(botLevel) => muda({ botLevel })} />
        <p className="nota">A mesa usa o dominó do líder.</p></>}</section>
    <section className="painel pilha"><EscolhePersonagem valor={p.who} muda={(who) => perfil({ who })} /><EscolheDomino valor={p.skin} muda={(skin) => perfil({ skin })} /></section>
    {som && <PainelSom fecha={() => setSom(false)} />}
    {sai && <Janela titulo="Sair da mesa?" fecha={() => setSai(false)}><div className="fila"><Botao tipo="perigo" onClick={() => net.leave()}>Sair</Botao><Botao onClick={() => setSai(false)}>Ficar</Botao></div></Janela>}
  </Pagina>;
}
export const NIVEIS: [BotLevel, string][] = [["facil", "Fácil"], ["medio", "Médio"], ["dificil", "Difícil"]];

/** Moedas da partida: jogar vale um pouco, ganhar mais, e cada batida soma. */
export function rende(v: GameView): number {
  const i = v.seat!, st = v.players[i].stats, won = v.players[i].score === Math.max(...v.scores);
  const boas = Math.min(40, st.rounds * 7 + (v.cfg.mode === "cinco" ? Math.floor(st.pts / 10) : 0));
  return Math.round((25 + (won ? 25 : 0) + boas) * ({ facil: 0.8, medio: 1, dificil: 1.3 }[v.botLevel ?? "medio"]));
}

export function CelJogo({ v }: { v: GameView }) {
  const { room, you } = useNet(), p = prefs.use(), resta = useResta(), [menu, setMenu] = useState(false), [som, setSom] = useState(false), [placar, setPlacar] = useState(false);
  const i = v.seat!, eu = v.sitters[i], minha = v.phase === "turn" && v.turn === i && !v.paused, lider = !!room?.seats.find((s) => s?.id === you)?.leader;
  const compra = minha && v.pile > 0 && !temJogada(v);
  const share = minha && v.cfg.turnSec && resta !== null ? Math.min(1, resta / (v.cfg.turnSec * 1000)) : 0, quente = share > 0 && resta! < 5000;
  useMusica(false);
  useEffect(() => { if (minha) { navigator.vibrate?.([90, 50, 90]); play("vez"); } }, [minha, v.turnNo]);
  useEffect(() => { if (quente) { play("tempo"); navigator.vibrate?.(30); } }, [quente && Math.ceil(resta! / 1000)]);
  const premio = useRef<number | null>(null), won = v.players[i].score === Math.max(...v.scores);
  useEffect(() => {
    if (v.phase !== "over") return;
    premio.current = rende(v);
    if (ganha(premio.current, v.gid)) prefs.set({ derrotas: won ? 0 : p.derrotas + 1 });
    play(won ? "vence" : "perde");
  }, [v.phase]);
  // Segurar o botão mostra o placar; soltar esconde.
  const segura = { onPointerDown: () => setPlacar(true), onPointerUp: () => setPlacar(false), onPointerLeave: () => setPlacar(false), onPointerCancel: () => setPlacar(false), onContextMenu: (e: any) => e.preventDefault(), onKeyDown: (e: any) => e.key === "Enter" && setPlacar(true), onKeyUp: () => setPlacar(false) };
  const acabou = v.phase === "round";
  return <div className={`cel${minha ? " minha" : ""}`} data-quente={quente || undefined} style={{ "--cor": COR[i] }}>
    <header className="cel-topo"><Boneco who={eu.who} mood={acabou ? (v.end!.side === lado(v, i) ? "win" : "sad") : quente ? "panic" : minha ? "think" : "idle"} />
      <div><strong>{eu.name}</strong><span>{v.players[i].score} de {v.cfg.target}{v.cfg.teams ? `, com ${v.sitters[(i + 2) % 4].name}` : ""}</span></div>
      <Botao tipo="leve" {...segura}>Placar</Botao><Botao tipo="leve" onClick={() => setMenu(true)}>Menu</Botao>
      <i className="pavio"><u style={{ transform: `scaleX(${share.toFixed(3)})` }} /></i></header>
    <p className="de-quem" role="status">{v.paused ? "Mesa parada" : v.phase === "deal" ? "Embaralhando. Suas peças já chegaram." : acabou ? "" : minha ? "Sua vez" : v.phase === "pass" && v.turn === i ? "Você não tinha peça e passou" : `Vez de ${v.sitters[v.turn].name}`}</p>
    {acabou ? <div className="cel-fim"><h2>{fraseFim(v).titulo}</h2><p>{fraseFim(v).texto}</p></div>
      : <Mao hand={v.hand} plays={v.plays} mode={v.cfg.mode} must={v.must !== null && v.hand.includes(v.must) ? v.must : v.plays.length ? null : v.must} skin={p.skin} minha={minha} compra={compra} monte={v.pile} onPlay={(tile, arm) => net.send({ t: "play", tile, arm })} onDraw={() => net.send({ t: "draw" })} />}
    {placar && <div className="veu solto"><div className="janela larga"><h2>Placar</h2><Tabela v={v} eu={i} /></div></div>}
    {v.phase === "over" && <Final v={v} eu={i} rodape={<><p className="ganho"><Moeda /> +{rende(v)} moedas. Você tem {saldo()}.</p>
      {!won && p.derrotas >= 3 && <p className="nota">Que tal um treino, ou bots no Fácil?</p>}
      {lider ? <><Botao tipo="forte" onClick={() => net.send({ t: "restart" })}>Jogar de novo</Botao><Botao onClick={() => net.send({ t: "lobby" })}>Voltar à sala</Botao></> : <p className="nota">Esperando {room?.seats.find((s) => s?.leader)?.name ?? "o líder"} escolher.</p>}
      <Botao onClick={() => net.leave()}>Sair da mesa</Botao></>} />}
    {menu && !som && <Janela titulo="Menu" fecha={() => setMenu(false)}><Botao tipo="forte" data-foco onClick={() => setMenu(false)}>Continuar jogando</Botao>
      <Escolha nome="Ajuda: destacar as peças que encaixam" valor={p.ajuda} opcoes={[[false, "Desligada"], [true, "Ligada"]]} muda={(ajuda) => prefs.set({ ajuda })} />
      <Escolha nome="Ordenar as peças" valor={p.ordenar} opcoes={[[false, "Não"], [true, "Sim"]]} muda={(ordenar) => prefs.set({ ordenar })} />
      <Botao onClick={() => setSom(true)}>Som</Botao>
      {lider && <Botao onClick={() => { net.send({ t: "pause", on: !v.paused }); setMenu(false); }}>{v.paused ? "Continuar a mesa" : "Parar a mesa"}</Botao>}
      {lider && <Confirma pergunta="Começar tudo de novo?" sim={() => { setMenu(false); net.send({ t: "restart" }); }}>Reiniciar partida</Confirma>}
      <Confirma pergunta="Um bot fica no seu lugar. Sair?" sim={() => net.leave()}>Sair da mesa</Confirma></Janela>}
    {som && <PainelSom fecha={() => setSom(false)} />}
  </div>;
}
const temJogada = (v: GameView): boolean => movesFor(v.hand, v.plays, v.cfg.mode, v.must).length > 0;
