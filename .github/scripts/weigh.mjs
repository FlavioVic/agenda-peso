/**
 * O peso do que a pessoa baixa antes de ver a tela. Roda depois do build e falha quando um teto é passado:
 *
 *   npm run build && node .github/scripts/weigh.mjs
 */
import { globSync, readFileSync, statSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { gzipSync } from "node:zlib";

const KB = 1024;
const SCENES = "public/scenes";

/** O Next escreve, em cada página, quais arquivos ela pede. É JavaScript, e não JSON. */
function scriptsOf(manifest) {
  const context = createContext({});
  runInContext("globalThis.self = globalThis", context);
  runInContext(readFileSync(manifest, "utf8"), context);
  const [page] = Object.values(context.__RSC_MANIFEST);
  return Object.values(page.entryJSFiles).flat();
}

const zipped = new Map();
function zippedSize(file) {
  if (!zipped.has(file)) zipped.set(file, gzipSync(readFileSync(`.next/${file}`), { level: 9 }).length);
  return zipped.get(file);
}

const { rootMainFiles } = JSON.parse(readFileSync(".next/build-manifest.json", "utf8"));
const pages = globSync(".next/server/app/**/page_client-reference-manifest.js").map((manifest) => {
  const files = new Set([...rootMainFiles, ...scriptsOf(manifest)]);
  const name = manifest
    .replaceAll("\\", "/")
    .replace(".next/server/app", "")
    .replace(/\/page_client.*/, "");
  return {
    name: name.replace(/\/\(\w+\)/g, "") || "/",
    size: [...files].reduce((sum, file) => sum + zippedSize(file), 0),
  };
});

const heaviest = (items) => items.reduce((one, other) => (one.size > other.size ? one : other));
const sizeOf = (file) => statSync(file).size;
const isStaff = ({ name }) => name.startsWith("/painel");

/** Uma hora de uma cena no celular: o céu, a altura e o sol. */
const scenes = globSync(`${SCENES}/*/portrait/key-*.avif`).map((key) => {
  const folder = key.slice(0, key.lastIndexOf("key-"));
  return { name: key, size: sizeOf(`${folder}amb.avif`) + sizeOf(`${folder}height.png`) + sizeOf(key) };
});
const posters = globSync(`${SCENES}/*/*/poster*.webp`).map((name) => ({ name, size: sizeOf(name) }));
const fonts = globSync("src/design/fonts/*.woff2").map((name) => ({ name, size: sizeOf(name) }));

const checks = [
  ["JavaScript, primeira tela", pages.find(({ name }) => name === "/"), 200],
  ["JavaScript, telas do paciente", heaviest(pages.filter((page) => !isStaff(page))), 210],
  ["JavaScript, painel", heaviest(pages.filter(isStaff)), 220],
  ["Cena no celular", heaviest(scenes), 160],
  ["Pôster", heaviest(posters), 90],
  ["Fonte", heaviest(fonts), 60],
];

for (const [label, { name, size }, limit] of checks) {
  const isOver = size > limit * KB;
  if (isOver) process.exitCode = 1;
  console.log(`${isOver ? "PASSOU" : "ok"}  ${label}: ${Math.round(size / KB)} de ${limit} KB  (${name})`);
}
