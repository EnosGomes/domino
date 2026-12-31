// Monta o site na raiz do repositório, de onde o GitHub Pages o publica.
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const demo = process.argv[2] === "demo", out = demo ? "previa" : "..";
// Navegadores de TV costumam ser antigos.
const target = "es2019", css = ["chrome76", "safari14"];
if (demo) { await rm(out, { recursive: true, force: true }); await mkdir(out); }
await cp("web/public", out, { recursive: true });
await cp("web/index.html", `${out}/${demo ? "jogo" : "index"}.html`);
// Um arquivo comum, e não um módulo: assim o index.html também abre com dois cliques.
await build({
  entryPoints: { app: "web/src/main.tsx" }, outdir: out, bundle: true, minify: true, format: "iife", target, jsx: "automatic", legalComments: "none",
  define: { __PREVIEW__: String(demo), "process.env.NODE_ENV": '"production"' },
});
await build({ entryPoints: { app: "web/src/app.css" }, outdir: out, bundle: true, minify: true, target: css, external: ["*.woff"] });
if (demo) {
  // Demonstração: a mesa e os celulares na mesma página.
  const js = await build({ entryPoints: ["web/src/demo.ts"], bundle: true, format: "iife", target, write: false, legalComments: "none" });
  const page = await readFile("web/demo.html", "utf8");
  await writeFile(`${out}/index.html`, page.replace("/*CODIGO*/", () => js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")));
}
console.log(demo ? "Demonstração pronta em codigo/previa" : "Site pronto na raiz do projeto");
