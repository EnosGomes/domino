import { useEffect, useMemo, useRef, useState } from "react";
import type { GameView, RoomConfig, SeatView } from "../../shared/protocolo.ts";
import type { Mood } from "./avatar.tsx";
import { Acordando, Boneco, Botao, Confirma, COR, craque, Escolha, fraseFim, Janela, lado, nomeDupla, PainelSom, Tabela, useMusica, useResta, vencedor } from "./comum.tsx";
import { Corrente, seatPos } from "./mesa.tsx";
import { onCommand } from "./nav.ts";
import { net, useNet } from "./net.ts";
import { Costas, PecaId } from "./peca.tsx";
import { prefs, type Visao } from "./prefs.ts";
import { qr } from "./qr.ts";
import { acelera, play } from "./som.ts";

export function resumo(c: RoomConfig): string {
  return `${c.mode === "cinco" ? "Pontos de 5" : "Modo normal"}, ${c.teams ? "em duplas" : "cada um por si"}, até ${c.target}. ${c.turnSec ? `${c.turnSec} segundos por jogada.` : "Sem limite de tempo."}`;
}
function Codigo({ text }: { text: string }) {
  const { d, n } = useMemo(() => {
    const m = qr(text);
    let path = "";
    m.forEach((row, r) => row.forEach((on, c) => { if (on) path += `M${c + 4} ${r + 4}h1v1h-1z`; }));
    return { d: path, n: m.length + 8 };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code para entrar pelo celular" shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

/** Antes da partida: QR code e quem já sentou. */
export function TvSala() {
  const { room, status } = useNet();
  useMusica(true);
  if (!room) return null;
  const c = room.cfg, url = `${location.origin}${location.pathname}#/mesa/${room.code}`, local = location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname);
  const lugar = (s: SeatView | null, i: number) => <li key={i} className={s ? "" : "vaga"} style={{ "--cor": COR[i] }}>
    {s ? <><Boneco who={s.who} mood={s.ready ? "win" : "idle"} /><strong>{s.name}</strong><span>{!s.online ? "Reconectando" : s.ready ? "Pronto" : s.leader ? "Líder, escolhendo a partida" : "Escolhendo"}</span></>
      : <><strong>Vaga livre</strong><span>Um bot senta aqui se ninguém entrar</span></>}</li>;
  const seats = room.seats.slice(0, c.places);
  return <main className="tv-sala">
    <section className="tv-qr">{__PREVIEW__ ? <p>O celular desta demonstração já está ao lado. No jogo publicado, aqui aparece o QR code.</p> : <><Codigo text={url} /><p>Sem câmera? Abra <b>{(location.host + location.pathname).replace(/(index\.html)?$/, "").replace(/\/$/, "")}</b> no celular e digite</p></>}<strong className="codigo">{room.code}</strong>
      {local && !__PREVIEW__ && <p className="nota">O jogo está aberto direto deste computador, e o celular não alcança esse endereço. Abra o jogo pelo endereço publicado.</p>}</section>
    <section className="tv-lugares"><h1>Aponte a câmera do celular</h1>
      {c.teams ? <div className="duplas">{[0, 1].map((k) => <div key={k}><h2>Dupla {k + 1}</h2><ul className="lugares">{[k, k + 2].map((i) => lugar(seats[i], i))}</ul></div>)}</div> : <ul className="lugares">{seats.map(lugar)}</ul>}
      <p className="resumo">{resumo(c)}</p><p className="nota">{room.blocked || "Tudo certo. O líder pode começar."}</p>
      {status !== "on" && <Acordando />}
      <Confirma pergunta="Encerrar esta mesa?" sim={() => net.leave()}>Encerrar a mesa</Confirma></section>
  </main>;
}

/** Sons do que acontece na mesa, só na tela principal. */
function useSons(v: GameView): void {
  const seen = useRef(-1);
  useEffect(() => {
    if (seen.current === v.lastNo && v.phase !== "deal") return;
    const first = seen.current < 0;
    seen.current = v.lastNo;
    if (first || !v.last) return;
    if (v.last.type === "play") { play(v.last.tile === 27 ? "baque" : "joga"); if (v.last.pts) setTimeout(() => play("ponto"), 160); }
    if (v.last.type === "pass") play("passa");
    if (v.last.type === "draw") play("compra");
  }, [v.lastNo]);
  useEffect(() => {
    if (v.phase === "deal") play("embaralha");
    if (v.phase === "round") setTimeout(() => play(v.end?.kind === "fechado" ? "fechou" : "ponto"), 500);
    if (v.phase === "over") play("vence");
  }, [v.phase, v.round]);
  const hot = v.players.some((p) => p.count === 1) && v.phase !== "round" && v.phase !== "over";
  useEffect(() => { acelera(hot ? 1.18 : 1); return () => acelera(1); }, [hot]);
}

export function TvJogo({ v }: { v: GameView }) {
  const p = prefs.use(), resta = useResta(), [menu, setMenu] = useState(false), [som, setSom] = useState(false), [placar, setPlacar] = useState(false);
  const [cam, setCam] = useState({ giro: 0, inc: 0, zoom: 1 }), arrasta = useRef<{ x: number; y: number } | null>(null);
  useSons(v);
  useMusica(!v.paused);
  const abre = (on: boolean) => { setMenu(on); net.send({ t: "pause", on }); };
  useEffect(() => onCommand((c) => {
    if (v.phase === "over") return false;
    if (c === "menu" || c === "cancel") { abre(true); return true; }
    if (p.visao !== "2d" && ["left", "right", "up", "down"].includes(c)) {
      setCam((k) => ({ ...k, giro: k.giro + (c === "left" ? -4 : c === "right" ? 4 : 0), inc: Math.max(-25, Math.min(20, k.inc + (c === "up" ? 3 : c === "down" ? -3 : 0))) }));
      return true;
    }
    return false;
  }), [p.visao, v.phase]);
  // Segurar Tab mostra o placar completo.
  useEffect(() => {
    const k = (on: boolean) => (e: KeyboardEvent) => { if (e.key === "Tab") { e.preventDefault(); setPlacar(on); } };
    const down = k(true), up = k(false), off = () => setPlacar(false);
    if (v.phase === "over" || menu) return;
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", off);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", off); };
  }, [v.phase, menu]);

  const n = v.sitters.length, share = v.phase === "turn" && resta !== null && v.cfg.turnSec ? Math.min(1, resta / (v.cfg.turnSec * 1000)) : 0;
  const tilt = p.visao !== "2d";
  const drag = {
    onPointerDown: (e: any) => { if (tilt) { arrasta.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); } },
    onPointerMove: (e: any) => {
      const a = arrasta.current;
      if (!a) return;
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      arrasta.current = { x: e.clientX, y: e.clientY };
      setCam((k) => ({ ...k, giro: k.giro + dx * 0.2, inc: Math.max(-25, Math.min(20, k.inc - dy * 0.15)) }));
    },
    onPointerUp: () => { arrasta.current = null; },
    onWheel: (e: any) => tilt && setCam((k) => ({ ...k, zoom: Math.max(0.7, Math.min(1.6, k.zoom * Math.exp(-e.deltaY * 0.001))) })),
  };
  const texto = v.paused ? "Mesa parada" : v.phase === "deal" ? (v.round === 1 ? "Embaralhando" : `Rodada ${v.round}`) : "";
  return <div className={`jogo v-${p.visao}`} style={{ "--giro": `${cam.giro}deg`, "--inc": `${cam.inc}deg`, "--zoom": cam.zoom }}>
    <div className="cena" {...drag}><div className="mundo"><div className="tampo"><i className="quina q1" /><i className="quina q2" />
      <Corrente plays={v.plays} skin={v.skin} places={n} />
      {v.pile > 0 && <div className="monte" aria-label={`Monte com ${v.pile} peças`}>{Array.from({ length: Math.min(v.pile, 14) }, (_, i) => <span key={i} style={{ "--i": i }}><Costas skin={v.skin} /></span>)}<b>{v.pile}</b></div>}
      {v.phase === "deal" && <div className="sopa" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <span key={`${v.round}${i}`} style={{ "--a": `${(i * 137) % 360}deg`, "--d": `${30 + ((i * 53) % 60)}%`, "--i": i }}><Costas skin={v.skin} /></span>)}</div>}
    </div></div></div>
    {v.sitters.map((s, i) => {
      const pl = v.players[i], pos = seatPos(i, n), on = v.turn === i && ["turn", "settle", "pass"].includes(v.phase), last = v.last && v.last.seat === i ? v.last : null;
      const hot = on && v.phase === "turn" && share > 0 && resta! < 5000;
      const win = v.end && v.end.side === lado(v, i) && v.phase === "round";
      const mood: Mood = win ? "win" : v.phase === "round" ? "sad" : hot ? "panic" : on && v.phase === "turn" ? "think" : v.phase === "pass" && on ? "sad" : "idle";
      return <section key={i} className={`lugar l${pos}${on ? " vez" : ""}`} style={{ "--cor": COR[i] }} aria-label={`${s.name}, ${pl.count} peças`}>
        <Boneco who={s.who} mood={mood} />
        <div className="placa"><strong>{s.name}</strong><span>{s.away ? "Bot jogando por enquanto" : s.bot ? "Bot" : pl.count === 1 ? "Última peça!" : `${pl.count} peças`}</span><b>{pl.score}</b>
          {on && share > 0 && <i className="pavio"><u style={{ transform: `scaleX(${share.toFixed(3)})` }} /></i>}</div>
        <div className="mao-tv">{pl.left ? pl.left.map((id) => <PecaId key={id} id={id} skin={v.skin} />) : Array.from({ length: pl.count }, (_, k) => <Costas key={k} skin={s.skin} />)}</div>
        {last && (v.phase === "settle" || v.phase === "pass" || v.phase === "turn") && <Balao key={v.lastNo} h={last} />}
      </section>;
    })}
    {v.cfg.teams && <div className="placar-dupla">{[0, 1].map((k) => <span key={k} style={{ "--cor": COR[k] }}>{nomeDupla(v, k)} <b>{v.scores[k]}</b></span>)}</div>}
    <div className="canto"><span>{v.cfg.mode === "cinco" ? "Pontos de 5" : "Normal"}, até {v.cfg.target}</span><Botao tipo="leve" onClick={() => abre(true)}>Menu</Botao></div>
    {texto && <p className="aviso" role="status">{texto}</p>}
    {v.phase === "deal" && !v.paused && resta !== null && resta < 1500 && <p className="aviso baixo">{v.sitters[v.starter].name} começa</p>}
    {v.phase === "round" && <div className="fim-rodada" role="status"><h2>{fraseFim(v).titulo}</h2><p>{fraseFim(v).texto}</p></div>}
    {v.phase === "over" && <Final v={v} eu={null} rodape={<><p className="nota">O líder escolhe no celular: jogar de novo ou voltar à sala.</p><Botao onClick={() => net.leave()}>Encerrar a mesa</Botao></>} />}
    {placar && <div className="veu solto"><div className="janela larga"><h2>Placar</h2><Tabela v={v} eu={null} /></div></div>}
    {menu && !som && <Janela titulo="Mesa parada" fecha={() => abre(false)}>
      <Botao tipo="forte" data-foco onClick={() => abre(false)}>Continuar</Botao>
      <Escolha nome="Mesa" valor={p.visao} opcoes={VISOES} muda={(visao) => { prefs.set({ visao }); setCam({ giro: 0, inc: 0, zoom: 1 }); }} />
      {tilt && <><p className="nota">Arraste ou use as setas para girar a mesa. A roda do mouse aproxima.</p><Botao onClick={() => setCam({ giro: 0, inc: 0, zoom: 1 })}>Voltar a câmera ao padrão</Botao></>}
      <Botao onClick={() => setSom(true)}>Som</Botao><Confirma pergunta="Encerrar para todo mundo?" sim={() => net.leave()}>Encerrar a mesa</Confirma></Janela>}
    {som && <PainelSom fecha={() => setSom(false)} />}
  </div>;
}
export const VISOES: [Visao, string][] = [["2d", "2D"], ["25d", "2.5D"], ["3d", "3D"]];

