// Personagens da mesa. São os mesmos do Encontre a Palavra.
export interface Avatar {
  skin: number;
  hair: "nago" | "trancas" | "cachos" | "crespo" | "liso" | "careca";
  hairColor: number;
  outfit: "moletom" | "jaqueta" | "suspensorio" | "camiseta";
  outfitColor: number;
  accessory: "nenhum" | "fones" | "oculos" | "boina" | "brincos";
  face: "liso" | "bigode" | "barba";
}

export const SKINS = ["#f6d3bd", "#e3ac86", "#c4875c", "#96603d", "#6d4129", "#472a1c"];
export const HAIR_COLORS = ["#1d1614", "#4a2c1c", "#8c5a2b", "#d9a441", "#c2431f", "#e9e6e1", "#3f6fd8", "#c04a93"];
export const OUTFIT_COLORS = ["#2f6f5e", "#f2b705", "#7a3b2e", "#2c4fa3", "#b83256", "#e8e4da", "#33323a", "#e2703a"];

export interface Person { name: string; bio: string; avatar: Avatar }
export const CAST: Person[] = [
  { name: "Jow", bio: "Tranquilo. Joga assobiando.", avatar: { skin: 4, hair: "nago", hairColor: 0, outfit: "moletom", outfitColor: 0, accessory: "fones", face: "liso" } },
  { name: "Maya", bio: "Competitiva. Bate a peça com força.", avatar: { skin: 0, hair: "cachos", hairColor: 4, outfit: "jaqueta", outfitColor: 1, accessory: "oculos", face: "liso" } },
  { name: "Seu Nico", bio: "Joga desde antes de a praça existir.", avatar: { skin: 1, hair: "liso", hairColor: 5, outfit: "suspensorio", outfitColor: 2, accessory: "boina", face: "bigode" } },
  { name: "Dona Cida", bio: "Conta as peças de todo mundo. De cabeça.", avatar: { skin: 3, hair: "crespo", hairColor: 1, outfit: "camiseta", outfitColor: 4, accessory: "brincos", face: "liso" } },
];
