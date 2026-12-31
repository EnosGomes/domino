import { useEffect, useRef, useState } from "react";
import { Bot } from "../../shared/bots.ts";
import { Partida, type State, type View } from "../../shared/partida.ts";
import { makePlay, tableSum, tileId as t, type Arm, type BotLevel, type Mode, type Play } from "../../shared/regras.ts";
import { NIVEIS } from "./celular.tsx";
import { Botao, Escolha, Pagina } from "./comum.tsx";
import { Moeda } from "./loja.tsx";
import { Mao } from "./mao.tsx";
import { Corrente } from "./mesa.tsx";
import { ganha, prefs, store } from "./prefs.ts";
import { play } from "./som.ts";

type Ev = { tipo: "jogou" | "comprou" | "bateu"; pts: number; soma: number };
interface Passo { diga: string; dica: string; espera: Ev["tipo"]; serve?: (e: Ev) => boolean; mesa?: { modo: Mode; mao: number[]; monte?: number[]; jogadas: [number, number, Arm][] } }
interface Licao { id: string; nome: string; passos: Passo[] }
const LICOES: Licao[] = [
  { id: "encaixar", nome: "Encaixar uma peça", passos: [
    { diga: "As pontas da mesa são 6 e 3. Jogue uma peça que tenha um desses números.", dica: "Toque na peça 5 e 3, e depois em Sim.", espera: "jogou", mesa: { modo: "normal", mao: [t(3, 5), t(1, 2), t(4, 4)], jogadas: [[6, 3, "raiz"]] } },
    { diga: "Agora a peça serve nas duas pontas. Escolha onde colocar e confirme.", dica: "Toque na peça 5 e 2, depois no lugar A ou B, e em Sim.", espera: "jogou", mesa: { modo: "normal", mao: [t(2, 5), t(1, 1)], jogadas: [[5, 2, "raiz"]] } }] },
  { id: "camburao", nome: "O camburão", passos: [
    { diga: "Camburão é a peça com os dois lados iguais. Jogue o 4 e 4.", dica: "Ele fica atravessado na mesa. Toque nele e em Sim.", espera: "jogou", mesa: { modo: "normal", mao: [t(1, 6), t(4, 4), t(0, 2)], jogadas: [[4, 5, "raiz"]] } }] },
  { id: "monte", nome: "Comprar do monte", passos: [
    { diga: "Nada na sua mão encaixa. Compre uma peça do monte.", dica: "Toque em Comprar do monte.", espera: "comprou", mesa: { modo: "normal", mao: [t(1, 2), t(4, 4)], monte: [t(0, 0), t(3, 6)], jogadas: [[6, 5, "raiz"]] } },
    { diga: "Essa serve! Jogue a peça que veio.", dica: "A peça 6 e 3 encaixa na ponta do 6.", espera: "jogou" }] },
  { id: "bater", nome: "Bater", passos: [
    { diga: "Só falta uma peça. Jogue e bata!", dica: "Toque na peça e em Sim. Quem fica sem peças ganha a rodada.", espera: "bateu", mesa: { modo: "normal", mao: [t(0, 6)], jogadas: [[6, 6, "raiz"], [6, 2, "d"], [6, 0, "e"]] } }] },
  { id: "cinco", nome: "Pontos de 5", passos: [
    { diga: "Neste modo, some as pontas da mesa. Se der 5, 10, 15 ou 20, você marca. Aqui são 6 e 4: faça a soma dar 5.", dica: "Se o 6 virar 1, fica 1 mais 4. Jogue a peça 6 e 1.", espera: "jogou", serve: (e) => e.pts > 0, mesa: { modo: "cinco", mao: [t(4, 2), t(6, 3), t(6, 1)], jogadas: [[6, 4, "raiz"]] } },
    { diga: "Camburão na ponta conta os dois lados. As pontas são 5 e 0: faça a soma dar 10.", dica: "O 5 e 5 na ponta vale 10, e 10 mais 0 dá 10.", espera: "jogou", serve: (e) => e.pts === 10, mesa: { modo: "cinco", mao: [t(5, 5), t(5, 3), t(0, 2)], jogadas: [[5, 0, "raiz"]] } }] },
];
interface Guarda { feitas: string[]; recorde: number; pago: boolean }
const guarda = store<Guarda>("domino-treino", { feitas: [], recorde: 0, pago: false }, (g) => ({
  feitas: Array.isArray(g.feitas) ? LICOES.map((l) => l.id).filter((i) => g.feitas.includes(i)) : [], recorde: Number.isFinite(g.recorde) ? Math.max(0, Math.floor(g.recorde)) : 0, pago: g.pago === true,
}));

