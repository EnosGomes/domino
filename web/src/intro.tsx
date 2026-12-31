import { useEffect, useRef, useState } from "react";
import type { Mood } from "./avatar.tsx";
import { Boneco, Botao } from "./comum.tsx";
import { onCommand } from "./nav.ts";
import { Costas, Peca } from "./peca.tsx";
import { play, type Som } from "./som.ts";

/** Câmera: centro x, centro y e zoom, em um cenário de 1600 por 900. */
type Cam = [number, number, number];
interface Cena { dura: number; de: Cam; ate: Cam; legenda?: string; marcas?: [number, Som | "treme"][]; humor: [Mood, Mood, Mood, Mood] }
// Jow, Seu Nico, Maya, Dona Cida
const CENAS: Cena[] = [
  { dura: 3.6, de: [800, 250, 1], ate: [800, 520, 1.25], humor: ["think", "idle", "think", "idle"], marcas: [[0.9, "joga"], [1.9, "joga"], [2.8, "joga"]] },
  { dura: 3.4, de: [640, 470, 1.9], ate: [640, 440, 2.5], legenda: "Seu Nico só tem uma peça.", humor: ["panic", "idle", "panic", "think"], marcas: [[0.2, "suspense"]] },
  { dura: 3, de: [760, 380, 1.7], ate: [800, 560, 1.45], humor: ["panic", "win", "panic", "panic"], marcas: [[1.85, "baque"], [1.85, "treme"]] },
  { dura: 3.8, de: [800, 560, 1.3], ate: [840, 540, 1.12], legenda: "Bateu!", humor: ["sad", "win", "panic", "win"], marcas: [[0.3, "ponto"], ...Array.from({ length: 9 }, (_, i) => [0.8 + i * 0.18, "joga"] as [number, Som])] },
  { dura: 1.5, de: [840, 560, 1.12], ate: [900, 600, 1.3], humor: ["panic", "win", "panic", "win"], marcas: [[0.2, "suspense"], [1.05, "baque"]] },
];
const suave = (k: number) => k * k * (3 - 2 * k);

/** O filme de abertura. `curta` mostra só o nome. */
export function Intro({ curta, fim }: { curta: boolean; fim: () => void }) {
  const [i, setI] = useState(curta ? CENAS.length : 0), mundo = useRef<HTMLDivElement | null>(null), pronto = useRef(false);
  const acaba = () => { if (!pronto.current) { pronto.current = true; fim(); } };
  const pula = () => setI((n) => { if (n < CENAS.length) return CENAS.length; acaba(); return n; });
  const pulaRef = useRef(pula);
  pulaRef.current = pula;
  useEffect(() => {
    const off = onCommand(() => { pulaRef.current(); return true; });
    const tecla = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && !" wasdWASD".includes(e.key)) pulaRef.current(); };
    addEventListener("keydown", tecla);
    return () => { off(); removeEventListener("keydown", tecla); };
  }, []);
  useEffect(() => {
    const c = CENAS[i];
    if (!c) {
      const sons = [0.1, 0.5, 0.9].map((s) => setTimeout(() => play("joga"), s * 1000)), id = setTimeout(acaba, 3400);
      return () => { sons.forEach(clearTimeout); clearTimeout(id); };
    }
    let frame = 0, feitas = 0, treme = 0;
    const t0 = performance.now();
    const anda = (now: number) => {
      const t = (now - t0) / 1000, k = suave(Math.min(1, t / c.dura));
      while (c.marcas && feitas < c.marcas.length && c.marcas[feitas][0] <= t) { const m = c.marcas[feitas++][1]; if (m === "treme") treme = t; else play(m); }
      const [x, y, z] = c.de.map((a, q) => a + (c.ate[q] - a) * k), base = Math.max(innerWidth / 1600, innerHeight / 900);
      const f = treme && t - treme < 0.5 ? (0.5 - (t - treme)) * 26 : 0;
      if (mundo.current) mundo.current.style.transform = `translate(${innerWidth / 2 + Math.sin(t * 70) * f}px, ${innerHeight / 2 + Math.sin(t * 57) * f}px) scale(${base * z}) translate(${-x}px, ${-y}px)`;
      if (t >= c.dura) { setI(i + 1); return; }
      frame = requestAnimationFrame(anda);
    };
    frame = requestAnimationFrame(anda);
    return () => cancelAnimationFrame(frame);
  }, [i]);
  const nome = i >= CENAS.length, h = CENAS[Math.min(i, CENAS.length - 1)].humor;
  return <div className={`filme cena${i}`} onClick={pula}>
    {!curta && <div className="mundo-filme" ref={mundo} aria-hidden="true">
      <Praca />
      <div className="ator jow"><Boneco who={0} mood={h[0]} /></div><div className="ator nico"><Boneco who={2} mood={h[1]} /></div><div className="ator maya"><Boneco who={1} mood={h[2]} /></div><div className="ator cida"><Boneco who={3} mood={h[3]} /></div>
      <svg className="mesa-filme" viewBox="0 0 1600 900"><path d="M300 690L1300 690L1420 800L180 800Z" fill="#f6b71e" /><path d="M180 800H1420V836H180Z" fill="#c98a08" /><path d="M300 690L1300 690L1306 696L294 696Z" fill="#ffd45e" /><path d="M260 836L330 1000M1340 836L1270 1000" stroke="#7a7f86" strokeWidth="16" /></svg>
      <div className="deitadas">{[[6, 4], [4, 4], [4, 1], [1, 3]].map(([a, b], k) => <span key={k} style={{ "--k": k }}><Peca a={a} b={b} skin="branco" label={false} /></span>)}</div>
      <div className="fileira">{Array.from({ length: 9 }, (_, k) => <span key={k} style={{ "--k": k }}><Costas skin={k % 2 ? "azul" : "vermelho"} /></span>)}</div>
      <span className="na-mao"><Costas skin="branco" /></span><span className="bomba"><Peca a={6} b={6} skin="branco" label={false} /></span>
      <b className="fala-filme f-maya">Roubou!</b><b className="fala-filme f-jow">Epa!</b><b className="pa">PÁ!</b>
    </div>}
    <span className="na-camera" aria-hidden="true"><Peca a={5} b={6} skin="branco" label={false} /></span>
    {nome && <h1 className="nome-jogo" aria-label="Dominó">{["DO", "MI", "NÓ"].map((s, k) => <span key={s} aria-hidden="true" style={{ "--k": k }}><i>{s[0]}</i><i>{s[1]}</i></span>)}</h1>}
    {!nome && <><i className="tarja cima" /><i className="tarja baixo" />{CENAS[i].legenda && <p className="legenda">{CENAS[i].legenda}</p>}</>}
    <Botao tipo="leve" className="btn leve pular" onClick={(e: any) => { e.stopPropagation(); pula(); }}>{nome ? "Continuar" : "Pular intro"}</Botao>
  </div>;
}

