/** Dominós da loja. Todos têm as mesmas 28 peças: só muda o desenho. */
export interface Skin { nome: string; frase: string; preco?: number; tipo: "classico" | "cor" | "tema" }
export const SKINS_SET: Record<string, Skin> = {
  branco: { nome: "Clássico branco", frase: "O de toda mesa de praça.", tipo: "classico" },
  preto: { nome: "Clássico preto", frase: "O de guardar na caixinha.", tipo: "classico" },
  azul: { nome: "Azul", frase: "Cor de céu sem nuvem.", preco: 70, tipo: "cor" },
  vermelho: { nome: "Vermelho", frase: "Para quem chega batendo.", preco: 70, tipo: "cor" },
  verde: { nome: "Verde", frase: "Fresquinho como sombra.", preco: 70, tipo: "cor" },
  rosa: { nome: "Rosa", frase: "Doce, mas não perdoa.", preco: 90, tipo: "cor" },
  dourado: { nome: "Dourado", frase: "Brilha até quando passa a vez.", preco: 280, tipo: "cor" },
  neon: { nome: "Neon", frase: "Para jogar até tarde.", preco: 240, tipo: "cor" },
  madeira: { nome: "Madeira", frase: "Feito à mão, com as marcas da faca.", preco: 220, tipo: "tema" },
  praia: { nome: "Praia", frase: "Areia, mar e estrela.", preco: 260, tipo: "tema" },
  saojoao: { nome: "São João", frase: "Bandeirinha em vez de bolinha.", preco: 300, tipo: "tema" },
  futebol: { nome: "Futebol", frase: "Cada ponto é uma bola.", preco: 300, tipo: "tema" },
  frutas: { nome: "Frutas", frase: "Direto da feira.", preco: 350, tipo: "tema" },
  azulejo: { nome: "Azulejo", frase: "Azul e branco, da cozinha da vó.", preco: 500, tipo: "tema" },
  espaco: { nome: "Espaço", frase: "Planetas alinhados a seu favor.", preco: 600, tipo: "tema" },
};
export const skinOk = (id: unknown): id is string => typeof id === "string" && Object.hasOwn(SKINS_SET, id);
