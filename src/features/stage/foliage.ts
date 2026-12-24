import { WINDOW } from "./light.generated";

/** O mesmo embaralhador de inteiros de `lib/compose.py`: o galho do navegador é o galho da referência. */
export function hash01(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(seed, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const GALE = 3;
const turn = Math.PI * 2;

/**
 * Folhas de dois galhos do lado de fora da janela, prontas para o shader: [x, y, cos, sin] e [1/comprimento, largura,
 * maciez, 0]. Sem vento, cada folha está exatamente onde a referência a põe.
 */
export function foliage(strength: number, seconds: number): { place: Float32Array; shape: Float32Array } {
  const count = WINDOW.leaves;
  const place = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const sway = GALE * strength * Math.sin((seconds * turn) / 2.6);
  for (let i = 0; i < count; i += 1) {
    const upper = i % 2 === 0;
    const pair = i >> 1;
    const random = (k: number) => hash01(i, k, 23);
    const t = (pair + 0.5) / Math.floor(count / 2);
    const still = Math.sin(i * 1.9);
    const flutter = still + GALE * strength * (Math.sin((seconds * turn) / 0.95 + i * 1.9) - still);
    const heading = (upper ? 3.42 : 3.95) + 0.25 * t + 0.012 * sway;
    const reach = (upper ? 19 : 15) * t;
    const angle = heading + (pair % 2 ? 1 : -1) * (0.75 + 0.5 * random(0)) + 0.05 * flutter;
    const length = (1.9 + 1.1 * random(1)) * (1 - 0.35 * t);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const x = 17 + Math.cos(heading) * reach + cos * length + (random(3) - 0.5) * 0.8 + 0.22 * sway * t;
    const y = (upper ? 13.5 : 17) + Math.sin(heading) * reach + sin * length + 0.1 * flutter;
    place.set([x, y, cos, sin], i * 4);
    shape.set([1 / length, (0.62 + 0.3 * random(2)) * (1 - 0.25 * t), 0.55 + 0.45 * random(4), 0], i * 4);
  }
  return { place, shape };
}
