import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { randomBytes, randomInt } from "node:crypto";
import { totalmem } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { Recepcao, type Guest } from "../shared/recepcao.ts";

const MAX_ROOMS = 200, MESSAGES_PER_SECOND = 40;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff": "font/woff", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8",
};

/** `webDir`: pasta da interface. Se existir, o próprio servidor também entrega o site. */
export function createApp(webDir: string, origins: string[] = []): { http: Server; desk: Recepcao; stop(): void } {
  const desk = new Recepcao(() => randomBytes(16).toString("hex"), (n) => randomInt(n), MAX_ROOMS);
  const clients = new Map<WebSocket, { guest: Guest; budget: number; alive: boolean }>();
  const now = () => performance.now();
  let cpu = 0, last = process.cpuUsage(), lastAt = now();

  const http = createServer((req, res) => {
    let path = "";
    try { path = decodeURIComponent((req.url ?? "/").split("?")[0]); } catch { /* endereço inválido vira 404 */ }
    const open = { "access-control-allow-origin": "*", "cache-control": "no-store" };
    // O painel do Tito Games usa estes dois endereços.
    if (path === "/robots.txt") { res.writeHead(200, { "content-type": TYPES[".txt"], ...open }); return res.end("# jogo ligado\nUser-agent: *\nDisallow:\n"); }
    if (path === "/status" || path === "/saude") {
      const rooms = [...desk.rooms.values()], people = rooms.reduce((n, r) => n + r.members.filter((m) => m.conn).length, 0);
      res.writeHead(200, { "content-type": "application/json", ...open });
      return res.end(JSON.stringify({
        ok: true, salas: { abertas: rooms.length, limite: MAX_ROOMS }, pessoas: { agora: people, limite: MAX_ROOMS * 4, porSala: 4 },
        maquina: { cpu, memoriaMB: Math.round(process.memoryUsage().rss / 1e6), memoriaLimiteMB: Number(process.env.MEMORIA_MB) || Math.min(512, Math.round(totalmem() / 1e6)), ligadoHaSegundos: Math.round(process.uptime()) },
      }));
    }
    const file = path && normalize(join(webDir, path === "/" ? "index.html" : path));
    if (!file || !file.startsWith(webDir + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { "content-type": TYPES[".txt"] }); return res.end("Não encontrado"); }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "x-content-type-options": "nosniff" });
    createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ server: http, path: "/ws", maxPayload: 4096, verifyClient: ({ origin }: { origin: string }) => !origins.length || origins.includes(origin) });
  wss.on("connection", (ws: WebSocket) => {
    const guest = desk.enter((m) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); });
    const c = { guest, budget: MESSAGES_PER_SECOND, alive: true };
    clients.set(ws, c);
    ws.on("pong", () => { c.alive = true; });
    ws.on("message", (data) => {
      if (c.budget-- <= 0) return;
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg && typeof msg === "object") desk.handle(guest, msg, now());
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => { clients.delete(ws); desk.exit(guest, now()); });
  });

  const timers = [
    setInterval(() => desk.tick(now()), 60),
    setInterval(() => { for (const c of clients.values()) c.budget = MESSAGES_PER_SECOND; }, 1000),
    // Descobre conexões mortas, como um celular que perdeu o sinal.
    setInterval(() => { for (const [ws, c] of clients) { if (!c.alive) { ws.terminate(); continue; } c.alive = false; ws.ping(); } }, 8000),
    setInterval(() => { const use = process.cpuUsage(last), at = now(); cpu = Math.min(1, (use.user + use.system) / 1000 / (at - lastAt)); last = process.cpuUsage(); lastAt = at; }, 5000),
  ];
  return { http, desk, stop() { timers.forEach(clearInterval); for (const ws of clients.keys()) ws.terminate(); wss.close(); http.close(); } };
}
