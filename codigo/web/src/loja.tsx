import { useState } from "react";
import { SKINS_SET, type Skin } from "../../shared/pecas.ts";
import { Botao, Pagina } from "./comum.tsx";
import { Peca } from "./peca.tsx";
import { cofre, compra, preco, prefs, saldo, tem } from "./prefs.ts";
import { play } from "./som.ts";

/** A moeda do jogo é uma ficha com a peça 1-1. */
export const Moeda = () => <svg className="moeda" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#e09a10" /><circle cx="16" cy="16" r="12" fill="#ffd04a" /><rect x="10.5" y="6" width="11" height="20" rx="2.5" fill="#fffaf0" stroke="#8a5b06" strokeWidth="1.5" /><path d="M12 16h8" stroke="#8a5b06" strokeWidth="1.5" /><circle cx="16" cy="11" r="1.9" fill="#201a17" /><circle cx="16" cy="21" r="1.9" fill="#201a17" /></svg>;

export function Loja({ volta }: { volta: () => void }) {
  const c = cofre.use(), p = prefs.use(), [aba, setAba] = useState<Skin["tipo"]>("tema"), [aviso, setAviso] = useState("");
  const itens = Object.entries(SKINS_SET).filter(([, s]) => s.tipo === aba);
  const toca = (id: string) => {
    const nome = SKINS_SET[id].nome;
    if (tem(id)) { prefs.set({ skin: id }); play("joga"); setAviso(`${nome} em uso. É com ele que você vai jogar.`); return; }
    if (compra(id)) { play("moeda"); prefs.set({ skin: id }); setAviso(`${nome} é seu e já está em uso.`); return; }
    play("nao");
    setAviso(`Faltam ${preco(id) - saldo()} moedas para o ${nome}. Cada partida até o fim rende de 25 a 100.`);
  };
  return <Pagina titulo="Loja" volta={volta} extra={<p className="saldo"><Moeda />{saldo(c)}</p>}>
    <div className="abas" role="tablist">{([["classico", "Clássicos"], ["cor", "Cores"], ["tema", "Temas"]] as const).map(([id, n]) => <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{n}</button>)}</div>
    <p className="aviso-loja" role="status">{aviso || "Só muda o desenho das peças. As regras são iguais para todos."}</p>
    <div className="vitrine">{itens.map(([id, s]) => {
      const meu = tem(id, c), uso = p.skin === id, falta = preco(id) - saldo(c);
      return <article key={id} className={uso ? "uso" : ""}><div className="amostra"><Peca a={6} b={6} skin={id} label={false} /><Peca a={5} b={3} skin={id} label={false} /><Peca a={4} b={1} skin={id} label={false} /></div>
        <h2>{s.nome}</h2><p>{s.frase}</p><Botao tipo={uso ? "" : meu || falta <= 0 ? "forte" : ""} aria-pressed={uso} onClick={() => toca(id)}>{uso ? "Em uso" : meu ? "Usar" : falta > 0 ? `Faltam ${falta}` : <><Moeda />Comprar por {preco(id)}</>}</Botao></article>;
    })}</div>
    <p className="nota">As moedas são só do jogo e ficam neste aparelho. Limpar os dados do navegador apaga as moedas e os dominós.</p>
  </Pagina>;
}
