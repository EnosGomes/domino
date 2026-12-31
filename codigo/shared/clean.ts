/** Tira acentos e deixa em maiúsculas. */
const normalize = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

// Filtro de apelidos.
export const BAD_WORDS = [
  "PORRA", "MERDA", "BOSTA", "CARALHO", "PUTA", "PUTO", "FODA", "FODE", "FODER", "BUCETA", "BOCETA", "XOTA", "XANA",
  "PICA", "ROLA", "PIRU", "PINTO", "CUZAO", "CUZINHO", "VIADO", "BICHA", "BOIOLA", "CORNO", "ARROMBADO", "PUNHETA",
  "SIRIRICA", "TETA", "BUNDA", "VADIA", "PIRANHA", "RAPARIGA", "QUENGA", "OTARIO", "RETARDADO", "MACACO", "NAZI",
  "HITLER", "ESTUPRO", "PENIS", "VAGINA", "SEXO", "FUCK", "SHIT", "PORN",
];
const ANYWHERE = [
  "CARALH", "BUCETA", "BOCETA", "PUNHETA", "ARROMBAD", "MERDA", "PORRA", "HITLER", "ESTUPR", "FODER", "FODASE",
  "CUZAO", "FUCK", "NAZISTA", "FILHODAPUTA", "VIADO", "RETARDAD",
];
const LEET: Record<string, string> = { "0": "O", "1": "I", "3": "E", "4": "A", "5": "S", "7": "T", "@": "A", "$": "S" };

export function isRude(text: string): boolean {
  const plain = normalize(text).replace(/[013457@$]/g, (ch) => LEET[ch]);
  const joined = plain.replace(/[^A-Z]/g, "");
  if (ANYWHERE.some((w) => joined.includes(w))) return true;
  return plain.split(/[^A-Z]+/).some((token) => BAD_WORDS.includes(token) && token !== "PINTO");
}

/** Devolve o apelido limpo ou uma mensagem dizendo o que corrigir. */
export function checkNick(raw: unknown): { ok: true; nick: string } | { ok: false; error: string } {
  const nick = String(raw ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, "").replace(/\s+/g, " ").trim();
  const length = [...nick].length;
  if (length < 2 || length > 16) return { ok: false, error: "O apelido precisa ter de 2 a 16 caracteres." };
  if (isRude(nick)) return { ok: false, error: "Esse apelido não é permitido. Escolha outro." };
  return { ok: true, nick };
}
