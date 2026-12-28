import { describe, expect, it } from "vitest";

import { foliage, hash01 } from "@/features/stage/foliage";
import { crop, density, textBox } from "@/features/stage/framing";
import { daylight, hourPosition, LAMP_AT, NIGHT, pathTo, positionOn, SUNSET } from "@/features/stage/light";
import { CAMERA, DUSK, LAMP, SUN } from "@/features/stage/light.generated";

describe("a hora na linha do dia", () => {
  it("cada meia hora vale um passo, e o abajur vem depois do pôr do sol", () => {
    expect(hourPosition(420)).toBe(0);
    expect(hourPosition(555)).toBe(4.5);
    expect(hourPosition(300)).toBe(0);
    expect(hourPosition(1095)).toBe(SUNSET);
    expect(hourPosition(LAMP.fromMinutes)).toBe(LAMP_AT);
  });

  it("na meia hora cheia a luz é a do arquivo", () => {
    for (const [index, sun] of SUN.entries()) {
      const { light, power } = daylight(index);
      expect(power).toBe(1);
      expect(light.azimuth).toBeCloseTo(sun.azimuth, 6);
      expect(light.sun).toEqual(sun.sun.map((value) => expect.closeTo(value, 6)));
    }
  });

  it("às 18h30 o abajur acende com azul na janela, e às 19h já é noite", () => {
    expect(hourPosition(1140)).toBe(NIGHT);
    expect(hourPosition(1290)).toBe(NIGHT);
    // Uma da manhã: quem abre o site de madrugada não vê sol.
    expect(hourPosition(60)).toBe(NIGHT);
    expect(hourPosition(0)).toBe(NIGHT);
    expect(daylight(LAMP_AT).light.sky).toEqual(DUSK.sky);
    expect(daylight(NIGHT).light.sky).toEqual(LAMP.sky);
  });

  it("do meio da tarde até a noite o céu só escurece", () => {
    const sky = [960, 990, 1020, 1050, 1080, 1140].map((minutes) => daylight(hourPosition(minutes)).light.sky[1]);
    expect(sky).toEqual([...sky].sort((a, b) => b - a));
    expect(sky.at(-1)).toBeLessThan((sky[0] ?? 0) / 4);
  });

  it("no escurecer o sol sai inteiro antes de o abajur acender, sem degrau no céu", () => {
    const middle = (SUNSET + LAMP_AT) / 2;
    expect(daylight(middle).power).toBeCloseTo(0, 6);
    expect(daylight(middle - 0.01).light.pool).toBeUndefined();
    expect(daylight(middle + 0.01).light.pool).toBeDefined();
    for (let position = SUNSET; position < LAMP_AT; position += 0.05) {
      const [a, b] = [daylight(position), daylight(position + 0.05)];
      expect(Math.abs(a.light.sky[0] - b.light.sky[0])).toBeLessThan(0.1);
      expect(Math.abs(a.power - b.power)).toBeLessThan(0.05);
    }
  });
});

describe("enquadramento", () => {
  it("no celular prende em cima e mostra a largura que cabe", () => {
    const visible = crop("portrait", 390, 844);
    expect(visible.y).toBe(0);
    expect(visible.height).toBe(1);
    expect(visible.x + visible.width / 2).toBeCloseTo(0.5, 6);
    expect(visible.width).toBeCloseTo(390 / 844 / (1080 / 1920), 6);
  });

  it("no computador o corte sai do lado do texto", () => {
    const visible = crop("landscape", 1180, 820);
    expect(visible.x).toBeGreaterThan(1 - visible.x - visible.width);
  });

  it("nunca pede mais pontos do que a imagem tem nem mais que o dobro", () => {
    expect(density("portrait", 390, 844, 3)).toBe(2);
    expect(density("landscape", 1440, 900, 2) * 1440).toBeLessThanOrEqual(CAMERA.frames.landscape.width);
    expect(density("landscape", 1440, 900, 1)).toBe(1);
  });

  it("quando o corte empurra a coluna para a luz, a borda da sombra anda junto", () => {
    const wide = crop("landscape", 1920, 1200);
    expect(textBox("landscape", wide).right).toBeCloseTo(CAMERA.text.landscape.right, 6);
    const narrow = crop("landscape", 900, 800);
    expect(textBox("landscape", narrow).right).toBeGreaterThan(CAMERA.text.landscape.right);
  });
});

describe("o galho da janela", () => {
  it("usa o mesmo sorteio de compose.py", () => {
    expect(hash01(0, 0, 23)).toBeCloseTo(0.8666702508926392, 6);
    expect(hash01(5, 3, 23)).toBeCloseTo(0.15066438913345337, 6);
    expect(hash01(127, 90, 201)).toBeCloseTo(0.8704009056091309, 6);
  });

  it("sem vento as folhas ficam onde estão, a qualquer tempo", () => {
    expect(foliage(0, 0)).toEqual(foliage(0, 3));
    expect(foliage(1, 0.4)).not.toEqual(foliage(0, 0.4));
  });
});

describe("o caminho da luz", () => {
  const everyStep = Array.from({ length: SUNSET * 20 }, (_, index) => index / 20);

  it("vai e volta entre hora e caminho, sem buraco nem degrau", () => {
    for (const position of [...everyStep, SUNSET, SUNSET + 2, LAMP_AT, NIGHT])
      expect(positionOn(pathTo(position))).toBeCloseTo(position, 6);
  });

  it("nunca corre mais horas do que o caminho pede, para o teto de velocidade valer", () => {
    for (const position of everyStep) expect(pathTo(position + 0.05) - pathTo(position)).toBeGreaterThanOrEqual(0.0499);
  });

  it("andando nele em velocidade constante, a grade da janela não dispara", () => {
    const stretchAt = (path: number) => daylight(positionOn(path)).light.stretch ?? 1;
    const jumps = (at: (path: number) => number, end: number) =>
      Array.from({ length: Math.floor(end / 0.05) }, (_, index) => Math.abs(at((index + 1) * 0.05) - at(index * 0.05)));
    const straight = Math.max(...jumps((position) => daylight(position).light.stretch ?? 1, SUNSET - 0.05));
    expect(Math.max(...jumps(stretchAt, pathTo(SUNSET) - 0.05))).toBeLessThan(straight * 0.75);
  });
});
