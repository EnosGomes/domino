import { store } from "./prefs.ts";

// Tudo é criado na hora com Web Audio. Não há arquivos de som.
export interface Sons { efeitos: number; musica: number; comEfeitos: boolean; comMusica: boolean }
const vol = (v: unknown, base: number) => (typeof v === "number" && v >= 0 && v <= 100 ? v : base);
export const sons = store<Sons>("domino-sons", { efeitos: 80, musica: 50, comEfeitos: true, comMusica: true }, (v) => ({
  efeitos: vol(v.efeitos, 80), musica: vol(v.musica, 50), comEfeitos: v.comEfeitos !== false, comMusica: v.comMusica !== false,
}));

let ac: AudioContext | null = null, fx: GainNode, mus: GainNode, chiado: AudioBuffer;
let tocando = false, pressa = 1;
const nivel = (q: "efeitos" | "musica"): number => {
  const s = sons.get();
  return (q === "efeitos" ? s.comEfeitos : s.comMusica) ? (s[q] / 100) ** 1.5 : 0;
};
sons.sub(() => {
  if (!ac) return;
  fx.gain.setTargetAtTime(nivel("efeitos"), ac.currentTime, 0.03);
  mus.gain.setTargetAtTime(nivel("musica") * 0.55, ac.currentTime, 0.03);
});

/** O navegador só libera som depois do primeiro toque, clique ou tecla. */
export function unlockAudio(): void {
  if (ac) { if (!document.hidden && ac.state === "suspended") void ac.resume(); return; }
  try {
    ac = new AudioContext();
    const fim = ac.createDynamicsCompressor();
    fim.connect(ac.destination);
    fx = ac.createGain(); fx.gain.value = nivel("efeitos"); fx.connect(fim);
    mus = ac.createGain(); mus.gain.value = nivel("musica") * 0.55; mus.connect(fim);
    chiado = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
    const d = chiado.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    document.addEventListener("visibilitychange", () => { if (document.hidden) void ac?.suspend(); else void ac?.resume(); });
    setInterval(samba, 120);
  } catch { ac = null; }
}

function nota(f0: number, f1: number, dur: number, v = 0.2, tipo: OscillatorType = "sine", em = 0, para: GainNode = fx): void {
  if (!ac) return;
  const t = ac.currentTime + em, o = ac.createOscillator(), g = ac.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(para);
  o.start(t); o.stop(t + dur + 0.02);
}
function ruido(freq: number, dur: number, v: number, em = 0, para: GainNode = fx, q = 1.2): void {
  if (!ac) return;
  const t = ac.currentTime + em, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = chiado; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(para);
  s.start(t, Math.random() * 0.1, dur + 0.02);
}
/** Osso batendo na mesa de lata. */
const batida = (f = 1, em = 0) => { ruido(2600 * f, 0.05, 0.7, em); ruido(900 * f, 0.09, 0.5, em); nota(190 * f, 90, 0.11, 0.4, "sine", em); };
const SONS = {
  click: () => nota(520, 640, 0.05, 0.12, "triangle"),
  pega: () => { ruido(3200, 0.03, 0.25); nota(700, 820, 0.05, 0.08, "triangle"); },
  joga: () => batida(1),
  baque: () => { batida(0.6); nota(90, 40, 0.4, 0.8); ruido(300, 0.3, 0.6); },
  embaralha: () => { for (let i = 0; i < 26; i++) ruido(1700 + Math.random() * 2200, 0.05, 0.22 + Math.random() * 0.2, i * 0.09 + Math.random() * 0.06); },
  passa: () => { nota(170, 110, 0.08, 0.6); ruido(500, 0.05, 0.4); nota(170, 110, 0.08, 0.6, "sine", 0.2); ruido(500, 0.05, 0.4, 0.2); },
  compra: () => { ruido(1500, 0.12, 0.3); batida(1.3, 0.12); },
  nao: () => { nota(220, 160, 0.16, 0.2, "triangle"); nota(180, 130, 0.2, 0.2, "triangle", 0.12); },
  vez: () => { nota(587, 590, 0.12, 0.2, "triangle"); nota(880, 884, 0.2, 0.2, "triangle", 0.1); },
  ponto: () => [523, 659, 784, 1047].forEach((f, i) => nota(f, f * 1.005, 0.22, 0.2, "triangle", i * 0.07)),
  moeda: () => { nota(988, 990, 0.08, 0.18, "square"); nota(1319, 1322, 0.3, 0.16, "square", 0.08); },
  tempo: () => ruido(2000, 0.03, 0.35),
  fechou: () => { nota(330, 320, 0.25, 0.25, "triangle"); nota(262, 250, 0.45, 0.25, "triangle", 0.25); },
  vence: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => nota(f, f, i === 6 ? 0.8 : 0.16, 0.22, "triangle", i * 0.13)),
  perde: () => [392, 370, 349, 330].forEach((f, i) => nota(f, i === 3 ? 262 : f, i === 3 ? 0.9 : 0.28, 0.2, "triangle", i * 0.27)),
  suspense: () => { nota(98, 104, 1.6, 0.35, "sawtooth"); nota(147, 156, 1.6, 0.14, "sawtooth"); },
};
export type Som = keyof typeof SONS;
export function play(name: Som): void { if (ac?.state === "running" && !document.hidden) SONS[name](); }

export const musica = (on: boolean): void => { tocando = on; };
/** A música acelera um pouco quando alguém está com uma peça só. */
export const acelera = (k: number): void => { pressa = k; };

// Samba de mesa: baixo, pandeiro e cavaquinho sobre quatro acordes, com variação sorteada.
const ACORDES = [[131, 262, 330, 392], [110, 277, 330, 392], [147, 294, 349, 440], [98, 247, 294, 349]];
const CAVACO = "x..x..x.x..x.x..";
let passo = 0, proximo = 0;
function samba(): void {
  if (!ac || ac.state !== "running") return;
  if (!tocando || !sons.get().comMusica || !sons.get().musica) { proximo = 0; return; }
  if (proximo < ac.currentTime) proximo = ac.currentTime + 0.08;
  while (proximo < ac.currentTime + 0.35) {
    const em = proximo - ac.currentTime, i = passo % 16, ac4 = ACORDES[Math.floor(passo / 16) % 4];
    if (i % 8 === 0) nota(ac4[0], ac4[0] * 0.995, 0.34, 0.4, "triangle", em, mus);
    if (i % 8 === 4) nota(ac4[0] * 1.5, ac4[0] * 1.49, 0.3, 0.34, "triangle", em, mus);
    ruido(i % 4 === 0 ? 700 : 5200, i % 4 === 0 ? 0.09 : 0.03, i % 4 === 2 ? 0.16 : 0.09, em, mus);
    if (CAVACO[i] === "x" && Math.random() > 0.12) ac4.slice(1).forEach((f, k) => nota(f * 2, f * 2, 0.12, 0.055, "square", em + k * 0.008, mus));
    if (i % 2 === 0 && Math.random() < 0.18) nota(ac4[1 + Math.floor(Math.random() * 3)] * 2, ac4[1] * 2, 0.25, 0.09, "triangle", em, mus);
    passo++;
    proximo += 0.146 / pressa;
  }
}