/** A praça: fim de tarde, árvore, coreto e calçada de ondas. */
function Praca() {
  return <svg className="praca" viewBox="-400 -300 2400 1500" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f7fa8" /><stop offset=".6" stopColor="#7cc3c9" /><stop offset="1" stopColor="#ffe0a0" /></linearGradient>
      <pattern id="ondas" width="120" height="60" patternUnits="userSpaceOnUse"><rect width="120" height="60" fill="#e9e6de" /><path d="M0 15q30 -30 60 0t60 0v18q-30 30 -60 0t-60 0z" fill="#34383d" /></pattern></defs>
    <rect x="-400" y="-300" width="2400" height="1000" fill="url(#ceu)" /><circle cx="1310" cy="230" r="80" fill="#fff0b8" />
    <g fill="#2c6b73"><path d="M-400 560V420h180v-60h120v60h200v-90l70 -70l70 70v90h260v140z" /><path d="M2000 560V400h-220v-70h-140v70h-200v160z" /></g>
    <g><path d="M980 560v-170h260v170" fill="#d6e8df" /><path d="M950 395L1110 290L1270 395Z" fill="#d6341f" /><path d="M1010 395V560M1110 395V560M1210 395V560" stroke="#4f8f7e" strokeWidth="10" /></g>
    <rect x="-400" y="560" width="2400" height="700" fill="url(#ondas)" />
    <path d="M90 640Q130 420 60 240" stroke="#5b3a22" strokeWidth="58" fill="none" /><path d="M90 420Q210 330 260 220" stroke="#5b3a22" strokeWidth="26" fill="none" />
    <g fill="#2f7d3a"><circle cx="-60" cy="180" r="170" /><circle cx="130" cy="80" r="200" /><circle cx="330" cy="170" r="150" /></g><g fill="#3f9a48"><circle cx="20" cy="110" r="110" /><circle cx="230" cy="60" r="110" /></g>
    <g fill="#f3a21b">{[[-90, 220], [40, 190], [150, 150], [270, 210], [350, 120], [90, 40], [230, 20]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="15" />)}</g>
  </svg>;
}
