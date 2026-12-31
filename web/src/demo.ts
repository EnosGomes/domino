import type { ClientMsg } from "../../shared/protocolo.ts";
import { Recepcao, type Guest } from "../../shared/recepcao.ts";

// Faz o papel do servidor dentro da própria página, para experimentar sem publicar.
const uid = () => Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
const desk = new Recepcao(uid, (n) => Math.floor(Math.random() * n), 5);
const guests = new Map<MessageEventSource, Guest>();
const now = () => performance.now();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let code = "", cels = 0;

addEventListener("message", (e) => {
  const from = e.source as Window | null, d = e.data;
  if (!from || !d?.domino) return;
  const old = guests.get(from);
  if (d.domino === "entra") {
    if (old) desk.exit(old, now());
    guests.set(from, desk.enter((m) => {
      from.postMessage({ domino: "msg", texto: JSON.stringify(m) }, "*");
      if (m.t === "joined" && m.you === "tv") { code = m.code; if (!cels) novo(); $("mais").hidden = false; }
      if (m.t === "room" && m.room.phase === "game") $("mais").hidden = true;
      if (m.t === "left" || (m.t === "room" && m.room.phase === "lobby")) $("mais").hidden = !code || cels >= 4;
    }));
    from.postMessage({ domino: "aberto" }, "*");
  }
  if (d.domino === "msg" && old) {
    const msg = JSON.parse(String(d.texto)) as ClientMsg, tv = old.who === "tv";
    desk.handle(old, msg, now());
    if (tv && msg.t === "leave") limpa();
  }
  if (d.domino === "sai" && old) { desk.exit(old, now()); guests.delete(from); }
});
setInterval(() => desk.tick(now()), 60);

function mostra(n: number): void {

  document.querySelectorAll<HTMLIFrameElement>("#cels iframe").forEach((f, i) => { f.classList.toggle("fica", i === n); });
  document.querySelectorAll<HTMLButtonElement>("#abas button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
}
function novo(): void {
  $("espera").hidden = true;
  const f = document.createElement("iframe"), b = document.createElement("button"), n = cels++;
  f.title = `Celular ${n + 1}`;
  f.allow = "autoplay";
  f.src = `jogo.html#/mesa/${code}`;
  $("cels").append(f);
  b.type = "button";
  b.textContent = `Celular ${n + 1}`;
  b.onclick = () => mostra(n);
  $("abas").append(b);
  $("mais").hidden = cels >= 4;
  mostra(n);
}
function limpa(): void {
  code = "";
  cels = 0;
  document.querySelectorAll("#cels iframe").forEach((f) => { const g = guests.get((f as HTMLIFrameElement).contentWindow!); if (g) desk.exit(g, now()); f.remove(); });
  $("abas").replaceChildren();
  $("mais").hidden = true;
  $("espera").hidden = false;
}
$("mais").onclick = novo;