function Balao({ h }: { h: NonNullable<GameView["last"]> }) {
  if (h.type === "pass") return <span className="balao">Passou</span>;
  if (h.type === "draw") return <span className="balao">Comprou</span>;
  return h.pts ? <span className="balao pontos">+{h.pts}</span> : null;
}

export function Final({ v, eu, rodape }: { v: GameView; eu: number | null; rodape: any }) {
  const best = Math.max(...v.scores), won = eu === null || v.players[eu].score === best, top = v.sitters.map((s, i) => ({ s, i })).filter(({ i }) => v.players[i].score === best);
  return <div className="veu final" data-layer>{won && <div className="confete" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.13) % 2}s`, "--t": `${(i * 97) % 720 - 360}deg` }} />)}</div>}
    <div className="final-caixa"><h2 className="titulao">{eu === null || !won ? `${vencedor(v)} ${v.cfg.teams ? "ganharam" : "ganhou"}` : "Você ganhou"}</h2>
      <div className="campeoes">{top.map(({ s, i }) => <Boneco key={i} who={s.who} mood="win" />)}</div>
      <div className="janela larga"><p className="craque">Craque da mesa: <b>{craque(v).name}</b></p><Tabela v={v} eu={eu} /></div><div className="fila centro">{rodape}</div></div></div>;
}
