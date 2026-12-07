// Build web para Cloudflare Pages.
//
// Cloudflare Pages no publica archivos dentro de carpetas llamadas
// "node_modules". Expo exporta las fuentes de íconos en
// dist/assets/node_modules/..., así que en producción esas rutas devolvían
// el index.html y los íconos (Ionicons, MaterialCommunityIcons) no cargaban.
//
// Este script exporta con Expo y luego mueve dist/assets/node_modules a
// dist/assets/vendor, reescribiendo las referencias en los archivos de texto.
//
// Cloudflare Pages → Settings → Build command: npm run build:pages
// Build output: dist

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
const from = join(dist, "assets", "node_modules");
const to = join(dist, "assets", "vendor");

if (!process.argv.includes("--skip-export")) {
  const result = spawnSync("npx", ["expo", "export", "--platform", "web"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(from)) {
  console.log("build-pages: no hay assets/node_modules, nada que mover.");
  process.exit(0);
}
if (existsSync(to)) {
  console.error(`build-pages: ${to} ya existe; bórralo y vuelve a correr.`);
  process.exit(1);
}
renameSync(from, to);

const textExt = /\.(js|mjs|css|html|json|map|txt)$/i;
let changed = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
      continue;
    }
    if (!textExt.test(name)) continue;
    const before = readFileSync(path, "utf8");
    const after = before.split("/assets/node_modules/").join("/assets/vendor/");
    if (after !== before) {
      writeFileSync(path, after);
      changed += 1;
    }
  }
}
walk(dist);
console.log(`build-pages: assets movidos a ${to}; ${changed} archivo(s) actualizados.`);
