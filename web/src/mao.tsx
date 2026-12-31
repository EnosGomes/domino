import { useEffect, useMemo, useState } from "react";
import { choicesFor, endsOf, makePlay, movesFor, TILES, type Arm, type Mode, type Play } from "../../shared/regras.ts";
import { layout } from "../../shared/mesa.ts";
import { Botao } from "./comum.tsx";
import { Corrente } from "./mesa.tsx";
import { PecaId } from "./peca.tsx";
import { prefs } from "./prefs.ts";
import { play as som } from "./som.ts";

interface Props {
  hand: number[]; plays: Play[]; mode: Mode; must: number | null; skin: string;
  minha: boolean; compra: boolean; monte: number;
  onPlay: (tile: number, arm: Arm) => void; onDraw: () => void;
  /** Usado nas lições, onde a ajuda vem ligada. */
  ajuda?: boolean;
}

/** As suas peças: tocar levanta, depois vem a confirmação. */
export function Mao({ hand, plays, mode, must, skin, minha, compra, monte, onPlay, onDraw, ajuda }: Props) {
  const p = prefs.use(), [sel, setSel] = useState<number | null>(null), [arm, setArm] = useState<Arm | null>(null), [erro, setErro] = useState(0);
  const lista = useMemo(() => (p.ordenar ? [...hand].sort((a, b) => TILES[b][1] - TILES[a][1] || TILES[b][0] - TILES[a][0]) : hand), [hand, p.ordenar]);
  const serve = useMemo(() => new Set(movesFor(hand, plays, mode, must).map((m) => m.tile)), [hand, plays, mode, must]);
  // Os lugares vêm na ordem em que aparecem na mesa: da esquerda para a direita, de cima para baixo.
  const opcoes = useMemo(() => (sel === null ? [] : choicesFor(sel, hand, plays, mode, must).map((o) => {
    const play = makePlay(plays, mode, o, 0);
    return { ...o, play, spot: layout([...plays, play])[plays.length] };
  }).sort((a, b) => a.spot.x - b.spot.x || a.spot.y - b.spot.y)), [sel, hand, plays, mode, must]);
  const destaca = ajuda ?? p.ajuda;
  useEffect(() => { if (sel !== null && !hand.includes(sel)) { setSel(null); setArm(null); } }, [hand]);
  useEffect(() => { setArm(null); setErro(0); }, [plays.length]);
  const toca = (t: number) => {
    setErro(0);
    setArm(null);
    if (sel === t) { setSel(null); return; }
    som("pega");
    setSel(t);
  };
  const escolhida = opcoes.length === 1 ? opcoes[0].arm : arm;
  const nao = () => { setSel(null); setArm(null); };
  const sim = () => {
    if (sel === null || !escolhida) return;
    som("joga");
    onPlay(sel, escolhida);
  };
  const encaixa = sel !== null && opcoes.length > 0;
  // Cabe em mais de um lugar: o mapa da mesa entra no lugar da mão até a pessoa decidir.
  const escolhe = sel !== null && minha && !compra && opcoes.length > 1;
  useEffect(() => { if (sel !== null && minha && !compra && !encaixa) { setErro((n) => n + 1); som("nao"); } }, [sel, minha]);
  let fala: any;
  if (sel !== null && minha && encaixa) {
    fala = !escolhida
      ? <><p>Onde você quer colocar?</p><div className="fila centro">{opcoes.map((o, i) => <Botao key={o.arm} tipo="forte" onClick={() => { som("pega"); setArm(o.arm); }}>{LETRAS[i]}, no {o.value}</Botao>)}<Botao onClick={nao}>Cancelar</Botao></div></>
      : <><p>{escolhe ? `Colocar no lugar ${LETRAS[opcoes.findIndex((o) => o.arm === escolhida)]}?` : "Jogar esta peça?"}</p><div className="sim-nao"><Botao tipo="forte" onClick={sim}>Sim</Botao><Botao onClick={nao}>Não</Botao></div></>;
  } else if (minha && compra) fala = <><p>Nenhuma peça sua encaixa.</p><Botao tipo="forte" onClick={() => { som("compra"); onDraw(); }}>Comprar do monte ({monte})</Botao></>;
  else if (minha && erro) fala = <p role="alert">{must !== null && !plays.length ? `Você abre com o ${TILES[must][0]} e ${TILES[must][1]}.` : "Essa peça não encaixa nas pontas."}</p>;
  else if (minha) fala = <p>{must !== null && !plays.length ? `Você tirou a maior peça. Abra com o ${TILES[must][0]} e ${TILES[must][1]}.` : "Toque na peça que quer jogar."}</p>;
  else fala = <p>{sel !== null ? "Espere a sua vez para jogar." : "Espere a sua vez."}</p>;
  const pontas = endsOf(plays, mode);
  return <div className="area-mao">
    <div className="pontas">{pontas.length > 0 && <><span>Pontas na mesa</span>{pontas.map((e) => <b key={e.arm}>{e.value}</b>)}</>}</div>
    {escolhe ? <div className="mapa"><Corrente plays={plays} skin={skin} places={2} max={46} escolhida={escolhida} onEscolhe={(a) => { som("pega"); setArm(a); }}
      vagas={opcoes.map((o, i) => ({ letra: LETRAS[i], play: o.play }))} /></div>
    : <div className="mao-e-lado">
      <div className={`mao n${lista.length > 14 ? "xl" : lista.length > 8 ? "g" : lista.length > 4 ? "m" : "p"}`}>{lista.map((t) => <button key={t} type="button" className={`${sel === t ? "sobe" : ""}${sel === t && erro ? " treme" : ""}${destaca && minha && !compra && !serve.has(t) ? " apaga" : ""}${destaca && minha && serve.has(t) ? " serve" : ""}`} aria-pressed={sel === t} aria-label={`Peça ${TILES[t][0]} e ${TILES[t][1]}`} onClick={() => toca(t)}><PecaId id={t} skin={skin} /></button>)}</div>
      <div className="lateral"><button type="button" aria-pressed={p.ordenar} onClick={() => { som("pega"); prefs.set({ ordenar: !p.ordenar }); }}><Icone tipo="ordem" />Ordenar</button>
        {ajuda === undefined && <button type="button" aria-pressed={p.ajuda} onClick={() => prefs.set({ ajuda: !p.ajuda })}><Icone tipo="ajuda" />Ajuda</button>}</div>
    </div>}
    <div className={`fala${minha ? " agora" : ""}`} aria-live="polite">{fala}</div>
  </div>;
}
const LETRAS = ["A", "B", "C", "D"];
function Icone({ tipo }: { tipo: "ordem" | "ajuda" }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{tipo === "ordem" ? <path d="M5 19V13M11 19V9M17 19V5M20 8l-3-3l-3 3" /> : <path d="M9 18h6M10 21h4M12 3a6.5 6.5 0 0 0-4 11.5q1 1 1 2h6q0-1 1-2A6.5 6.5 0 0 0 12 3z" />}</svg>;
}
