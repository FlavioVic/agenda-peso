const SAMPLE = 30;
const SLOW = 24;

/** Mede os quadros seguidos. Aparelho que não acompanha perde primeiro definição, depois movimento. */
export class Pace {
  private frames = 0;
  private total = 0;

  /** Verdadeiro quando a média de trinta quadros passou do limite. */
  isSlow(gap: number): boolean {
    if (gap <= 0) return false;
    this.frames += 1;
    this.total += gap;
    if (this.frames < SAMPLE) return false;
    const mean = this.total / this.frames;
    this.frames = 0;
    this.total = 0;
    return mean > SLOW;
  }
}
