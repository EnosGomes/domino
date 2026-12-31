import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Acordando, Botao, Escolha, Janela, Pagina, PainelSom, PORTAL, useMusica } from "./comum.tsx";
import { CelJogo, CelSala, Entrar } from "./celular.tsx";
import { Intro } from "./intro.tsx";
import { Loja, Moeda } from "./loja.tsx";
import { startInput } from "./nav.ts";
import { net, useNet } from "./net.ts";
import { PecaDefs } from "./peca.tsx";
import { calm, cofre, getSession, prefs, saldo, touch } from "./prefs.ts";
import { unlockAudio } from "./som.ts";
import { Treino } from "./treino.tsx";
import { TvJogo, TvSala, VISOES } from "./tv.tsx";

type Rota = "menu" | "tv" | "entrar" | "loja" | "treino" | "ajustes";
/** Endereço do QR code: #/mesa/ABCD */
const codigo = () => /^#\/mesa\/([a-z]{4})$/i.exec(location.hash)?.[1].toUpperCase() ?? "";
const direto = () => !!codigo() || !!getSession() || __PREVIEW__;

function App({ filme }: { filme: "inteiro" | "curto" | null }) {
  const st = useNet(), [code, setCode] = useState(codigo), [rota, setRota] = useState<Rota>(code ? "entrar" : "menu"), [intro, setIntro] = useState(filme);
  useEffect(() => { if (getSession() && !__PREVIEW__) net.connect(); }, []);
  useEffect(() => {
    const f = () => { const c = codigo(); if (c) { setCode(c); setRota("entrar"); } };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  // Saiu da mesa: a TV e o celular voltam para a tela inicial.
  useEffect(() => { if (st.you) setRota("menu"); }, [st.you]);
  const tv = st.you === "tv";
  useEffect(() => { document.documentElement.toggleAttribute("data-tv", tv); }, [tv]);
  const menu = () => {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    setCode("");
    if (!net.state.room) net.disconnect();
    net.notice("");
    setRota("menu");
  };
  // A tela apagada derruba a ligação, e na TV pararia a mesa toda.
  useEffect(() => { if (st.you) return acordado(); }, [st.you]);
  const caiu = st.status === "waking" && st.you && <div className="veu" data-layer><div className="janela"><Acordando /></div></div>;
  if (st.you && st.room) {
    if (tv) return <>{st.game ? <TvJogo key={st.game.gid} v={st.game} /> : <TvSala />}{st.game && caiu}</>;
    return <>{st.game && st.game.seat !== null ? <CelJogo key={st.game.gid} v={st.game} /> : <CelSala />}{st.game && caiu}</>;
  }
  if (getSession() && st.status === "waking") return <main className="pagina"><Acordando /></main>;
  if (intro) return <Intro curta={intro === "curto"} fim={() => { prefs.set({ viuIntro: true }); setIntro(null); }} />;
  switch (rota) {
    case "tv": return <AbreTv volta={menu} />;
    case "entrar": return <Entrar code={code} volta={menu} />;
    case "loja": return <Loja volta={menu} />;
    case "treino": return <Treino volta={menu} jogar={() => setRota("entrar")} />;
    case "ajustes": return <Ajustes volta={menu} />;
    default: return <Menu vai={setRota} filme={() => setIntro("inteiro")} />;
  }
}

/** Não deixa a tela apagar durante o jogo, onde o navegador permite. */
function acordado(): () => void {
  let trava: any = null, fim = false;
  const pede = () => { if (!document.hidden && !fim) (navigator as any).wakeLock?.request("screen").then((t: any) => { trava = t; if (fim) t.release(); }, () => {}); };
  pede();
  document.addEventListener("visibilitychange", pede);
  return () => { fim = true; document.removeEventListener("visibilitychange", pede); trava?.release().catch(() => {}); };
}

function Menu({ vai, filme }: { vai: (r: Rota) => void; filme: () => void }) {
  const [som, setSom] = useState(false), c = cofre.use(), p = prefs.use(), { notice } = useNet(), cel = touch() && Math.min(screen.width, screen.height) < 600;
  const [oferta, setOferta] = useState(cel && !p.viuTreino);
  useMusica(true);
  const tv = <button key="tv" type="button" className={cel ? "" : "primeiro"} onClick={() => vai("tv")}><strong>Abrir a mesa aqui</strong><span>Esta é a tela principal: TV, PC ou tablet</span></button>;
  const entrar = <button key="cel" type="button" className={cel ? "primeiro" : ""} onClick={() => vai("entrar")}><strong>Sentar à mesa</strong><span>Este é o celular de um jogador</span></button>;
  return <main className="menu"><div className="marca"><h1 className="nome-jogo parado" aria-label="Dominó">{["DO", "MI", "NÓ"].map((s, k) => <span key={s} aria-hidden="true" style={{ "--k": k }}><i>{s[0]}</i><i>{s[1]}</i></span>)}</h1></div>
    <nav aria-label="Menu principal">{notice && <p className="recado" role="status">{notice}</p>}
      <div className="grandes">{cel ? [entrar, tv] : [tv, entrar]}</div>
      <div className="pequenos"><Botao onClick={() => vai("loja")}><Moeda />Loja, {saldo(c)}</Botao><Botao onClick={() => vai("treino")}>Treino</Botao><Botao onClick={() => vai("ajustes")}>Ajustes</Botao><Botao onClick={() => setSom(true)}>Som</Botao><Botao onClick={filme}>Ver a intro</Botao><a className="btn" href={PORTAL}>Tito Games</a></div>
      <p className="versao"><versao-tito jogo="domino"></versao-tito></p></nav>
    {som && <PainelSom fecha={() => setSom(false)} />}
    {oferta && <Janela titulo="Quer aprender em 1 minuto?" fecha={() => { prefs.set({ viuTreino: true }); setOferta(false); }}><p>São lições curtas, no seu celular, sem precisar da TV.</p><div className="fila"><Botao tipo="forte" data-foco onClick={() => { prefs.set({ viuTreino: true }); vai("treino"); }}>Aprender</Botao><Botao onClick={() => { prefs.set({ viuTreino: true }); setOferta(false); }}>Jogar agora</Botao></div></Janela>}
  </main>;
}

function AbreTv({ volta }: { volta: () => void }) {
  const st = useNet();
  useMusica(true);
  useEffect(() => { net.connect({ tv: true }); net.send({ t: "open" }); }, []);
  return <Pagina titulo="Abrir a mesa" volta={volta}><Acordando />{st.notice && <p className="erro">{st.notice}</p>}</Pagina>;
}
function Ajustes({ volta }: { volta: () => void }) {
  const p = prefs.use();
  return <Pagina titulo="Ajustes" volta={volta}><section className="painel pilha"><h2>Tela principal</h2><Escolha nome="Mesa" valor={p.visao} opcoes={VISOES} muda={(visao) => prefs.set({ visao })} /><p className="nota">2D é a mais leve, melhor para navegador de TV. Dá para trocar no meio da partida, pelo Menu.</p></section>
    <section className="painel pilha"><h2>Celular</h2><Escolha nome="Ajuda: destacar as peças que encaixam" valor={p.ajuda} opcoes={[[false, "Desligada"], [true, "Ligada"]]} muda={(ajuda) => prefs.set({ ajuda })} />
      <Escolha nome="Ordenar as peças" valor={p.ordenar} opcoes={[[false, "Não"], [true, "Sim"]]} muda={(ordenar) => prefs.set({ ordenar })} /><p className="nota">O tempo por jogada, o modo e os bots são escolhidos pelo líder na sala, antes de começar.</p></section></Pagina>;
}

startInput();
const carrega = (window as any).carregando as { passo(p: number): void; pronto(botao: boolean, fim: () => void): void };
const raiz = createRoot(document.getElementById("app")!);
carrega.passo(0.7);
void (document.fonts?.ready ?? Promise.resolve()).then(() => {
  carrega.passo(0.9);
  const mostra = (filme: "inteiro" | "curto" | null) => raiz.render(<><PecaDefs /><App filme={filme} /></>);
  // Quem chega pelo QR code ou volta para uma mesa não espera intro nem botão.
  if (direto()) { mostra(null); carrega.pronto(false, () => {}); }
  else carrega.pronto(true, () => { unlockAudio(); mostra(prefs.get().viuIntro || calm() ? "curto" : "inteiro"); });
});
