/**
 * Quanto custa abrir e usar o produto num celular de entrada, em 4G. Mede o que está montado, não o código:
 *
 *   npm run build && npm start            em um banco com `npm run db:seed -- --demo`
 *   npx tsx scripts/measure.ts [--url http://localhost:3000] [--runs 5] [--skip-drawing]
 *
 * Marca uma consulta por rodada. Sem placa de vídeo, quem desenha é o processador: a resposta ao toque e o tempo entre
 * quadros só servem para comparar antes e depois na mesma máquina. Com `--skip-drawing` a mesa faz as contas e não pinta:
 * é a resposta ao toque de um celular com placa, menos os poucos milissegundos dela. Com outra coisa rodando na máquina,
 * nenhum tempo vale: confira a carga no fim.
 */
import { loadavg } from "node:os";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { chooseHour, settles, walkThrough } from "./measure/journey";
import { openPhone, type Phone } from "./measure/phone";

const { values } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3000" },
    runs: { type: "string", default: "5" },
    "skip-drawing": { type: "boolean", default: false },
  },
});
const KB = 1024;
/** Horas espalhadas pelo dia: o sol anda pouco, muito e volta. */
const HOURS = [0.2, 1, 0, 0.8];
const QUIET = 5000;
const phoneOptions = { isDrawing: !values["skip-drawing"] };

const median = (numbers: number[]) => numbers.sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;
type Row = Record<string, number>;
const medians = (rows: Row[]): Row =>
  Object.fromEntries(Object.keys(rows[0] ?? {}).map((name) => [name, median(rows.map((row) => row[name] ?? 0))]));
const show = (title: string, row: Row) => {
  console.log(`\n${title}`);
  for (const [name, value] of Object.entries(row))
    console.log(`  ${name.padEnd(44)}${String(Math.round(value * 1000) / 1000).padStart(9)}`);
};

/** Com a mesa parada, nada pode desenhar, calcular nem acordar o processador. */
async function rest({ page, chrome, seen }: Phone): Promise<Row> {
  await settles(page);
  const busy = async () => {
    const { metrics } = await chrome.send("Performance.getMetrics");
    return (metrics.find(({ name }) => name === "TaskDuration")?.value ?? 0) * 1000;
  };
  const [before, from] = [await seen(), await busy()];
  await page.waitForTimeout(QUIET);
  const [after, to] = [await seen(), await busy()];
  return {
    "parado 5 s: desenhos": after.draws - before.draws,
    "parado 5 s: quadros pedidos": after.frames.length - before.frames.length,
    "parado 5 s: processador (ms)": to - from,
  };
}

async function opening(phone: Phone): Promise<Row> {
  const { page, seen, weight } = phone;
  await page.goto(values.url);
  await page.locator("canvas[data-drawn]").waitFor({ state: "attached" });
  await settles(page);
  const { paint, poster, table, largest, shift, long } = await seen();
  return {
    "primeira pintura, com texto (ms)": paint,
    "pôster na tela (ms)": poster,
    "mesa viva (ms)": table,
    "LCP (ms)": largest,
    CLS: shift,
    "linha principal presa, acima de 50 ms (ms)": long.reduce((sum, [, duration]) => sum + duration - 50, 0),
    ...Object.fromEntries(Object.entries(weight).map(([kind, bytes]) => [`${kind} (KB)`, bytes / KB])),
  };
}

/** Quem já veio uma vez: o que a rede ainda traz, e em quanto tempo a mesa está pronta. */
async function comingBack({ page, seen, weight }: Phone): Promise<Row> {
  const total = () => Object.values(weight).reduce((sum, bytes) => sum + bytes, 0) / KB;
  const before = total();
  await page.reload();
  await page.locator("canvas[data-drawn]").waitFor({ state: "attached" });
  await settles(page);
  return { "de volta: mesa viva (ms)": (await seen()).table, "de volta: pela rede (KB)": total() - before };
}

async function hours({ page, seen }: Phone): Promise<Row> {
  const before = await seen();
  for (const part of HOURS) {
    await chooseHour(page, part);
    await settles(page);
  }
  const { taps, frames, textureBytes } = await seen();
  const moving = frames.slice(before.frames.length);
  const gaps = moving.slice(1).map(([start], index) => start - moving[index]![0]);
  const responses = Object.values(taps).slice(Object.keys(before.taps).length);
  return {
    "escolher hora: até a tela (ms)": median(responses.map(({ shown }) => shown)),
    "escolher hora: nosso código (ms)": median(responses.map(({ ours }) => ours)),
    "escolher hora: pior, até a tela (ms)": Math.max(...responses.map(({ shown }) => shown)),
    "sol andando: conta por quadro (ms)": median(moving.map(([, cost]) => cost)),
    "sol andando: quadro mais caro (ms)": Math.max(...moving.map(([, cost]) => cost)),
    "sol andando: entre quadros, sem placa (ms)": median(gaps.filter((gap) => gap < 1000)),
    "memória de vídeo (MB)": textureBytes / 2 ** 20,
  };
}

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const load = [loadavg()[0]];
const runs: Row[] = [];
for (let run = 0; run < Number(values.runs); run += 1) {
  const phone = await openPhone(browser, phoneOptions);
  await phone.chrome.send("Performance.enable");
  runs.push({
    ...(await opening(phone)),
    ...(await hours(phone)),
    ...(await rest(phone)),
    ...(await comingBack(phone)),
  });
  await phone.close();
}
show(`Abrir e escolher a hora: mediana de ${values.runs}`, medians(runs));

const phone = await openPhone(browser, phoneOptions);
await phone.page.goto(values.url);
const stops = await walkThrough(phone);
console.log("\nDe marcar ao fim da anamnese\n     tela ms    nosso ms    cenas KB  memória MB    vídeo MB");
for (const { title, shown, ours, sceneKB, heapMB, textureMB } of stops)
  console.log(
    `${[shown, ours, sceneKB, heapMB, textureMB].map((value) => value.toFixed(1).padStart(12)).join("")}   ${title}`,
  );
const { contexts } = await phone.seen();
show("O percurso inteiro", {
  "cenas (KB)": phone.weight.cena / KB,
  "código (KB)": phone.weight.código / KB,
  "mesas montadas": contexts,
  "memória, da quinta tela à última (%)": 100 * ((stops.at(-1)?.heapMB ?? 0) / (stops[4]?.heapMB ?? 1) - 1),
  ...(await rest(phone)),
});
await browser.close();
load.push(loadavg()[0]);
console.log(`\nCarga da máquina: ${load.map((value) => value?.toFixed(1)).join(" → ")}`);
