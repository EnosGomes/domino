import { useEffect, useMemo, useRef, useState } from "react";
import { boundsOf, layout } from "../../shared/mesa.ts";
import type { Arm, Play } from "../../shared/regras.ts";
import { edgeColor, Peca, sideColor } from "./peca.tsx";

/** De onde a peça vem voando: o lado da mesa de cada lugar. */
const FROM = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** Um lugar livre onde a peça escolhida cabe. */
export interface Vaga { play: Play; letra: string }

/** A corrente de peças, sempre centralizada e do tamanho que couber. */
export function Corrente({ plays, skin, places, me = 0, max = 74, vagas = [], escolhida = null, onEscolhe }: { plays: Play[]; skin: string; places: number; me?: number; max?: number; vagas?: Vaga[]; escolhida?: Arm | null; onEscolhe?: (arm: Arm) => void }) {
  const box = useRef<HTMLDivElement | null>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current!, ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const spots = useMemo(() => layout(plays), [plays]);
  // O lugar sai da mesma conta que a TV usa, então a peça cai exatamente onde foi mostrada.
  const livres = vagas.map((q) => layout([...plays, q.play])[plays.length]);
  const b = boundsOf([...spots, ...livres]), u = Math.max(6, Math.min(max, size.w / (b.x1 - b.x0 + 1.2), size.h / (b.y1 - b.y0 + 1.2)));
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return <div className="corrente" ref={box} style={{ "--lado": sideColor(skin), "--borda": edgeColor(skin), "--u": `${u}px` }}>
    {size.w > 0 && spots.map((s, i) => {
      const p = plays[i], pos = seatPos(p.seat, places, me);
      return <div key={i} className={`na-mesa${i === plays.length - 1 ? " ultima" : ""}`} style={{ transform: `translate3d(${((s.x - cx) * u).toFixed(1)}px, ${((s.y - cy) * u).toFixed(1)}px, 0) rotate(${s.cross ? s.dir : s.dir - 90}deg)` }}>
        <div className="corpo" style={{ "--fx": FROM[pos][0], "--fy": FROM[pos][1], "--r": `${-(s.cross ? s.dir : s.dir - 90)}deg` }}>
          <Peca a={p.inner} b={p.outer} skin={skin} />
          <i className="face f1" /><i className="face f2" /><i className="face f3" /><i className="face f4" />
        </div>
      </div>;
    })}
    {size.w > 0 && livres.map((s, i) => {
      const q = vagas[i], giro = s.cross ? s.dir : s.dir - 90, on = escolhida === q.play.arm;
      return <button key={q.play.arm} type="button" className={`na-mesa vaga-mesa${on ? " aqui" : ""}`} aria-pressed={on} aria-label={`Lugar ${q.letra}, no ${q.play.inner}`} onClick={() => onEscolhe?.(q.play.arm)} style={{ transform: `translate3d(${((s.x - cx) * u).toFixed(1)}px, ${((s.y - cy) * u).toFixed(1)}px, 0) rotate(${giro}deg)` }}>
        <Peca a={q.play.inner} b={q.play.outer} skin={skin} label={false} /><b style={{ transform: `rotate(${-giro}deg)` }}>{q.letra}</b>
      </button>;
    })}
  </div>;
}

/** Posição na tela: 0 embaixo, 1 direita, 2 em cima, 3 esquerda. Com 2 jogadores, um de frente para o outro. */
export function seatPos(seat: number, places: number, me = 0): number {
  const k = (seat - me + places) % places;
  return places === 2 ? k * 2 : places === 3 ? [0, 1, 3][k] : k;
}
