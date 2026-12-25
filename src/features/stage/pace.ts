const SAMPLE = 30;
const SLOW = 24;
/** Um tranco sozinho, como uma imagem que chega, não condena o aparelho. */
const LONGEST_GAP = 100;

/** Mede os quadros seguidos. Aparelho que não acompanha perde primeiro definição, depois movimento. */
export class Pace {
  private frames = 0;
  private total = 0;

  /**
   * Verdadeiro quando trinta quadros gastam mais do que o limite. Responde assim que o tempo deles acaba: a 100 ms por
   * quadro, esperar o trigésimo seriam três segundos aos trancos para saber o que o oitavo já dizia.
   */
  isSlow(gap: number): boolean {
    if (gap <= 0) return false;
    this.frames += 1;
    this.total += Math.min(gap, LONGEST_GAP);
    const isSlow = this.total > SAMPLE * SLOW;
    if (isSlow || this.frames === SAMPLE) this.frames = this.total = 0;
    return isSlow;
  }
}