export function Treino({ volta, jogar }: { volta: () => void; jogar: () => void }) {
  const [tela, setTela] = useState<string | null>(null), g = guarda.use();
  const prox = LICOES.find((l) => !g.feitas.includes(l.id))?.id;
  if (tela === "livre") return <Livre volta={() => setTela(null)} />;
  if (tela) return <Aula key={tela} licao={LICOES.find((l) => l.id === tela)!} volta={() => setTela(null)} vai={setTela} jogar={jogar} />;
  return <Pagina titulo="Treino" volta={volta}><section className="painel pilha"><h2>Lições</h2>
    <ul className="licoes">{LICOES.map((l) => <li key={l.id}><button type="button" className={l.id === prox ? "proxima" : ""} onClick={() => setTela(l.id)}><strong>{l.nome}</strong><span>{g.feitas.includes(l.id) ? "Feita" : l.id === prox ? "Próxima" : ""}</span></button></li>)}</ul>
    {!g.pago && <p className="nota">Terminar todas dá 30 moedas, uma vez só.</p>}</section>
    <section className="painel pilha"><h2>Treino livre</h2><p>Você contra um bot, sem tempo e sem perder nada. Não precisa da TV.</p><Botao tipo="forte" onClick={() => setTela("livre")}>Treinar com um bot</Botao></section></Pagina>;
}

const corrente = (modo: Mode, list: [number, number, Arm][]): Play[] => list.reduce<Play[]>((ps, [a, b, arm], i) => {
  const p = makePlay(ps, modo, { tile: t(a, b), arm }, i % 2);
  return [...ps, arm === "raiz" ? { ...p, inner: a, outer: b } : p];
}, []);
function monta(m: NonNullable<Passo["mesa"]>): Partida {
  return new Partida({ mode: m.modo, teams: false, target: 9999, turnSec: 0 }, 2, 0, Math.random, { hands: [m.mao, [t(1, 3), t(0, 1), t(2, 2)]], pile: m.monte ?? [], plays: corrente(m.modo, m.jogadas), turn: 0 });
}

function Aula({ licao, volta, vai, jogar }: { licao: Licao; volta: () => void; vai: (id: string) => void; jogar: () => void }) {
  const p = prefs.use(), [n, setN] = useState(0), [recado, setRecado] = useState(""), [dica, setDica] = useState(false), [fim, setFim] = useState(false), pulou = useRef(false), [formou, setFormou] = useState(false);
  const jogo = useRef<Partida>(monta(licao.passos[0].mesa!)), [, pinta] = useState(0), passo = licao.passos[n];
  useEffect(() => { setDica(false); const id = setTimeout(() => setDica(true), 12000); return () => clearTimeout(id); }, [n, recado]);
  const anda = () => {
    setRecado("");
    if (n + 1 < licao.passos.length) { const m = licao.passos[n + 1].mesa; if (m) jogo.current = monta(m); setN(n + 1); return; }
    const g = guarda.get();
    const feitas = pulou.current || g.feitas.includes(licao.id) ? g.feitas : [...g.feitas, licao.id];
    guarda.set({ feitas });
    if (!g.pago && feitas.length === LICOES.length) { guarda.set({ pago: true }); ganha(30, "treino"); setFormou(true); }
    play("ponto");
    setFim(true);
  };
  const evento = (e: Ev) => {
    pinta((k) => k + 1);
    const ok = (e.tipo === passo.espera || (passo.espera === "jogou" && e.tipo === "bateu")) && (!passo.serve || passo.serve(e));
    if (ok) { play("ponto"); setTimeout(anda, 900); return; }
    // Jogada certa pela regra, mas não é o que a lição pede: volta e explica.
    setRecado(`Essa soma dá ${e.soma}. Tente outra peça.`);
    setTimeout(() => { if (passo.mesa) jogo.current = monta(passo.mesa); pinta((k) => k + 1); }, 900);
  };
  const v = jogo.current.view(0, 0), prox = LICOES[LICOES.indexOf(licao) + 1];
  return <Pagina titulo={licao.nome} volta={volta} extra={!fim && <Botao tipo="leve" onClick={() => { pulou.current = true; anda(); }}>Pular passo</Botao>}>
    {fim ? <section className="painel pilha centro"><h2>Boa!</h2>{formou && <p className="ganho"><Moeda /> Você terminou todas e ganhou 30 moedas.</p>}
      <div className="fila centro">{prox && <Botao tipo="forte" onClick={() => vai(prox.id)}>Próxima lição</Botao>}<Botao onClick={() => { jogo.current = monta(licao.passos[0].mesa!); pulou.current = false; setN(0); setFim(false); }}>Repetir</Botao><Botao tipo={prox ? "" : "forte"} onClick={jogar}>Jogar</Botao></div></section>
      : <section className="treino"><p className="diga" role="status">{recado || passo.diga}{dica && <em> {passo.dica}</em>}</p>
        <div className="mesinha"><Corrente plays={v.plays} skin={p.skin} places={2} max={40} /></div>
        <Mao hand={v.hand} plays={v.plays} mode={v.cfg.mode} must={null} skin={p.skin} ajuda={dica} minha={v.phase === "turn" && v.turn === 0} compra={jogo.current.mustDraw && v.turn === 0} monte={v.pile}
          onPlay={(tile, arm) => { if (jogo.current.play(0, tile, arm, 0)) { const s = jogo.current.s, l = s.last; evento({ tipo: s.end?.kind === "batida" ? "bateu" : "jogou", pts: l?.type === "play" ? l.pts : 0, soma: tableSum(s.plays) }); } }}
          onDraw={() => { if (jogo.current.draw(0, 0) !== null) evento({ tipo: "comprou", pts: 0, soma: 0 }); }} /></section>}
  </Pagina>;
}

