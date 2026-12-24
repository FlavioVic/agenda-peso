const LONGEST_GAP = 100;
const FRAME = 16;

/**
 * O tempo do palco. Um tranco do navegador não come a animação: ela continua de onde estava. Se um atraso segue outro
 * não é tranco, é aparelho lento, e aí o tempo corre de verdade.
 */
export class StageClock {
  /** Só o laboratório muda: 0,1 mostra a troca dez vezes mais devagar; 0 espera por `advance`. */
  private rate = 1;
  private base = 0;
  private since: number;
  private lastTick: number | null = null;
  private stumbled = false;

  constructor(private readonly read: () => number = () => performance.now()) {
    this.since = read();
    this.base = this.since;
  }

  now(): number {
    return this.base + (this.read() - this.since) * this.rate;
  }

  /** Chamado a cada quadro seguido. */
  tick(): number {
    const time = this.read();
    const gap = this.lastTick === null ? 0 : time - this.lastTick;
    const long = gap > LONGEST_GAP;
    if (long && !this.stumbled) this.base -= (gap - FRAME) * this.rate;
    this.stumbled = long;
    this.lastTick = time;
    return gap;
  }

  rest(): void {
    this.lastTick = null;
  }

  set speed(rate: number) {
    this.base = this.now();
    this.since = this.read();
    this.rate = rate;
  }

  advance(milliseconds: number): void {
    this.base += milliseconds;
  }
}
