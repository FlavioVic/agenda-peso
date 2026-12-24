import { EASE, hourTravelTime, SUN_SPEED_LIMIT } from "@/design/tokens";
import { LAMP_AT, SUNSET } from "./light";

export type Ease = (t: number) => number;

const bezier =
  ([x1, y1, x2, y2]: readonly [number, number, number, number]): Ease =>
  (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const at = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + 3 * b - 6 * a) * t * t + 3 * a * t;
    let [low, high] = [0, 1];
    for (let step = 0; step < 18; step += 1) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, low);
  };

export const easeLight = bezier(EASE.light);
export const easeOut = bezier(EASE.out);
export const smooth: Ease = (t) => {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
};

/** Um número que muda com o tempo e aceita novo destino no meio do caminho, saindo de onde está. */
export class Tween {
  private from: number;
  private start = 0;
  private duration = 0;
  private ease: Ease = smooth;

  constructor(public target: number) {
    this.from = target;
  }

  at(now: number): number {
    if (this.done(now)) return this.target;
    const progress = Math.max(0, (now - this.start) / this.duration);
    return this.from + (this.target - this.from) * this.ease(progress);
  }

  done(now: number): boolean {
    return now >= this.start + this.duration;
  }

  to(target: number, now: number, duration: number, ease: Ease = smooth, delay = 0): void {
    this.from = this.at(now);
    this.target = target;
    this.start = now + delay;
    this.duration = duration;
    this.ease = ease;
  }
}

/** O teto da seta segurada, em meias horas por milissegundo. É o que segura os clarões. */
const CHASE_LIMIT = SUN_SPEED_LIMIT / 30 / 1000;
/** Voltar pelo mesmo caminho passa as mesmas grades outra vez: aí o teto cai, senão a tela pisca. */
const BACKTRACK = 0.5;

/** O latão pousando: passa um pouco do lugar e assenta. `t` e o resultado vão de 0 a 1. */
export function settle(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const fade = Math.exp(-8.1 * t);
  return 1 - fade * (Math.cos(10.8 * t) + 0.75 * Math.sin(10.8 * t));
}

/** Área debaixo da rampa suave, de 0 até `t`. */
const ramp = (t: number) => t * t * t - (t * t * t * t) / 2;
const rampSpeed = (t: number) => t * t * (3 - 2 * t);

/**
 * O sol andando: sai na velocidade em que estava, chega a uma velocidade constante e pousa devagar.
 * Trocar de destino no meio não muda nem o lugar nem a velocidade daquele instante, então não há salto.
 */
export class Walk {
  private from: number;
  private entry = 0;
  private cruise = 0;
  private start = 0;
  private duration = 0;
  private rise = 1;
  private fall = 1;

  constructor(public target: number) {
    this.from = target;
  }

  at(now: number): number {
    const elapsed = now - this.start;
    if (elapsed >= this.duration) return this.target;
    if (elapsed <= 0) return this.from;
    const { rise, fall, entry, cruise } = this;
    const left = this.duration - elapsed;
    if (left < fall) return this.target - cruise * fall * ramp(left / fall);
    const ramped = Math.min(1, elapsed / rise);
    return (
      this.from +
      entry * Math.min(elapsed, rise) +
      (cruise - entry) * rise * ramp(ramped) +
      cruise * Math.max(0, elapsed - rise)
    );
  }

  /** Meias horas por milissegundo. */
  speed(now: number): number {
    const elapsed = now - this.start;
    if (elapsed >= this.duration || elapsed < 0) return 0;
    const left = this.duration - elapsed;
    if (left < this.fall) return this.cruise * rampSpeed(left / this.fall);
    return this.entry + (this.cruise - this.entry) * rampSpeed(Math.min(1, elapsed / this.rise));
  }

  done(now: number): boolean {
    return now >= this.start + this.duration;
  }

  to(target: number, now: number, duration?: number): void {
    const [from, entry, moving] = [this.at(now), this.speed(now), !this.done(now)];
    const distance = target - from;
    let time = duration ?? hourTravelTime(0, Math.abs(distance) * 30);
    const shape = () => {
      this.rise = time * 0.2;
      this.fall = time * 0.38;
      this.cruise = (distance - (entry * this.rise) / 2) / (time - this.rise / 2 - this.fall / 2);
    };
    shape();
    if (moving) {
      // Quem muda de ideia com a luz andando está varrendo o dia: aí vale o teto.
      const limit = distance * entry < 0 ? CHASE_LIMIT * BACKTRACK : CHASE_LIMIT;
      while (Math.abs(this.cruise) > limit * 1.001) {
        time *= Math.abs(this.cruise) / limit;
        shape();
      }
    }
    Object.assign(this, { from, entry, target, start: now, duration: time });
  }

  jump(target: number): void {
    Object.assign(this, { from: target, target, start: 0, duration: 0 });
  }
}

/** O dia inteiro, do amanhecer ao abajur, para a primeira abertura do aparelho. */
export function openingTime(target: number): number {
  return Math.min(1600, 700 + (900 * Math.min(target, SUNSET)) / SUNSET + (target >= LAMP_AT ? 200 : 0));
}

const GUST = 4000;

/** O vento: bate quando a pessoa faz algo, nunca sozinho, e morre em quatro segundos. */
export class Wind {
  private gusts: number[] = [];
  private since = 0;

  blow(now: number): void {
    if (this.done(now)) this.since = now;
    // Duas rajadas bastam: a que está passando e a que chega.
    this.gusts = [...this.gusts.slice(-1), now];
  }

  done(now: number): boolean {
    return now >= (this.gusts.at(-1) ?? -GUST) + GUST;
  }

  /** Força de agora, de 0 a 1. */
  strength(now: number): number {
    const force = (start: number) => {
      const elapsed = (now - start) / GUST;
      return elapsed <= 0 || elapsed >= 1 ? 0 : smooth(elapsed / 0.1) * (1 - smooth((elapsed - 0.1) / 0.9));
    };
    return Math.max(0, ...this.gusts.map(force));
  }

  /** Segundos desde que o vento começou, para as folhas não pularem quando outra rajada chega. */
  clock(now: number): number {
    return this.done(now) ? 0 : (now - this.since) / 1000;
  }
}
