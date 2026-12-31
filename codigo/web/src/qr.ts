// Gerador de QR code (modo byte, correção M, versões 1 a 10), para a TV não
// depender de nenhum serviço externo.
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 285 : x << 1; }
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function remainder(data: number[], degree: number): number[] {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const out = [...data, ...Array(degree).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const k = out[i];
    if (k) gen.forEach((g, j) => { out[i + j] ^= mul(g, k); });
  }
  return out.slice(data.length);
}

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1;
  const capacity = (v: number) => TOTAL[v] - ECC[v] * BLOCKS[v];
  while (version <= 10 && bytes.length + (version > 9 ? 3 : 2) > capacity(version)) version++;
  if (version > 10) throw new Error("Endereço longo demais para o QR code.");
  const bits: number[] = [];
  const push = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  push(4, 4);
  push(bytes.length, version > 9 ? 16 : 8);
  bytes.forEach((b) => push(b, 8));
  const cap = capacity(version) * 8;
  push(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));

  const nb = BLOCKS[version], short = Math.floor(data.length / nb), longs = data.length % nb;
  const blocks: number[][] = [];
  for (let i = 0, at = 0; i < nb; i++) {
    const len = short + (i >= nb - longs ? 1 : 0);
    blocks.push(data.slice(at, at + len));
    at += len;
  }
  const eccs = blocks.map((b) => remainder(b, ECC[version]));
  const stream: number[] = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) stream.push(b[i]);
  for (let i = 0; i < ECC[version]; i++) for (const e of eccs) stream.push(e[i]);

  const size = version * 4 + 17;
  const base: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const finder = (r: number, c: number) => {
    for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
      if (base[r + y]?.[c + x] === undefined) continue;
      const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3));
      base[r + y][c + x] = ring !== 2 && ring <= 3;
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (const r of ALIGN[version]) for (const c of ALIGN[version]) {
    if (base[r][c] !== null) continue;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) base[r + y][c + x] = Math.max(Math.abs(y), Math.abs(x)) !== 1;
  }
  for (let i = 8; i < size - 8; i++) {
    if (base[6][i] === null) base[6][i] = i % 2 === 0;
    if (base[i][6] === null) base[i][6] = i % 2 === 0;
  }
  const format = (m: (boolean | null)[][], mask: number) => {
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = ((f >> i) & 1) === 1;
      if (i < 6) m[i][8] = on; else if (i < 8) m[i + 1][8] = on; else m[size - 15 + i][8] = on;
      if (i < 8) m[8][size - 1 - i] = on; else if (i === 8) m[8][7] = on; else m[8][14 - i] = on;
    }
    m[size - 8][8] = true;
  };
  format(base, 0); // reserva o espaço
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const v = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const on = ((v >> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3);
      base[b][a] = on;
      base[a][b] = on;
    }
  }
  const MASKS = [
    (r: number, c: number) => (r + c) % 2 === 0, (r: number) => r % 2 === 0, (_: number, c: number) => c % 3 === 0,
    (r: number, c: number) => (r + c) % 3 === 0, (r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3) === 0, (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  let best: boolean[][] = [], bestScore = Infinity;
  MASKS.forEach((mask, id) => {
    const m = base.map((row) => [...row]);
    let i = 0;
    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      for (let k = 0; k < size; k++) {
        const r = ((right + 1) & 2) === 0 ? size - 1 - k : k;
        for (const c of [right, right - 1]) {
          if (base[r][c] !== null) continue;
          const bit = i < stream.length * 8 && ((stream[i >> 3] >> (7 - (i & 7))) & 1) === 1;
          m[r][c] = bit !== mask(r, c);
          i++;
        }
      }
    }
    format(m, id);
    const done = m as boolean[][];
    const s = penalty(done);
    if (s < bestScore) { bestScore = s; best = done; }
  });
  return best;
}

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0, dark = 0;
  for (const get of [(a: number, b: number) => m[a][b], (a: number, b: number) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 0, line = "";
      for (let b = 0; b < n; b++) {
        const on = get(a, b);
        line += on ? "1" : "0";
        run = b && on === get(a, b - 1) ? run + 1 : 1;
        if (run === 5) score += 3; else if (run > 5) score++;
      }
      for (const p of ["10111010000", "00001011101"]) for (let at = line.indexOf(p); at >= 0; at = line.indexOf(p, at + 1)) score += 40;
    }
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++;
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3;
  }
  return score + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}