function Livre({ volta }: { volta: () => void }) {
  const p = prefs.use(), g = guarda.use(), [modo, setModo] = useState<Mode>("normal"), [nivel, setNivel] = useState<BotLevel>("medio"), [placar, setPlacar] = useState({ rodadas: 0, ganhou: 0, seguidas: 0 });
  const [v, setV] = useState<View | null>(null), [ajustes, setAjustes] = useState(false), jogo = useRef<Partida | null>(null), foto = useRef<State | null>(null), usou = useRef(false), visto = useRef(""), proxima = useRef<State | null>(null);
  const novo = (m: Mode) => { jogo.current = new Partida({ mode: m, teams: false, target: 99999, turnSec: 0 }, 2, performance.now()); foto.current = null; setModo(m); };
  useEffect(() => {
    if (!jogo.current) novo(modo);
    const bot = new Bot(1, nivel);
    let seen = -1;
    const id = setInterval(() => {
      const j = jogo.current!, now = performance.now();
      bot.tick(j, now);
      j.tick(now);
      if (j.version === seen) return;
      seen = j.version;
      if (prefs.get().ajuda) usou.current = true;
      if (j.s.phase === "turn" && j.s.turn === 0 && visto.current !== `${j.s.round}:${j.s.turnNo}`) { visto.current = `${j.s.round}:${j.s.turnNo}`; foto.current = proxima.current; proxima.current = structuredClone(j.s); }
      if (j.s.phase === "round" && visto.current !== `fim${j.s.round}`) {
        visto.current = `fim${j.s.round}`;
        const eu = j.s.end!.side === 0;
        play(eu ? "ponto" : "fechou");
        setPlacar((k) => { const seguidas = eu ? k.seguidas + 1 : 0; if (!usou.current && seguidas > guarda.get().recorde) guarda.set({ recorde: seguidas }); return { rodadas: k.rodadas + 1, ganhou: k.ganhou + (eu ? 1 : 0), seguidas }; });
        usou.current = false;
      }
      setV(j.view(0, now));
    }, 80);
    return () => clearInterval(id);
  }, [nivel]);
  const repete = () => {
    if (!foto.current || !jogo.current) return;
    usou.current = true;
    jogo.current.s = structuredClone(foto.current);
    proxima.current = structuredClone(foto.current);
    foto.current = null;
    jogo.current.version++;
  };
  if (!v) return null;
  const j = jogo.current!, minha = v.phase === "turn" && v.turn === 0, e = v.end;
  return <Pagina titulo="Treino livre" volta={volta} extra={<Botao tipo="leve" onClick={() => setAjustes(!ajustes)}>{ajustes ? "Fechar" : "Ajustes"}</Botao>}>
    {ajustes && <section className="painel pilha"><Escolha nome="Modo" valor={modo} opcoes={[["normal", "Normal"], ["cinco", "Pontos de 5"]]} muda={novo} /><Escolha nome="Nível do bot" valor={nivel} opcoes={NIVEIS} muda={setNivel} /></section>}
    <section className="treino"><p className="placar-treino">Rodadas {placar.rodadas}, ganhou {placar.ganhou}, seguidas {placar.seguidas}, recorde {g.recorde}{(p.ajuda || usou.current) && " (com ajuda)"}</p>
      <p className="placar-treino">Bot: {v.players[1].count} peças. Monte: {v.pile}.{modo === "cinco" && ` Você ${v.scores[0]}, bot ${v.scores[1]}.`}</p>
      <div className="mesinha"><Corrente plays={v.plays} skin={p.skin} places={2} max={40} />{e && v.phase === "round" && <p className="mini-fim">{e.side === 0 ? "Você ganhou a rodada!" : e.side === 1 ? "O bot ganhou a rodada." : "Fechou empatado."}</p>}{v.last?.type === "pass" && v.phase === "pass" && <p className="mini-fim">{v.last.seat === 0 ? "Você passou" : "O bot passou"}</p>}</div>
      <Mao hand={v.hand} plays={v.plays} mode={modo} must={v.must} skin={p.skin} minha={minha} compra={j.mustDraw && minha} monte={v.pile} onPlay={(tile, arm) => j.play(0, tile, arm, performance.now())} onDraw={() => j.draw(0, performance.now())} />
      <Botao disabled={!foto.current} onClick={repete}>Voltar uma jogada</Botao></section></Pagina>;
}
