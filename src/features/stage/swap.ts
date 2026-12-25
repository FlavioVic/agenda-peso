import { DURATION, lookAt, type ChangeKind, type ChangeLook } from "./change";
import { emptyFor, type Placed } from "./placed";

/** Quanto a mesa de antes espera pela cena nova antes de dar lugar à pedra vazia. */
const PATIENCE = 200;
const HURRY = 2.5;
/** Nem a pedra veio: quanto insistir na cena antes de tentar a pedra outra vez. */
const INSIST = 1000;

interface Stock {
  /** Pede os arquivos da mesa. Verdadeiro quando ela está inteira. */
  load: (place: Placed) => boolean;
  /** Algum arquivo dela falhou. */
  lacks: (place: Placed) => boolean;
}

/** Uma cena entrando no lugar de outra. */
export class Swap {
  private elapsed = 0;
  private waited = 0;
  private arrived = false;
  /** A cena que demora ou falhou, enquanto quem chega no lugar dela é a pedra vazia. */
  private missed: Placed | null = null;

  constructor(
    private readonly from: Placed,
    public to: Placed,
    private kind: ChangeKind,
  ) {}

  get look(): ChangeLook {
    return lookAt(this.kind, this.elapsed);
  }

  get landed(): boolean {
    return this.arrived && this.elapsed >= DURATION[this.kind];
  }

  get undone(): boolean {
    return this.elapsed <= 0;
  }

  /** Mudar de ideia no meio faz a troca voltar de onde está; uma terceira cena apressa a que está passando. */
  advance(step: number, towards: "forward" | "back" | "another", stock: Stock): void {
    this.arrived ||= stock.load(this.to);
    const way = towards === "back" ? -1 : 1;
    if (this.arrived) this.elapsed += step * way * (towards === "another" && !this.missed ? HURRY : 1);
    else if (this.to.scene !== this.from.scene) this.wait(step, stock);
  }

  /**
   * A mesa de antes não fica atrás da pergunta de agora: se a cena demora, a pedra vazia dissolve no lugar dela. A luz
   * não apaga para esperar: tela preta parece defeito. Outra hora da mesma mesa espera como está.
   */
  private wait(step: number, stock: Stock): void {
    this.waited += step;
    if (this.missed && stock.lacks(this.to)) {
      this.to = this.missed;
      this.missed = null;
      this.waited = -INSIST;
    } else if (!this.missed && this.waited > PATIENCE) {
      const empty = emptyFor(this.to, this.to);
      if (!empty) return;
      [this.missed, this.to] = [this.to, empty];
      this.kind = "repeat";
    }
  }
}
