// Monta tudo em dist/: a interface em dist/web e o servidor em dist/server.mjs.
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const only = process.argv[2]; // "web", "server", "demo" ou nada para interface e servidor
const server = (process.env.SERVER_URL ?? "").trim().replace(/\/$/, "");
if (server && !/^https?:\/\//.test(server)) throw new Error("SERVER_URL precisa começar com https://");

if (only !== "server") {
  await rm("dist/web", { recursive: true, force: true });
  await mkdir("dist/web", { recursive: true });
  await cp("web/public", "dist/web", { recursive: true });
  await cp("web/index.html", "dist/web/index.html");
  await build({
    entryPoints: { app: "web/src/main.tsx" }, outdir: "dist/web", bundle: true, minify: true, format: "esm",
    target: ["es2020"], jsx: "automatic", legalComments: "none",
    define: { __SERVER__: JSON.stringify(server), __PREVIEW__: String(only === "demo"), "process.env.NODE_ENV": '"production"' },
  });
  await build({ entryPoints: { app: "web/src/app.css" }, outdir: "dist/web", bundle: true, minify: true, external: ["*.woff"] });
  console.log(`Interface pronta em dist/web${server ? `, usando o servidor ${server}` : ""}`);
}
if (only === "demo") {
  // Demonstração sem servidor: a mesa e os celulares na mesma página.
  await cp("dist/web/index.html", "dist/web/jogo.html");
  const js = await build({ entryPoints: ["web/src/demo.ts"], bundle: true, format: "iife", target: ["es2020"], write: false, legalComments: "none" });
  const page = await readFile("web/demo.html", "utf8");
  await writeFile("dist/web/index.html", page.replace("/*CODIGO*/", () => js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")));
}
if (only !== "web" && only !== "demo") {
  await build({
    entryPoints: { server: "server/index.ts" }, outdir: "dist", outExtension: { ".js": ".mjs" }, bundle: true,
    platform: "node", format: "esm", target: "node22", packages: "external",
  });
  console.log("Servidor pronto em dist/server.mjs");
}
