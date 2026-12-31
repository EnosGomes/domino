import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 3000;
const origins = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);

// Depois do build este arquivo fica em dist/, ao lado da pasta web.
createApp(resolve(here, "web"), origins).http.listen(port, "0.0.0.0", () => {
  console.log(`Dominó em http://localhost:${port}`);
});
