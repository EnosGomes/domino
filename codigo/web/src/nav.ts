import { play, unlockAudio } from "./som.ts";

// Setas, controle remoto da TV e controle de videogame, em um só lugar.
export type Cmd = "up" | "down" | "left" | "right" | "ok" | "cancel" | "menu";
type Listener = (cmd: Cmd, from: "key" | number) => boolean;

/** Quem está no topo recebe o comando primeiro. Devolver true encerra. */
const stack: Listener[] = [];
export function onCommand(fn: Listener): () => void {
  stack.push(fn);
  return () => { const i = stack.indexOf(fn); if (i >= 0) stack.splice(i, 1); };
}
export function command(cmd: Cmd, from: "key" | number): boolean {
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i](cmd, from)) return true;
  if (cmd === "up" || cmd === "down" || cmd === "left" || cmd === "right") return moveFocus(cmd);
  if (cmd === "ok" && typeof from === "number") { (document.activeElement as HTMLElement | null)?.click(); return true; }
  return false;
}

const KEYS: Record<string, Cmd> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "ok", " ": "ok", Escape: "cancel", GoBack: "cancel",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
};

function focusables(): HTMLElement[] {
  const layers = document.querySelectorAll<HTMLElement>("[data-layer]");
  const root = layers.length ? layers[layers.length - 1] : document.body;
  return [...root.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select,a[href]")]
    .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
}

function moveFocus(dir: Cmd): boolean {
  const all = focusables();
  if (!all.length) return false;
  const now = document.activeElement as HTMLElement | null;
  if (!now || !all.includes(now)) { all[0].focus(); return true; }
  const a = now.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, score = Infinity;
  for (const el of all) {
    if (el === now) continue;
    const b = el.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const along = dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx;
    const across = dir === "up" || dir === "down"
      ? Math.max(0, Math.max(b.left - a.right, a.left - b.right)) : Math.max(0, Math.max(b.top - a.bottom, a.top - b.bottom));
    if (along < 4) continue;
    const s = along + across * 3 + Math.abs(dir === "up" || dir === "down" ? dx : dy) * 0.15;
    if (s < score) { score = s; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: "nearest" }); }
  return !!best;
}

export function startInput(): void {
  addEventListener("keydown", (e) => {
    unlockAudio();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement;
    const typing = el instanceof HTMLInputElement && el.type === "text";
    const slider = el instanceof HTMLInputElement && el.type === "range";
    const cmd = KEYS[e.key];
    if (!cmd) return;
    if (typing && !["up", "down", "cancel"].includes(cmd)) return;
    if (typing && e.key.length === 1) return;
    if ((slider || el instanceof HTMLSelectElement) && !["cancel"].includes(cmd) && e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    if (el instanceof HTMLSelectElement && cmd !== "cancel") return;
    if (command(cmd, "key")) e.preventDefault();
  });
  addEventListener("pointerdown", unlockAudio, true);
  document.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("button")) play("click"); });

  // Controle de videogame: repete a direção enquanto estiver segurada.
  const held = new Map<string, number>();
  const poll = () => {
    const now = performance.now();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const press = (cmd: Cmd, on: boolean, repeat: boolean) => {
        const key = `${pad.index}:${cmd}`, next = held.get(key);
        if (!on) { held.delete(key); return; }
        if (next === undefined) { unlockAudio(); command(cmd, pad.index); held.set(key, repeat ? now + 280 : Infinity); }
        else if (now >= next) { command(cmd, pad.index); held.set(key, now + 65); }
      };
      const b = (i: number) => !!pad.buttons[i]?.pressed, x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
      press("up", b(12) || y < -0.55, true);
      press("down", b(13) || y > 0.55, true);
      press("left", b(14) || x < -0.55, true);
      press("right", b(15) || x > 0.55, true);
      press("ok", b(0), false);
      press("cancel", b(1), false);
      press("menu", b(9), false);
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
}
